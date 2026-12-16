import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { translateError } from './error-messages';

const withCode = (code: string, status = 400) =>
  new HttpErrorResponse({ status, error: { code } });

describe('translateError', () => {
  const codes = [
    'invalid_credentials', 'email_taken', 'invalid_refresh_token', 'refresh_conflict', 'validation_error',
    'date_out_of_range', 'spot_inactive', 'no_matching_spots', 'spot_taken', 'user_already_reserved',
    'spots_available', 'already_waiting', 'not_found', 'offer_not_pending', 'offer_expired',
    'duplicate_name', 'has_future_reservations',
  ];

  for (const code of codes) {
    it(`maps ${code} to Bulgarian text`, () => {
      const r = translateError(withCode(code, 409));
      expect(r.code).toBe(code);
      expect(r.message).toMatch(/[А-Яа-я]/);
      expect(r.message).not.toBe('Нещо се обърка. Опитайте отново.');
    });
  }

  it('specific copy for credentials and email_taken', () => {
    expect(translateError(withCode('invalid_credentials', 401)).message).toBe('Грешен имейл или парола.');
    expect(translateError(withCode('email_taken', 409)).message).toBe('Този имейл вече е регистриран.');
  });

  it('unknown code falls back', () => {
    expect(translateError(withCode('mystery')).message).toBe('Нещо се обърка. Опитайте отново.');
  });

  it('429 shows Retry-After seconds', () => {
    const err = new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '12' }) });
    expect(translateError(err).message).toBe('Твърде много опити. Опитайте отново след 12 сек.');
  });

  it('status 0 and 5xx show server problem text', () => {
    const text = 'Възникна проблем със сървъра. Опитайте отново след малко.';
    expect(translateError(new HttpErrorResponse({ status: 0 })).message).toBe(text);
    expect(translateError(new HttpErrorResponse({ status: 503 })).message).toBe(text);
  });

  it('non-http error falls back', () => {
    expect(translateError(new Error('x')).message).toBe('Нещо се обърка. Опитайте отново.');
  });
});
