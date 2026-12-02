export const CARD_DRAG_THRESHOLD = 5

export type BoardDragRect = { left: number; top: number; width: number; height: number }

export function boardDragActivated(start: { x: number; y: number }, point: { x: number; y: number }) {
  return Math.hypot(point.x - start.x, point.y - start.y) >= CARD_DRAG_THRESHOLD
}

export function nearestBoardLane<Value extends string>(
  lanes: { id: Value; rect: BoardDragRect }[],
  point: { x: number; y: number },
) {
  const visible = lanes
    .filter((lane) => lane.rect.width > 0 && lane.rect.height > 0)
    .sort((a, b) => a.rect.left - b.rect.left)
  const direct = visible.find(
    (lane) =>
      point.x >= lane.rect.left &&
      point.x <= lane.rect.left + lane.rect.width &&
      point.y >= lane.rect.top &&
      point.y <= lane.rect.top + lane.rect.height,
  )
  if (direct) return direct.id
  const horizontal = visible.find((lane) => point.x >= lane.rect.left && point.x <= lane.rect.left + lane.rect.width)
  if (horizontal) return horizontal.id
  return visible.reduce<{ id: Value; distance: number } | undefined>((nearest, lane) => {
    const distance = Math.max(lane.rect.left - point.x, point.x - lane.rect.left - lane.rect.width, 0)
    return !nearest || distance <= nearest.distance ? { id: lane.id, distance } : nearest
  }, undefined)?.id
}

export function beforeBoardCard(
  cards: { id: string; rect: BoardDragRect }[],
  moving: string,
  pointerY: number,
  grabOffsetY: number,
  sourceHeight: number,
) {
  const center = pointerY - grabOffsetY + sourceHeight / 2
  return cards
    .filter((card) => card.id !== moving && card.rect.width > 0 && card.rect.height > 0)
    .find((card) => center < card.rect.top + card.rect.height / 2)?.id
}

export function beforeBoardLane<Value extends string>(
  lanes: { id: Value; rect: BoardDragRect }[],
  moving: Value,
  pointerX: number,
) {
  return lanes
    .filter((lane) => lane.id !== moving && lane.rect.width > 0 && lane.rect.height > 0)
    .sort((a, b) => a.rect.left - b.rect.left)
    .find((lane) => pointerX < lane.rect.left + lane.rect.width / 2)?.id
}

export function boardEdgeScroll(pointer: number, start: number, size: number) {
  if (size <= 0) return 0
  const edge = Math.min(48, size / 3)
  const position = pointer - start
  if (position < 0 || position > size) return 0
  if (position < edge) return -14 * (1 - position / edge)
  if (position > size - edge) return 14 * (1 - (size - position) / edge)
  return 0
}
