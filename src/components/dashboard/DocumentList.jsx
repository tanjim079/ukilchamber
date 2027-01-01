import { useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import { getDocuments, openDocument } from "../../services/documentService";
import { formatDate } from "../../utils/formatDate";
import StatusMessage from "../common/StatusMessage";

const SIDE = { Client: "roleClient", Lawyer: "roleLawyer" };

// Every document of this lawyer's chats, newest first
const DocumentList = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [failed, setFailed] = useState(false);
  const [opening, setOpening] = useState(null);

  const { data, isPending, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ["chats", user.id, "documents"],
    queryFn: ({ pageParam }) => getDocuments(user.id, pageParam),
    initialPageParam: 0,
    getNextPageParam: (page) => page.next,
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });
  // A document that arrives in between moves the others down by one.
  const documents = [...new Map((data?.pages || []).flatMap((p) => p.rows).map((d) => [d.id, d])).values()];

  async function download(doc) {
    setFailed(false);
    setOpening(doc.id);
    try {
      await openDocument(doc, doc.file_name);
    } catch (err) {
      console.error("Document not opened:", err.name);
      setFailed(true);
    } finally {
      setOpening(null);
    }
  }

  if (isPending) return <div className="p-10 text-center">{t("loadingText")}</div>;
  if (isError && !data) return <StatusMessage onRetry={refetch}>{t("loadFailed")}</StatusMessage>;

  return (
    <div>
      <h2 className="text-xl font-semibold mb-4">{t("clientDocuments")}</h2>
      {failed && <StatusMessage className="mb-4">{t("documentNotOpened")}</StatusMessage>}
      {documents.length === 0 && <StatusMessage type="info">{t("noDocumentsYet")}</StatusMessage>}
      <ul className="divide-y border rounded empty:hidden">
        {documents.map((doc) => (
          <li key={doc.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium break-words [overflow-wrap:anywhere]">{doc.file_name}</p>
              <p className="text-sm text-gray-600">{doc.uploaded_by && `${t("uploadedBy")}: ${t(SIDE[doc.uploaded_by] || "otherPerson")} · `}{formatDate(doc.created_at, true)}</p>
            </div>
            <div className="flex gap-4">
              {doc.conversation_id && <Link to={`/chat/${doc.conversation_id}`} className="py-2 text-blue-700 underline">{t("openTheChat")}</Link>}
              <button type="button" onClick={() => download(doc)} disabled={opening === doc.id} aria-label={`${t("download")}: ${doc.file_name}`} className="py-2 text-blue-700 underline disabled:opacity-60">{t("download")}</button>
            </div>
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <button type="button" onClick={() => fetchNextPage()} disabled={isFetchingNextPage} className="block mx-auto mt-4 px-4 py-2 border rounded hover:bg-gray-100 disabled:opacity-60">
          {t(isFetchingNextPage ? "loadingText" : "showMore")}
        </button>
      )}
    </div>
  );
};

export default DocumentList;
