import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import { addClosure, getClosures, removeClosure } from "../../services/bookingService";
import { toSlot } from "../../utils/availability";
import { dhakaNow } from "../../utils/bookingTime";
import { formatDate } from "../../utils/formatDate";
import StatusMessage from "../common/StatusMessage";

const PROBLEMS = { bad_period: "badPeriod", closure_overlaps: "closureOverlaps" };
const EMPTY = { from: "", to: "", start: "", end: "", note: "" };

// Leave, holidays and blocked hours. Saved at once, separately from the profile.
const DaysOff = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [whole, setWhole] = useState(true);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { type, key, count }
  const { data = [], isError, refetch } = useQuery({ queryKey: ["closures"], queryFn: getClosures, staleTime: 0, retry: false, networkMode: "always" });

  const run = async (work) => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    try {
      setResult(await work());
    } catch (err) {
      console.error(err);
      setResult({ type: "error", key: PROBLEMS[err.message] || "actionFailed" });
    }
    await Promise.all(["closures", "slots"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    setBusy(false);
  };
  const add = (e) => {
    e.preventDefault();
    run(async () => {
      const { affected } = await addClosure(whole
        ? { from: form.from, to: form.to || form.from, note: form.note }
        : { from: form.from, to: form.from, start: toSlot(form.start), end: toSlot(form.end), note: form.note });
      setForm(EMPTY);
      return { type: affected ? "info" : "success", key: "periodAdded", count: affected };
    });
  };
  const field = (key, label, type, more) => (
    <label className="text-sm font-medium">
      {t(label)}
      <input type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="block border p-2 rounded mt-1 w-full" {...more} />
    </label>
  );
  const today = dhakaNow().date;
  // The end is the first free moment, so a whole last day is shown by its own date.
  const last = (c) => new Date(new Date(c.ends_at) - 1000).toISOString();
  const isDays = (c) => /T18:00:00/.test(new Date(c.starts_at).toISOString()) && /T18:00:00/.test(new Date(c.ends_at).toISOString()); // midnight in Dhaka

  return (
    <section aria-labelledby="days-off" className="mt-10 border-t pt-6">
      <h2 id="days-off" className="font-semibold text-lg">{t("daysOff")}</h2>
      <p className="text-sm text-gray-600 mb-4">{t("daysOffHelp")}</p>

      {isError && <StatusMessage className="mb-4" onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
      {!isError && data.length === 0 && <p className="text-gray-600 mb-4">{t("noPeriods")}</p>}
      <ul className="space-y-2 mb-6">
        {data.map((c) => (
          <li key={c.id} className="flex flex-wrap justify-between items-center gap-2 border rounded px-3 py-2">
            <span className="min-w-0 break-words">
              {isDays(c) ? `${formatDate(c.starts_at)} – ${formatDate(last(c))}` : `${formatDate(c.starts_at, true)} – ${formatDate(c.ends_at, true)}`}
              {c.note && <span className="text-gray-600"> · {c.note}</span>}
            </span>
            <button type="button" disabled={busy} onClick={() => run(async () => { await removeClosure(c.id); return null; })} className="text-red-700 underline text-sm disabled:opacity-50">{t("removePeriod")}</button>
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="space-y-4">
        <div className="flex flex-wrap gap-4">
          {[[true, "wholeDays"], [false, "partOfDay"]].map(([value, key]) => (
            <label key={key} className="flex items-center gap-2"><input type="radio" name="period" checked={whole === value} onChange={() => setWhole(value)} />{t(key)}</label>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {field("from", whole ? "fromDate" : "date", "date", { required: true, min: today })}
          {whole && field("to", "toDate", "date", { min: form.from || today })}
          {!whole && field("start", "startTime", "time", { required: true })}
          {!whole && field("end", "endTime", "time", { required: true })}
        </div>
        {field("note", "noteForYou", "text", { maxLength: 200 })}
        {result && (
          <StatusMessage type={result.type}>
            {t(result.key)}{result.count > 0 && ` ${t("affectedBookings")} ${result.count}`}
          </StatusMessage>
        )}
        <button type="submit" disabled={busy} className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">{busy ? t("saving") : t("addPeriod")}</button>
      </form>
    </section>
  );
};

export default DaysOff;
