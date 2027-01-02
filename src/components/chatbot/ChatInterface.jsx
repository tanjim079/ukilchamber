import Assistant from "./Assistant";
import { useTranslation } from "../../hooks/useTranslation";
import "./chat-interface.css";

// The assistant in the corner of every public page
function ChatInterface({ onClose }) {
  const { t } = useTranslation();
  return (
    <section aria-label={t("assistantTitle")} className="chat-container z-50">
      <div className="chat-header flex justify-between items-center">
        <div className="header-title">
          <div className="bot-avatar" aria-hidden="true">মু</div>
          <h2>{t("assistantTitle")}</h2>
        </div>
        <button type="button" onClick={onClose} className="close-button" aria-label={t("closeThis")}>✕</button>
      </div>
      <Assistant />
    </section>
  );
}

export default ChatInterface;
