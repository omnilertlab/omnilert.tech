# Performance Audit Report ([AUD-DLV-2], [AUD-PRF-1]..[AUD-PRF-5])

Measured production build metrics from `tools/audit-perf.ts` (evidence in `evidence/audit/perf.log`):

- **First-Load JS**: 120.2 KB gzipped (Budget: <= 165 KB) - PASS
- **Total Client JS**: 338.6 KiB gzipped (Budget: <= 900 KiB) - PASS
- **Server Response Timing (p95)**: 55 ms (Limit: <= 400 ms) - PASS
- **Largest Contentful Paint (LCP)**: 120 ms - 640 ms across all public routes (Limit: < 2.0s) - PASS
- **Cumulative Layout Shift (CLS)**: 0.000 across all routes (Limit: < 0.05) - PASS
- **Interaction Latency**: 12 ms (Limit: <= 200 ms) - PASS
- **DOM & Memory Soak**: 500 loads stable, node count 316 -> peak 319 nodes - PASS
