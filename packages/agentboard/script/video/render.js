import { chromium } from "@playwright/test"
import { mkdir } from "node:fs/promises"

import { soundtrack } from "./music.js"

const output = import.meta.dir + "/../../build/video"
await mkdir(output + "/frames", { recursive: true })
const browser = await chromium.launch({ channel: "chrome" })
const preview = process.argv.includes("--preview")
try {
  const page = await browser.newPage()
  await page.route("https://film.test/**", (route) => {
    const asset = new URL(route.request().url()).pathname
    if (!/^\/(index\.html|film\.js|screens\/[a-z]+\.png)$/.test(asset)) return route.abort()
    return route.fulfill({ path: import.meta.dir + asset })
  })
  await page.goto("https://film.test/index.html")
  await page.evaluate(() => ready)
  const frames = preview
    ? [45, 95, 140, 200, 260, 310, 370, 426, 471, 510, 555, 591, 615, 660, 750]
    : Array.from({ length: 810 }, (_, i) => i)
  for (let i = 0; i < frames.length; i += 5) {
    const batch = frames.slice(i, i + 5)
    const images = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          run(id / 30)
          return canvas.toDataURL("image/jpeg", 0.97).split(",")[1]
        }),
      batch,
    )
    await Promise.all(
      images.map((data, j) =>
        Bun.write(output + "/frames/" + String(batch[j]).padStart(4, "0") + ".jpg", Buffer.from(data, "base64")),
      ),
    )
  }
} finally {
  await browser.close()
}
if (!preview) {
  await Bun.write(output + "/audio.f32", soundtrack)
  const encode = Bun.spawn(
    [
      "ffmpeg",
      "-y",
      "-loglevel",
      "error",
      "-framerate",
      "30",
      "-i",
      "frames/%04d.jpg",
      "-f",
      "f32le",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-i",
      "audio.f32",
      "-vf",
      "scale=out_color_matrix=bt709:out_range=limited,format=yuv420p",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "15",
      "-maxrate",
      "14M",
      "-bufsize",
      "24M",
      "-g",
      "60",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-af",
      "loudnorm=I=-16:LRA=8:TP=-1.5",
      "-ar",
      "48000",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "AgentBoard.mp4",
    ],
    { cwd: output, stderr: "inherit" },
  )
  if (await encode.exited) throw Error("FFmpeg failed")
}
console.log(output)
