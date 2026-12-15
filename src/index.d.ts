export interface SnowOptions {
  /** Number of snowflakes. Default: 120 */
  count?: number;
  /** Flake color (any CSS color). Default: "#ffffff" */
  color?: string;
  /** Smallest flake radius in px. Default: 1 */
  minSize?: number;
  /** Largest flake radius in px. Default: 4 */
  maxSize?: number;
  /** Slowest fall speed. Default: 0.5 */
  minSpeed?: number;
  /** Fastest fall speed. Default: 2 */
  maxSpeed?: number;
  /** Horizontal drift strength. Default: 0.5 */
  wind?: number;
  /** Flake opacity 0-1. Default: 0.8 */
  opacity?: number;
  /** CSS z-index of the snow layer. Default: 9999 */
  zIndex?: number;
  /** Render inside this element instead of the whole window. */
  target?: HTMLElement | null;
}

export interface SnowController {
  /** Pause the animation. */
  stop(): void;
  /** Resume the animation. */
  start(): void;
  /** Stop and remove the snow layer from the page. */
  destroy(): void;
}

export function startSnow(options?: SnowOptions): SnowController;
export function stopSnow(): void;
export default startSnow;
