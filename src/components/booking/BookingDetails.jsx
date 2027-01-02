import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import { useAreaName } from "../../hooks/useAreaName";
import { useNow } from "../../hooks/useNow";
import { getBooking } from "../../services/bookingService";
import { formatDate } from "../../utils/formatDate";
import { bookingNow } from "../../utils/bookingState";
import StatusMessage from "../common/StatusMessage";
import BookingBadges from "./BookingBadges";
import BookingTimeline from "./BookingTimeline";
import PayDeadline from "./PayDeadline";

// Everything one side may know about one booking, in a dialog.
// load: where it comes from (admins ask another function)
const BookingDetails = ({ id, onClose, load = getBooking }) => {
  const { t } = useTranslation();
  const areaName = useAreaName();
  const ref = useRef(null);
  const { data, dataUpdatedAt, isPending, isError, refetch } = useQuery({
    queryKey: ["bookings", "one", id],
    queryFn: () => load(id),
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });
  const now = useNow(dataUpdatedAt);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const row = data && bookingNow(data, dataUpdatedAt, now);
  const people = row && (row.other_name !== undefined
    ? [[row.side === "Client" ? "lawyerLabel" : "clientLabel", row.other_name]]
    : [["lawyerLabel", row.lawyer_name], ["clientLabel", row.client_name]]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="details-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="rounded-lg shadow-xl p-6 w-[calc(100%-2rem)] max-w-xl max-h-[90vh] overflow-y-auto backdrop:bg-black/50"
    >
      <h2 id="details-title" className="text-xl font-bold mb-4">{t("bookingDetails")}</h2>
      {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {(isError || (!isPending && !row)) && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {row && (
        <div className="space-y-4">
          <BookingBadges row={row} />
          <PayDeadline row={data} readAt={dataUpdatedAt} now={now} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {[
              ["bookingRef", row.ref],
              ...people,
              ["specialization", areaName(row.specialization)],
              ["date", row.booking_date],
              ["time", row.booking_time],
              ["duration", row.duration_minutes && `${row.duration_minutes} ${t("minutesUnit")}`],
              ["fee", row.fee_amount ? `${row.fee_amount} BDT` : t("amountNotRecorded")],
              ["reasonLabel", row.status_reason],
              ["refund", row.refund && `${t(`refund_${row.refund.status}`)}${row.refund.amount ? ` · ${row.refund.amount} ${row.refund.currency}` : ""}`],
              ["event_started", row.started_at && formatDate(row.started_at, true)],
              ["event_completed", row.completed_at && formatDate(row.completed_at, true)],
            ].filter(([, value]) => value).map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-gray-600">{t(key)}</dt>
                <dd className="font-medium break-words min-w-0">{value}</dd>
              </div>
            ))}
          </dl>
          {row.refund && <p className="text-sm text-gray-600">{t(`cause_${row.refund.cause}`)}. {t("refundNoPromise")}</p>}
          {row.refund?.decision_reason && <p className="text-sm break-words"><b>{t("decision")}:</b> {row.refund.decision_reason}</p>}
          <BookingTimeline events={row.events} />
        </div>
      )}
      <div className="flex justify-end mt-6">
        <button type="button" onClick={onClose} className="px-4 py-2 border rounded-md hover:bg-gray-100">{t("close")}</button>
      </div>
    </dialog>
  );
};

export default BookingDetails;
