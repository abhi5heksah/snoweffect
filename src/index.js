/**
 * @abhi5heksah/snoweffect
 * A tiny, dependency-free snow effect for any website.
 * License: MIT
 */

const DEFAULTS = {
  count: 120,          // number of snowflakes
  color: "#ffffff",    // flake color
  minSize: 1,          // px radius
  maxSize: 4,
  minSpeed: 0.5,       // fall speed
  maxSpeed: 2,
  wind: 0.5,           // horizontal drift strength
  opacity: 0.8,
  zIndex: 9999,
  target: null,        // an HTMLElement; defaults to full window
};

let instance = null;

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

export function startSnow(userOptions = {}) {
  // Safe for SSR (Next.js, Nuxt, etc.)
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { stop() {}, destroy() {} };
  }

  if (instance) instance.destroy();

  const opts = { ...DEFAULTS, ...userOptions };
  const container = opts.target || null;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = [
    container ? "position:absolute" : "position:fixed",
    "top:0",
    "left:0",
    "width:100%",
    "height:100%",
    "pointer-events:none",
    `z-index:${opts.zIndex}`,
  ].join(";");
  (container || document.body).appendChild(canvas);

  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let flakes = [];
  let rafId = null;
  let angle = 0;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    width = container ? container.clientWidth : window.innerWidth;
    height = container ? container.clientHeight : window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function createFlake() {
    return {
      x: rand(0, width),
      y: rand(-height, 0),
      r: rand(opts.minSize, opts.maxSize),
      speed: rand(opts.minSpeed, opts.maxSpeed),
      drift: rand(0, Math.PI * 2),
    };
  }

  function init() {
    resize();
    flakes = Array.from({ length: opts.count }, createFlake);
    // spread flakes over the screen at start
    flakes.forEach((f) => (f.y = rand(0, height)));
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = opts.color;
    ctx.globalAlpha = opts.opacity;
    ctx.beginPath();
    for (const f of flakes) {
      ctx.moveTo(f.x, f.y);
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();
    update();
    rafId = requestAnimationFrame(draw);
  }

  function update() {
    angle += 0.01;
    for (const f of flakes) {
      f.y += f.speed;
      f.x += Math.sin(angle + f.drift) * opts.wind;
      if (f.y > height + f.r) {
        f.y = -f.r;
        f.x = rand(0, width);
      }
      if (f.x > width + f.r) f.x = -f.r;
      if (f.x < -f.r) f.x = width + f.r;
    }
  }

  init();
  window.addEventListener("resize", resize);

  // Respect users who prefer reduced motion
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  if (!reduce || !reduce.matches) draw();

  const api = {
    stop() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
    },
    start() {
      if (!rafId) draw();
    },
    destroy() {
      api.stop();
      window.removeEventListener("resize", resize);
      canvas.remove();
      instance = null;
    },
  };

  instance = api;
  return api;
}

export function stopSnow() {
  if (instance) instance.destroy();
}

export default startSnow;
