import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const NPM_CLI = process.env.npm_execpath;
const TSC_BIN = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");

function runNpm(args, cwd) {
  if (NPM_CLI) {
    return execFileSync(process.execPath, [NPM_CLI, ...args], {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
    });
  }
  return execFileSync("npm", args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: "pipe",
  });
}

function run(cmd, args, cwd) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "snoweffect-smoke-"));

try {
  // 1) Pack tarball from current repo
  const packOut = runNpm(["pack", "--pack-destination", tmpDir], ROOT).trim();
  const tgzName = packOut.split(/\r?\n/).pop().trim();
  const tgzPath = path.join(tmpDir, tgzName);
  assert.ok(fs.existsSync(tgzPath), `Tarball not created at ${tgzPath}`);

  // 2) Inspect tarball contents: must contain only expected files (no test/, scripts/, .github/)
  const tarList = execFileSync("tar", ["-tf", tgzPath], { encoding: "utf8" })
    .trim()
    .split(/\r?\n/)
    .sort();
  assert.deepEqual(tarList, [
    "package/LICENSE",
    "package/README.md",
    "package/dist/index.cjs",
    "package/dist/index.d.cts",
    "package/dist/index.d.ts",
    "package/dist/index.mjs",
    "package/dist/snoweffect.iife.js",
    "package/package.json",
  ]);

  // 3) Install tarball into a clean consumer project with zero extra runtime deps
  const consumerDir = path.join(tmpDir, "consumer");
  fs.mkdirSync(consumerDir, { recursive: true });
  fs.writeFileSync(
    path.join(consumerDir, "package.json"),
    JSON.stringify({ name: "clean-consumer", private: true, version: "1.0.0" })
  );
  runNpm(["install", "--no-audit", "--no-fund", tgzPath], consumerDir);

  const installedPkg = JSON.parse(
    fs.readFileSync(
      path.join(consumerDir, "node_modules", "@abhi5heksah", "snoweffect", "package.json"),
      "utf8"
    )
  );
  assert.equal(installedPkg.dependencies, undefined, "Package must have zero runtime dependencies");

  // 4) Verify ESM import (SSR safe)
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import def, { startSnow, stopSnow, pauseSnow } from "@abhi5heksah/snoweffect";
       const c = startSnow();
       if (typeof c.start !== "function" || typeof c.stop !== "function" || typeof c.destroy !== "function") throw new Error("Missing controller methods");
       c.start(); c.stop(); c.destroy(); pauseSnow(); stopSnow();
       if (def !== startSnow) throw new Error("Default export mismatch");`,
    ],
    consumerDir
  );

  // 5) Verify CommonJS require (SSR safe)
  run(
    process.execPath,
    [
      "-e",
      `const pkg = require("@abhi5heksah/snoweffect");
       const c = pkg.startSnow();
       if (typeof c.start !== "function" || typeof c.stop !== "function" || typeof c.destroy !== "function") throw new Error("Missing controller methods");
       c.start(); c.stop(); c.destroy(); pkg.pauseSnow(); pkg.stopSnow();
       if (pkg.default !== pkg.startSnow) throw new Error("Default export mismatch");`,
    ],
    consumerDir
  );

  // 6) Verify IIFE bundle from installed package
  const iifePath = path.join(
    consumerDir,
    "node_modules",
    "@abhi5heksah",
    "snoweffect",
    "dist",
    "snoweffect.iife.js"
  );
  const ctx = { window: {} };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(iifePath, "utf8"), ctx);
  assert.equal(typeof ctx.SnowEffect?.startSnow, "function");
  assert.equal(typeof ctx.SnowEffect?.stopSnow, "function");
  assert.equal(typeof ctx.SnowEffect?.pauseSnow, "function");

  // 7) Verify TypeScript compilation against packed tarball (ESM + CJS)
  if (fs.existsSync(TSC_BIN)) {
    fs.writeFileSync(
      path.join(consumerDir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          module: "nodenext",
          moduleResolution: "nodenext",
          target: "es2022",
          lib: ["es2022", "dom"],
          skipLibCheck: true,
        },
        include: ["app.mts", "app.cts"],
      })
    );
    fs.writeFileSync(
      path.join(consumerDir, "app.mts"),
      `import def, { startSnow, stopSnow, pauseSnow, type SnowController } from "@abhi5heksah/snoweffect";
       const c: SnowController = startSnow({ count: 50 });
       c.stop(); c.start(); c.destroy(); pauseSnow(); stopSnow(); void def;`
    );
    fs.writeFileSync(
      path.join(consumerDir, "app.cts"),
      `import snow = require("@abhi5heksah/snoweffect");
       const c = snow.startSnow({ count: 50 });
       c.stop(); c.start(); c.destroy(); snow.pauseSnow(); snow.stopSnow();`
    );
    execFileSync(process.execPath, [TSC_BIN, "--noEmit"], { cwd: consumerDir, stdio: "pipe" });
  }

  console.log("Smoke test passed: tarball contents, clean install, zero deps, ESM, CJS, IIFE, TypeScript.");
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
