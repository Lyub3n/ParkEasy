import { formatDate, maxDate, parseDate, todayInOffice } from './office-date';

describe('office-date', () => {
  it('uses the Sofia date when UTC is still the previous day (winter, UTC+2)', () => {
    expect(formatDate(todayInOffice(new Date('2027-01-05T22:30:00Z')))).toBe('2027-01-06');
  });

  it('uses the Sofia date in summer (UTC+3)', () => {
    expect(formatDate(todayInOffice(new Date('2027-07-05T21:30:00Z')))).toBe('2027-07-06');
    expect(formatDate(todayInOffice(new Date('2027-07-05T20:59:00Z')))).toBe('2027-07-05');
  });

  it('handles the DST changeover day (2027-03-28)', () => {
    expect(formatDate(todayInOffice(new Date('2027-03-27T22:00:00Z')))).toBe('2027-03-28');
    expect(formatDate(todayInOffice(new Date('2027-03-28T20:59:00Z')))).toBe('2027-03-28');
    expect(formatDate(todayInOffice(new Date('2027-03-28T21:00:00Z')))).toBe('2027-03-29');
  });

  it('formats from local parts as yyyy-MM-dd', () => {
    expect(formatDate(new Date(2027, 0, 5))).toBe('2027-01-05');
    expect(formatDate(new Date(2027, 11, 31))).toBe('2027-12-31');
  });

  it('maxDate is today + 14 days, across month boundary', () => {
    expect(formatDate(maxDate(new Date(2027, 0, 20)))).toBe('2027-02-03');
  });

  it('parseDate accepts valid and rejects malformed or impossible dates', () => {
    expect(formatDate(parseDate('2027-02-28')!)).toBe('2027-02-28');
    expect(parseDate('2027-02-30')).toBeNull();
    expect(parseDate('05.01.2027')).toBeNull();
    expect(parseDate(null)).toBeNull();
  });
});
