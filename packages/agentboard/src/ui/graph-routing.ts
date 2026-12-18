export const GRAPH_NODE_HEIGHT = 124

type Point = { x: number; y: number }
type Node = Point & { id: string }

// Keep incoming arrows distinct, ordered by their source on each side of a card.
export function incomingPorts(
  nodes: Map<string, Node>,
  edges: { id: string; sourceIssueID: string; targetIssueID: string }[],
) {
  const sides = new Map<string, { id: string; coordinate: number }[]>()
  for (const edge of edges) {
    const from = nodes.get(edge.sourceIssueID)
    const to = nodes.get(edge.targetIssueID)
    if (!from || !to) continue
    const horizontal = Math.abs(from.x - to.x) >= Math.abs(from.y - to.y)
    const side = horizontal ? (from.x < to.x ? "left" : "right") : from.y < to.y ? "top" : "bottom"
    const key = to.id + ":" + side
    const group = sides.get(key) ?? []
    group.push({ id: edge.id, coordinate: horizontal ? from.y - to.y : from.x - to.x })
    sides.set(key, group)
  }
  const offsets = new Map<string, number>()
  for (const group of sides.values()) {
    group.sort((a, b) => a.coordinate - b.coordinate || a.id.localeCompare(b.id))
    const aligned = group.findIndex((edge) => edge.coordinate === 0)
    const center = aligned < 0 ? (group.length - 1) / 2 : aligned
    const step = Math.min(28, 42 / Math.max(1, center, group.length - 1 - center))
    group.forEach((edge, index) => offsets.set(edge.id, (index - center) * step))
  }
  return offsets
}

// Rectilinear candidates keep long prerequisites out of intervening cards. The
// outer lanes provide a fallback; attachment sides follow geometry, not old depth.
export function graphEdgeRoute(
  source: Node,
  target: Node,
  nodes: Node[],
  offset = 0,
  targetOffset = Math.min(40, offset * 8),
) {
  const rects = nodes.map((node) => ({
    id: node.id,
    left: node.x - 8,
    right: node.x + 284,
    top: node.y - 8,
    bottom: node.y + GRAPH_NODE_HEIGHT + 8,
  }))
  const ports = (node: Node, side: "left" | "right" | "top" | "bottom") => {
    const shift = node === target ? targetOffset : Math.min(40, offset * 8)
    const point =
      side === "left"
        ? { x: node.x - 12, y: node.y + GRAPH_NODE_HEIGHT / 2 + shift }
        : side === "right"
          ? { x: node.x + 288, y: node.y + GRAPH_NODE_HEIGHT / 2 + shift }
          : side === "top"
            ? { x: node.x + 138 + shift, y: node.y - 12 }
            : { x: node.x + 138 + shift, y: node.y + GRAPH_NODE_HEIGHT + 12 }
    return {
      point,
      lead: {
        x: point.x + (side === "right" ? 24 : side === "left" ? -24 : 0),
        y: point.y + (side === "bottom" ? 24 : side === "top" ? -24 : 0),
      },
    }
  }
  const pairs: ["left" | "right" | "top" | "bottom", "left" | "right" | "top" | "bottom"][] =
    Math.abs(target.x - source.x) >= Math.abs(target.y - source.y)
      ? [
          [target.x >= source.x ? "right" : "left", target.x >= source.x ? "left" : "right"],
          ["top", "top"],
          ["bottom", "bottom"],
        ]
      : [
          [target.y >= source.y ? "bottom" : "top", target.y >= source.y ? "top" : "bottom"],
          ["right", "right"],
          ["left", "left"],
        ]
  const score = (points: Point[]) =>
    points.slice(1).reduce(
      (total, point, index) => {
        const previous = points[index]
        const hits = rects.reduce((hits, rect) => {
          if ((rect.id === source.id && index === 0) || (rect.id === target.id && index === points.length - 2))
            return hits
          const crosses =
            point.y === previous.y
              ? point.y >= rect.top &&
                point.y <= rect.bottom &&
                Math.max(point.x, previous.x) >= rect.left &&
                Math.min(point.x, previous.x) <= rect.right
              : point.x >= rect.left &&
                point.x <= rect.right &&
                Math.max(point.y, previous.y) >= rect.top &&
                Math.min(point.y, previous.y) <= rect.bottom
          return hits + Number(crosses)
        }, 0)
        return {
          collisions: total.collisions + hits,
          length: total.length + Math.hypot(point.x - previous.x, point.y - previous.y) + 12,
        }
      },
      { collisions: 0, length: 0 },
    )
  const start = ports(source, pairs[0][0])
  const end = ports(target, pairs[0][1])
  const horizontal = pairs[0][0] === "right" || pairs[0][0] === "left"
  const middle = (horizontal ? (start.lead.x + end.lead.x) / 2 : (start.lead.y + end.lead.y) / 2) + offset * 12
  const direct = [
    start.point,
    start.lead,
    horizontal ? { x: middle, y: start.lead.y } : { x: start.lead.x, y: middle },
    horizontal ? { x: middle, y: end.lead.y } : { x: end.lead.x, y: middle },
    end.lead,
    end.point,
  ].filter((point, index, points) => !index || point.x !== points[index - 1].x || point.y !== points[index - 1].y)
  if (!score(direct).collisions) return { points: direct, ...graphConnector(direct), collisions: 0 }
  const candidates = pairs
    .flatMap(([from, to]) => {
      const start = ports(source, from)
      const end = ports(target, to)
      const middleX = (start.lead.x + end.lead.x) / 2 + offset * 12
      const middleY = (start.lead.y + end.lead.y) / 2 + offset * 12
      const xs = [
        middleX,
        Math.min(...rects.map((rect) => rect.left)) - 24 - offset * 12,
        Math.max(...rects.map((rect) => rect.right)) + 24 + offset * 12,
        ...rects
          .flatMap((rect) => [rect.left - 24, rect.right + 24])
          .sort((a, b) => Math.abs(a - middleX) - Math.abs(b - middleX))
          .slice(0, 12),
      ]
      const ys = [
        middleY,
        Math.min(...rects.map((rect) => rect.top)) - 24 - offset * 12,
        Math.max(...rects.map((rect) => rect.bottom)) + 24 + offset * 12,
        ...rects
          .flatMap((rect) => [rect.top - 24, rect.bottom + 24])
          .sort((a, b) => Math.abs(a - middleY) - Math.abs(b - middleY))
          .slice(0, 12),
      ]
      return [
        ...xs.map((x) => [start.point, start.lead, { x, y: start.lead.y }, { x, y: end.lead.y }, end.lead, end.point]),
        ...ys.map((y) => [start.point, start.lead, { x: start.lead.x, y }, { x: end.lead.x, y }, end.lead, end.point]),
      ]
    })
    .map((points) =>
      points.filter((point, index) => !index || point.x !== points[index - 1].x || point.y !== points[index - 1].y),
    )
  const best = candidates
    .map((points) => ({ points, score: score(points) }))
    .reduce((best, item) =>
      item.score.collisions < best.score.collisions ||
      (item.score.collisions === best.score.collisions && item.score.length < best.score.length)
        ? item
        : best,
    )
  return { points: best.points, ...graphConnector(best.points), collisions: best.score.collisions }
}

