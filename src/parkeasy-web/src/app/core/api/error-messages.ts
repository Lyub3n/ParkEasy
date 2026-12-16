import { HttpErrorResponse } from '@angular/common/http';

export interface TranslatedError {
  message: string;
  code?: string;
}

const GENERIC = 'Нещо се обърка. Опитайте отново.';
const SERVER = 'Възникна проблем със сървъра. Опитайте отново след малко.';

/** One Bulgarian text per backend ApiErrors code (D-16). */
const CODE_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Грешен имейл или парола.',
  email_taken: 'Този имейл вече е регистриран.',
  invalid_refresh_token: 'Сесията ви изтече. Влезте отново.',
  refresh_conflict: 'Сесията се обновява. Опитайте отново.',
  validation_error: 'Проверете въведените данни и опитайте пак.',
  date_out_of_range: 'Избраната дата е извън позволения период.',
  spot_inactive: 'Мястото или зоната не са активни.',
  no_matching_spots: 'Няма места, отговарящи на избраните критерии.',
  spot_taken: 'Мястото вече е резервирано.',
  user_already_reserved: 'Вече имате резервация за тази дата.',
  spots_available: 'Има налични места за тази дата.',
  already_waiting: 'Вече сте в списъка на чакащите.',
  not_found: 'Не беше намерено.',
  offer_not_pending: 'Резервацията вече не е активна.',
  offer_expired: 'Офертата е изтекла.',
  duplicate_name: 'Името вече се използва.',
  has_future_reservations: 'Има активни бъдещи резервации.',
};

export function translateError(err: unknown): TranslatedError {
  if (!(err instanceof HttpErrorResponse)) {
    return { message: GENERIC };
  }

  if (err.status === 429) {
    const seconds = parseInt(err.headers?.get('Retry-After') ?? '', 10);
    return {
      message: Number.isFinite(seconds)
        ? `Твърде много опити. Опитайте отново след ${seconds} сек.`
        : 'Твърде много опити. Опитайте отново след малко.',
    };
  }

  if (err.status === 0 || err.status >= 500) {
    return { message: SERVER };
  }

  const code: unknown = err.error?.code;
  if (typeof code === 'string') {
    const message = CODE_MESSAGES[code];
    return message ? { message, code } : { message: GENERIC, code };
  }
  return { message: GENERIC };
}
