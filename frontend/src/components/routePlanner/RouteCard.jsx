import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { formatDateLong, formatDuration, formatTime } from '../../utils/formatDate';
import { formatPrice } from '../../utils/formatPrice';
import { DelaySourceBadge } from './DelaySourceBadge';

export function RouteCard({ priority, route, delaySource, selected, onSelect }) {
  const direct = route.found && route.segments.length === 1;

  return (
    <article
      aria-label={`${priority} route`}
      className={cn('glass p-4 flex flex-col gap-3', selected && 'border-[#f59e0b] glow-gold')}
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-white capitalize">{priority}</h3>
        <DelaySourceBadge source={delaySource} />
      </header>

      {!route.found ? (
        <p className="text-sm text-slate-400">{route.explanation}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ['Duration', formatDuration(route.totals.total_time_minutes)],
              ['Price', formatPrice(route.totals.total_price)],
              ['Expected delay', `${route.totals.expected_delay_minutes} min`],
              ['Transfers', route.totals.transfers],
            ].map(([term, detail]) => (
              <div key={term}>
                <dt className="text-[11px] uppercase tracking-wide text-slate-500">{term}</dt>
                <dd className="font-semibold text-white">{detail}</dd>
              </div>
            ))}
          </dl>

          <p className="text-xs text-slate-500">{formatDateLong(route.segments[0].departure)}</p>
          <ol className="space-y-1.5 text-xs text-slate-300">
            {route.segments.map((s) => (
              <li key={s.journey_id} className="border-l-2 border-[rgba(0,229,255,0.35)] pl-2">
                {s.wait_before_minutes > 0 && (
                  <span className="block text-[#c084fc]">
                    Wait {s.wait_before_minutes} min at {s.from_city}
                  </span>
                )}
                <span className="font-semibold text-white">
                  {s.from_city} → {s.to_city}
                </span>
                <span className="block text-slate-400">
                  {formatTime(s.departure)}–{formatTime(s.arrival)} · {s.train_number} ({s.train_type}) · ~
                  {s.expected_delay} min delay
                </span>
                <span className="block text-slate-500">
                  {formatPrice(s.price)} · {s.available_seats} seats free
                </span>
              </li>
            ))}
          </ol>

          <p className="text-xs leading-relaxed text-slate-400">{route.explanation}</p>
        </>
      )}

      <footer className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className="btn-cyan px-3 py-1.5 text-xs"
        >
          {selected ? 'Shown on map' : 'Show on map'}
        </button>
        {route.found && (
          <Link to={`/journeys/${route.segments[0].journey_id}`} className="btn-gold px-3 py-1.5 text-xs">
            {direct ? 'Book this journey' : 'Book first leg'}
          </Link>
        )}
      </footer>
    </article>
  );
}
