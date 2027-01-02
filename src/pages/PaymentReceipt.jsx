import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "../hooks/useTranslation";
import { useAreaName } from "../hooks/useAreaName";
import { getReceipt } from "../services/bookingService";
import { formatDate } from "../utils/formatDate";
import { bdt } from "../utils/money";
import StatusMessage from "../components/common/StatusMessage";
import logo from "../assets/logo-dark.png";

// Exists for verified payments only, and says when it was no real money.
const PaymentReceipt = () => {
  const { t } = useTranslation();
  const areaName = useAreaName();
  const { id } = useParams();
  const { data: r, isPending, isError, refetch } = useQuery({
    queryKey: ["bookings", "receipt", id], queryFn: () => getReceipt(id), staleTime: 0, retry: false, networkMode: "always",
  });

  return (
    <div className="max-w-xl mx-auto p-4 sm:p-6">
      <div className="flex flex-wrap justify-between gap-3 mb-6 print:hidden">
        <Link to="/my-payments" className="text-blue-700 underline">← {t("myPayments")}</Link>
        {r && <button type="button" onClick={() => window.print()} className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">{t("printReceipt")}</button>}
      </div>
      {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {isError && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {r === null && <StatusMessage type="info">{t("noReceipt")}</StatusMessage>}
      {r && (
        <main className="bg-white border rounded-lg p-6">
          <img src={logo} className="h-16 mb-4" alt="Ukil Chamber" />
          <h1 className="text-2xl font-bold mb-4">{t("receiptTitle")}</h1>
          {r.test && <p className="mb-4 border-2 border-red-600 text-red-700 font-bold rounded px-3 py-2">{t("testReceipt")}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {[
              ["amountPaid", bdt(r.amount)],
              ["earn_refunded", Number(r.refunded) > 0 && bdt(r.refunded)],
              ["verifiedOn", formatDate(r.verified_at, true)],
              ["transaction", r.tran_id],
              ["bankReference", r.bank_tran_id],
              ["paymentMethod", r.method],
              ["bookingRef", r.ref],
              ["clientLabel", r.client_name],
              ["lawyerLabel", r.lawyer_name],
              ["specialization", areaName(r.specialization)],
              ["appointment", `${r.booking_date}, ${r.booking_time}`],
            ].filter(([, value]) => value).map(([key, value]) => (
              <div key={key} className="contents"><dt className="text-gray-600">{t(key)}</dt><dd className="font-medium break-all min-w-0">{value}</dd></div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-gray-600">{t("receiptNote")}</p>
        </main>
      )}
    </div>
  );
};

export default PaymentReceipt;
