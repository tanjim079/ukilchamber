import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getContact, getContacts, retryContactMail, setContactStatus } from "../../services/adminService";
import { refusalKey } from "../../utils/bookingState";
import { formatDate } from "../../utils/formatDate";
import { actionText } from "../../utils/adminActions";
import AdminTable from "../../components/admin/AdminTable";
import SearchBox from "../../components/admin/SearchBox";
import StatusMessage from "../../components/common/StatusMessage";

const STATUSES = ["new", "in_progress", "resolved"];
const NEXT = { new: ["in_progress", "resolved"], in_progress: ["resolved"], resolved: ["in_progress"] };
const COLOR = { new: "bg-yellow-100 text-yellow-800", in_progress: "bg-blue-100 text-blue-800", resolved: "bg-green-100 text-green-800" };
const Badge = ({ status }) => { const { t } = useTranslation(); return <span className={`px-2 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${COLOR[status]}`}>{t(`contact_${status}`)}</span>; };

// One message, with what can be done about it
const Contact = ({ id, onClose }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { type, text }
  const { data: c, isPending, isError, refetch } = useQuery({ queryKey: ["admin", "contact", id], queryFn: () => getContact(id), staleTime: 0, gcTime: 0, retry: false, networkMode: "always" });

  const act = async (run, saved) => {
    setBusy(true);
    setResult(null);
    try { await run(); setResult({ type: "success", text: saved }); }
    catch (err) { setResult({ type: "error", text: refusalKey(err) }); }
    await queryClient.invalidateQueries({ queryKey: ["admin"] });
    setBusy(false);
  };
  return (
    <section aria-labelledby="contact-title" className="border rounded-lg p-4 mb-6 bg-gray-50">
      <div className="flex justify-between items-start gap-3 mb-3">
        <h3 id="contact-title" className="text-lg font-bold break-words min-w-0">{c ? `${c.ref}: ${c.subject}` : t("contactMessage")}</h3>
        <button type="button" onClick={onClose} className="px-3 py-1 border rounded-md bg-white hover:bg-gray-100">{t("close")}</button>
      </div>
      {isPending && <p className="text-gray-500">{t("loadingText")}</p>}
      {(isError || (!isPending && !c)) && <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {c && (
        <>
          <p className="text-sm text-gray-700 break-words">{t("sender")}: {c.name} · <a href={`mailto:${c.email}`} className="text-blue-700 underline">{c.email}</a></p>
          <p className="text-sm text-gray-700 mb-3">{formatDate(c.created_at, true)} · <Badge status={c.status} /></p>
          {/* Plain text: whatever a visitor typed is never run as HTML */}
          <p className="whitespace-pre-wrap break-words bg-white border rounded p-3">{c.body}</p>
          <p className="text-sm mt-3">{t("emailState")}: <b>{t(`mail_${c.mail.status}`)}</b> · {t("mailAttempts")}: {c.mail.attempts}{c.mail.last_error && c.mail.status !== "accepted" && c.mail.status !== "delivered" && <span className="text-gray-600"> ({c.mail.last_error})</span>}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {NEXT[c.status].map((to) => <button key={to} type="button" disabled={busy} onClick={() => act(() => setContactStatus(c.id, c.status, to), "decisionSaved")} className="px-4 py-2 rounded-md bg-blue-600 text-white disabled:opacity-50">{t(`contactTo_${to}`)}</button>)}
            {c.mail.status === "failed" && <button type="button" disabled={busy} onClick={() => act(() => retryContactMail(c.id), "mailQueuedAgain")} className="px-4 py-2 rounded-md border bg-white disabled:opacity-50">{t("retryMail")}</button>}
          </div>
          {result && <StatusMessage type={result.type} className="mt-3">{t(result.text)}</StatusMessage>}
          {c.history.length > 0 && <ul className="text-sm text-gray-600 mt-3">{c.history.map((h) => <li key={h.id}>{formatDate(h.created_at, true)}: {actionText(h.action, t)}</li>)}</ul>}
        </>
      )}
    </section>
  );
};

const AdminContacts = () => {
  const { t } = useTranslation();
  const params = useListParams();
  const status = STATUSES.includes(params.status) ? params.status : "";
  const [open, setOpen] = useState(null);
  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("adminContacts")}</h2>
      <p className="text-gray-600">{t("adminContactsText")}</p>
      <div className="flex flex-wrap items-end gap-3 my-4">
        <SearchBox key={params.search} value={params.search} placeholder={t("searchContacts")} onSearch={params.setSearch} />
        <select aria-label={t("status")} value={status} onChange={(e) => params.setStatus(e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
          <option value="">{t("allStatuses")}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`contact_${s}`)}</option>)}
        </select>
      </div>
      {open && <Contact key={open} id={open} onClose={() => setOpen(null)} />}
      <AdminTable
        name={["contacts", status, params.search]}
        load={(page) => getContacts({ status, search: params.search, ...page })}
        emptyText={t("nothingFound")}
        columns={[
          ["contactRef", (c) => <button type="button" onClick={() => setOpen(c.id)} className="font-semibold text-blue-700 underline whitespace-nowrap">{c.ref}</button>],
          ["contactSubject", (c) => <span className="break-words">{c.subject}</span>],
          ["sender", (c) => <span className="break-words">{c.name}<br /><span className="text-gray-600 break-all">{c.email}</span></span>],
          ["received", (c) => <span className="whitespace-nowrap">{formatDate(c.created_at, true)}</span>],
          ["status", (c) => <Badge status={c.status} />],
          ["emailState", (c) => t(`mail_${c.mail.status}`)],
        ]}
        {...params.pager}
      />
    </>
  );
};

export default AdminContacts;
