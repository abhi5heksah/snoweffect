# ❄️ @abhi5heksah/snoweffect

A tiny, **zero-dependency** snow effect for any website. Install it, call one function, and snow falls on your page.

[![npm version](https://img.shields.io/npm/v/@abhi5heksah/snoweffect.svg)](https://www.npmjs.com/package/@abhi5heksah/snoweffect)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)

- 🪶 Tiny, no dependencies
- 🎨 Fully customizable (count, size, speed, wind, color)
- ♿ Respects `prefers-reduced-motion`
- 🖱️ Never blocks clicks (`pointer-events: none`)
- 🧩 Works with plain HTML, React, Vue, Next.js (SSR-safe), Svelte, etc.
- 📜 100% open source under the MIT License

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

startSnow(); // full page snow
```

### With options

```js
startSnow({
  count: 200,
  color: "#cde7ff",
  minSize: 1,
  maxSize: 5,
  minSpeed: 0.5,
  maxSpeed: 2.5,
  wind: 0.6,
  opacity: 0.9,
});
```

### Control it

```js
const snow = startSnow();

snow.stop();     // pause
snow.start();    // resume
snow.destroy();  // remove completely
```

### React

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

### Next.js (App Router)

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
onMounted(() => (snow = startSnow()));
onBeforeUnmount(() => snow && snow.destroy());
</script>
```

### No build tools (CDN)

```html
<script src="https://unpkg.com/@abhi5heksah/snoweffect"></script>
<script>
  SnowEffect.startSnow({ count: 150 });
</script>
```

### Snow inside one element only

```js
startSnow({ target: document.getElementById("hero") });
```

> The target element needs `position: relative` (or any non-static position).

## Options

| Option     | Type          | Default     | Description                              |
| ---------- | ------------- | ----------- | ---------------------------------------- |
| `count`    | `number`      | `120`       | Number of snowflakes                     |
| `color`    | `string`      | `"#ffffff"` | Any CSS color                            |
| `minSize`  | `number`      | `1`         | Smallest flake radius (px)               |
| `maxSize`  | `number`      | `4`         | Largest flake radius (px)                |
| `minSpeed` | `number`      | `0.5`       | Slowest fall speed                       |
| `maxSpeed` | `number`      | `2`         | Fastest fall speed                       |
| `wind`     | `number`      | `0.5`       | Horizontal drift strength                |
| `opacity`  | `number`      | `0.8`       | Flake opacity (0 to 1)                   |
| `zIndex`   | `number`      | `9999`      | z-index of the snow layer                |
| `target`   | `HTMLElement` | `null`      | Render inside an element, not the window |

## Contributing

Contributions are welcome! Fork the repo, create a branch, make your change, and open a pull request. Please open an issue first for big changes.

```bash
git clone https://github.com/abhi5heksah/snoweffect.git
cd snoweffect
npm run build
```

## License

[MIT](./LICENSE) © abhi5heksah. Free to use, modify, and distribute, including in commercial projects.
