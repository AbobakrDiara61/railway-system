import { Link } from 'react-router-dom';
import { formatDuration, formatTime, formatDateLong } from '../../utils/formatDate';
import { formatPrice } from '../../utils/formatPrice';

/**
 * Every journey the search found that no other journey beats on duration,
 * fare, expected delay and transfers at once (the Pareto set). The cards above
 * are picks from this list; it also shows the trade-offs no preset chose.
 */
export function ParetoOptions({ options }) {
  if (!options?.length) return null;

  return (
    <section className="glass p-4 space-y-3" aria-labelledby="rp-pareto">
      <header>
        <h2 id="rp-pareto" className="text-sm font-bold text-white">
          All best trade-offs <span className="text-slate-500">({options.length})</span>
        </h2>
        <p className="text-xs text-slate-500">
          No other journey is quicker, cheaper, less delayed and has fewer changes all at once. Every card above is
          one of these.
        </p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-slate-300">
          <thead className="text-[11px] uppercase tracking-wide text-slate-500 text-left">
            <tr>
              <th className="py-1 pr-3 font-medium">Departs</th>
              <th className="py-1 pr-3 font-medium">Via</th>
              <th className="py-1 pr-3 font-medium">Duration</th>
              <th className="py-1 pr-3 font-medium">Price</th>
              <th className="py-1 pr-3 font-medium">Expected delay</th>
              <th className="py-1 pr-3 font-medium">Transfers</th>
              <th className="py-1 pr-3 font-medium">Chosen for</th>
              <th className="py-1 font-medium"><span className="sr-only">Book</span></th>
            </tr>
          </thead>
          <tbody>
            {options.map((o) => {
              const first = o.segments[0];
              const via = o.segments.slice(1).map((s) => s.from_city);
              return (
                <tr key={o.segments.map((s) => s.journey_id).join('-')} className="border-t border-white/5">
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    <span className="text-white">{formatTime(first.departure)}</span>{' '}
                    <span className="text-slate-500">{formatDateLong(first.departure)}</span>
                  </td>
                  <td className="py-1.5 pr-3">{via.length ? via.join(', ') : 'Direct'}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{formatDuration(o.totals.total_time_minutes)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{formatPrice(o.totals.total_price)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{o.totals.expected_delay_minutes} min</td>
                  <td className="py-1.5 pr-3 tabular-nums">{o.totals.transfers}</td>
                  <td className="py-1.5 pr-3 capitalize">{o.chosenFor.length ? o.chosenFor.join(', ') : '—'}</td>
                  <td className="py-1.5">
                    <Link to={`/journeys/${first.journey_id}`} className="text-[#00e5ff] hover:underline whitespace-nowrap">
                      {o.segments.length === 1 ? 'Book' : 'Book first leg'}
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
