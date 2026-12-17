import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const TSC_BIN = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");

if (!fs.existsSync(TSC_BIN)) {
  throw new Error("TypeScript compiler not found at node_modules/typescript/bin/tsc");
}

function runTsc(cwd) {
  execFileSync(process.execPath, [TSC_BIN, "--noEmit"], {
    cwd,
    stdio: "pipe",
  });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "snoweffect-tsc-"));

try {
  // Link package inside temp workspace node_modules/@abhi5heksah/snoweffect
  const pkgScopeDir = path.join(tmpDir, "node_modules", "@abhi5heksah");
  fs.mkdirSync(pkgScopeDir, { recursive: true });
  fs.symlinkSync(ROOT, path.join(pkgScopeDir, "snoweffect"), "junction");

  const sharedAssertions = `
const c1: SnowController = startSnow();
const c2: SnowController = defaultStartSnow({
  count: 80,
  color: "#cde7ff",
  minSize: 1,
  maxSize: 4,
  minSpeed: 0.4,
  maxSpeed: 1.8,
  wind: 0.3,
  opacity: 0.85,
  zIndex: 100,
  target: null,
});
c1.stop();
c1.start();
c1.destroy();
c2.destroy();
pauseSnow();
stopSnow();

// @ts-expect-error count must be a number
startSnow({ count: "100" });

// @ts-expect-error target must be an Element or null
startSnow({ target: "#hero" });
`;

  // 1) NodeNext (both ESM .mts and CommonJS .cts in one project)
  const nodeNextDir = path.join(tmpDir, "nodenext");
  fs.mkdirSync(nodeNextDir, { recursive: true });
  fs.writeFileSync(
    path.join(nodeNextDir, "package.json"),
    JSON.stringify({ name: "tsc-nodenext", private: true, type: "module" })
  );
  fs.writeFileSync(
    path.join(nodeNextDir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        module: "nodenext",
        moduleResolution: "nodenext",
        target: "es2022",
        lib: ["es2022", "dom"],
        skipLibCheck: true,
      },
      include: ["consumer.mts", "consumer.cts"],
    })
  );
  fs.writeFileSync(
    path.join(nodeNextDir, "consumer.mts"),
    `import defaultStartSnow, { startSnow, stopSnow, pauseSnow, type SnowController, type SnowOptions } from "@abhi5heksah/snoweffect";\nconst opts: SnowOptions = { count: 10 };\nvoid opts;\n${sharedAssertions}`
  );
  fs.writeFileSync(
    path.join(nodeNextDir, "consumer.cts"),
    `import defaultStartSnow = require("@abhi5heksah/snoweffect");\nimport type { SnowController, SnowOptions } from "@abhi5heksah/snoweffect";\nconst { startSnow, stopSnow, pauseSnow } = defaultStartSnow;\nconst opts: SnowOptions = { count: 10 };\nvoid opts;\nconst c0: SnowController = defaultStartSnow.default();\nc0.destroy();\n${sharedAssertions.replace(/defaultStartSnow\(/g, "defaultStartSnow.default(")}`
  );
  runTsc(nodeNextDir);

  // 2) Node16 (ESM + CJS)
  const node16Dir = path.join(tmpDir, "node16");
  fs.mkdirSync(node16Dir, { recursive: true });
  fs.writeFileSync(
    path.join(node16Dir, "package.json"),
    JSON.stringify({ name: "tsc-node16", private: true, type: "module" })
  );
  fs.writeFileSync(
    path.join(node16Dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        module: "node16",
        moduleResolution: "node16",
        target: "es2022",
        lib: ["es2022", "dom"],
        skipLibCheck: true,
      },
      include: ["consumer.mts", "consumer.cts"],
    })
  );
  fs.copyFileSync(path.join(nodeNextDir, "consumer.mts"), path.join(node16Dir, "consumer.mts"));
  fs.copyFileSync(path.join(nodeNextDir, "consumer.cts"), path.join(node16Dir, "consumer.cts"));
  runTsc(node16Dir);

  // 3) Bundler (Vite / Next.js style)
  const bundlerDir = path.join(tmpDir, "bundler");
  fs.mkdirSync(bundlerDir, { recursive: true });
  fs.writeFileSync(
    path.join(bundlerDir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        module: "esnext",
        moduleResolution: "bundler",
        target: "es2022",
        lib: ["es2022", "dom"],
        skipLibCheck: true,
      },
      include: ["consumer.ts"],
    })
  );
  fs.copyFileSync(path.join(nodeNextDir, "consumer.mts"), path.join(bundlerDir, "consumer.ts"));
  runTsc(bundlerDir);

  assert.ok(true);
  console.log("Typecheck passed: NodeNext (ESM + CJS), Node16 (ESM + CJS), Bundler (ESM).");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
