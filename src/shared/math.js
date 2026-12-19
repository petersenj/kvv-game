// For an interval shorter than the required margins, keep the same end
// as the original placement calculation. Both agree when min <= max.
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
export const clampToStart = (value, min, max) => Math.max(min, Math.min(max, value))
export const clamp01 = value => clamp(value, 0, 1)

export function smooth(value) {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}
