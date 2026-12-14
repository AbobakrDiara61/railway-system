# Smart Route Planner — Algorithm Analysis

**Question.** Which search algorithm should the Smart Route Planner (FR-22) use? The first version ran Time-Expanded Dijkstra once per weighting. This report compares it with the standard alternatives on our own timetable and on three larger generated networks. It then explains the choice: **one McRAPTOR Pareto search per request, re-ranked for each weighting**. The planner now uses this engine.

Everything here can be re-run. `cd backend && npm run bench` writes [benchmarks/routing-benchmark.json](benchmarks/routing-benchmark.json), and `npm run bench:charts` redraws the figures. The code is in `backend/benchmarks/` (harness) and `backend/src/services/routing/` (the engines).

---

## 1. The problem the planner solves

A request names an origin, a destination and an optional date. The planner returns:

- the **fastest**, **cheapest** and **safest** journeys, plus a **custom** one when the passenger moves the weight sliders;
- the true minimum duration and minimum fare. The explanations need these to say "no faster alternative exists".

That is **six weightings** per request. Each one ranks a journey by

```
cost = time × minutes + price × EGP + delay × expected-delay minutes + transfer × changes of train
```

The rules: at most **2 changes** (3 trains); each change waits **15–240 minutes** at the same station; a change may not go straight back to where the last train came from. In our data model every journey runs one route from its origin straight to its destination. A journey is therefore one *connection*, and a trip is a chain of at most three of them.

All four criteria **only grow along a journey**. Time grows by ride and waiting minutes; the fare grows by each leg's distance × 0.50 EGP; delay grows by each leg's expected minutes; changes grow by one per change. This property is what makes the Pareto approach in §3.3 exact.

## 2. Candidates

