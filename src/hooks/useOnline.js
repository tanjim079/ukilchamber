import { useSyncExternalStore } from "react";

const listen = (changed) => {
  window.addEventListener("online", changed);
  window.addEventListener("offline", changed);
  return () => { window.removeEventListener("online", changed); window.removeEventListener("offline", changed); };
};
export const useOnline = () => useSyncExternalStore(listen, () => navigator.onLine);
