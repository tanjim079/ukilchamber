import { useEffect, useState } from "react";

// The height that is really visible. On a phone the keyboard covers part of the page, and CSS does
// not know that everywhere.
export function useScreenHeight() {
  const [height, setHeight] = useState(() => window.visualViewport?.height || window.innerHeight);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const changed = () => { if (view.scale === 1) setHeight(view.height); }; // not while somebody zooms in
    view.addEventListener("resize", changed);
    return () => view.removeEventListener("resize", changed);
  }, []);
  return height;
}
