// For an interval shorter than the required margins, keep the same end
// as the original placement calculation. Both agree when min <= max.
/** @type {(value: number, min: number, max: number) => number} */
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
/** @type {typeof clamp} */
export const clampToStart = (value, min, max) => Math.max(min, Math.min(max, value))
/** @param {number} value */
export const clamp01 = value => clamp(value, 0, 1)

/** @param {number} value */
export function smooth(value) {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}
