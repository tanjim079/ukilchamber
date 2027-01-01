import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../contexts/AuthContext";
import { useListParams } from "../../hooks/useListParams";
import { useNow } from "../../hooks/useNow";
import { useTranslation } from "../../hooks/useTranslation";
import { getBookingCounts, getBookings, startPayment } from "../../services/bookingService";
import { PAYMENT_STATES, payTimeLeft, refusalKey } from "../../utils/bookingState";
import SearchBox from "../admin/SearchBox";
import Pagination from "../common/Pagination";
import StatusMessage from "../common/StatusMessage";
import BookingActions from "./BookingActions";
import BookingCard from "./BookingCard";
import PayerDetails from "./PayerDetails";

const VIEWS = {
  Client: ["all", "upcoming", "pending", "awaiting_payment", "confirmed", "in_progress", "completed", "follow_up", "history", "cancelled", "refunds"],
  Lawyer: ["all", "pending", "awaiting_payment", "reschedule", "confirmed", "upcoming", "today", "in_progress", "overdue", "completed", "follow_up", "rejected", "cancelled", "expired", "previous"],
};
const LIVE = { staleTime: 0, refetchInterval: 60_000, refetchOnWindowFocus: true, retry: false, networkMode: "always" };

// The bookings of the signed-in person, one page at a time. View, filters and page are in
// the address, so a refresh or the back button shows the same list.
// The payment filter is called "money" there: "payment" is what the payment page sends back.
const BookingList = ({ side }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { search, status, get, setSearch, setStatus, setFilter, clear, pager } = useListParams();
  const view = VIEWS[side].includes(status) ? status : "all";
  const filters = { view, search, payment: get("money"), from: get("from"), to: get("to"), number: pager.number, size: pager.size };
  const filtered = search || filters.payment || filters.from || filters.to;

  const list = useQuery({ queryKey: ["bookings", user.id, filters], queryFn: () => getBookings(filters), placeholderData: keepPreviousData, ...LIVE });
  const counts = useQuery({ queryKey: ["bookings", user.id, "counts"], queryFn: getBookingCounts, ...LIVE });
  const readAt = list.dataUpdatedAt;
  const now = useNow(readAt);

  const [open, setOpen] = useState(null); // { action, booking }
  const [message, setMessage] = useState(null); // { type, key }
  const [paying, setPaying] = useState(false);
  const [payer, setPayer] = useState(null); // { bookingId, missing }: details the payment page needs

  // Bookings, counts, chats and the bell all change with an action.
  const refresh = () => Promise.all(["bookings", "consultations", "notifications"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

  // A deadline that passes while the page is open changes the list on the server too.
  const passed = (list.data?.rows || []).filter((b) => payTimeLeft(b, readAt, now) <= 0 && payTimeLeft(b, readAt, now) !== null).length;
  useEffect(() => {
    if (passed) queryClient.invalidateQueries({ queryKey: ["bookings"] });
  }, [passed, queryClient]);

  const act = async (action, booking) => {
    setMessage(null);
    if (action !== "pay") return setOpen({ action, booking });
    if (paying) return;
    setPaying(true);
    try {
      window.location.href = await startPayment(booking.booking_id);
      return; // the buttons stay off while the browser moves on
    } catch (err) {
      console.error(err);
      if (err.missing?.length) setPayer({ bookingId: booking.booking_id, missing: err.missing });
      else setMessage({ type: "error", key: refusalKey(err, "paymentPageFailed") });
      refresh();
    }
    setPaying(false);
  };

  const label = (v) => t(side === "Lawyer" && v === "pending" ? "view_newRequests" : `view_${v}`);
  const count = (v) => counts.data?.[v];

  return (
    <div>
      {/* One choice, two shapes: buttons where there is room, a list on a phone */}
      <div className="hidden md:flex flex-wrap gap-2 mb-4" role="group" aria-label={t("showBookings")}>
        {VIEWS[side].map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setStatus(v === "all" ? "" : v)}
            className={`px-3 py-1.5 rounded-md text-sm transition ${view === v ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
          >
            {label(v)}{count(v) !== undefined && ` (${count(v)})`}
          </button>
        ))}
      </div>
      <label className="md:hidden block mb-3 text-sm font-medium text-gray-700">
        {t("showBookings")}
        <select value={view} onChange={(e) => setStatus(e.target.value === "all" ? "" : e.target.value)} className="block w-full border rounded-md px-3 py-2 mt-1 text-base">
          {VIEWS[side].map((v) => <option key={v} value={v}>{label(v)}{count(v) !== undefined ? ` (${count(v)})` : ""}</option>)}
        </select>
      </label>

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <SearchBox key={search} value={search} placeholder={t("searchBookings")} onSearch={setSearch} />
        <select aria-label={t("payment")} value={filters.payment} onChange={(e) => setFilter("money", e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
          <option value="">{t("anyPayment")}</option>
          {PAYMENT_STATES.map((s) => <option key={s} value={s}>{t(`money_${s}`)}</option>)}
        </select>
        {["from", "to"].map((key) => (
          <label key={key} className="text-sm text-gray-700 flex-1 sm:flex-none">
            {t(`${key}Date`)}
            <input type="date" value={filters[key]} onChange={(e) => setFilter(key, e.target.value)} className="block border rounded-md px-3 py-1.5 w-full" />
          </label>
        ))}
        {filtered && <button type="button" onClick={clear} className="px-3 py-2 text-sm text-blue-700 underline">{t("clearFilters")}</button>}
      </div>

      <div aria-live="polite">
        {message && <StatusMessage type={message.type} className="mb-4">{t(message.key)}</StatusMessage>}
      </div>

      {list.isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {list.isError && <StatusMessage className="mb-4" onRetry={list.refetch}>{t("loadFailed")}</StatusMessage>}
      {list.data?.rows.length === 0 && (pager.number > 1
        ? <button type="button" onClick={() => pager.onPage(1)} className="text-blue-600 underline">{t("firstPage")}</button>
        : <p className="text-gray-600">{t("noBookings")}</p>)}

      <div className="space-y-4">
        {list.data?.rows.map((row) => (
          <BookingCard key={row.booking_id} row={row} readAt={readAt} now={now} paying={paying} onAct={act} />
        ))}
      </div>
      {list.data?.total > 10 && (
        <Pagination currentPage={pager.number} totalPages={Math.ceil(list.data.total / pager.size)} totalItems={list.data.total}
          pageSize={pager.size} onPageChange={pager.onPage} onPageSizeChange={pager.onSize} />
      )}

      {payer && <PayerDetails {...payer} onClose={() => { setPayer(null); refresh(); }} />}
      {open && (
        <BookingActions
          {...open}
          onDone={(key) => setMessage({ type: key === "rescheduleTaken" ? "info" : "success", key })}
          onClose={() => { setOpen(null); if (open.action !== "details") refresh(); }} // after a refusal too: something changed
        />
      )}
    </div>
  );
};

export default BookingList;
