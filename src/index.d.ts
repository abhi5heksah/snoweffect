export interface SnowOptions {
  /** Number of snowflakes (clamped 0-1000). Default: 120 */
  count?: number;
  /** Flake color (any valid CSS color). Default: "#ffffff" */
  color?: string;
  /** Smallest flake radius in px (clamped 0.1-50). Default: 1 */
  minSize?: number;
  /** Largest flake radius in px (clamped 0.1-50). Default: 4 */
  maxSize?: number;
  /** Slowest fall speed in px per 60fps frame (clamped 0-50). Default: 0.5 */
  minSpeed?: number;
  /** Fastest fall speed in px per 60fps frame (clamped 0-50). Default: 2 */
  maxSpeed?: number;
  /** Horizontal drift strength (clamped -20 to 20). Default: 0.5 */
  wind?: number;
  /** Flake opacity (clamped 0-1). Default: 0.8 */
  opacity?: number;
  /** CSS z-index of the snow layer. Default: 9999 */
  zIndex?: number;
  /** Render inside this element instead of the whole window. */
  target?: Element | null;
}

export interface SnowController {
  /** Pause the animation for this instance. */
  stop(): void;
  /** Resume the animation for this instance (unless prefers-reduced-motion is active). */
  start(): void;
  /** Permanently stop, clean up listeners, and remove the snow layer from the DOM. */
  destroy(): void;
}

/**
 * Start a new independent snowfall instance.
 */
export function startSnow(options?: SnowOptions): SnowController;

/**
 * Stop and permanently destroy all active snowfall instances,
 * cleaning up listeners and removing their canvases from the DOM.
 */
export function stopSnow(): void;

/**
 * Pause all active snowfall instances without destroying them.
 * Each instance can be resumed via its controller.start() method.
 */
export function pauseSnow(): void;

export default startSnow;
