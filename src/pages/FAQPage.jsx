import { Helmet } from "react-helmet";
import HelpList from "../components/support/HelpList";
import { HELP } from "../data/help";
import { useLanguage } from "../contexts/LanguageContext";
import { useTranslation } from "../hooks/useTranslation";

const FAQPage = () => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const lang = language === "bn" ? "bn" : "en";
  return (
    <div className="max-w-3xl mx-auto py-10">
      <Helmet>
        <title>{`${t("faqTitle")} | Ukil Chamber`}</title>
        <meta name="description" content={t("faqIntro")} />
        <script type="application/ld+json">
          {JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: HELP.map((h) => ({ "@type": "Question", name: h.q[lang], acceptedAnswer: { "@type": "Answer", text: h.a[lang] } })) })}
        </script>
      </Helmet>
      <h1 className="text-3xl md:text-4xl font-bold text-center text-gray-900 mb-3">{t("faqTitle")}</h1>
      <p className="text-center text-gray-600 mb-8">{t("faqIntro")}</p>
      <HelpList />
    </div>
  );
};

export default FAQPage;
