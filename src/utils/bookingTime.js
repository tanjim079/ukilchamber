// Consultations happen in Bangladesh, so every date and time here is Dhaka
// time, whatever time zone the visitor's device uses.
const dhakaClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// { date: "2027-01-31", minutes: minutes since midnight }
export function dhakaNow(now = new Date()) {
  const part = Object.fromEntries(dhakaClock.formatToParts(now).map((p) => [p.type, p.value]));
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    minutes: Number(part.hour) * 60 + Number(part.minute),
  };
}

// "2027-02-30" and unfinished input are not dates.
export function isRealDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

// A calendar date has one weekday everywhere, so read it as UTC on both sides.
export function dayName(date) {
  return DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

// "9:00 AM" -> 540, or null when it is not a time on a 12-hour clock ("13:00 PM", "9:99 AM")
export function slotMinutes(slot) {
  const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(typeof slot === "string" ? slot.trim() : "");
  if (!match) return null;
  const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0);
  return hour * 60 + Number(match[2]);
}

// True once the slot has started.
export function isPastSlot(date, slot, now) {
  const today = dhakaNow(now);
  if (date !== today.date) return date < today.date;
  const start = slotMinutes(slot);
  return start === null || start <= today.minutes;
}

// Unpaid requests hold a slot for three hours. Mirrors the existing rule.
export function holdsSlot(booking, now = new Date()) {
  if (booking.status !== "pending" || booking.payment_status !== "unpaid") return true;
  const created = booking.created_at;
  const hasZone = created.endsWith("Z") || created.includes("+");
  return now - new Date(hasZone ? created : `${created}Z`) <= 3 * 60 * 60 * 1000;
}
