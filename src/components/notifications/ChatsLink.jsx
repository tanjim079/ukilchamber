import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useTranslation } from "../../hooks/useTranslation";
import { useUnreadChats } from "../../hooks/useChats";
import UnreadBadge from "./UnreadBadge";

const ChatsLink = () => {
  const { t } = useTranslation();
  const unread = useUnreadChats();
  return (
    <Link to="/messages" aria-label={unread ? `${t("chats")}: ${unread} ${t("unreadCount")}` : t("chats")} className="relative p-2 rounded-full text-gray-700 hover:text-blue-600 hover:bg-blue-50">
      <MessageCircle className="w-6 h-6" aria-hidden="true" />
      <UnreadBadge count={unread} />
    </Link>
  );
};

export default ChatsLink;
