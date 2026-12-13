// Starts the API for a coverage run and exits cleanly on SIGINT/SIGTERM, so the
// V8 coverage data is written (a process killed by a signal writes none).
// Used by `npm run test:coverage:system`; see docs/testing/TEST_PLAN.md.
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
await import('../src/index.js');
