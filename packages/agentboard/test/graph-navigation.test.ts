import { expect, test } from "bun:test"
import { graphFitViewport, graphRevealOffset, graphZoomViewport, minimapNavigation } from "../src/ui/graph-navigation"

test("Fit centers occupied nodes independently of their distance from the canvas origin", () => {
  const viewport = { width: 1000, height: 600 }
  const nearby = graphFitViewport({ nodes: [{ x: 112, y: 112 }], viewport })!
  const pinned = graphFitViewport({ nodes: [{ x: 5112, y: 4112 }], viewport })!
  expect(pinned.zoom).toBe(nearby.zoom)
  expect(pinned.zoom).toBe(1.15)
  expect(pinned.left - nearby.left).toBeCloseTo(5000 * pinned.zoom)
  expect(pinned.top - nearby.top).toBeCloseTo(4000 * pinned.zoom)
  expect((5112 + 138) * pinned.zoom + pinned.padding.x - pinned.left).toBe(500)
  expect((4112 + 62) * pinned.zoom + pinned.padding.y - pinned.top).toBe(300)
  const narrow = graphFitViewport({ nodes: [{ x: 5112, y: 4112 }], viewport: { width: 320, height: 400 } })!
  expect(narrow.zoom).toBeCloseTo(224 / 276)
  expect((5112 + 138) * narrow.zoom + narrow.padding.x - narrow.left).toBe(160)
  expect(graphFitViewport({ nodes: [], viewport })).toBeUndefined()
})

test("Fit chooses the larger composer-free region and centers every node inside it", () => {
  const viewport = { width: 1000, height: 600 }
  const exclusion = { x: 560, y: 472, width: 440, height: 128 }
  const tall = graphFitViewport({
    nodes: [
      { x: 0, y: 0 },
      { x: 0, y: 1000 },
    ],
    viewport,
    exclusion,
  })!
  expect(tall.zoom).toBeCloseTo(504 / 1124)
  expect(138 * tall.zoom + tall.padding.x - tall.left).toBeCloseTo(280)
  expect(562 * tall.zoom + tall.padding.y - tall.top).toBeCloseTo(300)
  expect(1124 * tall.zoom + tall.padding.y - tall.top).toBeCloseTo(552)
  const wide = graphFitViewport({
    nodes: [
      { x: 0, y: 0 },
      { x: 1000, y: 0 },
    ],
    viewport,
    exclusion,
  })!
  expect(wide.zoom).toBeCloseTo(904 / 1276)
  expect(638 * wide.zoom + wide.padding.x - wide.left).toBeCloseTo(500)
  expect(62 * wide.zoom + wide.padding.y - wide.top).toBeCloseTo(236)
  expect(124 * wide.zoom + wide.padding.y - wide.top).toBeLessThan(472)
  // A sheet that already covers the composer leaves only a tiny intersection.
  const sheet = graphFitViewport({
    nodes: [
      { x: 0, y: 0 },
      { x: 0, y: 1000 },
    ],
    viewport,
    exclusion: { ...exclusion, x: 980, width: 20 },
  })!
  expect(138 * sheet.zoom + sheet.padding.x - sheet.left).toBeCloseTo(490)
  const clear = graphFitViewport({ nodes: [{ x: 0, y: 0 }], viewport, exclusion: { ...exclusion, width: 0 } })!
  expect(clear.left).toBe(138 * clear.zoom)
})

test("Fit clears both corner overlays using the middle for tall graphs and the top for wide graphs", () => {
  const viewport = { width: 1000, height: 600 }
  const exclusions = [
    { x: 0, y: 400, width: 220, height: 200 },
    { x: 560, y: 472, width: 440, height: 128 },
  ]
  const tallNodes = [
    { x: 0, y: 0 },
    { x: 0, y: 1000 },
  ]
  const wideNodes = [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
  ]
  const tall = graphFitViewport({ nodes: tallNodes, viewport, exclusions })!
  const wide = graphFitViewport({ nodes: wideNodes, viewport, exclusions })!
  expect(138 * tall.zoom + tall.padding.x - tall.left).toBeCloseTo(390)
  expect(562 * tall.zoom + tall.padding.y - tall.top).toBeCloseTo(300)
  expect(638 * wide.zoom + wide.padding.x - wide.left).toBeCloseTo(500)
  expect(62 * wide.zoom + wide.padding.y - wide.top).toBeCloseTo(200)
  for (const [nodes, fit] of [
    [tallNodes, tall],
    [wideNodes, wide],
  ] as const) {
    for (const node of nodes) {
      const x = node.x * fit.zoom + fit.padding.x - fit.left
      const y = node.y * fit.zoom + fit.padding.y - fit.top
      for (const rect of exclusions) {
        expect(
          x < rect.x + rect.width &&
            x + 276 * fit.zoom > rect.x &&
            y < rect.y + rect.height &&
            y + 124 * fit.zoom > rect.y,
        ).toBe(false)
      }
    }
  }
})

