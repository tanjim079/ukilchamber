import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { getConsultations } from "../services/consultationService";
import { useNow } from "./useNow";

const NONE = [];

// The consultations of the signed-in person. `now` moves along, so a chat that ends
// while the page is open also ends on the page.
export function useConsultations() {
  const { user } = useAuth();

  const { data = NONE, dataUpdatedAt, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["consultations", user?.id],
    queryFn: getConsultations,
    enabled: !!user,
    staleTime: 0,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
    networkMode: "always",
  });

  const now = useNow(dataUpdatedAt);

  return {
    consultations: data,
    readAt: dataUpdatedAt,
    now,
    loading: isPending || (isError && isFetching && data === NONE),
    // Old rows stay on screen when a later refresh fails; the database still decides.
    failed: isError && data === NONE,
    reload: refetch,
  };
}
