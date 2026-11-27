import { useEffect, useState } from 'react';

export function useCountdown(expiresAtUnixSec: number): {
  remainingSecs: number;
  formatted: string;
  isExpired: boolean;
} {
  const [nowSec, setNowSec] = useState<number>(() =>
    Math.floor(Date.now() / 1000)
  );

  useEffect(() => {
    if (!expiresAtUnixSec || expiresAtUnixSec <= 0) return;
    const timer = setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAtUnixSec]);

  if (!expiresAtUnixSec || expiresAtUnixSec <= 0) {
    return { remainingSecs: 0, formatted: 'Not Active', isExpired: false };
  }

  const diff = Math.max(0, expiresAtUnixSec - nowSec);
  const isExpired = diff === 0;

  const hours = Math.floor(diff / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;

  const formatted =
    hours > 24
      ? `${Math.floor(hours / 24)}d ${hours % 24}h ${mins}m`
      : `${String(hours).padStart(2, '0')}:${String(mins).padStart(
          2,
          '0'
        )}:${String(secs).padStart(2, '0')}`;

  return { remainingSecs: diff, formatted, isExpired };
}
