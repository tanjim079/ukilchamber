import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { decideCancellation, getBooking, getRequests } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import AdminFilters from "../../components/admin/AdminFilters";
import AdminTable from "../../components/admin/AdminTable";
import { bookingColumns } from "../../components/admin/BookingColumns";
import BookingDetails from "../../components/booking/BookingDetails";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const STATUSES = ["pending", "approved", "rejected", "closed"];

// kind: "cancellation" (an admin decides) or "reschedule" (the lawyer decides, admins only look)
const AdminRequests = ({ kind }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  // Waiting ones first; "every" shows all, because an empty value means the default
  const chosen = ["every", ...STATUSES].includes(params.status) ? params.status : "pending";
  const filter = { kind, status: chosen === "every" ? "" : chosen, search: params.search, from: params.get("from"), to: params.get("to") };
  const [open, setOpen] = useState(null);
  const [step, setStep] = useState(null); // { approve, row }
  const [saved, setSaved] = useState(false);
  const key = step?.approve ? "approveCancellation" : "rejectCancellation";

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t(kind === "cancellation" ? "adminCancellations" : "adminReschedules")}</h2>
      <p className="text-gray-600">{t("adminNoChats")}</p>
      <AdminFilters params={params} options={["pending", "approved", "rejected", "closed", "every"]} value={chosen}
        label={(s) => t(s === "every" ? "allStatuses" : `request_${s}`)} />
      {saved && <StatusMessage type="success" className="mb-4">{t("decisionSaved")}</StatusMessage>}

      <AdminTable
        name={["requests", filter]}
        load={(page) => getRequests({ ...filter, ...page })}
        emptyText={t("nothingFound")}
        columns={[
          ...bookingColumns(t, setOpen, (r) => r.booking),
          ["requestedOn", (r) => <span className="whitespace-nowrap">{formatDate(r.created_at, true)}</span>],
          ...(kind === "reschedule" ? [["requestedTime", (r) => <span className="whitespace-nowrap">{r.new_date}<br />{r.new_time}</span>]] : []),
          ["reasonLabel", (r) => <span className="break-words">{r.reason || "–"}</span>],
          ["decision", (r) => r.status === "pending" && kind === "cancellation" ? (
            <span className="flex flex-col gap-1 items-start">
              <button type="button" onClick={() => { setSaved(false); setStep({ approve: true, row: r }); }} className="text-blue-700 underline text-left">{t("approveCancellation")}</button>
              <button type="button" onClick={() => { setSaved(false); setStep({ approve: false, row: r }); }} className="text-blue-700 underline text-left">{t("rejectCancellation")}</button>
            </span>
          ) : <>{t(`request_${r.status}`)}{r.decision_reason && <span className="block text-gray-600 break-words">{r.decision_reason}</span>}</>],
        ]}
        {...params.pager}
      />

      {open && <BookingDetails id={open} load={getBooking} onClose={() => setOpen(null)} />}
      {step && (
        <ConfirmDialog
          title={`${t(key)}: ${step.row.booking.ref}`}
          text={t(`${key}Text`)}
          confirmLabel={t(key)}
          danger={step.approve}
          askReason
          onConfirm={async (reason) => { await decideCancellation(step.row.id, step.approve, reason); setSaved(true); }}
          onClose={() => { setStep(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        />
      )}
    </>
  );
};

export default AdminRequests;
