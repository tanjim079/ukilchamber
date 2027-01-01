// The order of messages, and what stays of somebody after a logout
import { expect, it } from 'vitest';
import { dayOf, isAfter, merge, timeOf } from '../src/chat/messages';
import { clearDrafts, currentLogin, getDraft, keepDraft } from '../src/chat/drafts';

const m = (id, created_at = null) => ({ id, created_at });
const ids = (rows) => rows.map((x) => x.id).join('');

it('merges pages and live messages in any order, each once', () => {
  const all = [m('a'), m('b'), m('c', '2027-01-01T10:00:00'), m('d', '2027-01-01T10:00:00'), m('e', '2027-01-01T10:00:00.12'), m('f', '2027-01-01T10:00:00.123')];
  expect(ids(merge([], all))).toBe('abcdef');
  for (let n = 0; n < 200; n++) {
    let rows = [];
    for (const x of [...all, ...all].sort(() => Math.random() - 0.5)) rows = merge(rows, [x]);
    expect(ids(rows)).toBe('abcdef');
  }
  expect(ids(merge([m('x', '2027-01-02T00:00:00')], all))).toBe('abcdefx');
});
it('keeps the same list when nothing is new, so nothing is drawn again', () => {
  const rows = [m('a'), m('b')];
  expect(merge(rows, [m('a')])).toBe(rows);
  expect(merge(rows, [])).toBe(rows);
});
it('a message without a time comes before all others', () => {
  expect(isAfter(m('a', '2020-01-01T00:00:00'), m('z'))).toBe(true);
  expect(isAfter(m('b'), m('a'))).toBe(true);
});
it('shows days and times of Bangladesh, whatever the device says', () => {
  const late = m('a', '2026-12-31T18:30:00'); // stored in UTC, without a zone
  expect(dayOf(late, 'en')).toBe('1 January 2027');
  expect(timeOf(late, 'en')).toMatch(/^12:30\sAM$/);
  expect(dayOf(late, 'bn')).toMatch(/২০২৭/);
  expect(dayOf(m('a'), 'bn')).toBeNull();
});
it('keeps a draft for one person and one chat, and forgets it at a logout', () => {
  const login = currentLogin();
  keepDraft('me', 'chat', { text: 'half a sentence' }, login);
  expect(getDraft('me', 'chat').text).toBe('half a sentence');
  expect(getDraft('you', 'chat')).toEqual({});
  expect(getDraft('me', 'other')).toEqual({});
  clearDrafts();
  expect(getDraft('me', 'chat')).toEqual({});
  keepDraft('me', 'chat', { text: 'a page that closes after the logout' }, login);
  expect(getDraft('me', 'chat')).toEqual({});
});
