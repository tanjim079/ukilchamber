import { Scale } from "lucide-react";
import Assistant from "../components/chatbot/Assistant";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";

export default function LegalAssistant() {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <section className="mx-auto max-w-3xl py-8 sm:py-12">
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm flex flex-col">
        <header className="flex items-center gap-3 bg-blue-950 px-5 py-4 text-white">
          <Scale className="shrink-0 text-blue-200" size={30} aria-hidden="true" />
          <h1 className="text-lg font-semibold">{t("assistantTitle")}</h1>
        </header>
        {/* Another account starts with an empty window. */}
        <Assistant key={user?.id || "guest"} tall />
      </div>
    </section>
  );
}
