import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import LawyerSearch from "../components/lawyers/LawyerSearch";
import LawyerCard from "../components/lawyers/LawyerCard";
import Pagination from "../components/common/Pagination";
import { LawyerCardSkeleton } from "../components/common/Skeleton";
import { useNotification } from "../contexts/NotificationContext";
import StatusMessage from "../components/common/StatusMessage";
import { useTranslation } from "../hooks/useTranslation";
import { filterLawyers } from "../utils/filterLawyers";
import { getLawyers } from "../services/supabaseApi";
import { getOrCreateConversation } from "../services/chatService";

import { useQuery } from '@tanstack/react-query';

// One shared array: a new [] on every render would change the memo below each time.
const NO_LAWYERS = [];

const LawyerList = () => {

  const navigate = useNavigate();
  const { addNotification } = useNotification();

  const { t } = useTranslation();

  const [filters, setFilters] = useState({});
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: lawyers = NO_LAWYERS, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['lawyers'],
    queryFn: getLawyers,
    retry: 1,
    networkMode: 'always', // fail visibly when offline instead of waiting forever
  });

  const loading = isPending || (isError && isFetching);

  const filteredLawyers = useMemo(() => filterLawyers(lawyers, filters), [lawyers, filters]);

  // -----------------------------
  // CHAT OPEN FUNCTION
  // -----------------------------

  const openChat = async (lawyerId) => {

    try {

      const conversationId = await getOrCreateConversation(lawyerId);

      navigate(`/chat?conversation=${conversationId}`);

    } catch (err) {

      console.error("Chat error:", err);

      addNotification({
        type: "error",
        title: "Chat Error",
        message: "Failed to open chat"
      });

    }

  };

  // -----------------------------
  // SEARCH FILTER
  // -----------------------------

  const handleSearch = (searchData) => {

    setFilters(searchData);
    setCurrentPage(1);

  };

  // -----------------------------
  // PAGINATION
  // -----------------------------

  const totalItems = filteredLawyers.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;

  const currentLawyers = filteredLawyers.slice(startIndex, endIndex);

  return (

    <div className="container mx-auto px-4 py-8">

      <div className="mb-8">

        <h1 className="text-3xl font-bold mb-4">
          Find a Lawyer
        </h1>

        <LawyerSearch onSearch={handleSearch} />

      </div>

      {/* LAWYERS GRID */}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">

        {loading
          ? Array.from({ length: 6 }).map((_, index) => (
              <LawyerCardSkeleton key={index} />
            ))
          : currentLawyers.map((lawyer) => (
              <LawyerCard
                key={lawyer.id}
                lawyer={lawyer}
                onMessage={() => openChat(lawyer.id)}
              />
            ))}

      </div>

      {isError && !loading && (

        <StatusMessage className="text-center mb-8" onRetry={() => refetch()}>
          {t("lawyersLoadFailed")}
        </StatusMessage>

      )}

      {!loading && !isError && filteredLawyers.length === 0 && (

        <div className="text-center py-12">

          <h3 className="text-xl font-semibold text-gray-600 mb-2">
            No lawyers found
          </h3>

          <p className="text-gray-500">
            Try adjusting your search criteria
          </p>

        </div>

      )}

      {filteredLawyers.length > 0 && (

        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />

      )}

    </div>

  );

};

export default LawyerList;
