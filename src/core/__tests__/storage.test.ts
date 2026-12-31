import { describe, expect, it, vi } from 'vitest';
import { createId, getInitials, readStorage, writeStorage } from '../storage.ts';

describe('storage helpers', () => {
  it('returns fallback when key is missing', () => {
    expect(readStorage('missing_key', ['a'])).toEqual(['a']);
  });

  it('persists and reads valid JSON data', () => {
    expect(writeStorage('k1', { count: 4 })).toBe(true);
    expect(readStorage('k1', { count: 0 })).toEqual({ count: 4 });
  });

  it('recovers from corrupted JSON', () => {
    window.localStorage.setItem('bad_json', '{broken');
    expect(readStorage('bad_json', { ok: false })).toEqual({ ok: false });
  });

  it('rejects data failing validator', () => {
    window.localStorage.setItem('wrong_shape', JSON.stringify({ nope: true }));
    const isNumArray = (v: unknown): v is number[] =>
      Array.isArray(v) && v.every((item) => typeof item === 'number');
    expect(readStorage('wrong_shape', [1, 2], isNumArray)).toEqual([1, 2]);
  });

  it('handles localStorage quota error gracefully', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(writeStorage('quota_key', { a: 1 })).toBe(false);
    spy.mockRestore();
  });

  it('builds unique IDs and Russian initials', () => {
    const a = createId('pl');
    const b = createId('pl');
    expect(a).not.toBe(b);
    expect(a.startsWith('pl_')).toBe(true);
    expect(getInitials('Анна')).toBe('А');
    expect(getInitials('Дядя Коля')).toBe('ДК');
    expect(getInitials('   ')).toBe('?');
  });
});
