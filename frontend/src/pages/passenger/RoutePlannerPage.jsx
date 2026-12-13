import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { getStations } from '../../api/stations.api';
import { errorMessage } from '../../api/axios';
import { getDelayHeatmap, getModelInfo, getRecommendations } from '../../api/routePlanner.api';
import { useRoutePlannerStore } from '../../store/routePlannerStore';
import { animationConfig } from '../../config/animationConfig';
import { addDays, format } from 'date-fns';
import { todayISO } from '../../utils/formatDate';
import { PageBackground } from '../../components/ui/PageBackground';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { SearchForm } from '../../components/routePlanner/SearchForm';
import { RouteCard } from '../../components/routePlanner/RouteCard';
import { ParetoOptions } from '../../components/routePlanner/ParetoOptions';
import { NetworkGraphCanvas } from '../../components/routePlanner/NetworkGraphCanvas';
import { ReplayControls } from '../../components/routePlanner/ReplayControls';
import { WeightSliders } from '../../components/routePlanner/WeightSliders';
import { ReplanPanel } from '../../components/routePlanner/ReplanPanel';
import { DelayHeatmap } from '../../components/routePlanner/DelayHeatmap';
import { ModelInfoPanel } from '../../components/routePlanner/ModelInfoPanel';
import { routeKeys } from '../../components/routePlanner/graphUtils';
import { useDebouncedValue } from '../../components/routePlanner/useDebouncedValue';
import background from '../../assets/station_network_background.png';

// Starting slider positions: the backend's "fastest" preset
const INITIAL_WEIGHTS = { time: 1, price: 0, delay: 0.2, transfers: 15 };
const PRESET_PRIORITIES = ['fastest', 'cheapest', 'safest'];
const PLANNER_DOWN = 'Could not reach the server. Check that it is running, or wait a few minutes if you sent many requests.';

const tomorrow = () => format(addDays(new Date(), 1), 'yyyy-MM-dd');

