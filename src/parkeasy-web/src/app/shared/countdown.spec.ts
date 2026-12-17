import { formatCountdown, remainingSeconds } from './countdown';

describe('countdown', () => {
  const now = Date.UTC(2026, 11, 17, 10, 0, 0);

  it('returns whole seconds until expiry', () => {
    expect(remainingSeconds('2026-12-17T10:00:30Z', now)).toBe(30);
    expect(remainingSeconds('2026-12-17T10:00:00.400Z', now)).toBe(1);
  });

  it('is 0 at expiry and clamped after it', () => {
    expect(remainingSeconds('2026-12-17T10:00:00Z', now)).toBe(0);
    expect(remainingSeconds('2026-12-17T09:00:00Z', now)).toBe(0);
  });

  it('reads a timestamp without a zone suffix as UTC', () => {
    expect(remainingSeconds('2026-12-17T10:01:00', now)).toBe(60);
  });

  it('formats as чч:мм:сс', () => {
    expect(formatCountdown(0)).toBe('00:00:00');
    expect(formatCountdown(65)).toBe('00:01:05');
    expect(formatCountdown(3661)).toBe('01:01:01');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });
});
