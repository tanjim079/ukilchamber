import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../contexts/AuthContext";
import { getNotifications, readNotifications } from "../services/bookingService";

// One query per page and size, shared by the bell and the page. Asks again every minute:
// nothing here depends on a live connection.
export function useNotifications(number = 1, size = 10) {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications", user?.id, number, size],
    queryFn: () => getNotifications(number, size),
    enabled: !!user && !!role,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: false,
    networkMode: "always",
  });
  const markRead = async (id) => {
    try {
      await readNotifications(id);
    } catch (err) {
      console.error(err); // it stays unread, which is the truth
    }
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };
  return { ...query, markRead };
}
