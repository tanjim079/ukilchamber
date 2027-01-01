import { useSearchParams } from "react-router-dom";

const SIZES = [10, 25, 50, 100];

// Search, filter and page of an admin list live in the address, so a refresh, the back
// button and a shared link show the same list.
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const number = Math.max(1, Math.trunc(Number(params.get("page"))) || 1);
  const size = SIZES.includes(Number(params.get("size"))) ? Number(params.get("size")) : 10;

  const set = (changes) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next);
  };

  return {
    search: params.get("q") || "",
    status: params.get("status") || "",
    get: (key) => params.get(key) || "",
    setFilter: (key, value) => set({ [key]: value, page: null }),
    clear: () => setParams({}),
    pager: { number, size, onPage: (page) => set({ page: page > 1 && page }), onSize: (n) => set({ size: n, page: null }) },
    setSearch: (q) => set({ q, page: null }),
    setStatus: (status) => set({ status, page: null }),
  };
}
