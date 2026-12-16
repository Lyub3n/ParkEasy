import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('accepts internal paths', () => {
    expect(safeReturnUrl('/availability?x=1')).toBe('/availability?x=1');
    expect(safeReturnUrl('/')).toBe('/');
  });

  for (const bad of ['//evil.com', 'https://x', 'javascript:alert(1)', '/\\evil.com', '\\\\evil.com', '/\t/evil.com', 'availability', '', null, undefined]) {
    it(`rejects ${JSON.stringify(bad)}`, () => {
      expect(safeReturnUrl(bad)).toBeNull();
    });
  }
});
