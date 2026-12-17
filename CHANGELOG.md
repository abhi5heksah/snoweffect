# Changelog

All notable changes to `@abhi5heksah/snoweffect` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-17

### Added
- Independent multi-instance snow tracking via an internal `Set`, enabling simultaneous snow layers on separate target elements.
- `pauseSnow()` global helper (exported from ESM, CommonJS, and `window.SnowEffect`) to pause all active instances while keeping each instance resumable via `controller.start()`.
- `ResizeObserver` support for `target` element dimensions, including zero-sized container recovery.
- Runtime `prefers-reduced-motion: reduce` change listener (`addEventListener("change")` with `addListener` fallback) that respects manual `stop()` state and cleans up on `destroy()`.
- `document.visibilitychange` listener to pause rendering in background tabs and avoid animation delta spikes.
- Timestamp-based animation delta normalization (`60fps` baseline) so fall speed stays consistent across 60Hz, 120Hz, and 144Hz monitors.
- Safe option validation and clamping (`count`, `minSize`/`maxSize`, `minSpeed`/`maxSpeed`, `wind`, `opacity`, `zIndex`, `color`, `target`).
- Graceful no-op controller fallback when `canvas.getContext("2d")` is `null`, `document.body` is absent, or `target` is invalid.
- CommonJS TypeScript declaration output (`dist/index.d.cts`) and nested conditional `exports` types for `NodeNext` and `Node16` module resolution.
- Automated unit tests (`npm test`), headless browser E2E tests (`npm run test:browser`), TypeScript checks (`npm run typecheck`), and clean tarball smoke tests (`npm run test:smoke`).
- GitHub Actions CI (`.github/workflows/ci.yml`) and npm Trusted Publishing OIDC release workflow (`.github/workflows/publish.yml`).

### Changed
- **Multi-instance behavior (upgrade note):** Repeated `startSnow()` calls now create independent snow layers rather than implicitly destroying the previous singleton instance. Call `stopSnow()` or `controller.destroy()` first if you want single-instance replacement.
- `stopSnow()` preserves its `v1.0.0` behavior of permanently destroying all active instances and removing their canvases/listeners.
- `SnowOptions.target` TypeScript type broadened from `HTMLElement | null` to `Element | null`.

### Fixed
- SSR controller return object now includes `start()` alongside `stop()` and `destroy()`.
- `controller.destroy()` marks the instance destroyed so subsequent `start()`, `stop()`, and `destroy()` calls are safe no-ops and all listeners/observers are cleaned up.
- Canvas `devicePixelRatio` capped at `2` and redundant resize reallocations skipped when size/DPR are unchanged.

## [1.0.0] - 2026-12-15

### Added
- Initial public release of `@abhi5heksah/snoweffect` with ESM, CommonJS, browser IIFE, and TypeScript `.d.ts` builds.
