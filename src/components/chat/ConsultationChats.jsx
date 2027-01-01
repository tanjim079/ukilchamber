import { useConsultations } from "../../hooks/useConsultations";
import { useTranslation } from "../../hooks/useTranslation";
import StatusMessage from "../common/StatusMessage";
import ChatStatus from "./ChatStatus";

// The list of chats, one per consultation, for a client as well as a lawyer.
const ConsultationChats = () => {
  const { t } = useTranslation();
  const { consultations, readAt, now, loading, failed, reload } = useConsultations();
  const chats = consultations.filter((c) => c.conversation_id).reverse(); // latest appointment first

  if (loading) return <div className="p-10 text-center">{t("loadingText")}</div>;
  if (failed) return <StatusMessage onRetry={reload}>{t("loadFailed")}</StatusMessage>;
  if (chats.length === 0) return <StatusMessage type="info">{t("noChatsYet")}</StatusMessage>;

  return (
    <div className="space-y-4">
      {chats.map((c) => (
        <div key={c.conversation_id} className="border rounded-lg p-4 flex flex-wrap justify-between items-center gap-3 hover:shadow transition">
          <div>
            <p className="font-semibold text-lg">{c.other_name || t(c.side === "Client" ? "roleLawyer" : "roleClient")}</p>
            <p className="text-sm text-gray-500">
              {c.booking_date ? `${t("consultationOn")} ${c.booking_date}, ${c.booking_time}` : t("earlierConversation")}
            </p>
          </div>
          <ChatStatus row={c} readAt={readAt} now={now} />
        </div>
      ))}
    </div>
  );
};

export default ConsultationChats;
