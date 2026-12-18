import { GRAPH_NODE_HEIGHT } from "./graph-routing"

export function minimapNavigation(input: {
  point: { x: number; y: number }
  graph: { width: number; height: number }
  viewport: { x: number; y: number; width: number; height: number }
  zoom: number
  padding?: { x: number; y: number }
  anchor?: { x: number; y: number }
}) {
  const padding = input.padding ?? { x: 0, y: 0 }
  const left = (input.viewport.x - padding.x) / input.zoom
  const top = (input.viewport.y - padding.y) / input.zoom
  const inside =
    input.point.x >= left &&
    input.point.x <= left + input.viewport.width / input.zoom &&
    input.point.y >= top &&
    input.point.y <= top + input.viewport.height / input.zoom
  // Grabbing the visible window preserves the grab point; clicking elsewhere recenters it.
  const anchor = input.anchor ?? {
    x: inside ? input.point.x - left : input.viewport.width / input.zoom / 2,
    y: inside ? input.point.y - top : input.viewport.height / input.zoom / 2,
  }
  return {
    anchor,
    left: Math.max(
      0,
      Math.min(
        Math.max(0, input.graph.width * input.zoom + padding.x * 2 - input.viewport.width),
        (input.point.x - anchor.x) * input.zoom + padding.x,
      ),
    ),
    top: Math.max(
      0,
      Math.min(
        Math.max(0, input.graph.height * input.zoom + padding.y * 2 - input.viewport.height),
        (input.point.y - anchor.y) * input.zoom + padding.y,
      ),
    ),
  }
}

export function graphFitViewport(input: {
  nodes: { x: number; y: number }[]
  viewport: { width: number; height: number }
  exclusion?: { x: number; y: number; width: number; height: number }
  exclusions?: { x: number; y: number; width: number; height: number }[]
}) {
  if (!input.nodes.length || input.viewport.width <= 0 || input.viewport.height <= 0) return
  const bounds = {
    left: Math.min(...input.nodes.map((node) => node.x)),
    top: Math.min(...input.nodes.map((node) => node.y)),
    right: Math.max(...input.nodes.map((node) => node.x + 276)),
    bottom: Math.max(...input.nodes.map((node) => node.y + GRAPH_NODE_HEIGHT)),
  }
  const exclusions = [...(input.exclusion ? [input.exclusion] : []), ...(input.exclusions ?? [])].filter(
    (rect) => rect.width > 0 && rect.height > 0,
  )
  const xs = [
    ...new Set([
      0,
      input.viewport.width,
      ...exclusions.flatMap((rect) => [
        Math.max(0, Math.min(input.viewport.width, rect.x)),
        Math.max(0, Math.min(input.viewport.width, rect.x + rect.width)),
      ]),
    ]),
  ].sort((a, b) => a - b)
  const ys = [
    ...new Set([
      0,
      input.viewport.height,
      ...exclusions.flatMap((rect) => [
        Math.max(0, Math.min(input.viewport.height, rect.y)),
        Math.max(0, Math.min(input.viewport.height, rect.y + rect.height)),
      ]),
    ]),
  ].sort((a, b) => a - b)
  // With only the two corner overlays, boundary combinations are a small,
  // bounded search for an empty rectangle above, beside, or between them.
  const candidates = xs
    .flatMap((x) =>
      xs
        .filter((right) => right - x > 96)
        .flatMap((right) =>
          ys.flatMap((y) =>
            ys.filter((bottom) => bottom - y > 96).map((bottom) => ({ x, y, width: right - x, height: bottom - y })),
          ),
        ),
    )
    .filter(
      (region) =>
        !exclusions.some(
          (rect) =>
            region.x < rect.x + rect.width &&
            region.x + region.width > rect.x &&
            region.y < rect.y + rect.height &&
            region.y + region.height > rect.y,
        ),
    )
  const zoomFor = (region: { width: number; height: number }) =>
    Math.min(
      1.15,
      Math.max(region.width - 96, region.width / 2) / (bounds.right - bounds.left),
      Math.max(region.height - 96, region.height / 2) / (bounds.bottom - bounds.top),
    )
  const region = candidates.reduce(
    (best, candidate) =>
      zoomFor(candidate) > zoomFor(best) ||
      (zoomFor(candidate) === zoomFor(best) && candidate.width * candidate.height > best.width * best.height)
        ? candidate
        : best,
    candidates[0] ?? { x: 0, y: 0, ...input.viewport },
  )
  const zoom = zoomFor(region)
  return {
    zoom,
    // Keep full-viewport trailing space available for scrolling far-off pins,
    // but center the occupied bounds inside the chosen composer-free region.
    padding: { x: input.viewport.width / 2, y: input.viewport.height / 2 },
    left: ((bounds.left + bounds.right) / 2) * zoom + (input.viewport.width - region.width) / 2 - region.x,
    top: ((bounds.top + bounds.bottom) / 2) * zoom + (input.viewport.height - region.height) / 2 - region.y,
  }
}

export function graphZoomViewport(input: {
  point: { x: number; y: number }
  viewport: { x: number; y: number }
  padding: { x: number; y: number }
  zoom: number
  nextZoom: number
}) {
  return {
    left: Math.max(
      0,
      ((input.viewport.x + input.point.x - input.padding.x) / input.zoom) * input.nextZoom +
        input.padding.x -
        input.point.x,
    ),
    top: Math.max(
      0,
      ((input.viewport.y + input.point.y - input.padding.y) / input.zoom) * input.nextZoom +
        input.padding.y -
        input.point.y,
    ),
  }
}

export function graphRevealOffset(input: {
  node: { x: number; y: number; width: number; height: number }
  viewport: { width: number; height: number }
}) {
  const offset = (start: number, size: number, available: number) => {
    const visible = Math.max(0, Math.min(start + size, available) - Math.max(start, 0))
    // Selection should not move a node that is already comfortably visible.
    if (visible >= Math.min(size, available) * 0.75) return 0
    const before = start - 12
    const after = start + size - available + 12
    return Math.abs(before) < Math.abs(after) ? before : after
  }
  return {
    x: offset(input.node.x, input.node.width, input.viewport.width),
    y: offset(input.node.y, input.node.height, input.viewport.height),
  }
}
