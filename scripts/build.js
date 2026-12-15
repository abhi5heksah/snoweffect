// Zero-dependency build: turns src/index.js into ESM, CommonJS and a browser (IIFE) bundle.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";

const src = readFileSync("src/index.js", "utf8");
mkdirSync("dist", { recursive: true });

// 1) ESM (as-is)
writeFileSync("dist/index.mjs", src);

// Strip ESM export syntax for the other formats
const plain = src
  .replace(/^export default startSnow;\s*$/m, "")
  .replace(/^export function/gm, "function");

// 2) CommonJS
writeFileSync(
  "dist/index.cjs",
  `"use strict";\n${plain}\nmodule.exports = { startSnow, stopSnow, default: startSnow };\n`
);

// 3) Browser <script> tag build -> window.SnowEffect
writeFileSync(
  "dist/snoweffect.iife.js",
  `(function (global) {\n"use strict";\n${plain}\nglobal.SnowEffect = { startSnow: startSnow, stopSnow: stopSnow };\n})(typeof window !== "undefined" ? window : this);\n`
);

// 4) Types
copyFileSync("src/index.d.ts", "dist/index.d.ts");

console.log("Built: dist/index.mjs, dist/index.cjs, dist/snoweffect.iife.js, dist/index.d.ts");
