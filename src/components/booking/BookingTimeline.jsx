import { useTranslation } from "../../hooks/useTranslation";
import { formatDate } from "../../utils/formatDate";

// Reasons the database writes itself are codes; those of people are shown as written.
const CODES = { slot_taken: "rescheduleTaken", slot_closed: "slotClosed", slot_not_offered: "slotClosed", slot_past: "bookingPast", booking_closed: "bookingClosedNow" };

const BookingTimeline = ({ events }) => {
  const { t } = useTranslation();
  const why = (e) => (e.event === "refund_requested" ? t(`cause_${e.reason}`) : CODES[e.reason] ? t(CODES[e.reason]) : e.reason);

  return (
    <section>
      <h3 className="font-bold mb-2">{t("bookingHistory")}</h3>
      {events.length === 0 && <p className="text-gray-500 text-sm">{t("noHistory")}</p>}
      <ol className="border-l-2 border-gray-200 pl-4 space-y-3 text-sm">
        {events.map((e) => (
          <li key={e.id}>
            <p className="font-semibold">{t(`event_${e.event}`)}</p>
            <p className="text-gray-600">{formatDate(e.created_at, true)} · {t(`by_${e.by}`)}</p>
            {e.details?.new_date && (
              <p>{e.details.old_date && `${e.details.old_date}, ${e.details.old_time} → `}{e.details.new_date}, {e.details.new_time}</p>
            )}
            {e.reason && <p className="break-words"><b>{t("reasonLabel")}:</b> {why(e)}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
};

export default BookingTimeline;
