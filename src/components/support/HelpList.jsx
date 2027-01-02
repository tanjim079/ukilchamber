import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { HELP, TOPICS } from "../../data/help";
import { searchText } from "../../data/specializations";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";

// The questions and answers about the website, with search and topics
const HelpList = () => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const lang = language === "bn" ? "bn" : "en";
  const [search, setSearch] = useState("");
  const [topic, setTopic] = useState("all");
  const [open, setOpen] = useState(null);
  const words = searchText(search).split(" ").filter(Boolean);
  const items = HELP.filter((h) => (topic === "all" || h.topic === topic) && words.every((w) => searchText(`${h.q[lang]} ${h.a[lang]}`).includes(w)));

  return (
    <>
      <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchHelp")} aria-label={t("searchHelp")} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none mb-4" />
      <div className="flex flex-wrap gap-2 mb-6">
        {["all", ...TOPICS].map((name) => (
          <button key={name} type="button" aria-pressed={topic === name} onClick={() => setTopic(name)} className={`px-4 py-2 rounded-full font-medium ${topic === name ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>{t(`topic_${name}`)}</button>
        ))}
      </div>
      <div className="space-y-3">
        {items.map((h) => (
          <div key={h.id} className="bg-white border border-gray-200 rounded-lg">
            <button type="button" aria-expanded={open === h.id} aria-controls={`answer-${h.id}`} onClick={() => setOpen(open === h.id ? null : h.id)} className="w-full flex justify-between items-center gap-3 p-4 text-left hover:bg-gray-50 rounded-lg">
              <h3 className="font-medium text-gray-900">{h.q[lang]}</h3>
              <ChevronDownIcon className={`h-5 w-5 shrink-0 text-gray-500 transition-transform ${open === h.id ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {open === h.id && <div id={`answer-${h.id}`} className="px-4 pb-4 text-gray-700"><p>{h.a[lang]}</p><Link to={h.to} className="inline-block mt-2 text-blue-700 underline">{t("openIt")}</Link></div>}
          </div>
        ))}
        {items.length === 0 && <p role="status" className="text-center text-gray-600 py-6">{t("nothingInHelp")}</p>}
      </div>
    </>
  );
};

export default HelpList;
