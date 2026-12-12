import { motion, useReducedMotion } from 'framer-motion';
import { useRoutePlannerStore } from '../../store/routePlannerStore';
import { animationConfig } from '../../config/animationConfig';
import { egyptStationsLayout } from '../../data/egyptStationsLayout';
import { deriveReplay, edgeGeometry, routeKeys, segmentKey } from './graphUtils';
import { NetworkMap } from './NetworkMap';

const { colors, stroke, transition, replan } = animationConfig;

function Edge({ edgeKey, color, width, dashed, draw, reduced }) {
  const [from, to] = edgeKey.split('>');
  const geometry = edgeGeometry(from, to);
  if (!geometry) return null;
  return (
    <motion.path
      d={geometry.d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dashed ? '10 10' : undefined}
      initial={draw && !reduced ? { pathLength: 0 } : false}
      animate={draw ? { pathLength: 1 } : undefined}
      transition={{ duration: reduced ? 0 : transition.drawSeconds, ease: transition.ease }}
    />
  );
}

/**
 * Presentational: draws what the store and the backend trace say.
 *   edges       [{ from, to }]  background network
 *   segments    route of the shown priority (backend segments)
 *   broken      segment keys removed by a Live Replan
 *   replanning  true while a Live Replan is shown
 *   showRoute   false while the broken route is still being shown on its own
 */
export function NetworkGraphCanvas({ edges, segments = [], broken = [], replanning = false, showRoute = true }) {
  const reduced = useReducedMotion();
  const { steps, stepIndex, truncated, isPlaying, highlightedStations, highlightedSegments } =
    useRoutePlannerStore();

  const replay = deriveReplay(steps, stepIndex);
  const idle = stepIndex === 0 && !isPlaying;

  // The server keeps room for the final-route steps, so even a truncated trace
  // ends with them; before Play and after a failed load the route comes from the segments.
  let finalPath = idle ? routeKeys(segments) : [...replay.path];
  if (truncated && steps.length === 0) finalPath = routeKeys(segments);
  if (!showRoute) finalPath = [];

  const pathColor = replanning ? colors.green : colors.gold;
  const transferCities = new Set(
    finalPath.length > 0 ? segments.slice(1).map((s) => s.from_city) : []
  );
  const routeCities = new Set(finalPath.flatMap((k) => k.split('>')));

  const missing = segments.some((s) => !egyptStationsLayout[s.from_city] || !egyptStationsLayout[s.to_city]);

  const nodeStyle = (city) => {
    const highlighted = highlightedStations.includes(city);
    let color = null;
    if (replay.visited.has(city)) color = colors.cyan;
    if (replay.waits.has(city)) color = colors.purple;
    if (routeCities.has(city)) color = pathColor;
    if (transferCities.has(city)) color = colors.purple;
    return {
      fill: color ?? colors.idleNode,
      stroke: highlighted ? '#ffffff' : color ?? colors.nodeStroke,
      strokeWidth: highlighted ? 4 : 2,
      radius: highlighted ? 12 : 8,
    };
  };

  const overlay = (
    <>
      {broken.map((key) => {
        const [from, to] = key.split('>');
        const geometry = edgeGeometry(from, to);
        if (!geometry) return null;
        const { x, y } = geometry.mid;
        return (
          <motion.g
            key={`x-${key}`}
            animate={reduced ? undefined : { x: [0, -6, 6, -4, 4, 0] }}
            transition={{ duration: replan.shakeSeconds }}
          >
            <circle cx={x} cy={y} r="13" fill="#070b14" stroke={colors.red} strokeWidth="2" />
            <path d={`M ${x - 5} ${y - 5} l 10 10 M ${x + 5} ${y - 5} l -10 10`} stroke={colors.red} strokeWidth="3" />
          </motion.g>
        );
      })}
    </>
  );

  return (
    <div>
      <NetworkMap
        label={`Rail network. Shown route: ${
          segments.map((s) => `${s.from_city} to ${s.to_city}`).join(', ') || 'none'
        }`}
        nodeStyle={nodeStyle}
        overlay={overlay}
      >
        {edges.map(({ from, to }) => (
          <Edge key={segmentKey(from, to)} edgeKey={segmentKey(from, to)} color={colors.idleEdge} width={stroke.idle} />
        ))}
        {[...replay.relaxed].map((key) => (
          <Edge key={`r-${key}`} edgeKey={key} color={colors.cyan} width={stroke.relaxed} draw reduced={reduced} />
        ))}
        {finalPath.map((key) => (
          <Edge key={`p-${key}`} edgeKey={key} color={pathColor} width={stroke.path} draw reduced={reduced} />
        ))}
        {/* Above the new route, so a shared station pair still reads as broken */}
        {broken.map((key) => (
          <Edge key={`b-${key}`} edgeKey={key} color={colors.red} width={stroke.broken} dashed />
        ))}
        {highlightedSegments.map((key) => (
          <Edge key={`h-${key}`} edgeKey={key} color="#ffffff" width={stroke.highlight} />
        ))}
      </NetworkMap>
      {missing && (
        <p className="text-xs text-[#f59e0b]">Some stations on this route have no position on the map.</p>
      )}
    </div>
  );
}
