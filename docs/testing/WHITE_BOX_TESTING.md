# Rail Egypt — White-Box Testing: Statement and Branch Coverage

This document applies the course method for white-box testing to three functions of the backend. Each function gets a control-flow graph (CFG), its cyclomatic complexity V(G), its independent paths and one test case per path. The test cases are chosen in two steps: first the smallest set that reaches **100 % statement coverage**, then the extra cases needed for **100 % branch coverage**. The tests are in [`backend/tests/whitebox.test.js`](../../backend/tests/whitebox.test.js) (IDs WB-…). The run log is [evidence/unit-test-run.txt](evidence/unit-test-run.txt).

## 1. Tools: the course tools and ours

The course uses Java with JUnit, Mockito and JaCoCo. The backend is JavaScript (Node.js), so we use the standard tools of our language:

| Course (Java) | Rail Egypt (Node.js) | Used in |
|---|---|---|
| JUnit test class, `@Test` | `node:test`: `describe`, `test` | every test file |
| `@BeforeClass` / `@AfterClass` | `before` / `after` | WB-M1 … M3, closing the database pool |
| `@Before` / `@After` | `beforeEach` / `afterEach` | WB-C1 … C3 (fresh booking, fixed clock) |
| `assertEquals`, `assertTrue` | `assert.equal`, `assert.deepEqual`, `assert.ok` | every test |
| `@Test(expected = …)` | `assert.throws(fn, { statusCode, message })` | WB-C1 … C4, C8, C9, WB-T1, T6 |
| `@Test(timeout = 100)` | `test(name, { timeout: 100 }, fn)` | WB-T6 |
| `@Ignore` | `test(name, { skip: 'reason' }, fn)` | WB-P6 |
| Mockito `mock`, `when(…).thenReturn(…)` | `mock.fn(async () => result)` | WB-M1 … M3 |
| Mockito `verify(mock, times(1))`, `never()` | `fn.mock.callCount()`, `fn.mock.calls[0].arguments` | WB-M1, M2, M3 |
| Mockito spy on a real method | `mock.method(console, 'error')` | WB-M3 |
| Mocked clock | `mock.timers.enable({ apis: ['Date'], now })` | WB-C1 |
| JaCoCo / JaCoCoverage report | **c8** (V8 coverage, istanbul HTML report) | `npm run test:coverage` |
| NetBeans *Test Results* window | the spec reporter: `node --test --test-reporter=spec` | [evidence/white-box/whitebox-test-run.png](evidence/white-box/whitebox-test-run.png) |

Each test follows **Arrange / Act / Assert**.

## 2. Method

1. Number the lines of the function and draw its CFG. A compound condition (`a && b`, `a || b`) is split into one decision node per simple condition. Sequential statements with one way out are merged into one node.
2. Compute the cyclomatic complexity three ways: **V(G) = E − N + 2**, **V(G) = P + 1** (P = simple predicate nodes) and the number of regions of the drawn graph.
3. List V(G) independent paths, each adding at least one new edge.
4. **Statement coverage** = nodes executed / all nodes. **Branch coverage** = edges executed / all edges.
5. Write the smallest test set for 100 % statements, measure its branch coverage, then add tests until every edge is taken. Loops also get the loop tests: the body runs 0 times, once and many times.

The numbers below were computed from the CFGs and the test paths, and each path was checked against the code.

## 3. `assertCancellable` — who may cancel a booking (FR-11, UO-10)

`backend/src/services/bookingRules.js`, lines 52–60. Passengers may cancel their own upcoming bookings; admins may cancel any booking.

![CFG of assertCancellable](evidence/white-box/cfg-assertCancellable.png)

**V(G).** N = 13 nodes, E = 20 edges, P = 8 simple predicates. V(G) = 20 − 13 + 2 = **9**; V(G) = 8 + 1 = **9**; the graph has **9** regions. So 9 independent paths, and 9 test cases.

