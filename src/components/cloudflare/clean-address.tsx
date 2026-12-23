"use client";

import { useLayoutEffect } from "react";

/**
 * CleanAddress removes the query, which holds Cloudflare's code, from the
 * address bar and the history. It runs before the session check, the first
 * request of the page. It uses the browser's own function, because the one of
 * Next.js keeps the query in `history.state`. Going back to this entry then
 * loads the page again, without the code.
 */
export function CleanAddress() {
  useLayoutEffect(() => {
    if (!window.location.search) return;
    History.prototype.replaceState.call(
      window.history,
      {},
      "",
      window.location.pathname,
    );
  }, []);
  return null;
}
