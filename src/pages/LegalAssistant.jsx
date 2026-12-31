import { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Scale, Send, RotateCcw, ExternalLink, ArrowUpRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { supabase } from '../services/supabaseClient';

import { recentHistory } from '../services/chatMemory';
import { findNotes } from '../services/leaseSearch';

const groq = import.meta.env.VITE_ASSISTANT_MODE === 'groq';
const localNotes = !groq && import.meta.env.VITE_ASSISTANT_MODE !== 'gemini';

async function ask(question, turns, userId) {
  if (localNotes) return findNotes(question);
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session || session.user.id !== userId) throw Error('401');
  const base =
    import.meta.env.VITE_ASSISTANT_URL ||
    (import.meta.env.DEV
      ? groq
        ? 'http://127.0.0.1:8001'
        : 'http://127.0.0.1:8000'
      : groq
        ? '/api'
        : '');
  if (!base) throw Error('503');
  const response = await fetch(base.replace(/\/$/, '') + (groq ? '/groq' : '/chat'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + session.access_token,
    },
    body: JSON.stringify({ question, history: recentHistory(turns) }),
    signal: AbortSignal.timeout(45000),
  });
  if (groq && [502, 503, 504].includes(response.status)) {
    return { ...findNotes(question), noteFallback: true };
  }
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}

export default function LegalAssistant() {
  const { user } = useAuth();
  return <Conversation key={user?.id || 'guest'} />;
}