| ID | Set | Path | Input | Expected | Nodes | Edges | Cumulative nodes | Cumulative edges |
|---|---|---|---|---|---|---|---|---|
| WB-C1 | Statement | 1-2-3-4-5-7-9-10-11-12-13 | no `now` (clock mocked), owner, train left 1 h ago | 400 completed journey | 11/13 | 10/20 | 11/13 | 10/20 |
| WB-C2 | Statement | 1-3-6-13 | booking = null | 404 | 4/13 | 3/20 | 12/13 | 13/20 |
| WB-C3 | Statement | 1-3-4-5-7-8-13 | owner, booking cancelled | 400 already cancelled | 7/13 | 6/20 | **13/13** | **15/20** |
| WB-C4 | Branch | 1-3-4-5-6-13 | passenger, someone else's booking | 404 | 6/13 | 5/20 | 13/13 | 16/20 |
| WB-C5 | Branch | 1-3-4-7-9-13 | admin, journey left 1 h ago | allowed | 6/13 | 5/20 | 13/13 | 18/20 |
| WB-C6 | Branch | 1-3-4-5-7-9-10-13 | owner, departure unknown | allowed | 8/13 | 7/20 | 13/13 | 19/20 |
| WB-C7 | Branch | 1-3-4-5-7-9-10-11-13 | owner, train leaves in 1 h | allowed | 9/13 | 8/20 | 13/13 | **20/20** |
| WB-C8 | Basis path | 1-3-4-7-8-13 | admin, booking cancelled | 400 already cancelled | 6/13 | 5/20 | 13/13 | 20/20 |
| WB-C9 | Basis path | 1-3-4-5-7-9-10-11-12-13 | owner, departure = now (`now` passed in) | 400 completed journey | 10/13 | 9/20 | 13/13 | 20/20 |

All 9 pass.

**Statement coverage is not enough.** WB-C1 … C3 execute every node: **100 % statement coverage (13/13)**. They take only **15 of 20 edges (75 % branch coverage)**. The five edges they miss are 4→7, 5→6, 9→13, 10→13 and 11→13. Edge **5→6** is the security rule *a passenger cannot cancel someone else's booking*. Edges 10→13 and 11→13 are the normal case, *an upcoming booking can be cancelled*. So a test set with 100 % statement coverage could pass even if the ownership check were deleted. This is the course's point that statement coverage can miss a fault that branch coverage finds. WB-C4 … C7 add those edges and reach **100 % branch coverage (20/20)**. WB-C8 and C9 complete the 9 independent paths.

## 4. `assertTextFields` — a loop (FR-01, FR-05, DEF-26)

`backend/src/utils/validate.js`, lines 52–58. The function rejects a name, phone or address sent as an object or array instead of text.

![CFG of assertTextFields](evidence/white-box/cfg-assertTextFields.png)

**V(G).** N = 6, E = 9, P = 4. V(G) = 9 − 6 + 2 = **5**; V(G) = 4 + 1 = **5**; **5** regions.

| ID | Set | Path | Input | Expected | Nodes | Edges | Cumulative edges |
|---|---|---|---|---|---|---|---|
| WB-T1 | Statement | 1-2-3-4-5-6 | `address` is an object | 400 | **6/6** | 5/9 | **5/9** |
| WB-T2 | Branch, loop 0 times | 1-6 | no fields | passes | 2/6 | 1/9 | 6/9 |
| WB-T3 | Branch, loop once | 1-2-1-6 | `phone` is null | passes | 3/6 | 3/9 | 7/9 |
| WB-T4 | Branch, loop once | 1-2-3-1-6 | `first_name` is text | passes | 4/6 | 4/9 | 8/9 |
| WB-T5 | Branch, loop once | 1-2-3-4-1-6 | `phone` is a number | passes | 5/6 | 5/9 | **9/9** |
| WB-T6 | Loop many times | 1-2-3-1-2-3-1-2-3-4-1-2-3-4-5-6 | 4 fields, the 4th an array; then 10 000 text fields | 400; then passes within the 100 ms timeout | 6/6 | 7/9 | 9/9 |

One test (WB-T1) reaches **100 % statement coverage but only 5/9 = 56 % branch coverage**: it never leaves the loop normally and never skips a field. WB-T2 … T5 take the four missing edges (**100 % branch coverage**) and are the 5 independent paths together with WB-T1. **Loop coverage:** WB-T2 runs the body 0 times, WB-T3 … T5 once, WB-T6 four times and then 10 000 times.

## 5. `pricePerSeat` — branches hidden in one line (FR-09, NFR-S05)

`backend/src/config/pricing.js`, lines 24–28. The function has no `if` statement, but `?.`, `??`, `||` and `Math.max` each choose between two ways.

![CFG of pricePerSeat](evidence/white-box/cfg-pricePerSeat.png)

**V(G).** N = 12, E = 15, P = 4. V(G) = 15 − 12 + 2 = **5**; V(G) = 4 + 1 = **5**; **5** regions.

