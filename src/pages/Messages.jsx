import { useCallback, useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useOpenChat } from "../hooks/useOpenChat";
import { useTranslation } from "../hooks/useTranslation";
import StatusMessage from "../components/common/StatusMessage";

// Keeps old /messages links working by sending them to the real chat pages.
const Messages = () => {
  const { id: lawyerId } = useParams();
  const { isLawyer } = useAuth();

  if (lawyerId) return <OpenChat lawyerId={lawyerId} />;
  if (isLawyer) return <Navigate to="/dashboard" replace state={{ view: "messages" }} />;
  return <Navigate to="/client-messages" replace />;
};

const OpenChat = ({ lawyerId }) => {
  const { t } = useTranslation();
  const openConversation = useOpenChat();
  const [failed, setFailed] = useState(false);

  const open = useCallback(() => {
    setFailed(false);
    openConversation(lawyerId, { replace: true }).catch((err) => {
      console.error("Chat error:", err);
      setFailed(true);
    });
  }, [openConversation, lawyerId]);

  useEffect(open, [open]);

  if (failed)
    return (
      <StatusMessage className="text-center my-20" onRetry={open}>
        {t("chatOpenFailed")}
      </StatusMessage>
    );

  return <div className="text-center py-20">Loading chat...</div>;
};

export default Messages;
