const sr = 48000,
  N = 27 * sr,
  Y = new Float32Array(N * 2),
  B = 27 / 48,
  pi = Math.PI * 2,
  s = Math.sin,
  f = (n) => 440 * 2 ** ((n - 69) / 12)
let seed = 11821
function noise() {
  seed = (seed * 16807) % 2147483647
  return seed / 1073741824 - 1
}
function play(t0, len, vol, pan, fun) {
  const st = Math.floor(t0 * sr),
    m = Math.floor(len * sr),
    l = vol * Math.sqrt(1 - pan),
    r = vol * Math.sqrt(1 + pan)
  for (let i = 0; i < m && i + st < N; i++) {
    const x = i / sr,
      v = fun(x, i) * Math.min(1, i / 50, (m - i) / 510)
    if (i + st < 0) continue
    Y[2 * (i + st)] += l * v
    Y[2 * (i + st) + 1] += r * v
  }
}
function note(t, n, v, p = 0, d = 1.3) {
  const w = pi * f(n)
  play(
    t,
    d,
    v,
    p,
    (x) =>
      Math.min(1, x / 0.007) *
      Math.exp((-x * 4) / d) *
      (s(w * x + 0.68 * Math.exp(-x * 13) * s(w * 2.005 * x)) +
        0.22 * s(w * 1.002 * x) +
        0.12 * s(w * 2.997 * x) * Math.exp(-x * 5)),
  )
  play(t + 0.75 * B, d, v * 0.17, -p * 0.85, (x) => Math.min(1, x / 0.013) * Math.exp((-x * 5) / d) * s(w * x))
}
function kick(t, v) {
  play(
    t,
    0.36,
    v,
    0,
    (x) => Math.exp(-x * 12) * s(pi * (52 * x + 2.15 * (1 - Math.exp(-x * 58)))) + 0.11 * noise() * Math.exp(-x * 370),
  )
}
function hat(t, v, p, d = 0.093) {
  let prev = 0
  play(t, d, v, p, (x) => {
    let n = noise(),
      h = n - prev
    prev = n
    return h * Math.exp((-x * 5) / d)
  })
}
function clap(t) {
  for (let i = 0; i < 3; i++) {
    let a = 0
    play(t + i * 0.011, 0.17, 0.049, i * 0.17, (x) => {
      a = 0.67 * a + 0.33 * noise()
      return Math.exp(-x * (i === 2 ? 23 : 62)) * (a + noise() * 0.19)
    })
  }
  play(t, 0.1, 0.041, 0, (x) => s(pi * 195 * x) * Math.exp(-x * 50))
}
const harmony = [
  [38, 57, 61, 64, 66],
  [42, 57, 61, 64, 69],
  [33, 56, 59, 61, 64],
  [40, 56, 59, 64, 66],
  [38, 54, 57, 61, 64],
  [42, 57, 61, 64, 69],
  [33, 56, 59, 61, 64],
  [40, 56, 59, 64, 66],
  [38, 54, 57, 61, 64],
  [40, 56, 59, 62, 66],
  [33, 52, 57, 61, 64],
  [33, 56, 59, 61, 64],
]
for (let bar = 0; bar < 12; bar++) {
  const [bass, ...ch] = harmony[bar],
    t = bar * 4 * B
  ch.forEach((n, i) => {
    const w = f(n) * pi
    play(
      t + 0.01 * i,
      3.08,
      0.024,
      (i - 1.5) * 0.36,
      (x) =>
        (1 - Math.exp(-x * 6)) * Math.exp(-x * 0.9) * (s(w * x) + 0.5 * s(w * x * 1.004) + 0.33 * s(w * x * 0.997)),
    )
    note(t + 0.017 * i, n, 0.054, (i - 1.5) * 0.34, bar >= 10 ? 2.3 : 1.42)
  })
  if (bar < 10) {
    for (let q of [0, 1.5, 2.75]) {
      const w = pi * f(bass + (q === 2.75 ? 12 : 0))
      play(
        t + q * B,
        q === 0 ? 0.81 : 0.5,
        0.119,
        0,
        (x) => (1 - Math.exp(-x * 68)) * Math.exp(-x * 4.4) * (s(w * x) + 0.36 * s(w * 2 * x) + 0.1 * s(w * 3 * x)),
      )
    }
    for (const q of bar === 0 ? [0, 2] : bar % 2 ? [0, 1.5, 2, 3.5] : [0, 2, 2.75]) kick(t + q * B, 0.235)
    if (bar > 0) for (const q of [1, 3]) clap(t + q * B + 0.007)
    for (let j = 0; j < 8; j++)
      hat(t + j * 0.5 * B + (j % 2 ? 0.014 : 0), j % 2 ? 0.027 : 0.01, j % 2 ? 0.38 : -0.22, j === 7 ? 0.16 : 0.09)
    if (bar >= 2) for (let q of [0.75, 1.75, 3.25]) hat(t + q * B, 0.012, -0.49)
    if (bar > 0)
      for (let j of [1.5, 3.5])
        ch.slice(0, 3).forEach((n, i) => note(t + j * B + i * 0.009, n, 0.026, (i - 1) * 0.3, 0.4))
  } else if (bar === 10) {
    kick(t, 0.2)
    play(t, 2.8, 0.13, 0, (x) => s(pi * f(bass) * x) * Math.exp(-x * 1.6))
  }
}
for (const [i, notes] of [
  [
    [0, 76],
    [0.5, 73],
    [1, 69],
    [2.5, 71],
    [3, 73],
    [5, 68],
    [5.5, 69],
    [6, 73],
  ],
  [
    [0.5, 76],
    [1.5, 73],
    [2, 71],
    [2.5, 69],
    [4.5, 68],
    [6, 71],
    [7.5, 76],
  ],
  [
    [0, 78],
    [1, 76],
    [1.5, 73],
    [2.5, 69],
    [3.5, 71],
    [5, 73],
    [6.5, 69],
  ],
  [
    [0, 73],
    [1, 76],
    [2, 81],
    [3.5, 76],
    [4.5, 71],
    [5.5, 68],
    [7, 71],
  ],
  [
    [0, 69],
    [0.5, 73],
    [1.5, 76],
    [2.5, 78],
    [3, 76],
    [5, 71],
    [6, 68],
    [7, 71],
  ],
  [
    [0, 69],
    [0.5, 73],
    [1, 76],
    [2, 81],
    [4, 76],
    [4.5, 73],
    [5, 69],
  ],
].entries())
  for (const [q, n] of notes) note((i * 8 + q) * B, n, i === 5 ? 0.072 : 0.059, 0.25 * s(q * 7), i === 5 ? 1.93 : 1.2)