test("zoom preserves the pointer world point with scroll and camera padding", () => {
  const pointer = graphZoomViewport({
    point: { x: 200, y: 150 },
    viewport: { x: 1200, y: 600 },
    padding: { x: 400, y: 250 },
    zoom: 0.75,
    nextZoom: 1.2,
  })
  expect(pointer.left).toBeCloseTo(1800)
  expect(pointer.top).toBeCloseTo(900)
  expect(
    graphZoomViewport({
      point: { x: 400, y: 250 },
      viewport: { x: 300, y: 180 },
      padding: { x: 400, y: 250 },
      zoom: 1,
      nextZoom: 0.5,
    }),
  ).toEqual({ left: 150, top: 90 })
})

test("minimap dragging retains its grab point in a fitted padded camera", () => {
  const input = {
    graph: { width: 1600, height: 1000 },
    viewport: { x: 300, y: 200, width: 800, height: 500 },
    zoom: 1,
    padding: { x: 400, y: 250 },
  }
  const start = minimapNavigation({ ...input, point: { x: 100, y: 100 } })
  expect(start).toEqual({ left: 300, top: 200, anchor: { x: 200, y: 150 } })
  expect(minimapNavigation({ ...input, point: { x: 200, y: 200 }, anchor: start.anchor })).toEqual({
    left: 400,
    top: 300,
    anchor: start.anchor,
  })
})

test("minimap drag retains the grabbed window point across viewport updates and zoom", () => {
  const start = minimapNavigation({
    point: { x: 500, y: 350 },
    graph: { width: 1600, height: 1000 },
    viewport: { x: 200, y: 100, width: 400, height: 250 },
    zoom: 0.5,
  })
  expect(start.anchor).toEqual({ x: 100, y: 150 })
  expect(start.left).toBe(200)
  expect(start.top).toBe(100)
  const moved = minimapNavigation({
    point: { x: 750, y: 470 },
    graph: { width: 1600, height: 1000 },
    viewport: { x: 280, y: 140, width: 400, height: 250 },
    zoom: 0.5,
    anchor: start.anchor,
  })
  expect(moved.left).toBe(325)
  expect(moved.top).toBe(160)
})

test("graph selection leaves comfortably visible nodes in place, including oversized nodes", () => {
  expect(
    graphRevealOffset({ node: { x: 80, y: 80, width: 276, height: 144 }, viewport: { width: 800, height: 500 } }),
  ).toEqual({ x: 0, y: 0 })
  expect(
    graphRevealOffset({ node: { x: -50, y: 380, width: 276, height: 144 }, viewport: { width: 800, height: 500 } }),
  ).toEqual({ x: 0, y: 0 })
  expect(
    graphRevealOffset({ node: { x: -50, y: 40, width: 276, height: 144 }, viewport: { width: 200, height: 300 } }),
  ).toEqual({ x: 0, y: 0 })
})

test("obscured graph selection reveals only the nearest edge instead of recentering", () => {
  expect(
    graphRevealOffset({ node: { x: 740, y: 470, width: 276, height: 144 }, viewport: { width: 800, height: 500 } }),
  ).toEqual({ x: 228, y: 126 })
  expect(
    graphRevealOffset({ node: { x: -220, y: -120, width: 276, height: 144 }, viewport: { width: 800, height: 500 } }),
  ).toEqual({ x: -232, y: -132 })
  expect(
    graphRevealOffset({ node: { x: 150, y: 30, width: 276, height: 144 }, viewport: { width: 200, height: 300 } }),
  ).toEqual({ x: 138, y: 0 })
})

test("minimap navigation recenters outside clicks and clamps captured drags to graph edges", () => {
  const start = minimapNavigation({
    point: { x: 900, y: 650 },
    graph: { width: 1600, height: 1000 },
    viewport: { x: 0, y: 0, width: 400, height: 250 },
    zoom: 1,
  })
  expect(start).toEqual({ anchor: { x: 200, y: 125 }, left: 700, top: 525 })
  expect(
    minimapNavigation({
      point: { x: 9000, y: -100 },
      graph: { width: 1600, height: 1000 },
      viewport: { x: 0, y: 0, width: 400, height: 250 },
      zoom: 1,
      anchor: start.anchor,
    }),
  ).toEqual({ anchor: start.anchor, left: 1200, top: 0 })
  expect(
    minimapNavigation({
      point: { x: 100, y: 100 },
      graph: { width: 800, height: 500 },
      viewport: { x: 0, y: 0, width: 1000, height: 700 },
      zoom: 0.3,
    }),
  ).toMatchObject({ left: 0, top: 0 })
})

test("Fit includes both ends of a long dependency chain below manual zoom limits", () => {
  const viewport = { width: 800, height: 460 }
  const last = 579 * 368
  const result = graphFitViewport({
    nodes: [
      { x: 0, y: 0 },
      { x: last, y: 0 },
    ],
    viewport,
  })!
  expect(result.zoom).toBeGreaterThan(0)
  expect(result.zoom).toBeLessThan(0.01)
  expect(result.padding.x - result.left).toBeCloseTo(48)
  expect((last + 276) * result.zoom + result.padding.x - result.left).toBeCloseTo(752)
})
