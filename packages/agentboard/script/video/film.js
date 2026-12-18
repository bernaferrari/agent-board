const W = 1440,
  H = 1080,
  canvas = document.createElement("canvas")
canvas.width = W
canvas.height = H
const c = canvas.getContext("2d", { alpha: false }),
  screens = {},
  accent = "#5126e6",
  ink = "#222339"
const ready = Promise.all(
  "board graph active sheet report progress menu added done".split(" ").map(async (n) => {
    const img = new Image()
    img.src = "screens/" + n + ".png"
    await img.decode()
    screens[n] = img
  }),
)
const clamp = (x) => Math.max(0, Math.min(1, x)),
  ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2)
const move = (x, a, b) => ease(clamp((x - a) / (b - a))),
  mix = (a, b, t) => a + (b - a) * t
const pop = (x, a, d = 0.55) => 1 - Math.pow(1 - clamp((x - a) / d), 4)
function box(x, y, w, h, r) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}
function layer(a, fn) {
  if (a <= 0) return
  c.save()
  c.globalAlpha *= Math.min(a, 1)
  fn()
  c.restore()
}
function txt(s, x, y, size, weight = 600, color = ink, align = "left", space = -0.035) {
  c.font = weight + " " + size + "px system-ui"
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = "alphabetic"
  c.letterSpacing = space * size + "px"
  c.fillText(s, x, y)
  return c.measureText(s).width
}
function spectrum(x, width) {
  const gradient = c.createLinearGradient(x, 0, x + width, 0)
  for (const [offset, color] of [
    [0, "#3712fb"],
    [0.32, "#6c04dc"],
    [0.57, "#bb1395"],
    [0.8, "#f13945"],
    [1, "#ff8300"],
  ])
    gradient.addColorStop(offset, color)
  return gradient
}
const hues = [253, 224, 356, 32, 149]
function bead(x, y, r, hue) {
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  const tint = (light, alpha = 1) => "hsla(" + hue + ",98%," + light + "%," + alpha + ")"
  c.save()
  c.translate(0.36, 1.11)
  c.scale(1.45, 0.44)
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  shadow.addColorStop(0, tint(40, 0.42))
  shadow.addColorStop(0.48, tint(52, 0.16))
  shadow.addColorStop(1, tint(70, 0))
  c.fillStyle = shadow
  c.fillRect(-1, -1, 2, 2)
  c.restore()
  c.beginPath()
  c.arc(0, 0, 1, 0, Math.PI * 2)
  c.clip()
  const g = c.createRadialGradient(0.13, 0.38, 0, 0, 0, 1)
  for (const [at, l] of [
    [0, 95],
    [0.28, 78],
    [0.63, 58],
    [0.84, 38],
    [0.94, 20],
    [1, 80],
  ])
    g.addColorStop(at, tint(l))
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.rotate(-0.63)
  for (const [a, b, w, h, opacity] of [
    [-0.1, -0.78, 0.46, 0.12, 0.93],
    [0.39, -0.55, 0.105, 0.066, 0.74],
    [0, 0.78, 0.62, 0.06, 0.59],
  ]) {
    c.beginPath()
    c.ellipse(a, b, w, h, 0, 0, Math.PI * 2)
    c.fillStyle = "rgba(255,255,255," + opacity + ")"
    c.fill()
  }
  c.restore()
}
function background(t) {
  c.fillStyle = "#fffdfc"
  c.fillRect(0, 0, W, H)
  for (const [x, y, color] of [
    [0, 1010, "#e6e0ff"],
    [1420, 910, "#ffe5d7"],
    [1160, -380, "#ffedf8"],
  ]) {
    const g = c.createRadialGradient(x, y, 0, x, y, 800 + 60 * Math.cos(t * 0.53))
    g.addColorStop(0, color)
    g.addColorStop(1, "#fffdfc00")
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
  }
}
function panel(y, h, draw, scale = 1) {
  c.save()
  c.translate(720, y + h / 2)
  c.scale(scale, scale)
  c.translate(-720, -y - h / 2)
  c.shadowColor = "#38215238"
  c.shadowBlur = 53
  c.shadowOffsetY = 24
  box(64, y, 1312, h, 26)
  c.fillStyle = "#fff"
  c.fill()
  c.shadowColor = "transparent"
  c.save()
  c.clip()
  c.translate(64, y)
  draw()
  c.restore()
  box(64, y, 1312, h, 26)
  c.strokeStyle = "#3b284531"
  c.lineWidth = 2
  c.stroke()
  c.restore()
}
function cam(x, y, z, fn) {
  c.save()
  c.scale(z, z)
  c.translate(-x, -y)
  fn()
  c.restore()
}
function shot(n, x = 0, y = 0) {
  c.drawImage(screens[n], x, y, 1300, 868)
}
function highlight(x, y, w, h, q, r = 9) {
  layer(q, () => {
    box(x, y, w, h, r)
    c.lineWidth = 1.65
    c.strokeStyle = accent
    c.stroke()
    c.fillStyle = "#7228ff0d"
    c.fill()
  })
}
function point(x, y, z, t, when = -10, opacity = 1) {
  layer(opacity, () => {
    c.translate(x, y)
    c.scale(1 / z, 1 / z)
    const k = clamp((t - when) / 0.46)
    if (k > 0 && k < 1) {
      c.beginPath()
      c.arc(0, 0, 13 + k * 36, 0, Math.PI * 2)
      c.strokeStyle = "rgba(80,41,230," + (1 - k) + ")"
      c.lineWidth = 4
      c.stroke()
    }
    const s = 1 - 0.15 * Math.sin(Math.PI * clamp((t - when + 0.08) / 0.23))
    c.scale(s, s)
    c.shadowColor = "#34244850"
    c.shadowBlur = 7
    c.shadowOffsetY = 3
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(5, 37)
    c.lineTo(14, 28)
    c.lineTo(22, 45)
    c.lineTo(30, 41)
    c.lineTo(22, 25)
    c.lineTo(36, 24)
    c.closePath()
    c.lineJoin = "round"
    c.lineWidth = 5
    c.strokeStyle = "#fff"
    c.stroke()
    c.fillStyle = ink
    c.fill()
  })
}
const spring = (x) => {
  x = clamp(x)
  return 1 - (1 - x) ** 3 * Math.cos(x * 5.2)
}
function crop(n, x, y, w, h, X = x, Y = y, k = 1) {
  c.drawImage(screens[n], 2 * x, 2 * y, 2 * w, 2 * h, X, Y, w * k, h * k)
}
function ride(t, frames) {
  const i = frames.findIndex((a) => a[0] > t)
  if (i <= 0) return frames[i === 0 ? 0 : frames.length - 1].slice(1)
  const l = frames[i - 1],
    r = frames[i],
    p = move(t, l[0], r[0])
  return l.slice(1).map((v, j) => mix(v, r[j + 1], p))
}
function pointer(t, z, frames, clicks) {
  const [x, y] = ride(t, frames)
  point(x, y, z, t, clicks.filter((a) => a < t + 0.08).at(-1) ?? -1)
}
function callout(t, start, end, left, right) {
  const p = pop(t, start, 0.43),
    q = move(t, end - 0.28, end)
  if (t < start || t >= end) return
  c.save()
  c.beginPath()
  c.rect(44, 133, 1356, 115)
  c.clip()
  const w = txt(left, 65, 216 + 103 * (1 - p) - 112 * q, 67, 630)
  txt(right, 65 + w, 216 + 103 * (1 - pop(t, start + 0.09, 0.43)) - 112 * q, 67, 630, accent)
  c.restore()
}
function run(t) {
  background(t)
  c.imageSmoothingQuality = "high"
  const shift = move(t, 1.89, 2.72),
    out = move(t, 22.22, 23.02)
  if (t < 23.02) {
    c.save()
    c.translate(0, -out * 330)
    if (shift < 1) {
      c.save()
      c.translate(0, -335 * shift)
      const a = spring((t + 0.04) / 0.78)
      for (const [x, y, r, i] of [
        [145, 114, 40, 0],
        [233, 212, 23, 1],
        [1272, 180, 43, 3],
        [1170, 70, 21, 2],
      ])
        bead(x, y - 224 * (1 - spring((t + 0.07 - i * 0.04) / 0.75)) + 7 * Math.sin(t * 3 + i), r, hues[i])
      txt("AgentBoard", 720, 181 + 90 * (1 - a), 146, 730, spectrum(323, 796), "center")
      c.beginPath()
      c.rect(0, 212, 1440, 116)
      c.clip()
      txt("Watch your agent work in Beads.", 720, 284 + 130 * (1 - pop(t, 0.19, 0.55)), 60, 520, ink, "center")
      c.restore()
    }
    if (t > 2.48) {
      const y = 118 * (1 - pop(t, 2.48, 0.42))
      txt("AgentBoard", 65, 100 - y, 48, 720, spectrum(65, 265))
      const times = [2.4, 7.35, 9.45, 12.9, 19.56, 22.5]
      for (const [i, hue] of hues.entries()) {
        const bounce = clamp((t - times[i]) / 0.56)
        const h = Math.sin(bounce * Math.PI)
        bead(1080 + i * 65, 84 - y - h * 23, 15 + 5 * h, hue)
      }
    }
    callout(t, 2.46, 5.35, "What’s ", "blocking offline maps?")
    callout(t, 5.35, 8.97, "Five tasks ", "depend on this one.")
    callout(t, 8.97, 12.87, "Check your agent’s ", "updates.")
    callout(t, 12.87, 17.22, "Bring the issue ", "into chat.")
    callout(t, 17.22, 19.56, "Back to ", "the graph.")
    callout(t, 19.56, 22.53, "Cache complete. ", "Two tasks unblocked.")
    c.restore()
    const Y = 262 + 120 * (1 - shift) + 104 * (1 - pop(t, 0, 0.93)) + 1010 * out
    // Each camera keyframe holds seconds, zoom, left and top in CSS pixels.
    const [z, rawX, y] = ride(t, [
      [0, 1.01, 0, 0],
      [1.87, 1.04, 0, 0],
      [3.26, 2.38, 0, 0],
      [3.47, 2.38, 0, 0],
      [4.58, 1.03, 9, 4],
      [4.95, 1.03, 9, 4],
      [6.42, 2.08, 20, 153],
      [7.36, 2.13, 21, 159],
      [8.58, 2.48, 771, 54],
      [9.38, 2.52, 779, 54],
      [10.41, 2.94, 853, 111],
      [11.37, 2.94, 853, 111],
      [11.95, 2.78, 827, 158],
      [12.69, 2.78, 827, 158],
      [13.39, 2.65, 804, 54],
      [14.58, 2.65, 804, 54],
      [15.47, 2.89, 846, 484],
      [16.1, 2.89, 846, 484],
      [16.97, 1.87, 597, 0],
      [17.16, 1.87, 597, 0],
      [18.21, 1.035, 9, 0],
      [18.55, 1.035, 9, 0],
      [19.47, 2.15, 34, 169],
      [20.73, 2.15, 34, 169],
      [22.46, 1.03, 9, 0],
    ])
    const x = Math.min(rawX, 1300 - 1312 / z)
    panel(
      Y,
      738,
      () =>
        cam(x, y, z, () => {
          if (t < 3.4) {
            if (t < 1.44) {
              crop("board", 0, 0, 1300, 54)
              for (let i = 0; i < 5; i++) {
                const p = pop(t, 0.09 * Math.abs(i - 2), 1.1)
                crop("board", 12 + 256 * i, 54, i === 4 ? 264 : 256, 684, 12 + 256 * i, 54 + 395 * (1 - p))
              }
            } else shot("board")
            pointer(
              t,
              z,
              [
                [1.05, 795, 729],
                [1.97, 621, 170],
                [2.34, 593, 149],
                [3.25, 320, 29],
              ],
              [3.36],
            )
          } else if (t < 7.39) {
            if (t < 5.15) {
              shot("graph")
              // Reveal the edges separately so the nodes can spring into place.
              const cards = [
                [65, 289],
                [65, 445],
                [377, 211],
                [377, 367],
                [377, 523],
                [689, 367],
                [1001, 289],
                [1001, 445],
              ]
              c.fillStyle = "#f9f9f9"
              c.fillRect(26, 105, 1246, 594)
              c.save()
              c.beginPath()
              c.rect(28, 107, 1250 * move(t, 3.57, 4.7), 592)
              c.clip()
              crop("graph", 28, 107, 1250, 592)
              c.restore()
              for (const [i, [a, b]] of cards.entries()) {
                c.fillStyle = "#f9f9f9"
                c.fillRect(a - 4, b - 4, 242, 113)
                const k = spring((t - 3.46 - (a - 65) / 1040 - 0.054 * (i % 2)) / 0.49)
                if (k > 0) crop("graph", a - 3, b - 3, 240, 111, a - 3 + 120 * (1 - k), b - 3 + 55 * (1 - k), k)
              }
            } else shot(t < 5.96 ? "graph" : "active")
            if (t > 6.05) trace(t - 6.05)
            pointer(
              t,
              z,
              [
                [3.4, 320, 29],
                [4.85, 777, 408],
                [5.18, 735, 417],
                [6.37, 196, 345],
                [7.23, 158, 333],
              ],
              [3.36, 7.35],
            )
          } else if (t < 17.16) {
            const d = move(t, 7.39, 7.97)
            if (d < 1) {
              shot("active")
              crop("sheet", 862, 54, 438, 686, 862 + (1 - d) * 440, 54)
            } else if (t < 9.48) shot("sheet")
            else if (t < 11.52) {
              shot("report")
              const p = move(t, 11.02, 11.5)
              c.fillStyle = "#fff"
              c.fillRect(881, 270, 419, 180)
              crop("report", 881, 270, 419, 75, 881, 270 + 81 * p)
              if (p > 0) crop("progress", 881, 348 - 78 * p, 419, 78 * p, 881, 270)
            } else if (t < 14.69) {
              shot("progress")
              if (t > 13.53) {
                const k = spring((t - 13.53) / 0.34)
                crop("menu", 1033, 118, 205, 249, 1238 - 205 * k, 118, k)
              }
            } else {
              shot("added")
              const q = move(t, 15.31, 15.62) - move(t, 16.04, 16.4)
              if (q > 0) highlight(892, 686, 394, 40, q, 7)
            }
            pointer(
              t,
              z,
              [
                [7.39, 158, 333],
                [8.56, 956, 143],
                [9.33, 1050, 186],
                [9.64, 1050, 186],
                [10.55, 1219, 322],
                [11, 1246, 337],
                [11.65, 1256, 406],
                [12.68, 1246, 415],
                [13.44, 1216, 91],
                [13.73, 1216, 91],
                [14.39, 1148, 214],
                [14.74, 1148, 214],
                [15.51, 1211, 658],
                [16, 1211, 658],
                [17, 1258, 92],
              ],
              [7.35, 9.44, 13.49, 14.65, 17.12],
            )
          } else {
            shot(t < 19.69 ? "graph" : "done")
            if (t < 17.73) crop("added", 863, 54, 437, 686, 863 + 440 * move(t, 17.16, 17.73), 54)
            if (t < 18.77)
              pointer(
                t,
                z,
                [
                  [17.16, 1258, 92],
                  [18.22, 1052, 395],
                  [18.77, 970, 807],
                ],
                [17.12],
              )
            if (t > 19.66 && t < 21.55) {
              const u = clamp((t - 19.66) / 0.48)
              if (u < 1) {
                box(65 - 11 * u, 289 - 11 * u, 234 + 22 * u, 105 + 22 * u, 10)
                c.lineWidth = 2 * (1 - u)
                c.strokeStyle = accent
                c.stroke()
              }
              trace(t - 19.76)
            }
          }
        }),
      1 - 0.07 * out,
    )
  }
  if (t > 22.53) {
    const s = t - 22.53
    for (const [i, hue] of hues.entries())
      bead(720 + 112 * (i - 2), 258 - 360 * (1 - spring((s - i * 0.07) / 0.81)), 39, hue)
    for (const [i, [label, y, size]] of [
      ["AgentBoard", 507, 137],
      ["For ChatGPT and OpenCode Desktop", 630, 52],
    ].entries()) {
      c.save()
      c.beginPath()
      c.rect(0, y - size - 4, 1440, size + 44)
      c.clip()
      txt(
        label,
        720,
        y + (size + 59) * (1 - pop(s, 0.16 + i * 0.17, 0.68)),
        size,
        i ? 490 : 730,
        i ? ink : spectrum(342, 756),
        "center",
      )
      c.restore()
    }
    const w = 922 * spring((s - 0.62) / 0.68)
    if (w > 0) {
      c.save()
      box(720 - w / 2, 753, w, 107, 54)
      c.fillStyle = "#242139"
      c.fill()
      c.clip()
      txt("github.com/bernaferrari/agent-board", 720, 821, 43, 620, "#fff", "center", -0.025)
      c.restore()
    }
  }
}
function trace(s) {
  for (const i of [-1, 1]) {
    const p = clamp((s - (i + 1) * 0.08) / 0.68)
    if (p <= 0 || p >= 1) continue
    c.save()
    c.beginPath()
    c.moveTo(309, 341)
    c.lineTo(330, 341)
    c.quadraticCurveTo(338, 341, 338, 341 + 8 * i)
    c.lineTo(338, 341 + 70 * i)
    c.quadraticCurveTo(338, 341 + 78 * i, 346, 341 + 78 * i)
    c.lineTo(367, 341 + 78 * i)
    c.lineCap = "round"
    c.lineWidth = 2.4
    c.strokeStyle = accent
    c.shadowColor = accent
    c.shadowBlur = 9
    c.setLineDash([58, 220])
    c.lineDashOffset = 59 - 196 * p
    c.stroke()
    c.restore()
  }
}