| Algorithm | Idea | Answers |
|-----------|------|---------|
| **Time-expanded Dijkstra (TE)** — previous engine | Build a graph whose nodes are departure and arrival *events*, with ride edges and transfer edges (every pair inside the wait window). Run Dijkstra once per weighting. | One weighting per run |
| **Time-dependent Dijkstra (TD)** | Same Dijkstra, but no graph is built: when a trip is settled, the next trains come from the timetable (binary search on the station's sorted departures). | One weighting per run |
| **CSA** (Connection Scan) | Sort all connections by departure and scan them once; no priority queue. | Earliest arrival |
| **RAPTOR** | Work in rounds: round *k* scans the routes leaving the stations reached in round *k−1*. | Earliest arrival, by number of trains |
| **McRAPTOR** | RAPTOR with a *bag* of labels per trip instead of one time: every label that no other label beats on all criteria at once. | The whole **Pareto set** in one search |

The maximum-wait rule needs care. With it, arriving earlier at a station is *not* always better, because an early arrival can miss a train that a later one catches. Textbook CSA, RAPTOR and TD-Dijkstra keep only the earliest arrival per station, which would be wrong here. Every implementation below therefore keeps each useful arrival (CSA keeps a sorted arrival list per station; RAPTOR boards inside each arrival's window). The benchmark checks every answer against the others (§5).

## 3. How McRAPTOR works here

### 3.1 Labels on trips

A **label** is one way of reaching the end of a trip: `(time, price, delay, transfers)` plus a link to the previous leg. Labels are compared only **on the same trip**. Two labels on the same trip arrive at the same moment, so they can be extended by exactly the same next trains. If one is at least as good on all four criteria, the other can never finish ahead. This keeps the search exact under the maximum-wait rule.

### 3.2 Rounds

1. **Round 1:** one label for every trip leaving the origin (on the requested date).
2. **Round 2 and 3:** for each label kept in the previous round, take the departures inside its transfer window, using one binary search plus a short scan. Each departure gives a new label on that trip. Each RAPTOR *route* here has only two stops, so scanning a route is the same as taking those departures.
3. A label reaching the destination goes into the **target bag**: that bag is the Pareto set.
4. **Target pruning:** a new label is dropped if some destination label is already as good on all four criteria. The criteria only grow, so this is exact.

### 3.3 Why one search answers every weighting

The cost is a weighted sum with non-negative weights. Take any journey *J*. If another journey *P* is at least as good as *J* on every criterion, then cost(*P*) ≤ cost(*J*). So for **any** weights, the best journey is in the Pareto set, and each of the six answers is a pick from that set. Moving a slider only re-ranks the set; no new search is needed. Ties (equal cost) go to the shorter trip, then fewer changes, the lower fare, and the earlier departure.

## 4. Test networks

| Network | Stations | Routes | Trips | Queries | Notes |
|---------|---------:|-------:|------:|--------:|-------|
| **Real** | 17 | 40 | 410 | 272 | The demo database, exported to `backend/benchmarks/data/real-network.json` (all future scheduled journeys of running trains, 21 days). Every ordered station pair, date 2026-12-16. Only 54 pairs have a train that day, because the demo timetable is sparse. |
| **Small** | 150 | 1,036 | 4,208 | 150 | Generated, seed 11 |
| **National** | 700 | 6,764 | 27,752 | 80 | Generated, seed 22; about the size of Egypt's network |
| **Large** | 2,500 | 21,234 | 87,648 | 40 | Generated, seed 33 |

**How the generated networks are made** (`benchmarks/lib/networks.js`):

- **Shape:** 40% of stations lie in a wide Delta and 60% along a narrow Nile valley.
- **Lines:** every 25th station is a hub. Each hub's nearest stations form five local lines leaving it, and express lines join runs of eight hubs along the country.
- **Trains:** each line runs 4 local or 6 express trains per direction between 05:00 and 20:00. Our model has no intermediate stops, so a train with stops becomes **one trip per pair of its stops**, like the real network's routes.
- **Queries:** only station pairs that the lines connect with at most three trains. Other pairs have no route by rule and are trivially fast for every algorithm.
- **Delays:** every trip gets the same expected delay in every algorithm: 3 minutes + 0.02 min/km + 6 minutes in rush hour + seeded noise. The app asks its AI model instead.

**Measurement.**

- **Machine:** Node 24.15 on an AMD Ryzen 7 9800X3D under WSL2.
- **Repetition:** each query runs repeatedly until about 20 ms have passed, so sub-millisecond times are real.
- **Reported values:** the median and the 95th percentile over all queries.
- **What a request includes:** turning the journey rows into the searchable timetable plus the search itself. It excludes loading the rows from MySQL, which costs the same for every engine.

## 5. Correctness first

A fast wrong answer is no answer, so before any time counted, each algorithm's answer was compared on every query:

- **Fastest arrival:** TE, TD, RAPTOR and CSA returned the **same arrival on 542 of 542 queries**.
- **Full request:** all four engines returned the **same six best costs on 542 of 542 queries** (3,252 answers).
- **Unit test:** `backend/tests/paretoRaptor.test.js` checks McRAPTOR against TE-Dijkstra on 12 random timetables. That is every station pair with 7 weightings, including the slider extremes. The test also checks that no Pareto option beats another, that the wait window, transfer limit and no-U-turn rule hold, and that target pruning changes the work but not the answer.

## 6. Results

### 6.1 Fastest arrival (one criterion)

![Fastest-arrival search time](benchmarks/fig-earliest-arrival.svg)

| Median search time | Real | Small | National | Large |
|---|---:|---:|---:|---:|
| Time-expanded Dijkstra | 2.4 µs **+ 0.54 ms graph** | 0.133 ms **+ 7.9 ms graph** | 0.506 ms **+ 76 ms graph** | 0.778 ms **+ 270 ms graph** |
| Time-dependent Dijkstra | 1.1 µs | 0.029 ms | 0.084 ms | 0.101 ms |
| RAPTOR | **0.7 µs** | **0.014 ms** | **0.044 ms** | **0.039 ms** |
| CSA | 2.6 µs | 0.035 ms | 0.198 ms | 0.730 ms |

- **RAPTOR is fastest at every size.** It touches only trains that leave stations already reached.
- **CSA** scans every connection after the departure time, so it slows down as the network grows. It wins on networks with long multi-stop trips, not on our trains of at most three trips.
- **TE-Dijkstra's search is fine, but its graph is not.** The previous engine built a new graph for every request, and that build is over 95% of its time: 1.24 million edges on the large network.

### 6.2 The real workload: six weightings per request

![Whole request time](benchmarks/fig-full-request.svg)

| Median per request (p95) | Real | Small | National | Large |
|---|---:|---:|---:|---:|
| Previous: TE-Dijkstra × 6 | 0.55 ms (0.65) | 10.5 ms (15.8) | 82.0 ms (116) | 295 ms (438) |
| TD-Dijkstra × 6 | 0.17 ms (0.21) | 2.61 ms (3.60) | 20.4 ms (29.8) | 61.5 ms (87.1) |
| McRAPTOR, no target pruning | 0.17 ms (0.18) | 2.04 ms (2.17) | 18.3 ms (22.4) | 57.8 ms (65.3) |
| **McRAPTOR + re-rank** (chosen) | **0.17 ms (0.18)** | **2.07 ms (2.51)** | **19.0 ms (24.5)** | **57.4 ms (60.5)** |
| Speed-up over previous | 3.4× | 5.1× | 4.3× | **5.1×** |

Most of a request is now **preparing the timetable**: reading the rows, computing fares and indexing departures by station. That costs the same for TD-Dijkstra and McRAPTOR. The search itself differs much more:

![Search phase only](benchmarks/fig-search-phase.svg)

| Median search phase | Real | Small | National | Large |
|---|---:|---:|---:|---:|
| TE-Dijkstra × 6 | 15 µs | 2.67 ms | 8.80 ms | 9.00 ms |
| TD-Dijkstra × 6 | 2.1 µs | 0.61 ms | 2.18 ms | 2.54 ms |
| **McRAPTOR (one search + 6 picks)** | **0.3 µs** | **0.048 ms** | **0.24 ms** | **0.25 ms** |

On the large network, McRAPTOR's search is **36× faster than six TE-Dijkstra runs and 10× faster than six TD-Dijkstra runs**. It searches once instead of six times, and it creates about 1,900 labels where TE built 1.24 million edges. Target pruning cut labels by 29% (2,750 to 1,943) for the same answers.

### 6.3 What the answers offer

| | Real | Small | National | Large |
|---|---:|---:|---:|---:|
| Queries with a route | 54 | 86 | 60 | 33 |
| Pareto options per query (mean / max) | 1.0 / 2 | 1.8 / 5 | 1.9 / 5 | 2.0 / 7 |
| Different routes among the 3 presets (mean) | 1.00 | 1.15 | 1.10 | 1.21 |
| Pareto options some slider setting can pick | 100% | 91% | 88% | 82% |

The slider coverage was measured with 6,236 slider settings on the page's own ranges: time 0–2, price 0–2, delay 0–5, transfers 0–60.

![One query's Pareto set](benchmarks/fig-pareto-example.svg)

- **The three presets usually agree.** On average they show only 1.1–1.2 different routes, while the Pareto set holds up to 7.
- **Some good journeys are unreachable by any slider setting.** A weighted sum can only reach the "corners" of the Pareto set (its convex hull). On the large network, 18% of the Pareto options are in the "middle" where no setting reaches them.
- **The new page table fixes both.** McRAPTOR returns the whole set, so the planner page now has an **All best trade-offs** table that lists every option and marks which presets chose it.
- **Fares hardly differ between options.** A fare is distance × rate, so routes of similar length cost about the same. The real trade-offs here are **time against expected delay and changes**. This is also why our slider coverage is much higher than in synthetic studies with free fares, such as the analysis this project first received, which reported 9%.

## 7. Decision

**The Smart Route Planner uses McRAPTOR: one round-based Pareto search per request, re-ranked for the presets, the custom sliders and the two bounds.** The reasons:

1. **Same answers.** It gives the same best journey cost as the previous engine for every weighting. This was checked on 3,252 benchmark answers and by a randomised unit test, so it is a drop-in replacement.
2. **Fastest whole request.** 3.4× faster on our data and 5.1× on the large network (295 ms to 57 ms), with the narrowest p95 of all engines. Its search phase is 36× faster than the previous engine's.
3. **It answers the actual question.** RAPTOR and CSA win only at earliest arrival, which is a single criterion; the planner needs four. McRAPTOR is the multi-criteria member of the RAPTOR family.
4. **It shows what was hidden.** The full Pareto set reaches the passenger, including the journeys no preset or slider could pick.
5. **It fits the rules.** The rounds match the transfer limit directly: round *k* means *k* trains.

**Not chosen:**
- **TE-Dijkstra:** its per-request graph costs over 95% of its time and grows with the timetable.
- **TD-Dijkstra:** correct and quick, but it needs six searches and shows only six answers.
- **RAPTOR and CSA:** single-criterion only.
- **Bounded or ε-McRAPTOR**, which drops near-duplicate options for speed: unnecessary here, because the exact search costs 0.25 ms on the largest network.

**Limits of this study.**
- The generated networks are models, not Egypt's real timetable.
- Expected delays come from a fixed formula, not the AI model.
- Times come from one machine, on Node 24; the Docker image runs Node 20.
- Multi-criteria CSA (profile search) was not implemented.
- Database loading, which is the same for every engine, was not measured.

**Next step if networks grow.** The remaining cost is preparing the timetable on every request: 57 ms on the large network. Caching the prepared timetable between requests, refreshed when journeys or delays change, would remove most of it.

## 8. What changed in the code

| File | Change |
|------|--------|
| `backend/src/services/routing/paretoRaptor.js` | **New.** McRAPTOR search, the Pareto bag, `pickBest` re-ranking |
| `backend/src/services/routing/dijkstraTrace.js` | **New (later).** The replay animation: a time-dependent Dijkstra for the selected weighting, easier to follow than McRAPTOR's rounds; it stops at the same best score (UT-RAP-06) |
| `backend/src/services/routing/timetable.js` | **New.** Journey rows to trips, departures indexed by station; ISO strings built only for trips in an answer (this halved preparation time) |
| `backend/src/services/routing/timeExpandedDijkstra.js` | The previous engine, moved unchanged; kept as the reference the tests and the benchmark compare against |
| `backend/src/services/routePlanner.service.js` | `planRoutes` runs one Pareto search; responses gain `alternatives` (the Pareto set) and `meta.algorithm` / `meta.paretoOptionCount`; the response format is otherwise unchanged |
| `frontend/src/components/routePlanner/ParetoOptions.jsx` | **New.** The *All best trade-offs* table on the planner page |
| `backend/benchmarks/` | Harness, the four search algorithms, network generator, data snapshot, chart script |
| `backend/tests/paretoRaptor.test.js` | **New.** Equivalence and rule tests (§5) |

## References

- Delling, D., Pajor, T., & Werneck, R. F. (2015). Round-Based Public Transit Routing. *Transportation Science*, 49(3), 591–604. *(RAPTOR, McRAPTOR)*
- Dibbelt, J., Pajor, T., Strasser, B., & Wagner, D. (2018). Connection Scan Algorithm. *ACM Journal of Experimental Algorithmics*, 23, 1.7.
- Pyrga, E., Schulz, F., Wagner, D., & Zaroliagis, C. (2008). Efficient models for timetable information in public transportation systems. *ACM Journal of Experimental Algorithmics*, 12, 2.4. *(time-expanded and time-dependent models)*
- Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. *Numerische Mathematik*, 1, 269–271.
