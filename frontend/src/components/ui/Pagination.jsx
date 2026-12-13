import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({ page, totalPages, setPage }) {
  if (totalPages <= 1) return null;
  const btn = 'w-9 h-9 rounded-lg glass border border-white/10 flex items-center justify-center hover:border-[rgba(0,229,255,0.3)] transition-all disabled:opacity-40';
  return (
    <div className="flex items-center justify-center gap-3 mt-4">
      <button className={btn} disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
        <ChevronLeft className="w-4 h-4 text-slate-400" />
      </button>
      <span className="text-slate-400 text-sm">Page {page} of {totalPages}</span>
      <button className={btn} disabled={page === totalPages} onClick={() => setPage(page + 1)} aria-label="Next page">
        <ChevronRight className="w-4 h-4 text-slate-400" />
      </button>
    </div>
  );
}
