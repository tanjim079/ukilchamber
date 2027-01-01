import { useEffect, useState } from "react";

// The time, once per second, never earlier than `readAt`.
export function useNow(readAt = 0) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(now, readAt);
}
