import { describe, expect, it } from 'vitest';
import { findNotes } from './leaseSearch';
describe('local lease study notes', () => {
  it.each([
    ['ইজারা কী?', ['105']],
    ['lease er notish koto din?', ['106']],
    ['ভাড়ার চুক্তি রেজিস্ট্রেশন করতে হবে?', ['107']],
    ['ধারা ১০৮', ['108']],
    ['agricultural lease notice', ['117', '106']],
    ['কৃষিজমির ইজারায় ধারা ১০৭', ['117', '107']],
    ['Penal Code section 105', []],
    ['ধারা ১২০', []],
    ['divorce', []],
    ['Transfer of Property Act, 1882 section 107', ['107']],
  ])('%s', (q, expected) => {
    const { answer, sources } = findNotes(q);
    expect(sources.map((s) => s.number)).toEqual(expected);
    for (const s of sources) {
      expect(answer).toContain(s.note);
      expect(s.urls[0]).toMatch(/^https:\/\/bdlaws\.minlaw\.gov\.bd\//);
    }
  });
});
