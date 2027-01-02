import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { EnvelopeIcon, MapPinIcon, PaperAirplaneIcon, PhoneIcon } from "@heroicons/react/24/outline";
import { Facebook } from "lucide-react";
import StatusMessage from "../components/common/StatusMessage";
import { CONTACT, phoneLink } from "../data/contact";
import { useLanguage } from "../contexts/LanguageContext";
import { useTranslation } from "../hooks/useTranslation";
import { getContactForm, sendContact } from "../services/contactService";

const EMPTY = { name: "", email: "", subject: "", message: "", website: "" };
// Same limits as submit_contact in the database, which decides
const PROBLEMS = {
  name: (v) => v.length >= 1 && v.length <= 100,
  email: (v) => v.length <= 254 && /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;".]+$/.test(v),
  subject: (v) => v.length >= 1 && v.length <= 150,
  message: (v) => v.length >= 10 && v.length <= 3000,
};
const WORDS = { name: "contactNameProblem", email: "contactEmailProblem", subject: "contactSubjectProblem", message: "contactMessageProblem" };
const REFUSALS = { contact_closed: "contactClosed", contact_too_many: "contactTooMany" };

const ContactForm = ({ onClosed }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [form, setForm] = useState(EMPTY);
  const [problems, setProblems] = useState({});
  const [state, setState] = useState("idle"); // idle, sending, saved
  const [error, setError] = useState(null);
  const [ref, setRef] = useState("");
  const attempt = useRef(null); // { key, text }: the same key while the text is the same
  const busy = useRef(false); // also stops a second click before the page has changed
  const fields = useRef(null), done = useRef(null);
  useEffect(() => { if (state === "saved") done.current?.focus(); }, [state]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy.current) return;
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
    const wrong = Object.fromEntries(Object.keys(PROBLEMS).filter((k) => !PROBLEMS[k](clean[k])).map((k) => [k, WORDS[k]]));
    setProblems(wrong);
    setError(null);
    if (Object.keys(wrong).length) return fields.current.elements[Object.keys(wrong)[0]].focus();
    const text = JSON.stringify(clean);
    if (attempt.current?.text !== text) attempt.current = { key: crypto.randomUUID(), text };
    busy.current = true;
    setState("sending");
    try {
      const saved = await sendContact({ ...clean, language }, attempt.current.key);
      if (!saved?.ref) throw new Error("no_ref");
      setRef(saved.ref);
      setForm(EMPTY);
      attempt.current = null;
      setState("saved");
    } catch (err) {
      const field = /^contact_(name|email|subject|message)$/.exec(err?.message)?.[1];
      if (field) { setProblems({ [field]: WORDS[field] }); fields.current.elements[field].focus(); }
      else setError(REFUSALS[err?.message] || "contactNotSent");
      if (err?.message === "contact_closed") onClosed();
      setState("idle");
    } finally {
      busy.current = false;
    }
  };

  if (state === "saved")
    return (
      <div ref={done} tabIndex={-1} className="outline-none">
        <StatusMessage type="success"><p>{t("contactSaved")}: <b className="select-all">{ref}</b></p><p className="mt-2">{t("contactSavedText")}</p></StatusMessage>
        <button type="button" onClick={() => setState("idle")} className="mt-4 text-blue-700 underline">{t("contactAnother")}</button>
      </div>
    );

  const field = (name, label, props) => {
    const Input = name === "message" ? "textarea" : "input";
    return (
      <div>
        <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">{t(label)}</label>
        <Input
          id={name}
          name={name}
          required
          value={form[name]}
          disabled={state === "sending"}
          onChange={(e) => { setForm({ ...form, [name]: e.target.value }); setProblems({ ...problems, [name]: undefined }); }}
          aria-invalid={!!problems[name]}
          aria-describedby={[problems[name] && `${name}-problem`, name === "message" && "message-count"].filter(Boolean).join(" ") || undefined}
          className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-gray-100 ${problems[name] ? "border-red-500" : "border-gray-300"}`}
          {...props}
        />
        {name === "message" && <p id="message-count" className="text-xs text-gray-600 text-right">{form.message.trim().length} / 3000 {t("charactersUsed")}</p>}
        {problems[name] && <p id={`${name}-problem`} className="text-sm text-red-700">{t(problems[name])}</p>}
      </div>
    );
  };
  return (
    <form ref={fields} onSubmit={submit} noValidate className="space-y-4">
      <StatusMessage type="warning">{t("contactWarning")}</StatusMessage>
      {field("name", "contactName", { autoComplete: "name", maxLength: 100 })}
      {field("email", "contactEmail", { type: "email", autoComplete: "email", maxLength: 254 })}
      {field("subject", "contactSubject", { maxLength: 150 })}
      {field("message", "contactMessage", { rows: 6, maxLength: 3200 })}
      {/* People do not see this field; programs fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px]"><label>Website<input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label></div>
      {error && <StatusMessage>{t(error)}</StatusMessage>}
      <button type="submit" disabled={state === "sending"} className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
        {t(state === "sending" ? "sending" : "contactSend")}<PaperAirplaneIcon className="h-5 w-5" aria-hidden="true" />
      </button>
    </form>
  );
};

const ContactPage = () => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [closed, setClosed] = useState(false);
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["contact-form"], queryFn: getContactForm, retry: false, staleTime: 0, networkMode: "always" });
  const ways = [
    [MapPinIcon, "ourAddress", CONTACT.address[language === "bn" ? "bn" : "en"]],
    [EnvelopeIcon, "emailUs", CONTACT.email, `mailto:${CONTACT.email}`],
    [PhoneIcon, "callUs", CONTACT.phone, phoneLink],
    [Facebook, "followUs", "Ukil Chamber", CONTACT.facebook],
  ];
  return (
    <div className="py-10">
      <div className="text-center mb-10">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-3">{t("contactTitle")}</h1>
        <p className="text-lg text-gray-600">{t("contactIntro")}</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <ul className="bg-white rounded-xl shadow p-6 md:p-8 space-y-6 self-start">
          {ways.map(([Icon, key, text, to]) => (
            <li key={key} className="flex items-start gap-4">
              <Icon className="h-6 w-6 text-blue-600 mt-1 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-semibold text-gray-900">{t(key)}</h2>
                {to ? <a href={to} {...(to.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })} className="text-blue-700 hover:underline break-words">{text}</a> : <p className="text-gray-600">{text}</p>}
              </div>
            </li>
          ))}
        </ul>
        <section className="bg-white rounded-xl shadow p-6 md:p-8 relative overflow-hidden">
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">{t("sendUsMessage")}</h2>
          {isPending ? <p className="text-gray-500">{t("loadingText")}</p>
            : isError ? <StatusMessage onRetry={refetch}>{t("contactLoadFailed")}</StatusMessage>
            : data?.open && !closed ? <ContactForm onClosed={() => setClosed(true)} />
            : <StatusMessage type="info">{t("contactClosed")}</StatusMessage>}
        </section>
      </div>
    </div>
  );
};

export default ContactPage;
