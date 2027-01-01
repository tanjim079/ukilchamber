import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getFinance, getLedgerDays } from "../../services/adminService";
import { formatDate } from "../../utils/formatDate";
import { bdt, MODES } from "../../utils/money";
import StatusMessage from "../../components/common/StatusMessage";

const ACCOUNTS = ["gateway", "booking_money", "unassigned", "held", "refunds_due"];
const PARTS = ["completed", "not_completed", "ended", "unassigned", "held", "refund_pending", "refunded"];

// One gateway mode at a time, so test money never stands beside real money. Numbers of the chosen
// days, of this moment and since the beginning stand in sections of their own, each with its name.
// A value nobody has decided or recorded says so; it is not 0.
const AdminFinance = () => {
  const { t } = useTranslation();
  const params = useListParams();
  const environment = MODES.includes(params.get("mode")) ? params.get("mode") : "";
  const filter = { environment, from: params.get("from"), to: params.get("to") };
  const live = { placeholderData: keepPreviousData, staleTime: 0, retry: false, networkMode: "always" };
  const { data: m, isPending, isError, refetch } = useQuery({ queryKey: ["admin", "finance", filter], queryFn: () => getFinance(filter), ...live });
  const mode = m?.environment;
  const days = useQuery({ queryKey: ["admin", "ledger-days", mode, filter.from, filter.to], queryFn: () => getLedgerDays({ ...filter, environment: mode }), enabled: Boolean(mode), ...live });
  if (isPending) return <p className="text-gray-500">{t("loadingText")}</p>;
  if (isError) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;

  const money = (n) => bdt(n, t("notDecided"));
  // Lists open with the same mode, and with the same days where the days count.
  const list = (page, more = {}, withDays = false) =>
    `/admin/${page}?${new URLSearchParams(Object.entries({ mode, ...more, ...(withDays ? { by: "verified", from: filter.from, to: filter.to } : {}) }).filter(([, v]) => v))}`;
  const card = (key, value, { note, to } = {}) => {
    const inside = <><p className="text-gray-600">{t(key)}</p><p className="text-2xl font-bold break-words">{value}</p>{note && <p className="text-xs text-gray-600 mt-1">{t(note)}</p>}</>;
    const style = "block border rounded-xl shadow-sm p-4";
    return to ? <Link key={key} to={to} className={`${style} hover:shadow-md transition`}>{inside}</Link> : <div key={key} className={style}>{inside}</div>;
  };
  const section = (title, help, children) => (
    <section>
      <h3 className="font-semibold">{t(title)}</h3>
      <p className="text-sm text-gray-600 mb-3">{t(help)}</p>
      {children}
    </section>
  );
  const grid = "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4";
  const line = (key, value, strong) => <tr key={key} className={`border-t ${strong ? "font-bold" : ""}`}><td className="py-2 pr-2">{t(key)}</td><td className="py-2 text-right whitespace-nowrap">{value}</td></tr>;
  const period = filter.from || filter.to ? [filter.from || "…", filter.to || "…"].join(" – ") : t("allDays");
  const last = m.jobs?.daily?.finished_at, quick = m.jobs?.pending?.finished_at;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold mb-1">{t("adminFinance")}</h2>
        <p className="text-gray-600">{t("adminFinanceHelp")}</p>
        <div className="flex flex-wrap items-end gap-3 my-4">
          <select aria-label={t("gatewayMode")} value={mode} onChange={(e) => params.setFilter("mode", e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
            {MODES.map((x) => <option key={x} value={x}>{t(`env_${x}`)}</option>)}
          </select>
          {["from", "to"].map((key) => (
            <label key={key} className="text-sm text-gray-700 flex-1 sm:flex-none">
              {t(`${key}Date`)}
              <input type="date" value={params.get(key)} onChange={(e) => params.setFilter(key, e.target.value)} className="block border rounded-md px-3 py-1.5 w-full" />
            </label>
          ))}
        </div>
        {mode !== "live" && <StatusMessage type="warning">{t("testMoney")}</StatusMessage>}
        {!m.ledger_balanced && <StatusMessage className="mt-3">{t("ledgerBroken")}</StatusMessage>}
      </div>

      {section("finPeriod", "finPeriodHelp", <>
        <p className="mb-3"><b>{t("chosenDays")}:</b> {period}</p>
        <div className={grid}>
          {card("fin_gross", money(m.gross_verified), { note: "fin_gross_note", to: list("payments", {}, true) })}
          {card("fin_refunded_period", money(m.refunded_in_period), { note: "fin_refunded_period_note" })}
        </div>
        <h4 className="font-semibold mt-5">{t("finCohort")}</h4>
        <p className="text-sm text-gray-600">{t("finCohortHelp")}</p>
        <table className="w-full max-w-lg text-sm mt-2"><tbody>
          {PARTS.map((k) => line(`part_${k}`, bdt(m.cohort[k])))}
          {line("fin_gross", bdt(m.gross_verified), true)}
        </tbody></table>
      </>)}

      {section("finNow", "finNowHelp", <>
        <div className={grid}>
          {card("fin_refund_pending", money(m.refund_pending), { to: list("refund-requests") })}
          {card("fin_held", money(m.held_now), { to: list("payments", { status: "waiting" }) })}
          {card("fin_open", money(m.open_amount), { note: "fin_open_note", to: list("payments", { status: "open" }) })}
        </div>
        <div className={`${grid} mt-4`}>
          {card("fin_decisions", m.waiting_decisions, { to: list("payments", { status: "waiting" }) })}
          {card("fin_issues", m.open_issues, { to: list("reconciliation") })}
          {card("fin_refunds_to_decide", m.refunds_to_decide, { to: list("refund-requests", { status: "requested" }) })}
          {card("fin_refunds_to_send", m.refunds_to_send, { to: list("refund-requests", { status: "approved" }) })}
          {card("fin_refunds_to_check", m.refunds_to_check, { to: list("refund-requests", { status: "processing" }) })}
        </div>
        {!m.refunds_enabled && <p className="mt-3 text-sm text-gray-700">{t("refundsDisabled")}</p>}
        <p className="mt-3 text-sm text-gray-700">{t("lastQuickCheck")}: {quick ? formatDate(quick, true) : t("neverRan")} · {t("lastDailyCheck")}: {last ? formatDate(last, true) : t("neverRan")}</p>
      </>)}

      {section("shares", "sharesHelp", (
        <div className={grid}>
          {card("fin_commission", money(m.commission), { note: "fin_commission_note" })}
          {card("fin_payable", money(m.lawyer_payable), { note: "fin_payable_note" })}
          {card("fin_paid_out", bdt(m.paid_out, t("amountNotRecorded")), { note: "earn_settled_note" })}
        </div>
      ))}

      {section("ledger", "ledgerHelp", <>
        <table className="w-full max-w-lg text-sm"><tbody>{ACCOUNTS.map((a) => line(`account_${a}`, bdt(m.ledger[a] ?? 0)))}</tbody></table>
        <h4 className="font-semibold mt-5">{t("ledgerDays")}</h4>
        <p className="text-sm text-gray-600 mb-2">{t("ledgerDaysHelp")}</p>
        {days.isError ? <StatusMessage onRetry={days.refetch}>{t("loadFailed")}</StatusMessage> : !days.data?.length ? <p className="text-sm text-gray-600">{t("nothingFound")}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full max-w-2xl text-sm">
              <thead><tr className="text-left">{["date", "dayOpening", "dayIn", "dayBack", "dayClosing"].map((k, i) => <th key={k} className={`py-2 pr-3 ${i ? "text-right" : ""}`}>{t(k)}</th>)}</tr></thead>
              <tbody>{days.data.map((d) => (
                <tr key={d.day} className="border-t"><td className="py-2 pr-3 whitespace-nowrap">{d.day}</td>{[d.opening, d.received, d.sent_back, d.gateway].map((n, i) => <td key={i} className="py-2 pr-3 text-right whitespace-nowrap">{bdt(n)}</td>)}</tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </>)}

      {section("finOld", "finOldHelp", (
        <div className={grid}>
          {card("fin_old", money(m.old_amount), { note: "fin_old_note", to: `/admin/payments?${new URLSearchParams(Object.entries({ status: "old", from: filter.from, to: filter.to }).filter(([, v]) => v))}` })}
          {card("fin_old_issues", m.old_open_issues, { to: "/admin/reconciliation?mode=none" })}
        </div>
      ))}
    </div>
  );
};

export default AdminFinance;
