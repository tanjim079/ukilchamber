import { useState } from "react";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getTransactions } from "../../services/adminService";
import { formatDate } from "../../utils/formatDate";
import { bdt, TRANSACTION_STATES } from "../../utils/money";
import AdminFilters from "../../components/admin/AdminFilters";
import AdminTable from "../../components/admin/AdminTable";
import TransactionDetails from "../../components/admin/TransactionDetails";
import TransactionBadge from "../../components/common/TransactionBadge";

const STATES = ["waiting", ...TRANSACTION_STATES];

const AdminPayments = () => {
  const { t } = useTranslation();
  const params = useListParams();
  const status = STATES.includes(params.status) ? params.status : "";
  const filter = { status, search: params.search, from: params.get("from"), to: params.get("to") };
  const [open, setOpen] = useState(null);

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminPayments")}</h2>
      <p className="text-gray-600">{t("adminPaymentsHelp")}</p>
      <AdminFilters params={params} options={["", ...STATES]} value={status} label={(s) => t(`txn_${s}`)} />
      <AdminTable
        name={["transactions", filter]}
        load={(page) => getTransactions({ ...filter, ...page })}
        emptyText={t("nothingFound")}
        columns={[
          ["transaction", (p) => <button type="button" onClick={() => setOpen(p.id)} className="text-blue-700 underline break-all text-left">{p.tran_id || "–"}</button>],
          ["bookingRef", (p) => <span className="whitespace-nowrap">{p.ref || "–"}</span>],
          ["clientLabel", (p) => p.client_name || "–"],
          ["lawyerLabel", (p) => p.lawyer_name || "–"],
          ["amount", (p) => <span className="whitespace-nowrap">{bdt(p.amount, t("amountNotRecorded"))}{Number(p.refunded) > 0 && <><br />−{bdt(p.refunded)}</>}</span>],
          ["status", (p) => <TransactionBadge state={p.state} />],
          ["gatewayMode", (p) => (p.environment ? t(`env_${p.environment}`) : "–")],
          ["startedOn", (p) => <span className="whitespace-nowrap">{formatDate(p.started_at, true)}</span>],
        ]}
        {...params.pager}
      />
      {open && <TransactionDetails id={open} onClose={() => setOpen(null)} />}
    </>
  );
};

export default AdminPayments;
