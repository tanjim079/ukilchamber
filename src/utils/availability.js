import { dayName, slotMinutes } from "./bookingTime";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const USUAL_TIMES = ["9:00 AM", "10:00 AM", "11:00 AM", "12:00 PM", "1:00 PM", "2:00 PM", "3:00 PM", "4:00 PM"];

// "14:30" from a time field -> "2:30 PM", the way times are stored
export function toSlot(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(value || "");
  if (!match) return null;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`;
}

// Translation key of what is wrong, or null. The database checks the same things.
export function hoursProblem(availability, minutes) {
  if (minutes !== "" && minutes !== null && !(Number.isInteger(Number(minutes)) && minutes >= 5 && minutes <= 720)) return "lengthInvalid";
  for (const day of Object.keys(availability)) {
    const starts = availability[day].map(slotMinutes).sort((a, b) => a - b);
    if (starts.includes(null)) return "slotsUnreadable";
    if (starts.some((m, i) => i > 0 && m - starts[i - 1] < Math.max(1, Number(minutes) || 0))) return "slotsOverlap";
  }
  return null;
}

// Bookings still to come whose time is not offered any more. They stay; the lawyer should know.
export const outsideHours = (bookings, availability) =>
  bookings.filter((b) => !(availability[dayName(b.booking_date)] || []).some((s) => slotMinutes(s) === slotMinutes(b.booking_time)));
