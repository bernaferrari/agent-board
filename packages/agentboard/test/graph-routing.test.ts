import { expect, test } from "bun:test"
import { graphEdgeRoute } from "../src/ui/graph-routing"

test("a skipped prerequisite routes outside the intervening card", () => {
  const nodes = [
    { id: "a", x: 112, y: 112 },
    { id: "b", x: 480, y: 112 },
    { id: "c", x: 848, y: 112 },
  ]
  const route = graphEdgeRoute(nodes[0], nodes[2], nodes)
  expect(route.collisions).toBe(0)
  expect(route.points.some((point) => point.y < 104 || point.y > 264)).toBe(true)
  expect(route.points[0]).toEqual({ x: 400, y: 184 })
  expect(route.points.at(-1)).toEqual({ x: 836, y: 184 })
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
  expect(route.points[0]).toEqual({ x: 836, y: 184 })
  expect(route.points.at(-1)).toEqual({ x: 400, y: 184 })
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
