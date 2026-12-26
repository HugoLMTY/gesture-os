export {}
// ---8<---
/** One Euro filter for one axis. `t` is in milliseconds. */
function oneEuro({ minCutoff = 1, beta = 0.01, dCutoff = 1 } = {}) {
  let last: { x: number; dx: number; t: number } | null = null
  const alpha = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))
  return (x: number, t: number) => {
    if (!last) { last = { x, dx: 0, t }; return x }
    const dt = Math.max((t - last.t) / 1000, 0.001)
    const dx = last.dx + alpha(dCutoff, dt) * ((x - last.x) / dt - last.dx)
    const out = last.x + alpha(minCutoff + beta * Math.abs(dx), dt) * (x - last.x)
    last = { x: out, dx, t }
    return out
  }
}
