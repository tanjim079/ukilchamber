import { Link } from "react-router-dom";
import { useLanguage } from "../contexts/LanguageContext";
import { useTranslation } from "../hooks/useTranslation";
import { areaName } from "../data/specializations";
import { formatDate } from "../utils/formatDate";
import articles from "../data/articles";

const Blog = () => {
  const { language } = useLanguage();
  const { t } = useTranslation();
  const lang = language === "bn" ? "bn" : "en";
  return (
    <div className="max-w-3xl mx-auto py-10">
      <h1 className="text-3xl font-bold text-center mb-8">{t("blog")}</h1>
      {articles.length === 0 && (
        <div className="bg-white border rounded-lg p-6 text-center">
          <h2 className="text-xl font-semibold mb-2">{t("blogEmpty")}</h2>
          <p className="text-gray-600 mb-4">{t("blogEmptyText")}</p>
          <Link to="/lawyers" className="inline-block px-6 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700">{t("findLawyer")}</Link>
        </div>
      )}
      {articles.map((a) => (
        <article key={a.id} className="bg-white border rounded-lg p-6 mb-6">
          <p className="text-sm text-blue-700">{areaName(a.category, language)}</p>
          <h2 className="text-2xl font-semibold mb-2">{a.title[lang]}</h2>
          <p className="whitespace-pre-wrap text-gray-800">{a.content[lang]}</p>
          <p className="text-sm text-gray-600 mt-4">{t("reviewedOn")} {formatDate(a.review.on)}: {a.review.by}</p>
          <ul className="text-sm">{a.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline">{s.title}</a></li>)}</ul>
        </article>
      ))}
    </div>
  );
};

export default Blog;
