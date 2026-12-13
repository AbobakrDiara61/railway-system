import { useEffect, useState } from 'react';

/** Client-side paging of an already-filtered list; jumps back to page 1 when the list changes size. */
export function usePagination(items, pageSize) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => { setPage(1); }, [items.length]);

  const current = Math.min(page, totalPages);
  return {
    page: current,
    totalPages,
    setPage,
    pageItems: items.slice((current - 1) * pageSize, current * pageSize),
  };
}
