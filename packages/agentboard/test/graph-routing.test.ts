import { expect, test } from "bun:test"
import { graphEdgeRoute, incomingPorts } from "../src/ui/graph-routing"

test("a skipped prerequisite routes outside the intervening card", () => {
  const nodes = [
    { id: "a", x: 112, y: 112 },
    { id: "b", x: 480, y: 112 },
    { id: "c", x: 848, y: 112 },
  ]
  const route = graphEdgeRoute(nodes[0], nodes[2], nodes)
  expect(route.collisions).toBe(0)
  expect(route.points.some((point) => point.y < 104 || point.y > 264)).toBe(true)
  expect(route.points[0]).toEqual({ x: 400, y: 174 })
  expect(route.points.at(-1)).toEqual({ x: 836, y: 174 })
  expect(route.path).not.toContain("NaN")
})

test("manually reversed nodes change attachment sides and still avoid obstacles", () => {
  const nodes = [
    { id: "source", x: 848, y: 112 },
    { id: "middle", x: 480, y: 112 },
    { id: "target", x: 112, y: 112 },
  ]
  const route = graphEdgeRoute(nodes[0], nodes[2], nodes)
  expect(route.collisions).toBe(0)
  expect(route.points[0]).toEqual({ x: 836, y: 174 })
  expect(route.points.at(-1)).toEqual({ x: 400, y: 174 })
})

test("same-column links use an outside lane instead of cutting through stacked cards", () => {
  const nodes = [
    { id: "source", x: 112, y: 112 },
    { id: "middle", x: 112, y: 296 },
    { id: "target", x: 112, y: 480 },
  ]
  const route = graphEdgeRoute(nodes[0], nodes[2], nodes)
  expect(route.collisions).toBe(0)
  expect(route.points.some((point) => point.x > 396 || point.x < 104)).toBe(true)
})

test("parallel relationships get distinct ports and self-links have finite outside routes", () => {
  const nodes = [
    { id: "source", x: 112, y: 112 },
    { id: "target", x: 480, y: 112 },
  ]
  const first = graphEdgeRoute(nodes[0], nodes[1], nodes)
  const second = graphEdgeRoute(nodes[0], nodes[1], nodes, 1)
  expect(first.collisions).toBe(0)
  expect(second.collisions).toBe(0)
  expect(second.points[0]).not.toEqual(first.points[0])
  expect(second.path).not.toBe(first.path)
  const loop = graphEdgeRoute(nodes[0], nodes[0], nodes)
  expect(loop.collisions).toBe(0)
  expect(loop.path).not.toContain("NaN")
})

test("nodes at the world origin retain outside routes within the fitted camera margin", () => {
  const nodes = [
    { id: "source", x: 0, y: 0 },
    { id: "middle", x: 368, y: 0 },
    { id: "target", x: 736, y: 0 },
  ]
  const route = graphEdgeRoute(nodes[0], nodes[2], nodes)
  expect(route.collisions).toBe(0)
  expect(route.points.some((point) => point.y < 0)).toBe(true)
  expect(Math.min(...route.points.map((point) => point.y)) * 1.6 + 200).toBeGreaterThan(0)
  expect(route.path).not.toContain("NaN")
})

test("connectors stop at the base of an open head on all four attachment sides", () => {
  const source = { id: "source", x: 500, y: 500 }
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const target = { id: "target", x: source.x + dx * 400, y: source.y + dy * 400 }
    const route = graphEdgeRoute(source, target, [source, target])
    const tip = route.points.at(-1)!
    expect(route.path.endsWith(` L ${tip.x - dx * 12} ${tip.y - dy * 12}`)).toBe(true)
    expect(route.arrow).toContain(` L ${tip.x} ${tip.y} L `)
    expect(route.arrow.endsWith(` L ${tip.x - dx * 2} ${tip.y - dy * 2}`)).toBe(true)
    expect(route.arrow).not.toContain("NaN")
  }
})

test("incoming arrows are ordered, stay on the card, and keep aligned connections straight", () => {
  const target = { id: "target", x: 500, y: 0 }
  const sources = Array.from({ length: 8 }, (_, index) => ({ id: String(index), x: 0, y: (index - 2) * 50 }))
  const nodes = new Map([...sources, target].map((node) => [node.id, node]))
  const edges = sources.map((node) => ({ id: node.id, sourceIssueID: node.id, targetIssueID: target.id }))
  const ports = incomingPorts(nodes, [...edges].reverse())
  const shifts = sources.map((node) => ports.get(node.id)!)
  expect(shifts[2]).toBe(0)
  expect(Math.max(...shifts.map(Math.abs))).toBeLessThanOrEqual(42)
  expect(new Set(shifts).size).toBe(sources.length)
  expect(shifts).toEqual([...shifts].sort((a, b) => a - b))
  expect(ports).toEqual(incomingPorts(nodes, edges))
})
