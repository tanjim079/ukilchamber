import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import LawyerSearch from "../components/lawyers/LawyerSearch";
import LawyerCard from "../components/lawyers/LawyerCard";
import Pagination from "../components/common/Pagination";
import { LawyerCardSkeleton } from "../components/common/Skeleton";
import StatusMessage from "../components/common/StatusMessage";
import { useTranslation } from "../hooks/useTranslation";
import { SPECIALIZATIONS } from "../data/specializations";
import { EXPERIENCE, FEES, filterLawyers } from "../utils/filterLawyers";
import { getLawyers } from "../services/supabaseApi";

// One shared array: a new [] on every render would change the memo below each time.
const NO_LAWYERS = [];
const SIZES = [10, 25, 50, 100];

// Search, filters and page live in the address: a refresh, the back button and a shared link show
// the same list. What the address says and this page does not know counts as "no filter".
const LawyerList = () => {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => {
    const one = (name, allowed) => (allowed.includes(params.get(name)) ? params.get(name) : "");
    return { search: params.get("q") || "", area: one("area", SPECIALIZATIONS.map((s) => s.id)), experience: one("experience", Object.keys(EXPERIENCE)), fee: one("fee", Object.keys(FEES)) };
  }, [params]);
  const size = SIZES.includes(Number(params.get("size"))) ? Number(params.get("size")) : 10;

  const { data: lawyers = NO_LAWYERS, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["lawyers"],
    queryFn: getLawyers,
    retry: 1,
    networkMode: "always", // fail visibly when offline instead of waiting forever
  });
  const loading = isPending || (isError && isFetching);
  const found = useMemo(() => filterLawyers(lawyers, filters), [lawyers, filters]);
  const pages = Math.max(1, Math.ceil(found.length / size));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get("page"))) || 1));

  const go = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
    setParams(next);
  };

  return (
    <div className="container mx-auto sm:px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-4">{t("searchTitle")}</h1>
        <LawyerSearch key={JSON.stringify(filters)} filters={filters} onSearch={({ search, area, experience, fee }) => go({ q: search.trim(), area, experience, fee, page: null })} />
      </div>

      {!loading && !isError && <p role="status" className="sr-only">{found.length ? `${t("lawyersFound")}: ${found.length}` : t("noLawyersFound")}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {loading
          ? Array.from({ length: 6 }).map((_, index) => <LawyerCardSkeleton key={index} />)
          : found.slice((page - 1) * size, page * size).map((lawyer) => <LawyerCard key={lawyer.id} lawyer={lawyer} />)}
      </div>

      {isError && !loading && <StatusMessage className="text-center mb-8" onRetry={() => refetch()}>{t("lawyersLoadFailed")}</StatusMessage>}
      {!loading && !isError && found.length === 0 && (
        <div className="text-center py-12">
          <h2 className="text-xl font-semibold text-gray-600 mb-2">{t("noLawyersFound")}</h2>
          {lawyers.length > 0 && <p className="text-gray-500">{t("adjustSearch")}</p>}
        </div>
      )}
      {found.length > 0 && (
        <Pagination
          currentPage={page}
          totalPages={pages}
          totalItems={found.length}
          pageSize={size}
          onPageChange={(n) => go({ page: n > 1 && n })}
          onPageSizeChange={(n) => go({ size: n !== 10 && n, page: null })}
        />
      )}
    </div>
  );
};

export default LawyerList;
