import { egyptStationsLayout } from '../../data/egyptStationsLayout';

export const segmentKey = (fromCity, toCity) => `${fromCity}>${toCity}`;

export const routeKeys = (segments = []) => segments.map((s) => segmentKey(s.from_city, s.to_city));

/**
 * Quadratic curve between two stations. The bend grows with length so long
 * routes arc around the stations they skip, and A>B / B>A bend opposite ways.
 */
export function edgeGeometry(fromCity, toCity) {
  const a = egyptStationsLayout[fromCity];
  const b = egyptStationsLayout[toCity];
  if (!a || !b) return null;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = length * 0.22;
  const cx = (a.x + b.x) / 2 - (dy / length) * bend;
  const cy = (a.y + b.y) / 2 + (dx / length) * bend;

  return {
    d: `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`,
    mid: { x: (a.x + 2 * cx + b.x) / 4, y: (a.y + 2 * cy + b.y) / 4 },
  };
}

/** What the trace has revealed after its first `stepIndex` steps. */
export function deriveReplay(steps, stepIndex) {
  const visited = new Set();
  const relaxed = new Set();
  const waits = new Set();
  const path = new Set();

  for (const step of steps.slice(0, stepIndex)) {
    if (step.type === 'visit') visited.add(step.city);
    else if (step.kind === 'transfer') waits.add(step.fromCity);
    else if (step.type === 'relax') relaxed.add(segmentKey(step.fromCity, step.toCity));
    else if (step.type === 'path') path.add(segmentKey(step.fromCity, step.toCity));
  }

  return { visited, relaxed, waits, path };
}

export function describeStep(step) {
  if (!step) return 'Press Play or Step to replay the search.';
  if (step.text) return step.text; // the server says what the search did
  if (step.type === 'visit') return `Reached ${step.city} (cost ${step.cost})`;
  const move =
    step.kind === 'transfer'
      ? `wait ${step.waitMinutes} min at ${step.fromCity}`
      : `${step.fromCity} to ${step.toCity}`;
  return step.type === 'relax'
    ? `Kept a new option: ${move} (cost ${step.newCost})`
    : `Final path: ${move}`;
}