function graphConnector(route: Point[]) {
  // Keep the rounded cap inside the head, even at the widest hover stroke.
  const tip = route[route.length - 1]
  const lead = route[route.length - 2]
  const dx = Math.sign(tip.x - lead.x)
  const dy = Math.sign(tip.y - lead.y)
  const base = { x: tip.x - dx * 12, y: tip.y - dy * 12 }
  const arrow = `M ${base.x - dy * 6} ${base.y + dx * 6} L ${tip.x} ${tip.y} L ${base.x + dy * 6} ${base.y - dx * 6} M ${base.x} ${base.y} L ${tip.x - dx * 2} ${tip.y - dy * 2}`
  // Collinear port leads are routing constraints, not corners.
  const points = [...route.slice(0, -1), base].filter((point, i, all) => {
    const prev = all[i - 1]
    const next = all[i + 1]
    return !prev || !next || (point.x - prev.x) * (next.x - point.x) + (point.y - prev.y) * (next.y - point.y) <= 0
  })
  const path = points.slice(1).reduce((path, point, index) => {
    const previous = points[index]
    const next = points[index + 2]
    if (!next) return `${path} L ${point.x} ${point.y}`
    const before = Math.hypot(point.x - previous.x, point.y - previous.y)
    const after = Math.hypot(next.x - point.x, next.y - point.y)
    const radius = Math.min(24, before / 2, after / 2)
    return `${path} L ${point.x - ((point.x - previous.x) / before) * radius} ${point.y - ((point.y - previous.y) / before) * radius} Q ${point.x} ${point.y} ${point.x + ((next.x - point.x) / after) * radius} ${point.y + ((next.y - point.y) / after) * radius}`
  }, `M ${points[0].x} ${points[0].y}`)
  return { path, arrow }
}
