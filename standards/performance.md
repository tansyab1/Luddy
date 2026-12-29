# Performance Standard

Budgets are set in the architecture stage and verified in QA. Adjust per project in `specs/constitution.md` with a reason.

## 1. Web vitals (p75, mobile, real or lab)

| Metric | Target |
|---|---|
| LCP | < 2.5 s |
| INP | < 200 ms |
| CLS | < 0.1 |
| FCP | < 1.5 s |
| TBT (lab) | < 200 ms |
| Lighthouse performance | ≥ 90 |

## 2. Bundle budgets (gzipped)

| Page type | JS | CSS |
|---|---|---|
| Landing / marketing | < 150 KB | < 30 KB |
| App screen | < 300 KB | < 50 KB |
| Microsite | < 80 KB | < 15 KB |

CI fails when a budget is exceeded (size-limit, bundlesize, or framework analyser).

## 3. Backend / API

- p95 latency for read endpoints < 300 ms, write < 500 ms at expected load (define load in architecture).
- No N+1 queries; every list endpoint paginated with a max page size; indexes for every filtered/sorted column.
- Timeouts on every outbound call; retries with backoff + jitter only for idempotent operations; circuit breaking for flaky dependencies.
- Cache deliberately (HTTP caching headers, CDN, application cache) with explicit invalidation.

## 4. Frontend practices

- Code-split by route; dynamically import heavy libraries.
- Images: explicit dimensions, responsive `srcset`, AVIF/WebP, `loading="lazy"` below the fold, `fetchpriority="high"` only for the LCP image.
- Fonts: ≤ 2 families, `font-display: swap`, preload only the critical file.
- Animate only compositor-friendly properties; avoid layout thrashing; use IntersectionObserver instead of scroll handlers.
- Virtualise long lists (> 100 rows).

## 5. Mobile/native

- Cold start < 2 s on mid-tier device; 60 fps scrolling; app size budget defined.

## 6. Verification

- Lighthouse CI on key pages in staging; bundle check in PR CI.
- Load test (k6/Locust/Artillery) for APIs with expected concurrency before first production release and before major changes.
- Results and any budget exceptions recorded in the QA report.