| ID | Set | Path | Input | Expected | Nodes | Edges | Cumulative nodes | Cumulative edges |
|---|---|---|---|---|---|---|---|---|
| WB-P1 | Statement | 1-2-3-5-6-8-9-11-12 | 100 km, `'economy'` | 50.00 | 9/12 | 8/15 | 9/12 | 8/15 |
| WB-P2 | Branch | 1-3-4-6-8-9-11-12 | 100 km, no class | 50.00 | 8/12 | 7/15 | 10/12 | 11/15 |
| WB-P4 | Branch | 1-2-3-5-6-7-9-10-12 | no distance, `'first'` | 10.00 (minimum fare) | 9/12 | 8/15 | **12/12** | **15/15** |
| WB-P3 | Basis path | 1-2-3-4-6-8-9-11-12 | 100 km, `'Sleeper'` (unknown class) | 50.00 | 9/12 | 8/15 | 12/12 | 15/15 |
| WB-P5 | Basis path | 1-2-3-5-6-8-9-10-12 | 10 km, `'ECONOMY'` | 10.00 (minimum fare) | 9/12 | 8/15 | 12/12 | 15/15 |
| WB-P6 | Ignored | — | first-class seat at booking | first-class rate | — | — | — | — |

WB-P6 is marked `skip` (our `@Ignore`): bookings charge the economy rate today (SRS constraint C-09), and per-class pricing is the planned evolution EV-09. It is not counted as a test case.

**What c8 shows for this function.** c8 counts source statements, not CFG nodes. WB-P1 alone runs every statement of `pricing.js`, so c8 reports **100 % statements and 100 % lines, but 50 % branches (2/4)**. The report marks the `?? RATES.economy` and `|| 0` parts in yellow (*branch not covered*):

![c8 report for pricing.js after the statement set](evidence/white-box/c8-pricing-statement-set.png)

After the whole white-box set, every branch is taken (**100 % branches, 5/5**):

![c8 report for pricing.js after the branch set](evidence/white-box/c8-pricing-branch-set.png)

Notes on these two reports:

- **Functions 1/2:** the file has a second function, `totalBookingPrice`, which the white-box set does not call. The unit tests UT-PRC-01 … 06 cover it, and the full unit run shows `pricing.js` at 100 % in every column.
- **Branch total, 4 then 5:** V8 adds a branch to the total only once the code around it has run.

**c8 and compound conditions.** c8 measures *V8 block coverage*. It does not split `a && b` into two decisions, so it already reports 100 % branches for `assertCancellable` and `assertTextFields` after their statement sets. The CFGs above show that only 75 % and 56 % of the edges were taken. JaCoCo, used in the course, counts each condition of the bytecode, so it would show the missed edges. This is why we draw the CFG by hand as well as running the tool.

## 6. Mocking: the route-planner controller (FR-22)

`createRoutePlannerController` receives the route planner as a parameter. The tests give it a mock (`mock.fn`), the way Mockito's `when(…).thenReturn(…)` would. The tests then check the calls, the way `verify(…)` would.

| ID | Arrange | Act | Assert (verify) |
|---|---|---|---|
| WB-M1 | the planner mock returns a found route | GET with `from=' Cairo '`, `priority=FASTEST`, `excludeTrainIds='4, 7'` | the planner is called **once**, with `originInput 'Cairo'`, `priority 'fastest'` and `excludeTrainIds [4, 7]`; the response is 200 |
| WB-M2 | same mock | `excludeTrainIds='4,abc'` | the planner is **never** called; 400 `INVALID_FILTER_IDS` |
| WB-M3 | the mock throws once (`mockImplementationOnce`); `console.error` is replaced by a spy (`mock.method`) | GET a route | 500 `INTERNAL_ERROR` with a generic message; the error is logged **once** |

## 7. Results

| Item | Result |
|---|---|
| White-box test cases | 23 run, 23 passed, 0 failed; WB-P6 ignored (waits for EV-09) |
| `assertCancellable` | 100 % statements (13/13 nodes), 100 % branches (20/20 edges), 9/9 independent paths |
| `assertTextFields` | 100 % statements (6/6), 100 % branches (9/9), 5/5 paths; loop run 0, 1 and many times |
| `pricePerSeat` | 100 % statements (12/12), 100 % branches (15/15), 5/5 paths; c8: 100 % statements, 100 % branches |
| Whole backend, unit tests only (c8) | 59.5 % lines (3,445 / 5,790), 81.1 % branches (849 / 1,047) |
| Whole backend, unit + integration + security (c8) | **88.8 % lines (5,143 / 5,790), 84.1 % branches (1,060 / 1,260)** |

![Test results of the white-box tests](evidence/white-box/whitebox-test-run.png)

The run above is from the backend container (Node 20). Node 20 prints an *ExperimentalWarning* for the mocked clock. The line *Database connection warning: Pool is closed.* comes from the database pool's start-up check: the tests close the pool on purpose, because no white-box test uses the database.

## 8. How to run

```sh
cd backend
node --test --test-reporter=spec tests/whitebox.test.js          # the white-box tests
npm run test:coverage                                             # all unit tests under c8 → docs/testing/coverage/unit/
# only the statement sets, to see the missed branches in the c8 report:
npx c8 --include src/config/pricing.js --reporter=html node --test --test-name-pattern="statement set" tests/whitebox.test.js
```
