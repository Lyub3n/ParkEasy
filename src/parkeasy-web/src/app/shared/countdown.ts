/** Epoch ms of a UTC timestamp; a missing zone suffix is read as UTC (offerExpiresAt is UTC). */
export function utcMs(iso: string): number {
  return new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : iso + 'Z').getTime();
}

/** Whole seconds left until `expiresAtUtc`, never negative; 0 at or past expiry. */
export function remainingSeconds(expiresAtUtc: string, nowMs: number): number {
  const ms = utcMs(expiresAtUtc) - nowMs;
  return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 1000)) : 0;
}

/** чч:мм:сс */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
