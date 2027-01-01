import { useTranslation } from "../../hooks/useTranslation";
import { MONEY_COLOR, STATE_COLOR } from "../../utils/bookingState";

const badge = "inline-block px-3 py-1 rounded-full text-xs font-semibold";

// Two facts, two badges: a payment never accepts a booking.
const BookingBadges = ({ row }) => {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-start gap-2">
      <span className={`${badge} ${STATE_COLOR[row.booking_state] || "bg-gray-200 text-gray-700"}`}>{t(`state_${row.booking_state}`)}</span>
      <span className={`${badge} ${MONEY_COLOR[row.payment_state] || "bg-gray-200 text-gray-700"}`}>{t(`money_${row.payment_state}`)}</span>
    </span>
  );
};

export default BookingBadges;
