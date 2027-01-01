import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { useListParams } from "../hooks/useListParams";
import { useTranslation } from "../hooks/useTranslation";
import { getPayments } from "../services/bookingService";
import { formatDate } from "../utils/formatDate";
import { bdt } from "../utils/money";
import Pagination from "../components/common/Pagination";
import StatusMessage from "../components/common/StatusMessage";
import TransactionBadge from "../components/common/TransactionBadge";

// Every payment the client started, and what became of it.
const MyPayments = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pager } = useListParams();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["bookings", user.id, "my-payments", pager.number, pager.size],
    queryFn: () => getPayments(pager),
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });

  return (
    <div className="max-w-4xl mx-auto py-6 sm:p-6">
      <Link to="/profile" className="text-blue-700 underline">← {t("profile")}</Link>
      <h1 className="text-2xl font-bold my-4">{t("myPayments")}</h1>
      {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {isError && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {data?.rows.length === 0 && (pager.number > 1
        ? <button type="button" onClick={() => pager.onPage(1)} className="text-blue-600 underline">{t("firstPage")}</button>
        : <p className="text-gray-600">{t("noPaymentsYet")}</p>)}
      <ul className="space-y-4">
        {data?.rows.map((p) => (
          <li key={p.id} className="border rounded-lg p-4 bg-white shadow-sm space-y-2">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-semibold text-lg">{bdt(p.amount, t("amountNotRecorded"))}</p>
              <TransactionBadge state={p.state} />
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {[
                ["lawyerLabel", p.lawyer_name],
                ["bookingRef", p.ref],
                ["appointment", `${p.booking_date}, ${p.booking_time}`],
                ["transaction", p.tran_id],
                ["paymentMethod", p.method],
                ["startedOn", formatDate(p.started_at, true)],
                ["verifiedOn", p.verified_at && formatDate(p.verified_at, true)],
              ].filter(([, value]) => value).map(([key, value]) => (
                <div key={key} className="contents"><dt className="text-gray-600">{t(key)}</dt><dd className="break-all min-w-0">{value}</dd></div>
              ))}
            </dl>
            {["open", "abandoned"].includes(p.state) && <p className="text-sm text-gray-700">{t("txnOpenHelp")}</p>}
            {["risk_review", "quarantined"].includes(p.state) && <p className="text-sm text-gray-700">{t("payReturnCheck")}</p>}
            {p.refunds.map((r) => (
              <p key={r.id} className="text-sm bg-blue-50 rounded px-3 py-2 break-words">
                <b>{t("refund")}:</b> {t(`refund_${r.status}`)}{r.amount ? ` · ${bdt(r.amount)}` : ""} · {formatDate(r.updated_at || r.requested_at, true)}
                {r.decision_reason && <><br />{t("decision")}: {r.decision_reason}</>}
              </p>
            ))}
            {p.receipt && <Link to={`/my-payments/${p.booking_id}`} className="inline-block text-sm text-blue-700 underline">{t("viewReceipt")}</Link>}
          </li>
        ))}
      </ul>
      {data?.total > 10 && (
        <Pagination currentPage={pager.number} totalPages={Math.ceil(data.total / pager.size)} totalItems={data.total}
          pageSize={pager.size} onPageChange={pager.onPage} onPageSizeChange={pager.onSize} />
      )}
    </div>
  );
};

export default MyPayments;
