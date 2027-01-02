import { Link } from "react-router-dom";
import { BookOpenIcon, ChatBubbleLeftRightIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import HelpList from "./HelpList";
import { useTranslation } from "../../hooks/useTranslation";

const HelpCenter = () => {
  const { t } = useTranslation();
  const cards = [
    ["/legal-assistant", ChatBubbleLeftRightIcon, "assistantTitle", "helpAssistantText"],
    ["/legal-resources", BookOpenIcon, "helpResources", "helpResourcesText"],
    ["/contact", EnvelopeIcon, "contactTitle", "helpContactText"],
  ];
  return (
    <div className="max-w-4xl mx-auto py-10">
      <h1 className="text-3xl md:text-4xl font-bold text-center text-gray-900 mb-8">{t("helpTitle")}</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        {cards.map(([to, Icon, title, text]) => (
          <Link key={to} to={to} className="bg-white p-6 rounded-lg border shadow-sm hover:shadow-md transition">
            <Icon className="h-8 w-8 text-blue-600 mb-3" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-gray-900">{t(title)}</h2>
            <p className="text-gray-600">{t(text)}</p>
          </Link>
        ))}
      </div>
      <h2 className="text-2xl font-bold text-gray-900 mb-4">{t("faqTitle")}</h2>
      <HelpList />
      <div className="text-center mt-10">
        <h2 className="text-xl font-semibold mb-3">{t("stillNeedHelp")}</h2>
        <Link to="/contact" className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700">{t("contactTitle")}</Link>
      </div>
    </div>
  );
};

export default HelpCenter;
