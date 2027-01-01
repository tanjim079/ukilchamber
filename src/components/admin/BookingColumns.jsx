import BookingBadges from "../booking/BookingBadges";

// The columns every list about bookings shares. pick(row): the booking of a row
export const bookingColumns = (t, onOpen, pick = (row) => row) => [
  ["bookingRef", (row) => pick(row) ? (
    <button type="button" onClick={() => onOpen(pick(row).booking_id)} className="font-semibold text-blue-700 underline whitespace-nowrap">{pick(row).ref}</button>
  ) : "–"],
  ["lawyerLabel", (row) => pick(row)?.lawyer_name || "–"],
  ["clientLabel", (row) => pick(row)?.client_name || "–"],
  ["date", (row) => pick(row) ? <span className="whitespace-nowrap">{pick(row).booking_date}<br />{pick(row).booking_time}</span> : "–"],
  ["status", (row) => pick(row) ? <BookingBadges row={pick(row)} /> : t("cause_booking_missing")],
];
