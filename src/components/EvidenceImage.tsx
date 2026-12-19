import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { auth } from '../lib/firebase';

interface EvidenceImageProps {
  src: string;
  alt: string;
  className?: string;
}

export function EvidenceImage({ src, alt, className = '' }: EvidenceImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() =>
    src.startsWith('/api/photos/') ? null : src
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src.startsWith('/api/photos/')) {
      setResolvedSrc(src);
      setFailed(false);
      return;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;

    void (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          if (!cancelled) setFailed(true);
          return;
        }
        const res = await fetch(src, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          if (!cancelled) setFailed(true);
          return;
        }
        const blob = await res.blob();
        createdObjectUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setResolvedSrc(createdObjectUrl);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-400 text-xs p-4 ${className}`}
      >
        <ImageOff className="w-5 h-5 mb-1" />
        <span>Image unavailable</span>
      </div>
    );
  }

  if (!resolvedSrc) {
    return <div className={`bg-slate-200 animate-pulse ${className}`} />;
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
