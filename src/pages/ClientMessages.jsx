import { useNavigate } from "react-router-dom";
import ConsultationChats from "../components/chat/ConsultationChats";
import { useTranslation } from "../hooks/useTranslation";

const ClientMessages = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="flex items-center justify-between gap-4 mb-6">
        <button onClick={() => navigate(-1)} className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300">
          ← {t("back")}
        </button>
        <h1 className="text-2xl font-bold">{t("myMessages")}</h1>
      </div>
      <ConsultationChats />
    </div>
  );
};

export default ClientMessages;
