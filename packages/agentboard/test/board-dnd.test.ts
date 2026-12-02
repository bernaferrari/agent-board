import { expect, test } from "bun:test"
import {
  beforeBoardCard,
  beforeBoardLane,
  boardDragActivated,
  boardEdgeScroll,
  nearestBoardLane,
} from "../src/ui/board-dnd"

const lanes = [
  { id: "open", rect: { left: 100, top: 20, width: 200, height: 500 } },
  { id: "progress", rect: { left: 320, top: 20, width: 200, height: 500 } },
  { id: "review", rect: { left: 540, top: 20, width: 200, height: 500 } },
]

test("pointer drag activates at the original five pixel Euclidean threshold", () => {
  expect(boardDragActivated({ x: 20, y: 30 }, { x: 24.99, y: 30 })).toBe(false)
  expect(boardDragActivated({ x: 20, y: 30 }, { x: 23, y: 34 })).toBe(true)
  expect(boardDragActivated({ x: 20, y: 30 }, { x: 15, y: 30 })).toBe(true)
})

test("lane hit testing uses direct hits, horizontal projection, gap midpoints and outside clamping", () => {
  expect(nearestBoardLane(lanes, { x: 210, y: 200 })).toBe("open")
  expect(nearestBoardLane(lanes, { x: 410, y: -100 })).toBe("progress")
  expect(nearestBoardLane(lanes, { x: 309.9, y: 200 })).toBe("open")
  expect(nearestBoardLane(lanes, { x: 310, y: 200 })).toBe("progress")
  expect(nearestBoardLane(lanes, { x: -1000, y: 200 })).toBe("open")
  expect(nearestBoardLane(lanes, { x: 1000, y: 200 })).toBe("review")
  expect(nearestBoardLane([...lanes].reverse(), { x: 530, y: 200 })).toBe("review")
  expect(
    nearestBoardLane([{ id: "hidden", rect: { left: 0, top: 0, width: 0, height: 0 } }], { x: 0, y: 0 }),
  ).toBeUndefined()
})

const cards = [
  { id: "first", rect: { left: 0, top: 10, width: 200, height: 80 } },
  { id: "moving", rect: { left: 0, top: 100, width: 200, height: 100 } },
  { id: "last", rect: { left: 0, top: 210, width: 200, height: 40 } },
]

test("card insertion follows the grabbed card center rather than the pointer position", () => {
  // The same pointer produces a different card center when grabbed near its top or bottom.
  expect(beforeBoardCard(cards, "moving", 220, 10, 100)).toBeUndefined()
  expect(beforeBoardCard(cards, "moving", 220, 90, 100)).toBe("last")
  expect(beforeBoardCard(cards, "moving", 180, 0, 100)).toBeUndefined()
  expect(beforeBoardCard(cards, "moving", 179.99, 0, 100)).toBe("last")
})

test("card insertion skips the moving card, hidden cards and preserves placement in vertical gaps", () => {
  expect(beforeBoardCard(cards, "moving", 120, 50, 100)).toBe("last")
  expect(beforeBoardCard(cards, "moving", 95, 50, 100)).toBe("last")
  expect(beforeBoardCard(cards, "moving", -100, 50, 100)).toBe("first")
  expect(beforeBoardCard(cards, "moving", 1000, 50, 100)).toBeUndefined()
  expect(
    beforeBoardCard([{ id: "hidden", rect: { left: 0, top: 1000, width: 0, height: 0 } }], "moving", 0, 0, 100),
  ).toBeUndefined()
  expect(beforeBoardCard([], "moving", 0, 0, 100)).toBeUndefined()
})

test("lane reordering excludes the moving lane and uses pointer x at remaining lane midpoints", () => {
  expect(beforeBoardLane(lanes, "progress", 199.99)).toBe("open")
  expect(beforeBoardLane(lanes, "progress", 200)).toBe("review")
  expect(beforeBoardLane(lanes, "progress", 639.99)).toBe("review")
  expect(beforeBoardLane(lanes, "progress", 640)).toBeUndefined()
})

test("edge scrolling only occurs inside edge zones and accelerates toward the edge", () => {
  expect(boardEdgeScroll(50, 50, 500)).toBe(-14)
  expect(boardEdgeScroll(550, 50, 500)).toBe(14)
  expect(boardEdgeScroll(74, 50, 500)).toBe(-7)
  expect(boardEdgeScroll(526, 50, 500)).toBe(7)
  expect(boardEdgeScroll(300, 50, 500)).toBe(0)
  expect(boardEdgeScroll(49, 50, 500)).toBe(0)
  expect(boardEdgeScroll(551, 50, 500)).toBe(0)
  expect(boardEdgeScroll(50, 50, 0)).toBe(0)
  expect(boardEdgeScroll(10, 0, 30)).toBe(0)
})
