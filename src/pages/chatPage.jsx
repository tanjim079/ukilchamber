import { useParams, useNavigate } from "react-router-dom";
import ChatInterface from "../components/chat/ChatInterface";
import { supabase } from "../services/supabaseClient";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import StatusMessage from "../components/common/StatusMessage";
import { useCallback, useEffect, useState } from "react";

const ChatPage = () => {

  const { id } = useParams();
  const navigate = useNavigate();

  const { user } = useAuth();
  const { t } = useTranslation();
  const userId = user.id;

  const [conversation,setConversation] = useState(null);
  // loading, ready, missing or failed
  const [status,setStatus] = useState("loading");

  const loadConversation = useCallback(async () => {

    setStatus("loading");

    const { data, error } = await supabase
      .from("conversations")
      .select(`
        client_id,
        lawyer_id,
        clients(first_name,last_name),
        lawyers(first_name,last_name)
      `)
      .eq("id",id)
      .maybeSingle();

    if(error){
      console.error(error);
      setStatus("failed");
      return;
    }

    const isMember = data && [data.client_id,data.lawyer_id].includes(userId);

    setConversation(data);
    setStatus(isMember ? "ready" : "missing");

  },[id,userId]);

  useEffect(()=>{

    loadConversation();

  },[loadConversation]);

  if(status === "loading"){

    return(
      <div className="p-10 text-center">
        Loading chat...
      </div>
    );

  }

  const other = userId === conversation?.client_id
    ? conversation?.lawyers
    : conversation?.clients;

  const chatName = `${other?.first_name || ""} ${other?.last_name || ""}`;

  return(

    <div className="max-w-4xl mx-auto p-4">

      {/* TOP BAR */}

      <div className="flex items-center justify-between mb-4">

        <button
          onClick={()=>navigate(-1)}
          className="bg-gray-200 px-4 py-2 rounded hover:bg-gray-300"
        >
          ← Back
        </button>

      </div>

      {status === "failed" && (
        <StatusMessage onRetry={loadConversation}>{t("loadFailed")}</StatusMessage>
      )}

      {status === "missing" && (
        <StatusMessage>{t("chatNotFound")}</StatusMessage>
      )}

      {/* CHAT CARD */}

      {status === "ready" && (
      <div className="bg-white border rounded-lg shadow">

        {/* CHAT HEADER */}

        <div className="flex justify-between items-center border-b px-4 py-3">

          <h2 className="font-semibold text-lg">
            Chat
          </h2>

          {/* NAME HERE */}

          <div className="font-medium text-gray-700">
            {chatName}
          </div>

        </div>

        {/* CHAT BODY */}

        <div className="p-4">

          <ChatInterface
            conversationId={id}
            userId={userId}
            conversation={conversation}
          />

        </div>

      </div>
      )}

    </div>

  );

};

export default ChatPage;
