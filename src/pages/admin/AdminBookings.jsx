import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getBooking, getBookings, resolveOverdue } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import AdminFilters from "../../components/admin/AdminFilters";
import AdminTable from "../../components/admin/AdminTable";
import { bookingColumns } from "../../components/admin/BookingColumns";
import BookingDetails from "../../components/booking/BookingDetails";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import StatusMessage from "../../components/common/StatusMessage";

const BOOKINGS = ["all", "pending", "awaiting_payment", "confirmed", "in_progress", "completed", "rejected", "cancelled", "expired"];
const CONSULTATIONS = ["held", "overdue", "today", "upcoming", "in_progress", "completed", "follow_up"];

// consultations: only bookings that are confirmed or further, with the overdue queue
const AdminBookings = ({ consultations = false }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const params = useListParams();
  const views = consultations ? CONSULTATIONS : BOOKINGS;
  const view = views.includes(params.status) ? params.status : views[0];
  const filter = { view, search: params.search, from: params.get("from"), to: params.get("to") };
  const [open, setOpen] = useState(null);
  const [step, setStep] = useState(null); // { action, row }
  const [saved, setSaved] = useState(false);

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t(consultations ? "adminConsultations" : "adminBookings")}</h2>
      <p className="text-gray-600">{t("adminNoChats")}</p>
      <AdminFilters params={params} options={views} value={view} label={(v) => t(`view_${v}`)} />
      {saved && <StatusMessage type="success" className="mb-4">{t("decisionSaved")}</StatusMessage>}

      <AdminTable
        name={["bookings", consultations, filter]}
        load={(page) => getBookings({ ...filter, ...page })}
        rowKey="booking_id"
        emptyText={t("noBookings")}
        columns={[
          ...bookingColumns(t, setOpen),
          ["fee", (b) => <span className="whitespace-nowrap">{b.fee_amount ? `${b.fee_amount} BDT` : t("amountNotRecorded")}</span>],
          ...(consultations ? [["action", (b) => b.completion_overdue ? (
            <span className="flex flex-col gap-1 items-start">
              {[["remind", "remindLawyer"], ["not_held", "notHeld"]].map(([action, key]) => (
                <button key={action} type="button" onClick={() => { setSaved(false); setStep({ action, row: b }); }} className="text-blue-700 underline text-left">{t(key)}</button>
              ))}
            </span>
          ) : "–"]] : []),
        ]}
        {...params.pager}
      />

      {open && <BookingDetails id={open} load={getBooking} onClose={() => setOpen(null)} />}
      {step && (
        <ConfirmDialog
          title={`${t(step.action === "remind" ? "remindLawyer" : "notHeld")}: ${step.row.ref}`}
          text={t(step.action === "remind" ? "remindLawyerText" : "notHeldText")}
          confirmLabel={t(step.action === "remind" ? "remindLawyer" : "notHeld")}
          danger={step.action === "not_held"}
          askReason
          onConfirm={async (reason) => { await resolveOverdue(step.row.booking_id, step.action, reason); setSaved(true); }}
          onClose={() => { setStep(null); queryClient.invalidateQueries({ queryKey: ["admin"] }); }}
          errorText={(err) => t(refusalKey(err, "saveFailed"))}
        />
      )}
    </>
  );
};

export default AdminBookings;
