import { mask, open, seal } from './secret-box.js';

describe('secret box', () => {
  it('round-trips and never stores the plain key', () => {
    const sealed = seal('AIza-secret-key-1234');
    expect(sealed).not.toContain('secret');
    expect(open(sealed)).toBe('AIza-secret-key-1234');
    expect(seal('x')).not.toBe(seal('x'));
  });

  it('rejects tampered data and masks keys', () => {
    const sealed = seal('abc');
    expect(open(sealed.slice(0, -2) + 'AA')).toBeNull();
    expect(mask('sk-ant-0123456789abcd')).toBe('sk-…abcd');
  });
});
