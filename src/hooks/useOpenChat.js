import { useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { getOrCreateConversation } from "../services/chatService";

// Opens the real conversation with a lawyer, or the login page for a guest.
// Rejects when the conversation cannot be opened.
export function useOpenChat() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const opening = useRef(false);
  const userId = user?.id;
  const here = location.pathname + location.search;

  return useCallback(
    async (lawyerId, options) => {
      if (!userId) {
        navigate("/client-login", { state: { from: here } });
        return;
      }

      // A second click must not create a second conversation.
      if (opening.current) return;
      opening.current = true;

      try {
        const conversation = await getOrCreateConversation(userId, lawyerId);
        navigate(`/chat/${conversation.id}`, options);
      } finally {
        opening.current = false;
      }
    },
    [userId, navigate, here]
  );
}
