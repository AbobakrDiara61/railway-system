# Testing deliverable

This folder holds the evidence that Rail Egypt was tested and that testing met its exit criteria.

| Document | What it gives |
|---|---|
| [TEST_PLAN.md](TEST_PLAN.md) | Scope, levels, techniques, environment, entry and exit criteria |
| [TEST_CASES.md](TEST_CASES.md) | Every test case with its technique, requirement and recorded result (157 cases, all pass) |
| [WHITE_BOX_TESTING.md](WHITE_BOX_TESTING.md) | White-box testing: control-flow graphs, V(G), statement, branch and loop coverage of three functions, mocks, and the c8 reports |
| [TRACEABILITY_MATRIX.md](TRACEABILITY_MATRIX.md) | Each FR and NFR → the test cases and UAT items that verify it |
| [DEFECT_LOG.md](DEFECT_LOG.md) | 32 defects found and fixed, with the fix commit and the test that now guards each one |
| [TEST_SUMMARY_REPORT.md](TEST_SUMMARY_REPORT.md) | Results, coverage, performance, exit-criteria check, residual risks |
| [SECURITY_TEST_REPORT.md](SECURITY_TEST_REPORT.md) | Security testing: the attack suite (OWASP Top 10), the OWASP ZAP scan, the dependency audit, findings and residual risks |
| [UAT_CHECKLIST.md](UAT_CHECKLIST.md) | Acceptance checklist for team members, with sign-off |
| [evidence/](evidence/) | Run logs, E2E screenshots, performance results, security scans (`evidence/security/`) |
| [coverage/](coverage/) | HTML coverage reports: `unit/index.html`, `system/index.html` |

**Where the tests are.**

| Suite | Location |
|---|---|
| Unit and integration | `backend/tests/` |
| Security | `backend/tests/security.test.js`, `backend/tests/security-ratelimit.test.js` |
| End-to-end | `e2e/` |
| Load test | `backend/benchmarks/nfr-load.js` |

The commands are in the [Test Summary Report §9](TEST_SUMMARY_REPORT.md#9-how-to-reproduce).