/** Runs `request(signal)` whenever `key` changes; a null key means "nothing to load". */
function useRequest(key, request) {
  const [state, setState] = useState({ data: null, error: null, loading: false, key: null });

  useEffect(() => {
    if (key === null) return undefined;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    request(controller.signal)
      .then((data) => setState({ data, error: null, loading: false, key }))
      .catch((err) => {
        if (controller.signal.aborted) return;
        setState({ data: null, error: errorMessage(err, PLANNER_DOWN), loading: false, key });
      });
    return () => controller.abort();
    // `request` is rebuilt every render; `key` describes everything it depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}

export function RoutePlannerPage() {
  const reducedMotion = useReducedMotion();
  const selectedPriority = useRoutePlannerStore((s) => s.selectedPriority);
  const setPriority = useRoutePlannerStore((s) => s.setPriority);
  const loadTrace = useRoutePlannerStore((s) => s.loadTrace);

  const [stations, setStations] = useState([]);
  const [stationsError, setStationsError] = useState(null);
  const [form, setForm] = useState(() => ({ from: '', to: '', date: tomorrow() }));
  const [search, setSearch] = useState(null); // the last submitted form
  const [weights, setWeights] = useState(INITIAL_WEIGHTS);
  const [replan, setReplan] = useState(null);
  const [showAlternative, setShowAlternative] = useState(true);
  const [hour, setHour] = useState(8);

  // A search can arrive as /route-planner?from=1&to=11&date=2026-12-12&priority=safest
  // (the assistant sends these). Stations are given as ids or city names.
  const [searchParams] = useSearchParams();
  const request = searchParams.toString();
  useEffect(() => {
    if (stations.length === 0) return undefined;
    const stationOf = (value) =>
      value === null
        ? undefined
        : stations.find((s) => String(s.station_id) === value || s.city.toLowerCase() === value.toLowerCase());
    const from = stationOf(searchParams.get('from'));
    const to = stationOf(searchParams.get('to'));
    if (!from || !to) return undefined;
    const priority = searchParams.get('priority');
    const next = { from: String(from.station_id), to: String(to.station_id), date: searchParams.get('date') ?? '' };
    setForm(next);
    setPriority(PRESET_PRIORITIES.includes(priority) ? priority : 'fastest');
    setSearch({ ...next, id: Date.now() });
    return undefined;
    // `request` summarises the parameters this effect reads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request, stations.length]);

  useEffect(() => {
    getStations()
      .then((all) => {
        const list = [...all].sort((a, b) => a.city.localeCompare(b.city));
        setStations(list);
        const idOf = (city) => String(list.find((s) => s.city === city)?.station_id ?? '');
        setForm((f) => ({ ...f, from: f.from || idOf('Cairo'), to: f.to || idOf('Aswan') }));
      })
      .catch((err) => setStationsError(errorMessage(err, PLANNER_DOWN)));
  }, []);

  // ── Recommendations ──
  const isCustom = selectedPriority === 'custom';
  // Debounced as null until custom is chosen, so no request goes out with stale weights
  const debouncedWeights = useDebouncedValue(isCustom ? weights : null);
  const weightsUsable = Object.values(debouncedWeights ?? {}).some((v) => v > 0);

  const params = useMemo(() => {
    if (!search || (isCustom && !weightsUsable)) return null;
    return {
      from: search.from,
      to: search.to,
      ...(search.date && { date: search.date }),
      ...(isCustom ? debouncedWeights : { priority: selectedPriority }),
      ...(replan?.journeyIds.length && { excludeJourneyIds: replan.journeyIds.join(',') }),
      ...(replan?.trainIds.length && { excludeTrainIds: replan.trainIds.join(',') }),
    };
  }, [search, isCustom, weightsUsable, debouncedWeights, selectedPriority, replan]);

  // `search.id` makes "Find routes" reload even when nothing changed
  const requestKey = params && JSON.stringify([search.id, params]);
  const plan = useRequest(requestKey, (signal) => getRecommendations(params, signal));
  const result = plan.data;
  const planLoading = plan.loading || (requestKey !== null && plan.key !== requestKey);

  // Hand the new trace to the replay store only if it belongs to the priority on screen
  useEffect(() => {
    if (!result) loadTrace(null); // nothing loaded, or the search failed
    else if (result.selectedPriority === useRoutePlannerStore.getState().selectedPriority) {
      loadTrace(result.trace);
    }
  }, [result, loadTrace]);

  // The store outlives the page, so drop the trace on leaving
  useEffect(() => () => loadTrace(null), [loadTrace]);

  // A replan belongs to one priority
  useEffect(() => setReplan(null), [selectedPriority]);

  // Show the broken route on its own for a moment before drawing the alternative
  useEffect(() => {
    if (!replan || reducedMotion) {
      setShowAlternative(true);
      return undefined;
    }
    setShowAlternative(false);
    const timer = setTimeout(() => setShowAlternative(true), animationConfig.replan.breakMs);
    return () => clearTimeout(timer);
  }, [replan, reducedMotion]);

  const current = !planLoading && result?.selectedPriority === selectedPriority ? result : null;
  const shownRoute = current?.recommendations?.[selectedPriority];

  const submit = () => {
    setReplan(null);
    setSearch({ ...form, id: Date.now() });
  };

  const changeWeights = (next) => {
    setWeights(next);
    setPriority('custom');
  };

  const exclude = ({ journeyId, trainId }, segment) => {
    const before = shownRoute?.segments ?? replan?.before ?? [];
    const lost = before.filter((s) => s.journey_id === journeyId || s.train_id === trainId);
    setReplan((prev) => ({
      before,
      broken: routeKeys(lost.length ? lost : [segment]),
      journeyIds: [...(prev?.journeyIds ?? []), ...(journeyId ? [journeyId] : [])],
      trainIds: [...(prev?.trainIds ?? []), ...(trainId ? [trainId] : [])],
      labels: [
        ...(prev?.labels ?? []),
        journeyId
          ? `${segment.from_city} → ${segment.to_city} trip (${segment.train_number})`
          : `train ${segment.train_number}`,
      ],
    }));
  };

  // ── Heatmap and model info ──
  const debouncedHour = useDebouncedValue(hour);
  const heatmapDate = search?.date ?? form.date;
  const heatmap = useRequest(JSON.stringify([debouncedHour, heatmapDate]), (signal) =>
    getDelayHeatmap({ hour: debouncedHour, ...(heatmapDate && { date: heatmapDate }) }, signal)
  );
  // Refreshed with each search, so it follows the model going down or coming back
  const model = useRequest(String(search?.id ?? 'initial'), (signal) => getModelInfo(signal));

  const edges = (heatmap.data?.routes ?? []).map((r) => ({ from: r.origin_city, to: r.destination_city }));
  const cardKeys = ['fastest', 'cheapest', 'safest', ...(isCustom ? ['custom'] : [])];

  return (
    <div className="min-h-screen relative">
      <PageBackground src={background} opacity={0.25} fixed />
      <div className="relative z-10 max-w-7xl mx-auto px-4 py-8 space-y-5">
        <header>
          <h1 className="text-2xl sm:text-3xl font-black text-white">Smart Route Planner</h1>
          <p className="text-sm text-slate-400">
            Routes with transfers, ranked using expected delays. Delay data is simulated.
          </p>
        </header>

        {stationsError && <p role="alert" className="glass p-4 text-sm text-red-400">{stationsError}</p>}

        <SearchForm
          stations={stations}
          value={form}
          onChange={setForm}
          onSubmit={submit}
          priority={selectedPriority}
          onPriorityChange={setPriority}
          loading={planLoading}
          minDate={todayISO()}
        />

        <div aria-live="polite">
          {plan.error && !planLoading && (
            <p role="alert" className="glass p-4 text-sm text-red-400">{plan.error}</p>
          )}
          {!search && (
            <EmptyState icon="search" title="Plan a trip" description="Choose two stations and press Find routes." />
          )}
          {current && !current.found && !replan && (
            <EmptyState
              icon="train"
              title="No route found"
              description="No connection fits the timing and transfer limits. Try another date."
            />
          )}
        </div>

        {search && planLoading && !result && (
          <div className="grid gap-4 md:grid-cols-3">
            <SkeletonCard /><SkeletonCard /><SkeletonCard />
          </div>
        )}

        {search && result?.recommendations && !plan.error && (
          <div
            className={`grid gap-4 md:grid-cols-2 ${isCustom ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} ${
              planLoading ? 'opacity-60' : ''
            }`}
            aria-busy={planLoading}
          >
            {cardKeys.map((key) =>
              result.recommendations[key] ? (
                <RouteCard
                  key={key}
                  priority={key}
                  route={result.recommendations[key]}
                  delaySource={result.delaySource}
                  selected={selectedPriority === key}
                  onSelect={() => setPriority(key)}
                />
              ) : (
                <SkeletonCard key={key} />
              )
            )}
          </div>
        )}

        {search && result?.found && !plan.error && <ParetoOptions options={result.alternatives} />}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
          <section className="glass p-4 space-y-3" aria-labelledby="rp-exploration">
            <h2 id="rp-exploration" className="text-sm font-bold text-white">
              Algorithm exploration <span className="capitalize text-slate-500">({selectedPriority})</span>
            </h2>
            <ReplayControls />
            <NetworkGraphCanvas
              edges={edges}
              segments={shownRoute?.segments}
              broken={replan?.broken}
              replanning={Boolean(replan)}
              showRoute={showAlternative}
            />
          </section>

          <div className="space-y-5">
            <WeightSliders weights={weights} onChange={changeWeights} active={isCustom} />
            {(shownRoute?.found || replan) && (
              <ReplanPanel
                route={shownRoute}
                replan={replan}
                alternative={shownRoute}
                showAlternative={showAlternative}
                loading={planLoading}
                onExclude={exclude}
                onRestore={() => setReplan(null)}
              />
            )}
            <ModelInfoPanel info={model.data} loading={model.loading && !model.data} error={model.error} />
          </div>
        </div>

        <DelayHeatmap
          hour={hour}
          onHourChange={setHour}
          date={heatmapDate}
          data={heatmap.data}
          loading={heatmap.loading}
          error={heatmap.error}
        />
      </div>
    </div>
  );
}
