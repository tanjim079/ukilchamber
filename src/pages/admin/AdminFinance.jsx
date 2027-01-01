import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getFinance } from "../../services/adminService";
import { bdt } from "../../utils/money";
import StatusMessage from "../../components/common/StatusMessage";

const MODES = ["mock", "sandbox", "live"];
const ACCOUNTS = ["gateway", "booking_money", "unassigned", "held", "refunds_due"];

// One gateway mode at a time, so test money never stands beside real money. A value nobody
// has decided or recorded says so; it is not 0.
const AdminFinance = () => {
  const { t } = useTranslation();
  const params = useListParams();
  const environment = MODES.includes(params.get("mode")) ? params.get("mode") : "";
  const filter = { environment, from: params.get("from"), to: params.get("to") };
  const { data: m, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", "finance", filter], queryFn: () => getFinance(filter), placeholderData: keepPreviousData, staleTime: 0, retry: false, networkMode: "always",
  });
  if (isPending) return <p className="text-gray-500">{t("loadingText")}</p>;
  if (isError) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;

  const money = (n) => bdt(n, t("notDecided"));
  const card = (key, value, { note, to } = {}) => {
    const inside = <><p className="text-gray-600">{t(key)}</p><p className="text-2xl font-bold break-words">{value}</p>{note && <p className="text-xs text-gray-600 mt-1">{t(note)}</p>}</>;
    const style = "block border rounded-xl shadow-sm p-4";
    return to ? <Link key={key} to={to} className={`${style} hover:shadow-md transition`}>{inside}</Link> : <div key={key} className={style}>{inside}</div>;
  };
  const grid = "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4";

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold mb-1">{t("adminFinance")}</h2>
        <p className="text-gray-600">{t("adminFinanceHelp")}</p>
        <div className="flex flex-wrap items-end gap-3 my-4">
          <select aria-label={t("gatewayMode")} value={m.environment} onChange={(e) => params.setFilter("mode", e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
            {MODES.map((x) => <option key={x} value={x}>{t(`env_${x}`)}</option>)}
          </select>
          {["from", "to"].map((key) => (
            <label key={key} className="text-sm text-gray-700 flex-1 sm:flex-none">
              {t(`${key}Date`)}
              <input type="date" value={params.get(key)} onChange={(e) => params.setFilter(key, e.target.value)} className="block border rounded-md px-3 py-1.5 w-full" />
            </label>
          ))}
        </div>
        {m.environment !== "live" && <StatusMessage type="warning">{t("testMoney")}</StatusMessage>}
      </div>

      <section>
        <h3 className="font-semibold mb-3">{t("moneyIn")}</h3>
        <div className={grid}>
          {card("fin_gross", money(m.gross_verified), { note: "fin_gross_note" })}
          {card("fin_completed", money(m.completed))}
          {card("fin_not_completed", money(m.not_completed))}
          {card("fin_unassigned", money(m.unassigned), { note: "fin_unassigned_note" })}
          {card("fin_held", money(m.held), { to: "/admin/payments?status=waiting" })}
          {card("fin_refund_pending", money(m.refund_pending), { to: "/admin/refund-requests" })}
          {card("fin_refunded", money(m.refunded))}
          {card("fin_open", money(m.open_amount), { note: "fin_open_note" })}
          {card("fin_old", money(m.old_amount), { note: "fin_old_note", to: "/admin/payments?status=old" })}
        </div>
      </section>

      <section>
        <h3 className="font-semibold mb-3">{t("shares")}</h3>
        <div className={grid}>
          {card("fin_commission", money(m.commission), { note: "fin_commission_note" })}
          {card("fin_payable", money(m.lawyer_payable), { note: "fin_payable_note" })}
          {card("fin_paid_out", bdt(m.paid_out, t("amountNotRecorded")), { note: "earn_settled_note" })}
        </div>
      </section>

      <section>
        <h3 className="font-semibold mb-3">{t("workWaiting")}</h3>
        <div className={grid}>
          {card("fin_decisions", m.waiting_decisions, { to: "/admin/payments?status=waiting" })}
          {card("fin_issues", m.open_issues, { to: "/admin/reconciliation" })}
          {card("fin_refunds_to_decide", m.refunds_to_decide, { to: "/admin/refund-requests?status=requested" })}
          {card("fin_refunds_to_send", m.refunds_to_send, { to: "/admin/refund-requests?status=approved" })}
        </div>
        {!m.refunds_enabled && <p className="mt-3 text-sm text-gray-700">{t("refundsDisabled")}</p>}
      </section>

      <section>
        <h3 className="font-semibold mb-3">{t("ledger")}</h3>
        {!m.ledger_balanced && <StatusMessage className="mb-3">{t("ledgerBroken")}</StatusMessage>}
        <p className="text-sm text-gray-600 mb-2">{t("ledgerHelp")}</p>
        <table className="w-full max-w-lg text-sm"><tbody>
          {ACCOUNTS.map((a) => <tr key={a} className="border-t"><td className="py-2 pr-2">{t(`account_${a}`)}</td><td className="py-2 text-right whitespace-nowrap font-medium">{bdt(m.ledger[a] ?? 0)}</td></tr>)}
        </tbody></table>
      </section>
    </div>
  );
};

export default AdminFinance;
