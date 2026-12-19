import { formatINR } from './firestoreService';
import type { PropertyRecord } from '../types/rentsafe';

export interface NotificationRecipient {
  id: string;
  role: 'Owner' | 'Roommate';
  name: string;
  email: string;
  roomOrBed?: string;
}

export interface MissingEmailMember {
  role: 'Owner' | 'Roommate';
  name: string;
}

export interface RecipientSendResult {
  recipient: NotificationRecipient;
  ok: boolean;
  error?: string;
  unauthorized?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email?: string): boolean {
  if (!email) return false;
  return EMAIL_REGEX.test(email.trim());
}

export function collectPropertyRecipients(property: PropertyRecord): {
  recipients: NotificationRecipient[];
  missingEmailMembers: MissingEmailMember[];
} {
  const recipients: NotificationRecipient[] = [];
  const missingEmailMembers: MissingEmailMember[] = [];
  const seenEmails = new Set<string>();

  const ownerEmail = property.ownerEmail?.trim() || '';
  const ownerName = property.landlordName?.trim() || 'Property Owner';
  if (isValidEmailAddress(ownerEmail)) {
    const key = ownerEmail.toLowerCase();
    seenEmails.add(key);
    recipients.push({
      id: 'owner',
      role: 'Owner',
      name: ownerName,
      email: ownerEmail,
    });
  } else if (property.landlordName?.trim() || property.ownerPhone?.trim()) {
    missingEmailMembers.push({ role: 'Owner', name: ownerName });
  }

  for (const rm of property.roommates || []) {
    const rmEmail = rm.email?.trim() || '';
    if (isValidEmailAddress(rmEmail)) {
      const key = rmEmail.toLowerCase();
      if (!seenEmails.has(key)) {
        seenEmails.add(key);
        recipients.push({
          id: rm.id,
          role: 'Roommate',
          name: rm.fullName,
          email: rmEmail,
          roomOrBed: rm.roomOrBed,
        });
      }
    } else if (rm.fullName.trim()) {
      missingEmailMembers.push({ role: 'Roommate', name: rm.fullName.trim() });
    }
  }

  return { recipients, missingEmailMembers };
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function toBase64Url(text: string): string {
  return utf8ToBase64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeRfc2047(value: string): string {
  return `=?UTF-8?B?${utf8ToBase64(sanitizeHeaderValue(value))}?=`;
}

export function buildPropertyNotificationContent(params: {
  property: PropertyRecord;
  tenantName: string;
  tenantEmail: string;
  recipient: NotificationRecipient;
  appUrl: string;
}): {
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const { property, tenantName, tenantEmail, recipient, appUrl } = params;
  const fullAddress = `${property.address}, ${property.city}, ${property.state} - ${property.pinCode}`;
  const rentText = formatINR(property.monthlyRent);
  const depositText = formatINR(property.securityDeposit);
  const roomsText = property.rooms.join(', ');
  const roommates = property.roommates || [];

  const subject = `RentSafe Property Notification: ${property.propertyName} (Room ${property.roomNumber})`;

  const roommatePlainLines =
    roommates.length > 0
      ? roommates.map((rm, idx) => {
          const details = [
            rm.roomOrBed?.trim() ? `Room/Bed: ${rm.roomOrBed.trim()}` : '',
            rm.phone?.trim() ? `Phone: ${rm.phone.trim()}` : '',
            rm.email?.trim() ? `Email: ${rm.email.trim()}` : '',
            rm.moveInDate?.trim() ? `Move-in: ${rm.moveInDate.trim()}` : '',
            rm.occupation?.trim() ? `Role: ${rm.occupation.trim()}` : '',
            rm.emergencyContact?.trim() ? `Emergency: ${rm.emergencyContact.trim()}` : '',
          ].filter(Boolean);
          return `  ${idx + 1}. ${rm.fullName}${details.length ? ` (${details.join(' | ')})` : ''}`;
        })
      : ['  None listed'];

  const textBody = [
    `Hello ${recipient.name},`,
    '',
    `${tenantName}${tenantEmail ? ` (${tenantEmail})` : ''} has registered/updated a rental property record on RentSafe and included you as the ${recipient.role === 'Owner' ? 'Property Owner / Landlord' : 'Roommate / Co-Tenant'}.`,
    '',
    'PROPERTY DETAILS',
    `- Property Name: ${property.propertyName}`,
    `- Property Type: ${property.propertyType}`,
    `- Room / Unit Number: ${property.roomNumber}`,
    `- Full Address: ${fullAddress}`,
    `- Move-In Date: ${property.moveInDate}`,
    `- Monthly Rent: ${rentText}`,
    `- Security Deposit: ${depositText}`,
    `- Configured Inspection Areas: ${roomsText}`,
    '',
    'OWNER / LANDLORD DETAILS',
    `- Name: ${property.landlordName?.trim() || 'Not specified'}`,
    `- Phone: ${property.ownerPhone?.trim() || 'Not specified'}`,
    `- Email: ${property.ownerEmail?.trim() || 'Not specified'}`,
    `- Address: ${property.ownerAddress?.trim() || 'Not specified'}`,
    ...(property.ownerNotes?.trim() ? [`- Notes: ${property.ownerNotes.trim()}`] : []),
    '',
    `ROOMMATES & CO-TENANTS (${roommates.length})`,
    ...roommatePlainLines,
    '',
    `Record link: ${appUrl}/properties/${property.propertyId}`,
    '',
    '— Sent via RentSafe (Document Today. Protect Tomorrow.)',
  ].join('\n');

  const safeRoommateRows =
    roommates.length > 0
      ? roommates
          .map((rm) => {
            const meta = [
              rm.roomOrBed?.trim() ? `Room/Bed: ${escapeHtml(rm.roomOrBed.trim())}` : '',
              rm.phone?.trim() ? `Phone: ${escapeHtml(rm.phone.trim())}` : '',
              rm.email?.trim() ? `Email: ${escapeHtml(rm.email.trim())}` : '',
              rm.moveInDate?.trim() ? `Move-in: ${escapeHtml(rm.moveInDate.trim())}` : '',
              rm.occupation?.trim() ? escapeHtml(rm.occupation.trim()) : '',
              rm.emergencyContact?.trim()
                ? `Emergency: ${escapeHtml(rm.emergencyContact.trim())}`
                : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return `<li style="margin-bottom:6px;"><strong>${escapeHtml(rm.fullName)}</strong>${
              meta ? `<br/><span style="color:#475569;font-size:13px;">${meta}</span>` : ''
            }</li>`;
          })
          .join('')
      : '<li style="color:#64748b;">No roommates listed</li>';

  const htmlBody = `<!doctype html>
<html>
  <body style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;background:#f8fafc;padding:24px;margin:0;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">RentSafe</div>
        <div style="font-size:12px;color:#bfdbfe;margin-top:2px;">Document Today. Protect Tomorrow.</div>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;">Hello <strong>${escapeHtml(recipient.name)}</strong>,</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#334155;">
          <strong>${escapeHtml(tenantName)}</strong>${tenantEmail ? ` (${escapeHtml(tenantEmail)})` : ''} has shared the rental property registration details below and listed you as a <strong>${escapeHtml(recipient.role)}</strong>.
        </p>

        <h3 style="font-size:13px;text-transform:uppercase;letter-spacing:0.04em;color:#475569;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin:0 0 10px;">
          Property Details
        </h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <tr><td style="padding:4px 0;color:#64748b;width:155px;">Property Name</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(property.propertyName)} (${escapeHtml(property.propertyType)})</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Room / Unit</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(property.roomNumber)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Full Address</td><td style="padding:4px 0;">${escapeHtml(fullAddress)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Move-In Date</td><td style="padding:4px 0;">${escapeHtml(property.moveInDate)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Monthly Rent</td><td style="padding:4px 0;">${escapeHtml(rentText)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Security Deposit</td><td style="padding:4px 0;">${escapeHtml(depositText)}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Inspection Areas</td><td style="padding:4px 0;">${escapeHtml(roomsText)}</td></tr>
        </table>

        <h3 style="font-size:13px;text-transform:uppercase;letter-spacing:0.04em;color:#475569;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin:0 0 10px;">
          Owner / Landlord Details
        </h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <tr><td style="padding:4px 0;color:#64748b;width:155px;">Name</td><td style="padding:4px 0;">${escapeHtml(property.landlordName?.trim() || 'Not specified')}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Phone</td><td style="padding:4px 0;">${escapeHtml(property.ownerPhone?.trim() || 'Not specified')}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Email</td><td style="padding:4px 0;">${escapeHtml(property.ownerEmail?.trim() || 'Not specified')}</td></tr>
          <tr><td style="padding:4px 0;color:#64748b;">Address</td><td style="padding:4px 0;">${escapeHtml(property.ownerAddress?.trim() || 'Not specified')}</td></tr>
          ${property.ownerNotes?.trim() ? `<tr><td style="padding:4px 0;color:#64748b;">Notes</td><td style="padding:4px 0;">${escapeHtml(property.ownerNotes.trim())}</td></tr>` : ''}
        </table>

        <h3 style="font-size:13px;text-transform:uppercase;letter-spacing:0.04em;color:#475569;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin:0 0 10px;">
          Roommates &amp; Co-Tenants (${roommates.length})
        </h3>
        <ul style="margin:0 0 18px;padding-left:18px;font-size:13px;line-height:1.45;">
          ${safeRoommateRows}
        </ul>

        <p style="margin:18px 0 0;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">
          Sent by ${escapeHtml(tenantName)} via RentSafe.
        </p>
      </div>
    </div>
  </body>
</html>`;

  return { subject, textBody, htmlBody };
}

export interface EmailAttachment {
  filename: string;
  mimeType: 'application/pdf';
  base64Data: string;
}

function chunkBase64(base64: string): string {
  return base64.match(/.{1,76}/g)?.join('\r\n') || base64;
}

function buildRawMimeMessage(params: {
  toEmail: string;
  toName: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  attachment?: EmailAttachment;
}): string {
  const altBoundary = `rentsafe_alt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const safeEmail = sanitizeHeaderValue(params.toEmail);
  const safeName = sanitizeHeaderValue(params.toName);

  const alternativePart = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    chunkBase64(utf8ToBase64(params.textBody)),
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    chunkBase64(utf8ToBase64(params.htmlBody)),
    '',
    `--${altBoundary}--`,
  ].join('\r\n');

  if (!params.attachment) {
    const mime = [
      `To: ${encodeRfc2047(safeName)} <${safeEmail}>`,
      `Subject: ${encodeRfc2047(params.subject)}`,
      'MIME-Version: 1.0',
      alternativePart,
    ].join('\r\n');
    return toBase64Url(mime);
  }

  const mixedBoundary = `rentsafe_mix_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const safeFilename = sanitizeHeaderValue(params.attachment.filename).replace(/["\\]/g, '_');

  const mime = [
    `To: ${encodeRfc2047(safeName)} <${safeEmail}>`,
    `Subject: ${encodeRfc2047(params.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    '',
    `--${mixedBoundary}`,
    alternativePart,
    '',
    `--${mixedBoundary}`,
    `Content-Type: ${params.attachment.mimeType}; name="${safeFilename}"`,
    `Content-Disposition: attachment; filename="${safeFilename}"`,
    'Content-Transfer-Encoding: base64',
    '',
    chunkBase64(params.attachment.base64Data),
    '',
    `--${mixedBoundary}--`,
  ].join('\r\n');

  return toBase64Url(mime);
}

export async function sendPropertyNotificationsViaGmail(params: {
  accessToken: string;
  property: PropertyRecord;
  recipients: NotificationRecipient[];
  tenantName: string;
  tenantEmail: string;
  appUrl: string;
  attachment?: EmailAttachment;
}): Promise<RecipientSendResult[]> {
  const { accessToken, property, recipients, tenantName, tenantEmail, appUrl, attachment } =
    params;
  const results: RecipientSendResult[] = [];

  for (const recipient of recipients) {
    if (!isValidEmailAddress(recipient.email)) {
      results.push({
        recipient,
        ok: false,
        error: 'Invalid email address.',
      });
      continue;
    }

    const { subject, textBody, htmlBody } = buildPropertyNotificationContent({
      property,
      tenantName,
      tenantEmail,
      recipient,
      appUrl,
    });

    const raw = buildRawMimeMessage({
      toEmail: recipient.email,
      toName: recipient.name,
      subject,
      textBody,
      htmlBody,
      attachment,
    });

    try {
      const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });

      if (response.status === 401) {
        results.push({
          recipient,
          ok: false,
          unauthorized: true,
          error: 'Gmail session expired. Please reconnect Gmail and try again.',
        });
        break;
      }

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        results.push({
          recipient,
          ok: false,
          error: errPayload.error?.message || `Gmail returned HTTP ${response.status}`,
        });
        continue;
      }

      results.push({ recipient, ok: true });
    } catch (err) {
      results.push({
        recipient,
        ok: false,
        error: err instanceof Error ? err.message : 'Network error sending email.',
      });
    }
  }

  return results;
}