for (const t of [3.36, 7.35, 9.44, 13.49, 14.65, 17.12]) {
  play(t, 0.055, 0.085, 0, (x) => Math.exp(-x * 91) * (s(pi * 1460 * x) + s(pi * 965 * x) + 0.45 * noise()))
  play(t + 0.036, 0.065, 0.06, 0, (x) => Math.exp(-x * 98) * (s(pi * 815 * x) + 0.48 * noise()))
}
for (const t of [2.55, 3.9, 5.8, 7.98, 11.26, 13.17, 15.1, 17.73, 19, 22.6]) {
  let low = 0,
    mid = 0
  play(t - 0.36, 0.64, 0.102, -0.17, (x) => {
    low = low * 0.975 + noise() * 0.025
    mid = 0.91 * mid + 0.09 * low
    return (low - mid) * s((Math.PI * x) / 0.64) ** 3
  })
}
for (const t of [0.13, 0.24, 0.35, 3.51, 3.78, 4.05, 4.32, 11.26, 14.74, 19.69, 19.83, 20.02, 22.84, 23.06, 23.33])
  note(t, 69 + ([11.26, 14.74, 19.83, 23.06].includes(t) ? 7 : 12), 0.044, 0.12, 0.54)
for (let i = 0; i < Y.length; i++) {
  const t = i / 2 / sr
  Y[i] = Math.tanh(1.3 * Y[i]) * Math.min(1, (27 - t) / 1.18, t / 0.026)
}
export const soundtrack = Y
