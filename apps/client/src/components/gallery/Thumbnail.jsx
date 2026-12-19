import { ImageOff } from 'lucide-react';
import { useState } from 'react';

// Key by src at the call site so replacing an image starts a fresh load.
export function Thumbnail({ src, alt, className, crossOrigin, loading = 'lazy' }) {
  const [status, setStatus] = useState('loading');

  if (!src || status === 'error') {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-label={alt ? `${alt} — preview unavailable` : undefined}
        className="flex h-full w-full flex-col items-center justify-center gap-1 bg-matte px-2 text-center text-xs font-bold text-paper"
      >
        <ImageOff className="h-5 w-5" aria-hidden="true" />
        <span>Preview unavailable</span>
      </span>
    );
  }

  return (
    <span className="relative block h-full w-full overflow-hidden rounded-[inherit]">
      <img
        src={src}
        alt={alt}
        crossOrigin={crossOrigin}
        loading={loading}
        onLoad={() => setStatus('ready')}
        onError={() => setStatus('error')}
        className={className}
      />
      {status === 'loading' && (
        <span aria-hidden="true" className="bs-skeleton pointer-events-none absolute inset-0" />
      )}
    </span>
  );
}
