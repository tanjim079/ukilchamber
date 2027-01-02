import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink, Send } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";
import { supabase } from "../../services/supabaseClient";
import { recentHistory } from "../../services/chatMemory";
import { findNotes, isPersonal, legalNotes } from "../../services/leaseSearch";
import { findHelp } from "../../data/help";
import { searchText } from "../../data/specializations";

const PROVIDER = ["groq", "gemini"].includes(import.meta.env.VITE_ASSISTANT_MODE) ? import.meta.env.VITE_ASSISTANT_MODE : null;
const LAW = new RegExp("ধারা|আইন|মামলা|ইজারা|লিজ|তালাক|উত্তরাধিকার|জামিন|\\b(law|legal|acts?|sections?|lease|divorce|court|bail|inherit\\w*|tenant|landlord)\\b".normalize("NFC"));
const REFUSALS = { ai_off: "assistantOff", ai_too_fast: "assistantTooFast", ai_person_limit: "assistantDayLimit", ai_day_limit: "assistantDayLimit", ai_budget: "assistantOff" };
const WHY_NOT = { none: "noLegalAnswer", ambiguous: "legalAmbiguous", case: "legalCase", private: "legalPrivate" };

// Asks the gateway, which checks the sign-in, the shared limits and the sources again.
async function askProvider(question, turns, userId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw Error("loginFailed");
  const groq = PROVIDER === "groq";
  const base = import.meta.env.VITE_ASSISTANT_URL || (import.meta.env.DEV ? `http://127.0.0.1:${groq ? 8001 : 8000}` : groq ? "/api" : "");
  if (!base) throw Error("assistantOff");
  const response = await fetch(base.replace(/\/$/, "") + (groq ? "/groq" : "/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ question, history: recentHistory(turns) }),
    signal: AbortSignal.timeout(45000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(REFUSALS[body.error] || "assistantFailed");
  return body;
}

// মুহুরীAI with two modes that never mix: help with this website, and general legal information.
// Both answer from stored texts. Only the legal mode can use a model, and only if that is switched on.
const Assistant = ({ tall = false }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { user } = useAuth();
  const lang = language === "bn" ? "bn" : "en";
  const [mode, setMode] = useState("website");
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState({ website: [], legal: [] });
  const log = useRef(null), field = useRef(null);
  const library = useQuery({ queryKey: ["legal-notes"], queryFn: legalNotes, staleTime: Infinity, networkMode: "always" }).data;
  const sections = Object.values(library?.notes || {});
  const closed = mode === "legal" && library && sections.length === 0;

  const chat = useMutation({
    mutationFn: async ({ question, mode }) => {
      if (mode === "website") {
        const help = findHelp(question);
        return { question, help, unsure: help.length === 0 && LAW.test(searchText(question)) };
      }
      const found = findNotes(question, library.notes);
      // A search result is exact; a model is asked only when it is allowed and the question is a proper one.
      if (PROVIDER && user && ["match", "none"].includes(found.kind) && !isPersonal(question)) {
        try {
          const reply = await askProvider(question, turns.legal.filter((x) => x.ai), user.id);
          return { question, ...reply, ai: true, kind: reply.sources?.length ? "match" : "none" };
        } catch (err) {
          return { question, ...found, problem: ["loginFailed", "assistantOff", "assistantTooFast", "assistantDayLimit"].includes(err.message) ? err.message : "assistantFailed" };
        }
      }
      return { question, ...found, unsure: ["none", "case"].includes(found.kind) && findHelp(question).length > 0 };
    },
    networkMode: "always",
    gcTime: 0, // what was asked is kept in this window only
    onSuccess: (reply, asked) => { setTurns((old) => ({ ...old, [asked.mode]: [...old[asked.mode].slice(-19), reply] })); setDraft(""); },
  });
  const shown = turns[mode];
  useEffect(() => { log.current.scrollTop = log.current.scrollHeight; }, [shown, chat.isPending]);
  const pick = (next) => { setMode(next); field.current?.focus(); };
  const ask = (question) => { if (question.trim() && !chat.isPending && !closed) chat.mutate({ question: question.trim(), mode }); };
  const lawyer = <Link to="/lawyers" className="text-blue-700 underline">{t("talkToLawyer")}</Link>;

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <div role="group" aria-label={t("assistantTitle")} className="grid grid-cols-2 border-b">
        {["website", "legal"].map((name) => (
          <button key={name} type="button" aria-pressed={mode === name} onClick={() => pick(name)} className={`px-2 py-3 text-sm font-medium ${mode === name ? "border-b-2 border-blue-600 text-blue-700 bg-blue-50" : "text-gray-600 hover:bg-gray-50"}`}>{t(name === "website" ? "modeWebsite" : "modeLegal")}</button>
        ))}
      </div>
      <p className="px-4 py-2 text-xs leading-5 text-gray-700 bg-gray-50 border-b">{t(mode === "website" ? "modeWebsiteText" : "modeLegalText")}</p>
      {mode === "legal" && library?.test && <p role="status" className="px-4 py-2 text-sm font-semibold bg-yellow-100 text-yellow-900">{t("testSources")}</p>}

      <div ref={log} role="log" aria-live="polite" className={`flex-1 overflow-y-auto p-4 space-y-4 break-words ${tall ? "min-h-80 max-h-[54vh]" : "min-h-0"}`}>
        {closed && <div className="text-gray-700"><p className="mb-3">{t("noLegalSources")}</p><p className="flex flex-wrap gap-4">{lawyer}<a href="https://bdlaws.minlaw.gov.bd/" target="_blank" rel="noreferrer" className="text-blue-700 underline">{t("officialLaws")}</a></p></div>}
        {!closed && shown.length === 0 && !chat.isPending && (mode === "website"
          ? <div className="flex flex-col items-start gap-2"><button type="button" onClick={() => ask(t("askWebsite"))} className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-left text-blue-900 hover:bg-blue-100">{t("askWebsite")}</button></div>
          : <div className="text-sm text-gray-700"><p className="font-medium">{t("legalSections")}</p><ul className="list-disc ml-5">{sections.map((s) => <li key={s.number}>{s.title} § {s.number}: {s.topic}</li>)}</ul></div>)}
        {shown.map((turn, i) => (
          <article key={i} className="space-y-3">
            <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2 text-white">{turn.question}</p>
            {turn.help?.map((h) => <div key={h.id}><p className="font-medium">{h.q[lang]}</p><p className="text-gray-800">{h.a[lang]}</p><Link to={h.to} className="text-blue-700 underline">{t("openIt")}</Link></div>)}
            {turn.help?.length === 0 && !turn.unsure && <p>{t("noHelpAnswer")} <Link to="/contact" className="text-blue-700 underline">{t("contact")}</Link></p>}
            {turn.problem && <p role="status" className="text-sm text-yellow-900">{t(turn.problem)}</p>}
            {turn.kind === "match" && (
              <>
                {turn.assumedAct && !turn.ai && <p className="text-sm text-yellow-900">{t("legalActAssumed")}</p>}
                <p className="text-xs font-semibold text-gray-600">{t(turn.ai ? "writtenByAi" : "foundInNotes")}</p>
                <p className="whitespace-pre-wrap leading-7 text-gray-800">{turn.answer}</p>
                {turn.sources.map((s) => (
                  <div key={s.number} className="rounded-lg border bg-gray-50 p-3 text-sm">
                    <p className="font-medium">{s.title}, {t("lawOf")} · § {s.number}</p>
                    <p className="text-gray-700">{s.review ? `${t("reviewedOn")} ${s.review.on}: ${s.review.by}` : t("notReviewed")}</p>
                    {s.urls.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer" className="mr-3 inline-flex items-center gap-1 text-blue-700 underline">bdlaws.minlaw.gov.bd <ExternalLink size={13} aria-hidden="true" /></a>)}
                  </div>
                ))}
                <p className="text-sm">{lawyer}</p>
              </>
            )}
            {turn.kind && turn.kind !== "match" && !turn.unsure && <p>{t(WHY_NOT[turn.kind])} {lawyer}</p>}
            {turn.unsure && (
              <div><p className="mb-2">{t("modeQuestion")}</p>
                <div className="flex flex-wrap gap-2">{["website", "legal"].map((name) => <button key={name} type="button" onClick={() => { setDraft(turn.question); pick(name); }} className="rounded-full border border-blue-600 px-3 py-1 text-blue-700 hover:bg-blue-50">{t(name === "website" ? "modeWebsite" : "modeLegal")}</button>)}</div>
              </div>
            )}
          </article>
        ))}
        {chat.isPending && <p className="text-blue-700">{t("loadingText")}</p>}
        {chat.isError && <p role="alert" className="text-red-700">{t("assistantFailed")}</p>}
      </div>

      <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        <textarea
          ref={field} rows={tall ? 2 : 1} maxLength={1200} value={draft} disabled={chat.isPending || closed}
          aria-label={t("yourQuestion")} placeholder={t("askPlaceholder")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
          className="min-w-0 flex-1 resize-none rounded-xl border p-3 focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
        />
        {shown.length > 0 && <button type="button" onClick={() => setTurns({ ...turns, [mode]: [] })} className="px-2 py-3 text-sm text-gray-600 underline">{t("clearChat")}</button>}
        <button aria-label={t("send")} disabled={!draft.trim() || chat.isPending || closed} className="rounded-xl bg-blue-600 p-3 text-white disabled:opacity-40"><Send size={20} aria-hidden="true" /></button>
      </form>
    </div>
  );
};

export default Assistant;
