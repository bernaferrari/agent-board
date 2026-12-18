import { useEffect, useRef, useState } from "react"
import type React from "react"
import type { RefObject } from "react"
import type { AgentBoardCard, BoardLayout } from "../types"
import { beforeBoardCard, beforeBoardLane, boardDragActivated, boardEdgeScroll, nearestBoardLane } from "./board-dnd"
import type { BoardDragRect } from "./board-dnd"
import { moveBefore } from "./board-order"
import { hostInsets } from "./bridge"

type DragGroup = { id: string; title: string; cards: AgentBoardCard[] }
type Placement = { column: string; before?: string }
type Preview = { kind: "card" | "lane"; id: string; card?: AgentBoardCard; group: DragGroup; rect: BoardDragRect }

export function usePointerBoardDrag(props: {
  viewport: RefObject<HTMLElement | null>
  groups: DragGroup[]
  busy: boolean
  onDrag: (id?: string) => void
  onDropColumn: (id?: string) => void
  onMove: (id: string, status: string, before?: string) => void
  onColumns: (columns: BoardLayout["columns"]) => void
}) {
  const current = useRef(props)
  current.current = props
  const session = useRef<{ finish: (commit: boolean) => void } | undefined>(undefined)
  const ignoreClickUntil = useRef(0)
  const previewRef = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<Preview>()
  const [placement, setPlacement] = useState<Placement>()
  const [columnBefore, setColumnBefore] = useState<string>()
  useEffect(() => () => session.current?.finish(false), [])
  useEffect(() => {
    if (props.busy) session.current?.finish(false)
  }, [props.busy])
  const begin = (event: React.PointerEvent<HTMLElement>, kind: "card" | "lane", id: string) => {
    if (event.button !== 0 || !event.isPrimary || current.current.busy || session.current) return
    if (event.target instanceof Element && event.target.closest(".card-chat")) return
    if (event.pointerType === "touch" && !(event.target instanceof Element && event.target.closest(".drag-grip")))
      return
    const viewport = current.current.viewport.current
    const source = event.currentTarget.closest<HTMLElement>(kind === "card" ? ".issue-card" : ".column")
    const group = current.current.groups.find((group) =>
      kind === "lane" ? group.id === id : group.cards.some((card) => card.issue.id === id),
    )
    if (!viewport || !source || !group) return
    const rect = source.getBoundingClientRect()
    const sourceOrder = Array.from(
      source.parentElement?.querySelectorAll<HTMLElement>(kind === "card" ? "[data-issue-id]" : "[data-lane-id]") ?? [],
    ).map((element) => (kind === "card" ? element.dataset.issueId! : element.dataset.laneId!))
    const originalBefore = sourceOrder[sourceOrder.indexOf(id) + 1]
    const workspace = viewport.closest<HTMLElement>(".workspace-board") ?? viewport
    const excluded = () => {
      const board = viewport.getBoundingClientRect()
      if (
        drag.point.x < board.left ||
        drag.point.x >= board.right ||
        drag.point.y < board.top ||
        drag.point.y >= board.bottom
      )
        return true
      const bounds = workspace.getBoundingClientRect()
      const composerHeight =
        Number.parseFloat(document.documentElement.style.getPropertyValue("--board-composer-height")) || 0
      const clearance = Math.max(0, composerHeight - hostInsets().bottom)
      if (!clearance) return false
      if (window.innerWidth <= 900) return drag.point.y >= bounds.bottom
      return drag.point.x >= Math.max(bounds.left, bounds.right - 440) && drag.point.y >= bounds.bottom - clearance
    }
    const drag = {
      point: { x: event.clientX, y: event.clientY },
      start: { x: event.clientX, y: event.clientY },
      offset: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      pointerID: event.pointerId,
      active: false,
      frame: 0,
      finished: false,
      time: 0,
    }
    const card = group.cards.find((card) => card.issue.id === id)
    const laneRects = () =>
      Array.from(viewport.querySelectorAll<HTMLElement>("[data-lane-id]")).map((element) => ({
        id: element.dataset.laneId!,
        rect: element.getBoundingClientRect(),
        element,
      }))
    const resolve = () => {
      const lanes = laneRects()
      const column = nearestBoardLane(lanes, drag.point)
      const lane = lanes.find((lane) => lane.id === column)
      if (!lane || !card) return {}
      const derived = ["blocked", "deferred", "other"].includes(lane.id)
      if (
        (derived && lane.id !== group.id) ||
        (lane.id === "open" && card.issue.blocked && card.issue.status !== "blocked") ||
        (lane.id === "in_progress" && card.issue.blocked)
      )
        return { lane }
      const cards = Array.from(lane.element.querySelectorAll<HTMLElement>("[data-issue-id]")).map((element) => ({
        id: element.dataset.issueId!,
        rect: element.getBoundingClientRect(),
      }))
      return {
        lane,
        target: { column: lane.id, before: beforeBoardCard(cards, id, drag.point.y, drag.offset.y, rect.height) },
      }
    }
    const publish = (target?: Placement) => {
      setPlacement((value) => (value?.column === target?.column && value?.before === target?.before ? value : target))
      current.current.onDropColumn(target?.column)
    }
    const update = (scroll: boolean, rate = 1) => {
      if (!drag.active || drag.finished) return
      if (previewRef.current)
        previewRef.current.style.transform = `translate3d(${drag.point.x - drag.offset.x}px,${drag.point.y - drag.offset.y}px,0)`
      const bounds = viewport.getBoundingClientRect()
      if (excluded()) {
        publish()
        return
      }
      if (scroll) viewport.scrollLeft += boardEdgeScroll(drag.point.x, bounds.left, bounds.width) * rate
      if (kind === "lane") {
        const before = beforeBoardLane(laneRects(), id, drag.point.x)
        setColumnBefore(before)
        return
      }
      const resolved = resolve()
      if (scroll && resolved.target) {
        const element = resolved.lane?.element.querySelector<HTMLElement>(".column-cards")
        if (element) {
          const box = element.getBoundingClientRect()
          element.scrollTop += boardEdgeScroll(drag.point.y, box.top, box.height) * rate
        }
      }
      publish(resolve().target)
    }
    const animate = (time: number) => {
      const rate = drag.time ? Math.min(2, (time - drag.time) / (1000 / 60)) : 1
      drag.time = time
      update(true, rate)
      if (!drag.finished) drag.frame = requestAnimationFrame(animate)
    }
    const finish = (commit: boolean) => {
      if (drag.finished) return
      drag.finished = true
      cancelAnimationFrame(drag.frame)
      window.removeEventListener("pointermove", move, true)
      window.removeEventListener("pointerup", up, true)
      window.removeEventListener("pointercancel", cancel, true)
      window.removeEventListener("keydown", key, true)
      window.removeEventListener("blur", cancel)
      viewport.removeEventListener("lostpointercapture", cancel)
      const target = drag.active && kind === "card" ? resolve().target : undefined
      const before = drag.active && kind === "lane" ? beforeBoardLane(laneRects(), id, drag.point.x) : undefined
      if (viewport.hasPointerCapture(drag.pointerID)) viewport.releasePointerCapture(drag.pointerID)
      session.current = undefined
      if (!drag.active) return
      ignoreClickUntil.current = Date.now() + 400
      setPreview(undefined)
      setPlacement(undefined)
      setColumnBefore(undefined)
      current.current.onDrag()
      current.current.onDropColumn()
      if (!commit || excluded()) return
      // Returning to the original visible gap is a no-op, including filtered and paginated boards.
      if (kind === "card" && target && (target.column !== group.id || target.before !== originalBefore))
        current.current.onMove(id, target.column, target.before)
      if (kind === "lane" && before !== originalBefore)
        current.current.onColumns(
          moveBefore(
            current.current.groups.map((group) => group.id),
            id,
            before,
          ) as BoardLayout["columns"],
        )
    }
    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== drag.pointerID) return
      drag.point = { x: pointer.clientX, y: pointer.clientY }
      if (!drag.active) {
        if (!boardDragActivated(drag.start, drag.point)) return
        drag.active = true
        ignoreClickUntil.current = Infinity
        viewport.setPointerCapture(drag.pointerID)
        setPreview({ kind, id, card, group, rect })
        current.current.onDrag(kind === "card" ? id : `__lane:${id}`)
        drag.frame = requestAnimationFrame(animate)
      }
      pointer.preventDefault()
      update(false)
    }
    const up = (pointer: PointerEvent) => {
      if (pointer.pointerId !== drag.pointerID) return
      drag.point = { x: pointer.clientX, y: pointer.clientY }
      if (drag.active) pointer.preventDefault()
      finish(true)
    }
    const cancel = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerId !== drag.pointerID) return
      finish(false)
    }
    const key = (keyboard: KeyboardEvent) => {
      if (keyboard.key !== "Escape") return
      if (drag.active) {
        keyboard.preventDefault()
        keyboard.stopPropagation()
      }
      finish(false)
    }
    session.current = { finish }
    window.addEventListener("pointermove", move, { capture: true, passive: false })
    window.addEventListener("pointerup", up, true)
    window.addEventListener("pointercancel", cancel, true)
    window.addEventListener("keydown", key, true)
    window.addEventListener("blur", cancel)
    viewport.addEventListener("lostpointercapture", cancel)
  }
  return {
    preview,
    previewRef,
    placement,
    columnBefore,
    begin,
    preparePointer: () => {
      if (!session.current) ignoreClickUntil.current = 0
    },
    suppressClick: (event: React.MouseEvent<HTMLElement>) => {
      if (!event.detail || Date.now() >= ignoreClickUntil.current) return false
      ignoreClickUntil.current = 0
      event.preventDefault()
      event.stopPropagation()
      return true
    },
  }
}
