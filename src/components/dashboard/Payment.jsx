import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import { getBookings, getEarnings } from "../../services/bookingService";
import BookingBadges from "../booking/BookingBadges";
import Pagination from "../common/Pagination";
import StatusMessage from "../common/StatusMessage";

const LIVE = { staleTime: 0, retry: false, networkMode: "always" };
const bdt = (n) => `${Number(n)} BDT`;

// Every total comes from payments the server verified. What is not known (a commission, a
// gateway fee, a payout) is not shown as 0.
const Payments = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [number, setNumber] = useState(1);
  const [size, setSize] = useState(10);

  const sums = useQuery({ queryKey: ["bookings", user.id, "earnings"], queryFn: getEarnings, ...LIVE });
  const list = useQuery({
    queryKey: ["bookings", user.id, "payments", number, size],
    queryFn: () => getBookings({ view: "payments", number, size }),
    placeholderData: keepPreviousData,
    ...LIVE,
  });

  if (sums.isPending || list.isPending) return <div className="p-6">{t("loadingText")}</div>;
  if (sums.isError || list.isError)
    return (
      <div className="p-6">
        <StatusMessage onRetry={() => { sums.refetch(); list.refetch(); }}>{t("loadFailed")}</StatusMessage>
      </div>
    );

  const e = sums.data;
  const { rows, total } = list.data;

  return (
    <div className="bg-white p-4 sm:p-6 rounded-lg shadow border">
      <h2 className="text-2xl font-bold mb-4">{t("paymentHistory")}</h2>

      <div className="bg-green-100 p-4 rounded mb-4">
        <p className="text-green-800 font-semibold">{t("earn_completed")}</p>
        <p className="text-2xl font-bold text-green-800">{bdt(e.completed_total)}</p>
        <p className="text-sm text-green-900 mt-1">{t("earn_completed_note")}</p>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
        {[
          ["earn_not_completed", bdt(e.not_completed_total)],
          ...(e.not_accepted_total > 0 ? [["earn_not_accepted", bdt(e.not_accepted_total)]] : []),
          ["earn_verified", bdt(e.verified_total)],
          ...(e.ended_total > 0 ? [["earn_ended", bdt(e.ended_total), "earn_after_partial_note"]] : []),
          ["earn_refund_pending", bdt(e.refund_pending_total)],
          ...(e.beside_refund_total > 0 ? [["earn_beside_refund", bdt(e.beside_refund_total), "earn_after_partial_note"]] : []),
          ["earn_refunded", bdt(e.refunded_total)],
          ...(e.after_partial_refund_total > 0 ? [["earn_after_partial", bdt(e.after_partial_refund_total), "earn_after_partial_note"]] : []),
          ["earn_commission", e.commission === null || e.commission === undefined ? t("notDecided") : bdt(e.commission), "earn_commission_note"],
          ["earn_payable", e.payable === null || e.payable === undefined ? t("notDecided") : bdt(e.payable), "earn_payable_note"],
          ["earn_settled", e.settled_total === null ? t("amountNotRecorded") : bdt(e.settled_total), "earn_settled_note"],
        ].map(([key, value, note]) => (
          <div key={key} className="border rounded p-3">
            <dt className="text-sm text-gray-600">{t(key)}</dt>
            <dd className="text-lg font-semibold">{value}</dd>
            {note && <dd className="text-xs text-gray-600">{t(note)}</dd>}
          </div>
        ))}
      </dl>
      {e.unverified_count > 0 && <p className="text-sm text-gray-700 mb-2">{t("unverifiedNote")} {e.unverified_count}</p>}
      {e.amount_missing_count > 0 && <p className="text-sm text-gray-700 mb-2">{t("missingAmountNote")} {e.amount_missing_count}</p>}

      {total === 0 ? (
        <p className="text-gray-600">{t("noPaymentsYet")}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border text-sm">
              <thead className="bg-gray-100">
                <tr>{["clientLabel", "date", "fee", "status"].map((key) => <th key={key} className="border p-2 text-left">{t(key)}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.booking_id}>
                    <td className="border p-2">{p.other_name || t("roleClient")}<br /><span className="text-gray-600">{p.ref}</span></td>
                    <td className="border p-2">{p.booking_date}<br />{p.booking_time}</td>
                    <td className="border p-2 font-semibold">{p.fee_amount ? bdt(p.fee_amount) : t("amountNotRecorded")}</td>
                    <td className="border p-2"><BookingBadges row={p} />{p.refund && <span className="block mt-1 text-gray-700">{t("refund")}: {t(`refund_${p.refund.status}`)}{p.refund.amount ? ` · ${bdt(p.refund.amount)}` : ""}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > 10 && (
            <Pagination currentPage={number} totalPages={Math.ceil(total / size)} totalItems={total} pageSize={size}
              onPageChange={setNumber} onPageSizeChange={(n) => { setSize(n); setNumber(1); }} />
          )}
        </>
      )}
    </div>
  );
};

export default Payments;
