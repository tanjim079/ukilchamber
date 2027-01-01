import process from 'node:process';
import { afterAll, describe, expect, it } from 'vitest';
import { dayName, dhakaNow, holdsSlot, isPastSlot, isRealDate, slotMinutes } from '../src/utils/bookingTime';

const deviceZone = process.env.TZ;
afterAll(() => {
  if (deviceZone === undefined) delete process.env.TZ;
  else process.env.TZ = deviceZone;
});

describe.each(['UTC', 'Asia/Dhaka', 'America/New_York', 'Pacific/Kiritimati'])('on a device set to %s', (zone) => {
  const at = (iso, check) => {
    process.env.TZ = zone;
    return check(new Date(iso));
  };

  it('changes date at midnight in Dhaka', () => {
    expect(at('2027-01-10T17:59:00Z', dhakaNow)).toEqual({ date: '2027-01-10', minutes: 23 * 60 + 59 });
    expect(at('2027-01-10T18:00:00Z', dhakaNow)).toEqual({ date: '2027-01-11', minutes: 0 });
    expect(at('2027-01-10T21:00:00Z', dhakaNow)).toEqual({ date: '2027-01-11', minutes: 180 });
    expect(at('2026-12-31T18:30:00Z', dhakaNow)).toEqual({ date: '2027-01-01', minutes: 30 });
  });

  it('names the weekday of the date itself', () => {
    process.env.TZ = zone;
    expect(dayName('2027-02-01')).toBe('Monday');
    expect(dayName('2028-02-29')).toBe('Tuesday');
  });

  it('blocks past dates and started slots at 03:00 in Dhaka', () => {
    const past = (date, slot) => at('2027-01-10T21:00:00Z', (now) => isPastSlot(date, slot, now));
    expect(past('2027-01-10', '4:00 PM')).toBe(true);
    expect(past('2027-01-11', '2:59 AM')).toBe(true);
    expect(past('2027-01-11', '3:00 AM')).toBe(true);
    expect(past('2027-01-11', '9:00 AM')).toBe(false);
    expect(past('2027-01-12', '1:00 AM')).toBe(false);
  });
});

it('reads slot labels', () => {
  expect(['12:00 AM', '9:00 AM', '12:00 PM', '3:30 pm'].map(slotMinutes)).toEqual([0, 540, 720, 930]);
  for (const bad of ['', undefined, '25', 'noon']) expect(slotMinutes(bad)).toBeNull();
  expect(isPastSlot(dhakaNow().date, 'noon')).toBe(true); // unreadable: do not offer it today
});

it('reads only times that exist on a 12-hour clock', () => {
  const times = { '12:00 AM': 0, '1:00 AM': 60, '09:00 AM': 540, '12:00 PM': 720, '3:30 PM': 930, '11:59 PM': 1439, ' 9:00am ': 540 };
  for (const [text, minutes] of Object.entries(times)) expect(slotMinutes(text), text).toBe(minutes);
  for (const text of ['00:00 PM', '13:00 PM', '12:60 AM', '9:99 AM', '9:00', 'noon', '', null, undefined, 540])
    expect(slotMinutes(text), String(text)).toBeNull();
  // A time nobody can read is never offered as free.
  expect(isPastSlot('2027-01-11', '13:00 PM', new Date('2027-01-10T21:00:00Z'))).toBe(true);
});

it('recognises real dates only', () => {
  expect(isRealDate('2028-02-29')).toBe(true);
  for (const bad of ['', '2027-02-29', '2027-13-01', '27-1-1', 'x']) expect(isRealDate(bad)).toBe(false);
});

it('keeps the three-hour rule for unpaid requests', () => {
  const now = new Date('2027-01-10T12:00:00Z');
  const unpaid = (created_at) => holdsSlot({ status: 'pending', payment_status: 'unpaid', created_at }, now);
  expect(unpaid('2027-01-10T09:00:00Z')).toBe(true);
  expect(unpaid('2027-01-10T08:59:59+00:00')).toBe(false);
  expect(unpaid('2027-01-10T08:59:59')).toBe(false); // no zone means UTC
  expect(holdsSlot({ status: 'accepted', payment_status: 'unpaid', created_at: '2020-01-01T00:00:00Z' }, now)).toBe(true);
  expect(holdsSlot({ status: 'pending', payment_status: 'paid', created_at: '2020-01-01T00:00:00Z' }, now)).toBe(true);
});
