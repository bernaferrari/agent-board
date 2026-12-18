import { chromium, expect } from "@playwright/test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { runBd, normalizeIssue } from "../src/beads"

// Keep all gesture tests isolated, even if a regression accidentally commits a drop.
const browser = await chromium.launch({ channel: process.env.AGENTBOARD_BROWSER ?? "chrome" })
const root = await mkdtemp(path.join(os.tmpdir(), "agentboard-ui-"))
const directory = path.join(root, "Day hike")
await mkdir(directory)
const init = Bun.spawn(["bd", "init", "--prefix", "hike", "--skip-agents", "--skip-hooks"], { cwd: directory })
if (await init.exited) throw new Error(await new Response(init.stderr).text())
const preview = Bun.spawn(["bun", "script/preview.ts"], {
  env: {
    ...process.env,
    AGENTBOARD_PROJECT_DIRECTORY: directory,
    AGENTBOARD_DATA_DIR: path.join(root, "data"),
    AGENTBOARD_DESKTOP_STATE: path.join(root, "absent"),
    AGENTBOARD_PREVIEW_PORT: "0",
  },
  stdout: "pipe",
  stderr: "inherit",
})

try {
  const line = await preview.stdout.getReader().read()
  const url = new TextDecoder().decode(line.value).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
  if (!url) throw new Error("Preview did not start")
  const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1280, height: 820 } })
  page.setDefaultTimeout(12000)
  const frame = page.frameLocator("iframe")
  const open = async () => {
    await page.goto(url)
    await frame.locator(".project-choice").first().click()
  }
  await open()
  await expect(frame.getByRole("heading", { name: "Create your first issue" })).toBeVisible({ timeout: 12000 })
  const create = async (title: string, priority: number) =>
    normalizeIssue(await runBd(directory, ["create", title, "-p", String(priority), "-t", "task"])).id
  const later = await create("Save the trail", 0)
  const first = await create("Cache tiles " + "longpath/".repeat(50), 1)
  const second = await create("Draw the route", 2)
  await runBd(directory, ["dep", "add", later, first])
  await open()
  const cards = frame.locator(".issue-card")
  await expect(cards).toHaveCount(3, { timeout: 12000 })
  const ids = await cards.evaluateAll((rows) => rows.map((row) => row.getAttribute("data-issue-id")))
  await expect(frame.locator(".toolbar")).toHaveCSS("border-bottom-width", "0px")
  const openCards = frame.locator('[data-lane-id="open"] .card-open')
  await openCards.first().focus()
  await page.keyboard.press("ArrowDown")
  await expect(openCards.last()).toBeFocused()
  await page.keyboard.press("Home")
  await expect(openCards.first()).toBeFocused()
  await page.keyboard.press("End")
  await expect(openCards.last()).toBeFocused()
  await page.keyboard.press("ArrowLeft")
  await expect(frame.locator('[data-lane-id="blocked"] .card-open')).toBeFocused()
  await expect(frame.locator(".details-modal")).toHaveCount(0)
  await frame.locator(".new-issue").click()
  await frame.locator("#quick-title").fill("Unfinished idea")
  await frame.getByRole("button", { name: "Close quick entry" }).click()
  await frame.locator(".new-issue").click()
  await expect(frame.locator("#quick-title")).toHaveValue("Unfinished idea")
  await frame.locator("#quick-title").press("Escape")
  await expect(frame.locator(".new-issue")).toBeFocused()
  const search = frame.getByRole("searchbox", { name: "Search issues" })
  await search.fill("no-such-match")
  await frame.locator(".empty-state button").click()
  await expect(search).toBeFocused()
  await search.fill(ids[0]!)
  await search.press("Enter")
  const sheet = frame.locator(".details-modal")
  await expect(sheet).toBeVisible()
  await search.fill("")
  await frame.locator(".card-open").first().focus()
  await page.keyboard.press("j")
  await expect(sheet.locator(".sheet-heading-row")).toContainText(ids[1]!)
  await page.keyboard.press("k")
  await expect(sheet.locator(".sheet-heading-row")).toContainText(ids[0]!)
  await page.keyboard.press("Escape")
  await expect(sheet).toHaveCount(0)
  const source = await frame.locator('[data-issue-id="' + second + '"] .card-open').boundingBox()
  const target = await frame.locator('[data-lane-id="in_progress"]').boundingBox()
  if (!source || !target) throw new Error("Drag targets missing")
  const writes: string[] = []
  page.on("request", (request) => {
    if (request.url().endsWith("/tool") && ["issue_update", "board_save_layout"].includes(request.postDataJSON().name))
      writes.push(request.postDataJSON().name)
  })
  await page.mouse.move(source.x + 20, source.y + 20)
  await page.mouse.down()
  await page.mouse.move(target.x + 40, target.y + 80, { steps: 12 })
  await expect(frame.locator(".board-drop-placeholder")).toBeVisible()
  await page.mouse.move(target.x + 40, 5)
  await page.mouse.up()
  await expect(frame.locator(".board-drag-preview")).toHaveCount(0)
  await expect(frame.locator('[data-lane-id="open"] [data-issue-id="' + second + '"]')).toBeVisible()
  expect(writes).toEqual([])
  await frame.locator(".view-switch").getByText("List").click()
  await expect(frame.locator(".list-title")).toHaveCount(3)
  await frame.locator(".list-title").first().focus()
  await page.keyboard.press("ArrowDown")
  await expect(frame.locator(".list-title").nth(1)).toBeFocused()
  await frame.locator(".list-title").first().click()
  await page.keyboard.press("j")
  await expect(sheet.locator(".sheet-heading-row")).toContainText(ids[1]!)
  await page.keyboard.press("Escape")
  await frame.locator(".view-switch").getByText("Graph").click()
  await expect(frame.locator(".graph-node")).toHaveCount(3)
  const connected = frame.locator('.graph-node-group[data-issue-id="' + first + '"]')
  await connected.hover()
  await expect(frame.locator(".graph-edges .edge-active .edge-head")).toHaveCSS("stroke-width", "2.5px")
  await expect(connected.locator(".graph-node-chat")).toHaveCSS("opacity", "1")
  await expect(frame.locator(".graph-node.graph-dim")).toHaveCSS("opacity", "0.45")
  await frame.getByRole("button", { name: "Reset zoom to 100%" }).click()
  for (let i = 0; i < 5; i++) await frame.getByRole("button", { name: "Zoom out" }).click()
  await expect(frame.locator(".graph-canvas")).toHaveAttribute("data-scale", "overview")
  await expect(connected.locator("strong")).toBeVisible()
  await expect(connected.locator(".graph-node-footer")).toBeHidden()
  await frame.getByRole("button", { name: "Reset zoom to 100%" }).click()
  await expect(connected.locator(".graph-node-footer")).toBeVisible()
  await page.setViewportSize({ width: 700, height: 500 })
  const fit = frame.getByRole("button", { name: "Fit graph" })
  await expect(frame.locator(".graph-minimap")).toBeVisible()
  await fit.click()
  await expect(frame.locator(".graph-minimap")).toHaveCount(0)
  const fitted = await frame.locator(".graph-canvas").boundingBox()
  await fit.click()
  await expect.poll(() => frame.locator(".graph-canvas").boundingBox()).toEqual(fitted)
  for (const profile of ["?opencode", "?theme=dark&composer"]) {
    const panel = await browser.newPage({
      hasTouch: true,
      reducedMotion: "reduce",
      viewport: { width: 320, height: 530 },
    })
    panel.setDefaultTimeout(12000)
    await panel.goto(url + profile)
    const app = panel.frameLocator("iframe")
    await app.locator(".project-choice").first().click()
    const field = app.locator("#issue-search")
    await expect(app.locator(".card-open").first()).toBeInViewport({ ratio: 0.9 })
    console.log("Checking", profile)
    const touch = await panel.context().newCDPSession(panel)
    const start = await app.locator(".card-open").first().boundingBox()
    if (!start) throw new Error("Missing touch target")
    const swipe = async (x: number, type: "touchStart" | "touchMove") =>
      touch.send("Input.dispatchTouchEvent", { type, touchPoints: [{ x, y: start.y + 32 }] })
    await swipe(220, "touchStart")
    for (const x of [200, 165, 125, 80, 40, 20]) {
      await swipe(x, "touchMove")
      await panel.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await expect.poll(() => app.locator(".kanban").evaluate((el) => el.scrollLeft)).toBeGreaterThan(50)
    await expect(app.locator(".board-drag-preview")).toHaveCount(0)
    await field.tap()
    await field.fill(first)
    await expect(app.locator(".card-open")).toBeInViewport({ ratio: 0.95 })
    await expect(app.locator(".card-open .drag-grip")).toBeVisible()
    await field.press("Enter")
    const popup = app.locator(".details-modal")
    await popup.getByRole("button", { name: "Show full title" }).click()
    await expect(popup.locator("h2.expanded")).toContainText("Cache tiles")
    await popup.getByRole("button", { name: "Show less" }).click()
    await expect(popup.locator(".modal-body")).toBeVisible()
    expect(await popup.locator(".modal-body").evaluate((el) => el.clientHeight)).toBeGreaterThan(100)
    await popup.getByRole("button", { name: "Close issue" }).click()
    await expect(popup).toHaveCount(0)
    await panel.close()
  }
  console.log("Board, search, navigation, drag cancellation and narrow sheets passed")
} finally {
  await browser.close()
  preview.kill()
  await preview.exited
  await Bun.spawn(["bd", "dolt", "stop"], { cwd: directory, stdout: "ignore", stderr: "ignore" }).exited
  await rm(root, { recursive: true, force: true })
}
