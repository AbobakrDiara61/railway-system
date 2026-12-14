import { useEffect } from 'react';
import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useRoutePlannerStore } from '../../store/routePlannerStore';
import { animationConfig } from '../../config/animationConfig';
import { describeStep } from './graphUtils';

export function ReplayControls() {
  const { steps, stepIndex, truncated, isPlaying, speed, play, pause, step, reset, setSpeed } =
    useRoutePlannerStore();

  // The clock lives here so that play() from any caller starts the replay.
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setInterval(step, animationConfig.replay.stepMs / speed);
    return () => clearInterval(timer);
  }, [isPlaying, speed, step]);

  useEffect(() => pause, [pause]);

  const empty = steps.length === 0;
  const current = steps[stepIndex - 1];
  const { colors } = animationConfig;
  const buttonClass = 'btn-navy px-3 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-40';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Replay controls">
        <button type="button" className={buttonClass} onClick={isPlaying ? pause : play} disabled={empty}>
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            pause();
            step();
          }}
          disabled={empty || stepIndex >= steps.length}
        >
          <SkipForward className="w-3.5 h-3.5" /> Step
        </button>
        <button type="button" className={buttonClass} onClick={reset} disabled={empty || stepIndex === 0}>
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
        <label className="text-xs text-slate-400 flex items-center gap-1.5">
          Speed
          <select
            className="input-glass !w-auto !py-1.5 !px-2 !text-xs"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {animationConfig.replay.speeds.map((s) => (
              <option key={s} value={s} className="bg-slate-900">{s}x</option>
            ))}
          </select>
        </label>
        <span className="text-xs text-slate-500 tabular-nums">
          Step {stepIndex} / {steps.length}
        </span>
        {truncated && <span className="badge badge-warning">Trace truncated</span>}
      </div>
      <p className="text-xs text-slate-500">
        The replay is a Dijkstra search for this priority: a queue ordered by score (lower is better); the lowest
        entry is taken out, the trains you can change to from there are added, and the search stops when the
        destination comes out first. The planner gets the same best route with McRAPTOR.
      </p>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-400" aria-hidden="true">
        <span><i className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1" style={{ background: colors.cyan }} />reached / train added</span>
        <span><i className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1" style={{ background: colors.purple }} />change of train</span>
        <span><i className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1" style={{ background: colors.gold }} />best route</span>
        <span><i className="inline-block w-2.5 h-2.5 rounded-full align-middle mr-1 border border-white" />current step</span>
      </div>
      {/* Announced only when paused, so playback does not flood screen readers */}
      <p className="text-sm text-slate-200 min-h-[2.5rem] glass px-3 py-2" aria-live={isPlaying ? 'off' : 'polite'}>
        {describeStep(current)}
        {current && Number.isInteger(current.queueSize) && (
          <span className="block text-xs text-slate-500 mt-0.5">Entries waiting in the queue: {current.queueSize}</span>
        )}
      </p>
    </div>
  );
}
