import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_FILE_REGEX = /^[a-zA-Z0-9_-]{1,128}\.(jpg|png|webp)$/;

interface FirebaseConfig {
  apiKey?: string;
}

function readFirebaseApiKey(): string | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseConfig;
    return parsed.apiKey || null;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string } | null> {
  const apiKey = readFirebaseApiKey();
  if (!apiKey || !idToken) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string }> };
    const uid = data.users?.[0]?.localId;
    if (!uid || !SAFE_ID_REGEX.test(uid)) return null;
    return { uid };
  } catch {
    return null;
  }
}

function extractBearerToken(authHeader: string | undefined): string {
  if (!authHeader) return '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

function resolveSafeUploadPath(userId: string, fileName: string): string | null {
  if (!SAFE_ID_REGEX.test(userId) || !SAFE_FILE_REGEX.test(fileName)) {
    return null;
  }
  const userDir = path.resolve(UPLOADS_DIR, userId);
  if (!userDir.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  const targetPath = path.resolve(userDir, fileName);
  if (!targetPath.startsWith(userDir + path.sep)) {
    return null;
  }
  return targetPath;
}

async function startServer() {
  const app = express();
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Binary photo evidence upload (authenticated, owner-scoped, 10MB max)
  app.post(
    '/api/photos/upload',
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '10mb',
    }),
    async (req, res) => {
      const token = extractBearerToken(req.headers.authorization);
      const verified = await verifyFirebaseIdToken(token);
      if (!verified) {
        return res.status(401).json({ error: 'Authentication required to upload photographs.' });
      }

      const contentType = String(req.headers['content-type'] || '').split(';')[0].trim();
      const ext =
        contentType === 'image/png'
          ? 'png'
          : contentType === 'image/webp'
            ? 'webp'
            : contentType === 'image/jpeg'
              ? 'jpg'
              : null;

      if (!ext) {
        return res.status(400).json({
          error: 'Unsupported image format. Only JPEG, PNG, and WebP are allowed.',
        });
      }

      const bodyBuffer = req.body;
      if (!Buffer.isBuffer(bodyBuffer) || bodyBuffer.length === 0 || bodyBuffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image must be between 1 byte and 10 MB.' });
      }

      const rawPhotoId = String(req.headers['x-photo-id'] || '').trim();
      if (!SAFE_ID_REGEX.test(rawPhotoId)) {
        return res.status(400).json({ error: 'Invalid photo identifier.' });
      }

      const fileName = `${rawPhotoId}.${ext}`;
      const targetPath = resolveSafeUploadPath(verified.uid, fileName);
      if (!targetPath) {
        return res.status(400).json({ error: 'Invalid storage path.' });
      }

      try {
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, bodyBuffer);
        const imageStoragePath = `uploads/${verified.uid}/${fileName}`;
        const downloadUrl = `/api/photos/file/${verified.uid}/${fileName}`;
        return res.status(201).json({ imageStoragePath, downloadUrl });
      } catch (err) {
        console.error('Failed to store photo file:', err);
        return res.status(500).json({ error: 'Server failed to save uploaded photograph.' });
      }
    }
  );

  // Authenticated photo retrieval (strictly owner-scoped)
  app.get('/api/photos/file/:userId/:fileName', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required to view photograph.' });
    }
    if (verified.uid !== req.params.userId) {
      return res.status(403).json({ error: 'Forbidden: you do not own this photograph.' });
    }

    const targetPath = resolveSafeUploadPath(req.params.userId, req.params.fileName);
    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Photograph file not found.' });
    }

    const mime = req.params.fileName.endsWith('.png')
      ? 'image/png'
      : req.params.fileName.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';

    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.sendFile(targetPath);
  });

  // Authenticated photo deletion (strictly owner-scoped)
  app.delete('/api/photos/file/:userId/:fileName', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (verified.uid !== req.params.userId) {
      return res.status(403).json({ error: 'Forbidden.' });
    }

    const targetPath = resolveSafeUploadPath(req.params.userId, req.params.fileName);
    if (!targetPath) {
      return res.status(400).json({ error: 'Invalid path.' });
    }

    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    return res.json({ deleted: true });
  });

  app.use(express.json({ limit: '1mb' }));

  app.post('/api/ai/inspection-summary', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const verified = await verifyFirebaseIdToken(token);
    if (!verified) {
      return res.status(401).json({ error: 'Authentication required for Smart Summary.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        error:
          'Smart Summary is currently unavailable because GEMINI_API_KEY is not configured. You can save and finalize your inspection normally.',
      });
    }

    const {
      propertyName,
      propertyType,
      inspectionType,
      inspectionDate,
      roomDetails,
      overallNotes,
      photoDescriptions,
    } = req.body ?? {};

    if (!Array.isArray(roomDetails) || roomDetails.length === 0) {
      return res.status(400).json({ error: 'Room checklist details are required.' });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const sanitizedPayload = {
      propertyName: String(propertyName || 'Rental Property').slice(0, 140),
      propertyType: String(propertyType || 'Apartment').slice(0, 40),
      inspectionType: inspectionType === 'move_out' ? 'Move-Out' : 'Move-In',
      inspectionDate: String(inspectionDate || '').slice(0, 30),
      roomDetails: roomDetails.slice(0, 20),
      overallNotes: String(overallNotes || '').slice(0, 4000),
      photoDescriptions: Array.isArray(photoDescriptions) ? photoDescriptions.slice(0, 40) : [],
    };

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Summarize this tenant-recorded property inspection checklist:\n${JSON.stringify(
          sanitizedPayload
        )}`,
        config: {
          systemInstruction:
            'You are a neutral property documentation assistant for RentSafe. Summarize only what the tenant explicitly recorded in the checklist, notes, and photo descriptions. Strict rules: (1) NEVER decide or speculate who caused any damage; (2) NEVER estimate legal liability or fault; (3) NEVER guarantee security deposit recovery; (4) NEVER claim photographs prove ownership, timestamp authenticity, or causation. Keep wording objective, factual, concise, and practical.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conciseSummary: {
                type: Type.STRING,
                description: 'A 2-4 sentence neutral summary of the recorded property conditions.',
              },
              reportedIssues: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Bullet list of minor or major damage entries explicitly recorded.',
              },
              areasForManualReview: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Items marked Not Applicable, lacking notes, or needing closer inspection.',
              },
              documentationImprovements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Practical tips for clearer photo angles or descriptive notes.',
              },
            },
            required: [
              'conciseSummary',
              'reportedIssues',
              'areasForManualReview',
              'documentationImprovements',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      return res.json(parsed);
    } catch (err) {
      console.error('Gemini Smart Summary failed:', err);
      return res.status(502).json({
        error:
          'Unable to generate Smart Inspection Summary right now. Your checklist works normally without it.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`RentSafe server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
