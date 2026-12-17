# ❄️ @abhi5heksah/snoweffect

A lightweight, **zero-runtime-dependency** canvas snowfall library for modern websites and web apps. Install it, call `startSnow()`, and snow falls cleanly without blocking user interactions.

[![npm version](https://img.shields.io/npm/v/@abhi5heksah/snoweffect.svg)](https://www.npmjs.com/package/@abhi5heksah/snoweffect)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)

- 🪶 **Zero runtime dependencies** — small ESM, CommonJS, and browser IIFE bundles
- 🧩 **Independent instances** — run multiple `startSnow({ target })` containers on the same page
- ⏱️ **Refresh-rate independent** — timestamp-based animation scales consistently across 60Hz, 120Hz, and 144Hz displays
- ♿ **Reduced-motion aware** — respects `prefers-reduced-motion: reduce` at startup and responds to live OS preference changes
- 🔋 **Tab & container smart** — pauses automatically on hidden browser tabs (`visibilitychange`), skips `0×0` containers, and adapts via `ResizeObserver`
- 🖱️ **Non-blocking** — mounts an `aria-hidden="true"` `<canvas>` with `pointer-events: none`
- 🛡️ **SSR & failure safe** — returns a safe no-op controller when `window`, `document`, `document.body`, or a 2D canvas context is unavailable
- 🔷 **First-class TypeScript** — ships both ESM (`.d.ts`) and CommonJS (`.d.cts`) declarations (`NodeNext`, `Node16`, and `Bundler`)

## Live Demo

See `@abhi5heksah/snoweffect` in action on the **Shikhar** winter storefront demo:

👉 **[https://shikhardemo.netlify.app](https://shikhardemo.netlify.app)**

## Install

```bash
npm install @abhi5heksah/snoweffect
```

## Usage

### Plain JavaScript / bundlers

```js
import { startSnow } from "@abhi5heksah/snoweffect";

const snow = startSnow(); // full-viewport snow
```

### With options

```js
const snow = startSnow({
  count: 160,
  color: "#cde7ff",
  minSize: 1,
  maxSize: 5,
  minSpeed: 0.5,
  maxSpeed: 2.5,
  wind: 0.6,
  opacity: 0.9,
  zIndex: 9999,
});
```

### Instance control & global helpers

Every call to `startSnow()` returns an independent `SnowController`:

```js
import { startSnow, pauseSnow, stopSnow } from "@abhi5heksah/snoweffect";

const heroSnow = startSnow({ target: document.getElementById("hero") });
const bannerSnow = startSnow({ target: document.getElementById("banner") });

heroSnow.stop();     // pauses only heroSnow and clears its canvas
heroSnow.start();    // resumes only heroSnow

pauseSnow();         // pauses ALL active instances without destroying them
bannerSnow.start();  // any paused instance can still be resumed individually

heroSnow.destroy();  // permanently stops, cleans up listeners, and removes only heroSnow's canvas

stopSnow();          // stops and permanently destroys ALL remaining active instances
```

> **Upgrading from v1.0.0:** `startSnow()` now creates an independent instance on every call instead of replacing the previous instance. If you call `startSnow()` multiple times expecting a single snow layer, call `stopSnow()` or `controller.destroy()` before starting a new one.

### React (18 & 19)

```jsx
import { useEffect } from "react";
import { startSnow } from "@abhi5heksah/snoweffect";

export default function App() {
  useEffect(() => {
    const snow = startSnow({ count: 150 });
    return () => snow.destroy();
  }, []);

  return <h1>Happy Holidays!</h1>;
}
```

### Next.js (App Router, SSR-safe)

```jsx
"use client";
import { useEffect } from "react";
import { startSnow } from "@abhi5heksah/snoweffect";

export default function Snow() {
  useEffect(() => {
    const snow = startSnow();
    return () => snow.destroy();
  }, []);

  return null;
}
```

### Vue 3

```vue
<script setup>
import { onMounted, onBeforeUnmount } from "vue";
import { startSnow } from "@abhi5heksah/snoweffect";

let snow;
onMounted(() => {
  snow = startSnow();
});
onBeforeUnmount(() => {
  snow?.destroy();
});
</script>
```

### No build tools (CDN / `<script>` tag)

```html
<script src="https://unpkg.com/@abhi5heksah/snoweffect"></script>
<!-- or: https://cdn.jsdelivr.net/npm/@abhi5heksah/snoweffect -->
<script>
  const snow = SnowEffect.startSnow({ count: 150 });
</script>
```

### Snow inside a specific element

```js
const snow = startSnow({ target: document.getElementById("hero") });
```

> The target element should have a non-static CSS position (such as `position: relative`) because the mounted canvas uses `position: absolute; top: 0; left: 0; width: 100%; height: 100%`. Container size changes are tracked automatically via `ResizeObserver`.

## Options

Invalid or out-of-range numeric options are safely clamped to prevent runtime exceptions; inverted `min`/`max` pairs are normalized automatically.

| Option     | Type             | Default     | Allowed Range / Behavior                                     |
| ---------- | ---------------- | ----------- | ------------------------------------------------------------ |
| `count`    | `number`         | `120`       | Integer clamped to `0`–`1000` (`0` disables rendering)       |
| `color`    | `string`         | `"#ffffff"` | Any valid non-empty CSS color string                         |
| `minSize`  | `number`         | `1`         | Radius in px, clamped to `0.1`–`50`                          |
| `maxSize`  | `number`         | `4`         | Radius in px, clamped to `0.1`–`50`                          |
| `minSpeed` | `number`         | `0.5`       | Fall speed (px per 60fps frame), clamped to `0`–`50`         |
| `maxSpeed` | `number`         | `2`         | Fall speed (px per 60fps frame), clamped to `0`–`50`         |
| `wind`     | `number`         | `0.5`       | Horizontal drift strength, clamped to `-20`–`20`             |
| `opacity`  | `number`         | `0.8`       | Canvas `globalAlpha`, clamped to `0`–`1`                     |
| `zIndex`   | `number`         | `9999`      | Integer clamped to `-2147483648`–`2147483647`                |
| `target`   | `Element \| null`| `null`      | DOM element container, or `null` for full-viewport snow      |

## Lifecycle, Accessibility & Compatibility Notes

- **Reduced motion:** When `(prefers-reduced-motion: reduce)` matches, snow remains paused and cleared—even if `controller.start()` is called. If the user disables reduced motion while the page is open, snow starts automatically unless you manually called `controller.stop()` or `pauseSnow()`.
- **Tab visibility:** Animation pauses automatically while `document.hidden` is `true` and resumes smoothly when the tab becomes visible again.
- **High-DPI scaling:** Canvas backing resolution scales with `window.devicePixelRatio` capped at `2` for crisp rendering without excessive GPU memory usage on `3×`/`4×` displays.
- **Node.js compatibility:** Package consumption and SSR support **Node.js `>=16`**. Running this repository's full local verification suite (`npm run check`) requires **Node.js `>=20`**.

## Contributing

Contributions are welcome! Fork the repo, create a branch, make your change, and open a pull request.

```bash
git clone https://github.com/abhi5heksah/snoweffect.git
cd snoweffect
npm install
npm run check
```

## License

[MIT](./LICENSE) © abhi5heksah. Free to use, modify, and distribute, including in commercial projects.
