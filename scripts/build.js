// Zero-dependency build: turns src/index.js into ESM, CommonJS, browser IIFE, and dual TS declarations.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync("src/index.js", "utf8");
const dts = readFileSync("src/index.d.ts", "utf8");

// Clean dist before emitting fresh outputs
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

// 1) ESM
writeFileSync("dist/index.mjs", src);

// Strip top-level ESM exports cleanly for CJS and IIFE targets
const plain = src
  .replace(/^\s*export\s+default\s+startSnow;\s*$/m, "")
  .replace(/^\s*export\s+(?=(?:async\s+)?function\b)/gm, "")
  .trimEnd();

if (/^\s*export\s+/m.test(plain)) {
  throw new Error("Build failed: unexpected ESM export syntax remained after stripping.");
}

// 2) CommonJS
const cjs = `"use strict";\n${plain}\n\nmodule.exports = { startSnow, stopSnow, pauseSnow, default: startSnow };\n`;
writeFileSync("dist/index.cjs", cjs);

// 3) Browser <script> tag build -> window.SnowEffect
const iife = `(function (global) {\n"use strict";\n${plain}\n\nglobal.SnowEffect = { startSnow: startSnow, stopSnow: stopSnow, pauseSnow: pauseSnow };\n})(typeof window !== "undefined" ? window : this);\n`;
writeFileSync("dist/snoweffect.iife.js", iife);

// 4) TypeScript declarations (ESM .d.ts + CommonJS .d.cts)
copyFileSync("src/index.d.ts", "dist/index.d.ts");
writeFileSync("dist/index.d.cts", dts);

// Basic syntax verification of CJS & IIFE bundles at build time
new vm.Script(cjs, { filename: "dist/index.cjs" });
new vm.Script(iife, { filename: "dist/snoweffect.iife.js" });

console.log(
  "Built: dist/index.mjs, dist/index.cjs, dist/snoweffect.iife.js, dist/index.d.ts, dist/index.d.cts"
);
