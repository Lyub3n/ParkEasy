import { reservationStatusLabel, waitlistStatusLabel } from './status-labels';

describe('status labels', () => {
  it('labels every reservation status in Bulgarian with an icon', () => {
    for (const s of ['Pending', 'Confirmed', 'Cancelled', 'Expired', 'Declined']) {
      const l = reservationStatusLabel(s);
      expect(l.text).toMatch(/[а-яА-Я]/);
      expect(l.icon).not.toBe('');
    }
  });

  it('labels every waitlist status in Bulgarian with an icon', () => {
    for (const s of ['Waiting', 'Offered', 'Fulfilled', 'Cancelled', 'Expired', 'Superseded']) {
      const l = waitlistStatusLabel(s);
      expect(l.text).toMatch(/[а-яА-Я]/);
      expect(l.icon).not.toBe('');
    }
  });

  it('returns raw text and a neutral icon for unknown values without throwing', () => {
    expect(reservationStatusLabel('Weird')).toEqual({ text: 'Weird', icon: 'help' });
    expect(waitlistStatusLabel('toString')).toEqual({ text: 'toString', icon: 'help' });
  });
});
