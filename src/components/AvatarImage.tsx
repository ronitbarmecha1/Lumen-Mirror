import { useState } from 'react';

interface AvatarImageProps {
  src?: string;
  name: string;
  sizeClass?: string;
  isUnknown?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AvatarImage({
  src,
  name,
  sizeClass = 'w-11 h-11',
  isUnknown = false,
}: AvatarImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        aria-label={name}
        className={`${sizeClass} shrink-0 rounded-md border flex items-center justify-center font-display text-xs font-semibold select-none ${
          isUnknown
            ? 'bg-amber-950/50 border-amber-500/40 text-amber-300'
            : 'bg-slate-800/90 border-slate-700 text-cyan-300'
        }`}
      >
        {isUnknown ? '?' : getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-md object-cover border ${
        isUnknown ? 'border-amber-500/40' : 'border-slate-700/90'
      }`}
    />
  );
}
