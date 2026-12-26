import { config } from "./config.mjs";
export function trace(samples, j) {
  const vs = samples.map((row) => row[j]),
    lo = Math.min(...vs),
    hi = Math.max(...vs),
    cut = (lo + hi) / 2,
    flat = hi - lo < config.minContrast;
  const up = [],
    down = [];
  if (!flat)
    for (let i = 1; i < vs.length; i++) {
      if (vs[i] >= cut && vs[i - 1] < cut) up.push(i / 10);
      if (vs[i] < cut && vs[i - 1] >= cut) down.push(i / 10);
    }
  const gaps = up
    .slice(1)
    .map((x, i) => x - up[i])
    .sort((a, b) => a - b);
  const median = gaps.length
    ? (gaps[Math.floor((gaps.length - 1) / 2)] +
        gaps[Math.floor(gaps.length / 2)]) /
      2
    : 0;
  return { lo, hi, cut, flat, up, down, median };
}
export function intervals(t) {
  const pairs = [];
  for (let i = 0; i < t.up.length - 1; i++) {
    const fall = t.down.find((x) => x > t.up[i] && x < t.up[i + 1]);
    if (fall != null) pairs.push([fall - t.up[i], t.up[i + 1] - fall]);
  }
  return pairs;
}
export function matches(pairs, durations, tol = config.tolerance) {
  if (
    !Array.isArray(durations) ||
    durations.length % 2 ||
    !durations.length ||
    !durations.every((x) => x > 0) ||
    pairs.length < durations.length
  )
    return false;
  for (let offset = 0; offset < durations.length; offset += 2) {
    if (
      pairs.every((p, i) =>
        p.every(
          (n, k) =>
            Math.abs(n - durations[(2 * i + offset + k) % durations.length]) <=
            tol + 1e-6,
        ),
      )
    )
      return true;
  }
  return false;
}