function Conversation() {
  const { language } = useLanguage();
  const { user, loading } = useAuth();
  const t = (bn, en) => (language === 'bn' ? bn : en);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState([]);
  const log = useRef(null);
  const field = useRef(null);
  const chat = useMutation({
    mutationFn: (question) => ask(question, turns, user?.id),
    gcTime: 0,
    retry: false,
    onSuccess: (reply, question) => {
      setTurns((old) => [...old.slice(-19), { question, ...reply }]);
      setDraft('');
    },
  });
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [turns, chat.isPending]);
  const errors = {
    401: t('আবার লগইন করুন।', 'Please sign in again.'),
    429: t('এক মিনিট পরে চেষ্টা করুন।', 'Try again in a minute.'),
    503: t('এআই সেবা এখনও চালু হয়নি।', 'The assistant is not configured yet.'),
  };
  const examples = [
    t('ইজারা বলতে কী বোঝায়?', 'What is a lease?'),
    t('ধারা ১০৭ কী নিয়ে?', 'What does section 107 cover?'),
    t(
      'কৃষিজমির ইজারায় ধারা ১১৭ কেন গুরুত্বপূর্ণ?',
      'Why does section 117 matter for agricultural leases?'
    ),
  ];
  return (
    <section className="mx-auto max-w-3xl py-8 sm:py-12">
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <header className="flex items-center gap-3 bg-blue-950 px-5 py-4 text-white">
          <Scale className="shrink-0 text-blue-200" size={30} />
          <div className="flex-1">
            <h1 className="text-lg font-semibold">
              {localNotes
                ? t('আইন সহায়ক · নোট অনুসন্ধান', 'Legal Assistant · Note search')
                : t('এআই আইন সহায়ক', 'AI Legal Assistant')}
            </h1>
            <p className="text-xs text-blue-100">
              The Transfer of Property Act, 1882 · §§ 105–108, 117
            </p>
          </div>
          <button
            type="button"
            className="flex items-center gap-2 rounded-lg border border-blue-400/50 p-2 text-sm disabled:opacity-40"
            disabled={chat.isPending || (!turns.length && !draft)}
            onClick={() => {
              setTurns([]);
              setDraft('');
              chat.reset();
            }}
          >
            <RotateCcw size={16} />
            {t('মুছুন', 'Clear')}
          </button>
        </header>
        {!localNotes && user && (
          <p className="bg-blue-50 px-5 py-2 text-xs leading-5 text-blue-900">
            {t(
              'আগের উত্তরের সূত্র ধরে প্রশ্ন করতে পারেন। মুছুন চাপলে বা পেজ রিফ্রেশ করলে এই চ্যাটের স্মৃতি মুছে যাবে।',
              'You can ask follow-up questions. Clear or refresh to forget this conversation.'
            )}
          </p>
        )}
        <div
          ref={log}
          role="log"
          aria-live="polite"
          className="min-h-80 max-h-[54vh] overflow-y-auto p-5 sm:p-7 space-y-5 break-words"
        >
          {!turns.length && !chat.isPending && (
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                {t('ইজারা সম্পর্কে কী জানতে চান?', 'What would you like to know about leases?')}
              </h2>
              <p className="mb-5 mt-2 text-sm text-gray-600">
                {t(
                  'ধারা নম্বর বা বিষয় লিখুন। পাঁচটি ধারার শিক্ষামূলক নোট থেকে প্রাসঙ্গিক তথ্য দেখানো হবে।',
                  'Enter a section number or topic to search Bengali study notes on five sections.'
                )}
              </p>
              {examples.map((q) => (
                <button
                  key={q}
                  onClick={() => {
                    setDraft(q);
                    field.current?.focus();
                  }}
                  className="mb-2 flex w-full items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-left text-blue-900 hover:bg-blue-100"
                >
                  {q}
                  <ArrowUpRight size={17} />
                </button>
              ))}
            </div>
          )}
          {turns.map(({ question, answer, sources, noteFallback }, i) => (
            <article key={i} className="space-y-4">
              <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-blue-600 px-4 py-3 text-white">
                {question}
              </p>
              {noteFallback && (
                <p role="status" className="text-sm text-amber-800">
                  {t(
                    'এআই এখন সংযুক্ত নেই। নিচে শুধু সংরক্ষিত নোটের অনুসন্ধান দেখানো হচ্ছে।',
                    'AI unavailable. Showing matches from the saved notes only.'
                  )}
                </p>
              )}
              <p className="whitespace-pre-wrap leading-7 text-gray-800">
                {answer ||
                  t(
                    'এই প্রশ্নের জন্য নোটে যথেষ্ট তথ্য নেই। এখানে শুধু সম্পত্তি হস্তান্তর আইনের ১০৫–১০৮ ও ১১৭ ধারার নোট আছে।',
                    'These notes only cover sections 105–108 and 117 of the Transfer of Property Act. They do not cover this question.'
                  )}
              </p>
              {sources.map((s) => (
                <details key={s.number} className="rounded-lg border bg-gray-50 p-3 text-sm">
                  <summary className="cursor-pointer font-medium text-blue-800">
                    {s.title} · § {s.number}
                  </summary>
                  {!localNotes && !noteFallback && <p className="my-2">{s.note}</p>}
                  <div className="flex flex-wrap gap-3 text-gray-600">
                    {t('উৎস দেখা হয়েছে', 'Source checked')} {s.checked}
                    {s.urls.map((url) => (
                      <a
                        key={url}
                        className="inline-flex items-center gap-1 text-blue-700 underline"
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        BD Laws ({new URL(url).searchParams.get('lang') || 'source'})
                        <ExternalLink size={13} />
                      </a>
                    ))}
                  </div>
                </details>
              ))}
            </article>
          ))}
          {chat.isPending && (
            <>
              <p className="text-right">{chat.variables}</p>
              <p className="animate-pulse text-blue-700">
                {t('ধারা মিলিয়ে দেখছি…', 'Checking the notes…')}
              </p>
            </>
          )}
          {chat.isError && (
            <p role="alert" className="text-red-700">
              {errors[chat.error.message] ||
                t('সংযোগ করা যায়নি। আবার চেষ্টা করুন।', 'Could not connect. Please retry.')}
            </p>
          )}
        </div>
        <div className="border-t p-4">
          {user ? (
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim() && !chat.isPending) chat.mutate(draft.trim());
              }}
            >
              <textarea
                ref={field}
                aria-label={t('প্রশ্ন', 'Question')}
                placeholder={t('আপনার প্রশ্ন লিখুন…', 'Ask a question…')}
                className="min-w-0 flex-1 resize-none rounded-xl border p-3 focus:ring-2 focus:ring-blue-500"
                rows={2}
                maxLength={1200}
                value={draft}
                disabled={chat.isPending}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.form.requestSubmit();
                  }
                }}
              />
              <button
                aria-label={t('পাঠান', 'Send')}
                disabled={!draft.trim() || chat.isPending}
                className="rounded-xl bg-blue-600 p-4 text-white disabled:opacity-40"
              >
                <Send size={20} />
              </button>
            </form>
          ) : (
            !loading && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {t('প্রশ্ন করতে লগইন করুন', 'Sign in to ask')}
                <Link className="rounded-lg bg-blue-600 px-4 py-2 text-white" to="/client-login">
                  {t('সেবাগ্রহীতা', 'Client')}
                </Link>
                <Link className="font-medium text-blue-700" to="/lawyer-login">
                  {t('আইনজীবী', 'Lawyer')}
                </Link>
              </div>
            )
          )}
          <p className="mt-3 text-xs leading-5 text-gray-600">
            {localNotes
              ? t(
                  'এই ব্রাউজারেই নোট খোঁজা হয়। এটি আইনি পরামর্শ নয়। সরকারি লিংকে বর্তমান আইন যাচাই করুন।',
                  'Notes are searched in this browser. Verify current law using the official links. This is not legal advice.'
                )
              : t(
                  (groq
                    ? 'প্রশ্ন ও আগের সর্বোচ্চ ৪টি প্রশ্নোত্তরের অংশ Groq-এ যাবে।'
                    : 'প্রশ্ন ও আগের সর্বোচ্চ ৪টি প্রশ্নোত্তরের অংশ Gemini-তে যাবে।') +
                    ' ব্যক্তিগত তথ্য দেবেন না। এটি আইনি পরামর্শ নয়। বর্তমান আইন সরকারি উৎসে যাচাই করুন।',
                  (groq
                    ? 'Your question and excerpts from up to four prior exchanges go to Groq.'
                    : 'Your question and excerpts from up to four prior exchanges go to Gemini.') +
                    ' Omit personal information. This is not legal advice. Verify current law with official sources.'
                )}
          </p>
        </div>
      </div>
    </section>
  );
}
