import { describe, expect, it } from 'vitest';
import { findNotes, isReviewed, publishedNotes } from './leaseSearch';
// Not reviewed by a lawyer: here only to test the search
import unreviewed from '../data/leaseNotes.json';

const ask = (q) => findNotes(q, unreviewed);
const numbers = (q) => ask(q).sources.map((s) => s.number);

describe('local lease study notes', () => {
  it.each([
    ['ইজারা কী?', ['105']],
    ['lease er notish koto din?', ['106']],
    ['ভাড়ার চুক্তি রেজিস্ট্রেশন করতে হবে?', ['107']],
    ['ধারা ১০৮', ['108']],
    ['agricultural lease notice', ['117', '106']],
    ['কৃষিজমির ইজারায় ধারা ১০৭', ['117', '107']],
    ['Penal Code section 105', []],
    ['ধারা ১২০', []],
    ['divorce', []],
    ['Transfer of Property Act, 1882 section 107', ['107']],
  ])('%s', (q, expected) => {
    const { answer, sources } = ask(q);
    expect(sources.map((s) => s.number)).toEqual(expected);
    for (const s of sources) {
      expect(answer).toContain(s.note);
      expect(s.urls[0]).toMatch(/^https:\/\/bdlaws\.minlaw\.gov\.bd\//);
    }
  });
});

// Every one of these got a section before (AI-02), although the question is about something else.
describe('questions that used to get a wrong section', () => {
  it.each([
    ['ফৌজদারি কার্যবিধির ধারা ১০৭', 'ambiguous'],
    ['CrPC 107', 'ambiguous'],
    ['শ্রম আইনের ধারা ১১৭', 'ambiguous'],
    ['ধারা ১০৬ সাক্ষ্য আইন', 'ambiguous'],
    ['section 107A', 'none'],
    ['ধারা ১০৭ক', 'none'],
    ['human rights', 'none'],
    ['company registration', 'none'],
    ['জন্ম নিবন্ধন কীভাবে করব', 'none'],
    ['চেক ডিজঅনার নোটিশ', 'none'],
    ['১০৭ টাকা ভাড়া', 'ambiguous'],
    ['গাড়ি ভাড়ার নোটিশ', 'none'],
    ['how much can the rent go up', 'none'],
    ['My landlord is evicting me without notice', 'case'],
  ])('%s: %s', (q, kind) => expect(ask(q)).toEqual({ kind, answer: '', sources: [] }));
});

describe('exact sections', () => {
  it.each([
    ['section 105 of the Transfer of Property Act', ['105']],
    ['সম্পত্তি হস্তান্তর আইন, ১৮৮২-এর ১০৬ নং ধারা', ['106']],
    ['ইজারার ধারা ১০৬ ও ১০৭', ['106', '107']],
    ['sections 105, 106 and 108', ['105', '106', '108']],
    ['ধারা ১০৮(ক) ইজারা', ['108']],
    ['১০৭ ধারা কী নিয়ে?', ['107']],
    ['§107', ['107']],
    ['Section 10', []],
    ['section 1070', []],
    ['ধারা ১১৮', []],
    ['ধারা ১০৬ ও ১১৮', []], // one of them is not stored: no half answer
    ['Transfer of Property Act section 107 and Penal Code', []],
    ['ধারা ১০৭ তালাক', []],
  ])('%s', (q, expected) => expect(numbers(q)).toEqual(expected));
  it('says when it had to assume the Act', () => {
    expect(ask('ধারা ১০৭').assumedAct).toBe(true);
    expect(ask('Transfer of Property Act section 107').assumedAct).toBe(false);
  });
  it('the two ways to write ড় and য় are one', () => {
    expect(numbers('ভাড়ার মেয়াদ')).toEqual(['106']);
    expect(numbers('ভাড়ার মেয়াদ')).toEqual(['106']);
  });
});

it.each(['আমার ফোন ০১৭১২-৩৪৫৬৭৮, ইজারা কী', 'lease of rahim@example.test', 'মামলা নং ১২/২০২৫ ইজারা'])('does not take details of a person: %s', (q) => expect(ask(q).kind).toBe('private'));

describe('what the website may show', () => {
  it('has no unreviewed note', () => {
    expect(Object.values(publishedNotes).every(isReviewed)).toBe(true);
    expect(Object.values(unreviewed).some(isReviewed)).toBe(false);
    for (const q of ['ইজারা কী?', 'ধারা ১০৭']) if (!Object.keys(publishedNotes).length) expect(findNotes(q).sources).toEqual([]);
  });
});
