import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Popover } from "@base-ui/react/popover"
import { HostPopoverPositioner } from "./host-layout"
import { PriorityMarker } from "./issue-badges"
import { CheckField, Picker } from "./controls"
import { ActionButton } from "../components/ui/button"
import { Expand, Ellipsis, LayoutGrid, LockKeyhole, MessageSquare, Minus, Plus } from "lucide-react"
import type { AgentBoardBoard, AgentBoardCard, Position } from "../types"
import { buildAgentBoardGraph, graphDragUpdate, graphScopeCards, graphScopeNodes } from "./graph-state"
import { allCards } from "./board-state"
import { isDeferred, priorityLabel, statusLabel } from "./presentation"
import { graphFitViewport, graphRevealOffset, graphZoomViewport, minimapNavigation } from "./graph-navigation"
import { graphEdgeRoute, GRAPH_NODE_HEIGHT } from "./graph-routing"
import { app, hostInsets } from "./bridge"
import "./graph-polish.css"

export function Graph(props: {
  board: AgentBoardBoard
  cards: AgentBoardCard[]
  busy: boolean
  selectedID?: string
  filtered: boolean
  limit: number
  onSelect: (id: string) => void
  onChat?: (id: string) => void
  onSave: (positions: Position[]) => Promise<boolean | undefined>
}) {
  const [scope, setScope] = useState("unfinished")
  const includeUnrelated = scope !== "dependencies"
  const [includeContext, setIncludeContext] = useState(true)
  const matches = new Set(props.cards.map((card) => card.issue.id))
  const neighbors = new Set(
    props.board.graph.dependencies
      .filter((edge) => matches.has(edge.fromIssueID) || matches.has(edge.toIssueID))
      .flatMap((edge) => [edge.fromIssueID, edge.toIssueID]),
  )
  const context = props.filtered
    ? allCards(props.board).filter((card) => !matches.has(card.issue.id) && neighbors.has(card.issue.id))
    : []
  const cards = [
    ...props.cards,
    ...(includeContext ? context.slice(0, Math.max(0, props.limit - props.cards.length)) : []),
  ]
  const shownCards = graphScopeCards(cards, props.board.graph.dependencies, !includeUnrelated)
  const [hoveredID, setHoveredID] = useState<string>()
  const [focusedID, setFocusedID] = useState<string>()
  const [highlightInput, setHighlightInput] = useState<"pointer" | "keyboard">("keyboard")
  const [zoom, setZoom] = useState(1)
  const [canvasPadding, setCanvasPadding] = useState({ x: 0, y: 0 })
  const pendingNavigation = useRef<{ left: number; top: number } | undefined>(undefined)
  const navigationFrame = useRef(0)
  const navigating = useRef(false)
  const initiallyFitted = useRef(false)
  const [offsets, setOffsets] = useState<Record<string, { x: number; y: number }>>({})
  const viewport = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const mapDrag = useRef<{ pointerID: number; anchor: { x: number; y: number } } | undefined>(undefined)
  const canvasDrag = useRef<{ pointerID: number; x: number; y: number; left: number; top: number } | undefined>(
    undefined,
  )
  const [mapPanning, setMapPanning] = useState(false)
  const [canvasPanning, setCanvasPanning] = useState(false)
  const [viewportState, setViewportState] = useState({ x: 0, y: 0, width: 0, height: 0 })
  const drag = useRef<
    | {
        id: string
        pointerID: number
        element: HTMLButtonElement
        start: { x: number; y: number }
        grab: { x: number; y: number }
        origin: { x: number; y: number }
        position: { x: number; y: number }
        moved: boolean
      }
    | undefined
  >(undefined)
  const dragFrame = useRef(0)
  const suppressedClick = useRef<string | undefined>(undefined)
  const cancelDrag = () => {
    const state = drag.current
    if (!state) return
    drag.current = undefined
    cancelAnimationFrame(dragFrame.current)
    dragFrame.current = 0
    if (state.moved) suppressedClick.current = state.id
    setOffsets((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== state.id)))
    if (state.element.hasPointerCapture(state.pointerID)) state.element.releasePointerCapture(state.pointerID)
  }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !drag.current) return
      event.preventDefault()
      cancelDrag()
    }
    window.addEventListener("keydown", escape)
    window.addEventListener("blur", cancelDrag)
    return () => {
      window.removeEventListener("keydown", escape)
      window.removeEventListener("blur", cancelDrag)
      cancelDrag()
    }
  }, [])
  const graph = useMemo(() => {
    const ids = new Set(shownCards.map((card) => card.issue.id))
    const result = buildAgentBoardGraph({
      ...props.board,
      columns: props.board.columns.map((column) => ({
        ...column,
        cards: column.cards.filter((card) => ids.has(card.issue.id)),
      })),
    })
    const positions = new Map(props.board.graph.positions.map((item) => [item.issueID, item]))
    const nodes = graphScopeNodes(result.nodes, scope).map((node) => ({
      ...node,
      ...(positions.get(node.id) ?? {}),
      ...(offsets[node.id] ?? {}),
    }))
    return {
      ...result,
      nodes,
      edges: result.edges.filter(
        (edge) =>
          nodes.some((node) => node.id === edge.sourceIssueID) && nodes.some((node) => node.id === edge.targetIssueID),
      ),
      width: Math.max(800, ...nodes.map((node) => node.x + 340)),
      height: Math.max(500, ...nodes.map((node) => node.y + 200)),
    }
  }, [props.board, props.cards, props.filtered, props.limit, scope, includeContext, offsets])
  const latest = useRef(graph)
  latest.current = graph
  const fit = (nodes = latest.current.nodes) => {
    const element = viewport.current
    if (!element) return
    const workspace = element.closest<HTMLElement>(".workspace-board")
    const workspaceBounds = workspace?.getBoundingClientRect()
    const viewportBounds = element.getBoundingClientRect()
    const clearance = Math.max(0, (app.getHostContext()?.displayMode === "fullscreen" ? 128 : 0) - hostInsets().bottom)
    const exclusion =
      workspace && workspaceBounds && clearance && getComputedStyle(workspace).clipPath !== "none"
        ? {
            x: Math.max(0, workspaceBounds.right - 440 - viewportBounds.left),
            y: Math.max(0, workspaceBounds.bottom - clearance - viewportBounds.top),
            width: Math.max(
              0,
              Math.min(viewportBounds.right, workspaceBounds.right) -
                Math.max(viewportBounds.left, workspaceBounds.right - 440),
            ),
            height: Math.max(
              0,
              Math.min(viewportBounds.bottom, workspaceBounds.bottom) -
                Math.max(viewportBounds.top, workspaceBounds.bottom - clearance),
            ),
          }
        : undefined
    const minimapBounds = element.closest(".graph-stage")?.querySelector(".graph-minimap")?.getBoundingClientRect()
    const minimapExclusion = minimapBounds
      ? {
          x: Math.max(0, minimapBounds.left - viewportBounds.left),
          y: Math.max(0, minimapBounds.top - viewportBounds.top),
          width: Math.max(
            0,
            Math.min(viewportBounds.right, minimapBounds.right) - Math.max(viewportBounds.left, minimapBounds.left),
          ),
          height: Math.max(
            0,
            Math.min(viewportBounds.bottom, minimapBounds.bottom) - Math.max(viewportBounds.top, minimapBounds.top),
          ),
        }
      : undefined
    const next = graphFitViewport({
      nodes,
      viewport: { width: element.clientWidth, height: element.clientHeight },
      exclusion,
      exclusions: minimapExclusion ? [minimapExclusion] : [],
    })
    if (!next) return
    navigating.current = true
    pendingNavigation.current = next
    setZoom(next.zoom)
    setCanvasPadding(next.padding)
  }
  const changeZoom = (nextZoom: number, point?: { x: number; y: number }) => {
    const element = viewport.current
    if (!element || nextZoom === zoom) return
    navigating.current = true
    pendingNavigation.current = graphZoomViewport({
      point: point ?? { x: element.clientWidth / 2, y: element.clientHeight / 2 },
      viewport: { x: element.scrollLeft, y: element.scrollTop },
      padding: canvasPadding,
      zoom,
      nextZoom,
    })
    setZoom(nextZoom)
  }
  useLayoutEffect(() => {
    if (!pendingNavigation.current || !viewport.current) return
    viewport.current.scrollTo(pendingNavigation.current)
    pendingNavigation.current = undefined
    cancelAnimationFrame(navigationFrame.current)
    navigationFrame.current = requestAnimationFrame(() => {
      navigationFrame.current = requestAnimationFrame(() => {
        navigationFrame.current = 0
        navigating.current = false
      })
    })
    return () => cancelAnimationFrame(navigationFrame.current)
  }, [zoom, canvasPadding])
  useEffect(() => {
    if (initiallyFitted.current || !graph.nodes.length || !viewportState.width || !viewportState.height) return
    initiallyFitted.current = true
    fit()
  }, [graph.nodes.length, viewportState.width, viewportState.height])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const wheel = (event: WheelEvent) => {
      if (event.shiftKey || !latest.current.nodes.length || drag.current || mapDrag.current || canvasDrag.current)
        return
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1)
      changeZoom(Math.max(0.1, Math.min(1.6, zoom * Math.exp(-delta * 0.001))), {
        x: event.clientX - rect.left - element.clientLeft,
        y: event.clientY - rect.top - element.clientTop,
      })
    }
    element.addEventListener("wheel", wheel, { passive: false })
    return () => element.removeEventListener("wheel", wheel)
  }, [zoom, canvasPadding])
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const update = () =>
      setViewportState({
        x: element.scrollLeft,
        y: element.scrollTop,
        width: element.clientWidth,
        height: element.clientHeight,
      })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    element.addEventListener("scroll", update, { passive: true })
    update()
    return () => {
      observer.disconnect()
      element.removeEventListener("scroll", update)
    }
  }, [])
  useEffect(() => {
    const element = viewport.current
    if (!element || !props.selectedID) return
    const reveal = () => {
      if (drag.current || navigating.current) return
      const node = element.querySelector<HTMLElement>(`[data-issue-id="${CSS.escape(props.selectedID!)}"]`)
      if (node) revealGraphNode(element, node)
    }
    // Coalesce size changes before checking visibility, including a newly opened issue sheet.
    const pending = { frame: 0 }
    const schedule = () => {
      cancelAnimationFrame(pending.frame)
      pending.frame = requestAnimationFrame(reveal)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(element)
    schedule()
    return () => {
      cancelAnimationFrame(pending.frame)
      observer.disconnect()
    }
  }, [props.selectedID])
  const save = async (element: HTMLButtonElement, position?: Position) => {
    const focused = document.activeElement === element
    await props.onSave(
      position ? [position] : latest.current.nodes.map((item) => ({ issueID: item.id, x: item.x, y: item.y })),
    )
    setOffsets({})
    if (focused && element.isConnected && document.activeElement === document.body)
      element.focus({ preventScroll: true })
  }
  const byID = new Map(graph.nodes.map((node) => [node.id, node]))
  const activeID =
    highlightInput === "pointer" && hoveredID && byID.has(hoveredID)
      ? hoveredID
      : focusedID && byID.has(focusedID)
        ? focusedID
        : hoveredID && byID.has(hoveredID)
          ? hoveredID
          : props.selectedID
  const related = new Set([
    activeID,
    ...graph.edges
      .filter((edge) => edge.sourceIssueID === activeID || edge.targetIssueID === activeID)
      .flatMap((edge) => [edge.sourceIssueID, edge.targetIssueID]),
  ])
  const focused = !!activeID && byID.has(activeID)
  const routeCache = useRef(new Map<string, { input: string; endpoints: string; path: string; arrow: string }>())
  const routedEdges = useMemo(() => {
    const pairs = new Map<string, number>()
    const signature = graph.nodes.map((node) => `${node.id}:${node.x}:${node.y}`).join("|")
    const nextCache = new Map<string, { input: string; endpoints: string; path: string; arrow: string }>()
    const routes = graph.edges.flatMap((edge) => {
      const source = graph.nodes.find((node) => node.id === edge.sourceIssueID)
      const target = graph.nodes.find((node) => node.id === edge.targetIssueID)
      if (!source || !target) return []
      const pair = `${edge.sourceIssueID}:${edge.targetIssueID}`
      const offset = pairs.get(pair) ?? 0
      pairs.set(pair, offset + 1)
      const endpoints = `${source.x}:${source.y}:${target.x}:${target.y}:${offset}`
      const input = `${signature}|${endpoints}`
      const cached = routeCache.current.get(edge.id)
      const heldWhileDragging =
        drag.current &&
        drag.current.id !== source.id &&
        drag.current.id !== target.id &&
        cached?.endpoints === endpoints
      const route =
        cached && (cached.input === input || heldWhileDragging)
          ? cached
          : { input, endpoints, ...graphEdgeRoute(source, target, graph.nodes, offset) }
      nextCache.set(edge.id, route)
      return [{ ...edge, path: route.path, arrow: route.arrow }]
    })
    routeCache.current = nextCache
    return routes
  }, [graph.nodes, graph.edges])
  const paintedEdges = [...routedEdges].sort(
    (a, b) =>
      Number(a.sourceIssueID === activeID || a.targetIssueID === activeID) -
        Number(b.sourceIssueID === activeID || b.targetIssueID === activeID) || Number(a.critical) - Number(b.critical),
  )
  const overviewCounts = graph.nodes.reduce<Record<string, number>>((counts, node) => {
    const status =
      node.card.column === "closed"
        ? "closed"
        : isDeferred(node.card)
          ? "deferred"
          : node.card.issue.blocked
            ? "blocked"
            : node.card.column
    counts[status] = (counts[status] ?? 0) + 1
    return counts
  }, {})
  const mapScale = Math.min(184 / graph.width, 104 / graph.height)
  return (
    <section className="graph-view" aria-label="Dependency graph" data-highlight-input={highlightInput}>
      <div className="graph-toolbar" role="toolbar" aria-label="Graph navigation">
        <div className="graph-scope-picker">
          <Picker
            compact
            aria-label="Graph scope"
            value={scope}
            options={[
              { value: "all", label: "All issues" },
              { value: "unfinished", label: "Unfinished issues" },
              { value: "dependencies", label: "Connected issues" },
              { value: "critical", label: "Critical issues" },
            ]}
            onChange={(option) => setScope(option.value)}
          />
        </div>
        <span className="graph-count">
          {props.filtered
            ? `${graph.nodes.filter((node) => matches.has(node.id)).length} matching${graph.nodes.some((node) => !matches.has(node.id)) ? ` · ${graph.nodes.filter((node) => !matches.has(node.id)).length} related` : ""}`
            : `${graph.nodes.length} issues · ${graph.edges.length} links`}
        </span>
        <div className="graph-control-group">
          <ActionButton
            variant="ghost"
            size="icon-lg"
            disabled={!graph.nodes.length || zoom <= 0.1}
            aria-label="Zoom out"
            onClick={() => changeZoom(Math.max(0.1, zoom - 0.1))}
          >
            <Minus />
          </ActionButton>
          <ActionButton
            variant="ghost"
            size="lg"
            className="graph-zoom-value"
            disabled={!graph.nodes.length}
            aria-label="Reset zoom to 100%"
            title="Reset zoom to 100%"
            onClick={() => changeZoom(1)}
          >
            <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
          </ActionButton>
          <ActionButton
            variant="ghost"
            size="icon-lg"
            disabled={!graph.nodes.length || zoom >= 1.6}
            aria-label="Zoom in"
            onClick={() => changeZoom(Math.min(1.6, zoom + 0.1))}
          >
            <Plus />
          </ActionButton>
          <ActionButton
            variant="ghost"
            size="icon-lg"
            aria-label="Fit graph"
            disabled={!graph.nodes.length}
            title="Fit graph"
            onClick={() => fit()}
          >
            <Expand />
          </ActionButton>
          <Popover.Root>
            <Popover.Trigger
              render={
                <ActionButton variant="ghost" size="icon-lg" aria-label="Graph options" title="Graph options">
                  <Ellipsis />
                </ActionButton>
              }
            />
            <Popover.Portal>
              <HostPopoverPositioner sideOffset={8} align="end" className="popover-positioner">
                <Popover.Popup className="graph-settings">
                  <h2>Graph options</h2>
                  <ActionButton
                    variant="ghost"
                    size="lg"
                    disabled={props.busy || !graph.nodes.length}
                    onClick={() => {
                      const ids = new Set(graph.nodes.map((node) => node.id))
                      const arranged = buildAgentBoardGraph({
                        ...props.board,
                        columns: props.board.columns.map((column) => ({
                          ...column,
                          cards: column.cards.filter((card) => ids.has(card.issue.id)),
                        })),
                      })
                      void props
                        .onSave(arranged.nodes.map((node) => ({ issueID: node.id, x: node.x, y: node.y })))
                        .then((saved) => {
                          setOffsets({})
                          if (saved !== false) fit(arranged.nodes)
                        })
                    }}
                  >
                    <LayoutGrid />
                    Auto arrange
                  </ActionButton>
                  {props.filtered && context.length > 0 && (
                    <CheckField
                      className="checkbox-hit"
                      checked={includeContext}
                      onCheckedChange={setIncludeContext}
                      label="Show related issues"
                    />
                  )}
                  <h2>Relationships</h2>
                  {scope === "critical" && (
                    <p>Issues blocking multiple unfinished issues or waiting on multiple prerequisites.</p>
                  )}
                  <div className="graph-legend">
                    <span>
                      <i className="legend-line" aria-hidden="true" />
                      Blocks
                    </span>
                    <span>
                      <i className="legend-line legend-parent" aria-hidden="true" />
                      Parent
                    </span>
                    {graph.edges.some((edge) => edge.type !== "blocks" && edge.type !== "parent-child") && (
                      <span>
                        <i className="legend-line legend-related" aria-hidden="true" />
                        Related
                      </span>
                    )}
                  </div>
                  <p>Arrows point from a prerequisite to the issue it blocks.</p>
                  <h2>Overview colors</h2>
                  <div className="graph-status-legend">
                    {[
                      { status: "open", label: "To do" },
                      { status: "in_progress", label: "In progress" },
                      { status: "needs_review", label: "In review" },
                      { status: "closed", label: "Done" },
                      { status: "blocked", label: "Blocked" },
                      { status: "deferred", label: "Deferred" },
                    ].map((item) => (
                      <span key={item.status}>
                        <i className={`map-status map-${item.status}`} aria-hidden="true" />
                        {item.label}
                        <span className="graph-status-count">{overviewCounts[item.status] ?? 0}</span>
                      </span>
                    ))}
                  </div>
                </Popover.Popup>
              </HostPopoverPositioner>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </div>
      {!!graph.nodes.length && zoom < 0.3 && (
        <p className="graph-overview hint">Overview scale. Zoom in to read issue titles.</p>
      )}
      <div className="graph-stage">
        <div
          className={`graph-scroll ${!graph.nodes.length ? "is-empty" : ""}`}
          ref={viewport}
          data-panning={canvasPanning || undefined}
          title="Wheel to zoom. Shift + wheel to pan. Drag the background to pan."
          onPointerDown={(event) => {
            if (
              !graph.nodes.length ||
              event.button !== 0 ||
              !event.isPrimary ||
              drag.current ||
              canvasDrag.current ||
              mapDrag.current ||
              (event.target instanceof Element && event.target.closest(".graph-node-group"))
            )
              return
            event.currentTarget.setPointerCapture(event.pointerId)
            canvasDrag.current = {
              pointerID: event.pointerId,
              x: event.clientX,
              y: event.clientY,
              left: event.currentTarget.scrollLeft,
              top: event.currentTarget.scrollTop,
            }
            setCanvasPanning(true)
          }}
          onPointerMove={(event) => {
            const state = canvasDrag.current
            if (!state || state.pointerID !== event.pointerId) return
            event.currentTarget.scrollTo({
              left: state.left - event.clientX + state.x,
              top: state.top - event.clientY + state.y,
            })
          }}
          onPointerUp={(event) => {
            if (canvasDrag.current?.pointerID !== event.pointerId) return
            canvasDrag.current = undefined
            setCanvasPanning(false)
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId)
          }}
          onLostPointerCapture={(event) => {
            if (canvasDrag.current?.pointerID !== event.pointerId) return
            canvasDrag.current = undefined
            setCanvasPanning(false)
          }}
          onPointerCancel={(event) => {
            if (canvasDrag.current?.pointerID !== event.pointerId) return
            canvasDrag.current = undefined
            setCanvasPanning(false)
          }}
        >
          <div
            className="graph-space"
            style={{
              width: graph.width * zoom + canvasPadding.x * 2,
              height: graph.height * zoom + canvasPadding.y * 2,
            }}
          >
            <div
              className="graph-canvas"
              ref={canvas}
              style={{
                width: graph.width,
                height: graph.height,
                transform: `translate(${canvasPadding.x}px, ${canvasPadding.y}px) scale(${zoom})`,
              }}
            >
              <svg className="graph-edges" width={graph.width} height={graph.height} aria-hidden="true">
                {paintedEdges.map((edge) => {
                  return (
                    <g
                      key={edge.id}
                      className={`${edge.type === "parent-child" ? "edge-parent" : edge.type !== "blocks" ? "edge-related" : ""} ${edge.critical ? "edge-critical" : ""} ${edge.sourceIssueID === activeID || edge.targetIssueID === activeID ? "edge-active" : ""} ${focused && edge.sourceIssueID !== activeID && edge.targetIssueID !== activeID ? "graph-dim" : ""}`}
                    >
                      <path d={edge.path} />
                      <path d={edge.arrow} className="edge-head" />
                    </g>
                  )
                })}
              </svg>
              {graph.nodes.map((node) => (
                <article
                  key={node.id}
                  data-issue-id={node.id}
                  className="graph-node-group"
                  style={{ left: node.x, top: node.y, height: GRAPH_NODE_HEIGHT }}
                  onPointerEnter={(event) => {
                    if (
                      event.pointerType === "touch" ||
                      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
                    )
                      return
                    setHighlightInput("pointer")
                    setHoveredID(node.id)
                  }}
                  onPointerLeave={() => setHoveredID((current) => (current === node.id ? undefined : current))}
                  onFocusCapture={(event) => {
                    if (event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
                      setHighlightInput("keyboard")
                      setFocusedID(node.id)
                    }
                  }}
                  onBlurCapture={(event) => {
                    if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))
                      setFocusedID((current) => (current === node.id ? undefined : current))
                  }}
                >
                  <button
                    className={`graph-node ${!matches.has(node.id) ? "is-context" : ""} ${focused && !related.has(node.id) ? "graph-dim" : ""} ${node.id === props.selectedID ? "is-selected" : ""} ${node.id === activeID ? "is-focused" : ""} ${props.onChat && node.card.column !== "closed" ? "has-chat" : ""}`}
                    disabled={props.busy}
                    aria-label={`${node.card.issue.title}, ${node.id}, ${statusLabel(node.card)}${!matches.has(node.id) ? ", related issue" : ""}`}
                    title={`${node.card.issue.title} · ${node.id}\nDrag to arrange, or use Shift + arrow keys.`}
                    onFocus={(event) => {
                      if (viewport.current && !drag.current && event.currentTarget.matches(":focus-visible"))
                        revealGraphNode(viewport.current, event.currentTarget, true)
                    }}
                    onKeyDown={(event) => {
                      if (
                        !event.shiftKey ||
                        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) ||
                        props.busy
                      )
                        return
                      event.preventDefault()
                      const position = {
                        issueID: node.id,
                        x: Math.max(
                          0,
                          node.x + (event.key === "ArrowRight" ? 24 : event.key === "ArrowLeft" ? -24 : 0),
                        ),
                        y: Math.max(0, node.y + (event.key === "ArrowDown" ? 24 : event.key === "ArrowUp" ? -24 : 0)),
                      }
                      setOffsets((current) => ({ ...current, [node.id]: position }))
                      void save(event.currentTarget, position)
                    }}
                    onPointerDown={(event) => {
                      if (
                        event.button !== 0 ||
                        !event.isPrimary ||
                        props.busy ||
                        drag.current ||
                        canvasDrag.current ||
                        mapDrag.current ||
                        !canvas.current
                      )
                        return
                      event.preventDefault()
                      event.stopPropagation()
                      const rect = canvas.current.getBoundingClientRect()
                      event.currentTarget.setPointerCapture(event.pointerId)
                      suppressedClick.current = undefined
                      drag.current = {
                        id: node.id,
                        pointerID: event.pointerId,
                        element: event.currentTarget,
                        start: { x: event.clientX, y: event.clientY },
                        grab: {
                          x: (event.clientX - rect.left) / zoom - node.x,
                          y: (event.clientY - rect.top) / zoom - node.y,
                        },
                        origin: { x: node.x, y: node.y },
                        position: { x: node.x, y: node.y },
                        moved: false,
                      }
                    }}
                    onPointerMove={(event) => {
                      const state = drag.current
                      if (state?.id !== node.id || state.pointerID !== event.pointerId || !canvas.current) return
                      event.preventDefault()
                      const rect = canvas.current.getBoundingClientRect()
                      const position = graphDragUpdate({
                        point: { x: event.clientX, y: event.clientY },
                        start: state.start,
                        canvas: { x: rect.left, y: rect.top },
                        zoom,
                        grab: state.grab,
                        moved: state.moved,
                      })
                      state.moved = position.moved
                      state.position = { x: position.x, y: position.y }
                      if (dragFrame.current) return
                      dragFrame.current = requestAnimationFrame(() => {
                        dragFrame.current = 0
                        if (drag.current !== state) return
                        setOffsets((current) => ({ ...current, [state.id]: state.position }))
                      })
                    }}
                    onPointerUp={(event) => {
                      const state = drag.current
                      if (state?.id !== node.id || state.pointerID !== event.pointerId || !canvas.current) return
                      const rect = canvas.current.getBoundingClientRect()
                      const position = graphDragUpdate({
                        point: { x: event.clientX, y: event.clientY },
                        start: state.start,
                        canvas: { x: rect.left, y: rect.top },
                        zoom,
                        grab: state.grab,
                        moved: state.moved,
                      })
                      drag.current = undefined
                      cancelAnimationFrame(dragFrame.current)
                      dragFrame.current = 0
                      if (position.moved) suppressedClick.current = node.id
                      if (position.x !== state.origin.x || position.y !== state.origin.y) {
                        setOffsets((current) => ({ ...current, [node.id]: { x: position.x, y: position.y } }))
                        void save(event.currentTarget, { issueID: node.id, x: position.x, y: position.y })
                      }
                      if (position.x === state.origin.x && position.y === state.origin.y)
                        setOffsets((current) =>
                          Object.fromEntries(Object.entries(current).filter(([id]) => id !== node.id)),
                        )
                      if (event.currentTarget.hasPointerCapture(event.pointerId))
                        event.currentTarget.releasePointerCapture(event.pointerId)
                    }}
                    onPointerCancel={(event) => {
                      if (drag.current?.pointerID === event.pointerId) cancelDrag()
                    }}
                    onLostPointerCapture={(event) => {
                      if (drag.current?.pointerID === event.pointerId) cancelDrag()
                    }}
                    onClick={(event) => {
                      const suppressed = suppressedClick.current === node.id && event.detail !== 0
                      suppressedClick.current = undefined
                      if (!suppressed) props.onSelect(node.id)
                    }}
                  >
                    <div className="graph-node-meta">
                      <span
                        className={`graph-status ${isDeferred(node.card) ? "deferred" : node.card.column === "open" && node.card.issue.blocked ? "blocked" : node.card.column}`}
                      >
                        {statusLabel(node.card)}
                      </span>
                      {priorityLabel(node.card.issue.priority) !== "Unspecified" && (
                        <PriorityMarker priority={Number(node.card.issue.priority)} />
                      )}
                    </div>
                    <strong>{node.card.issue.title}</strong>
                    <span className="graph-node-footer">
                      {!matches.has(node.id) && <span>Related</span>}
                      <span className="issue-id">{node.card.issue.id}</span>
                      {node.card.column !== "closed" &&
                        (node.card.issue.blocked ? (
                          <span
                            className="graph-blockers"
                            aria-label={node.blockedBy ? `Blocked by ${node.blockedBy}` : "Blocked"}
                          >
                            <LockKeyhole aria-hidden="true" />
                            {node.blockedBy || null}
                          </span>
                        ) : (
                          node.unblocks > 0 && <span>Blocks {node.unblocks}</span>
                        ))}
                    </span>
                  </button>
                  {props.onChat && node.card.column !== "closed" && (
                    <ActionButton
                      className="graph-node-chat"
                      variant="ghost"
                      size="sm"
                      disabled={props.busy}
                      aria-label={`Discuss ${node.card.issue.title} in a new chat`}
                      title="Discuss this issue in a new ChatGPT chat"
                      onClick={() => props.onChat?.(node.id)}
                    >
                      <MessageSquare />
                      Chat
                    </ActionButton>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
        {!graph.nodes.length && (
          <div className="graph-empty" role="status">
            <strong>
              {scope === "unfinished"
                ? "No unfinished issues"
                : scope === "critical"
                  ? "No critical issues"
                  : scope === "dependencies"
                    ? "No connected issues"
                    : "No issues to show"}
            </strong>
            <p>
              {scope === "unfinished"
                ? "Completed issues are hidden in this view."
                : scope === "critical"
                  ? "Issues blocking multiple unfinished issues or waiting on multiple prerequisites appear here."
                  : scope === "dependencies"
                    ? "Issues with blockers, parent links, or related links appear here."
                    : "No issues match the current board filters."}
            </p>
            <ActionButton variant="outline" size="lg" onClick={() => setScope("all")}>
              Show all issues
            </ActionButton>
          </div>
        )}
        {(mapPanning ||
          graph.nodes.some((node) => {
            const x = canvasPadding.x + node.x * zoom - viewportState.x
            const y = canvasPadding.y + node.y * zoom - viewportState.y
            return (
              x < -1 ||
              y < -1 ||
              x + 276 * zoom > viewportState.width + 1 ||
              y + GRAPH_NODE_HEIGHT * zoom > viewportState.height + 1
            )
          })) && (
          <button
            className="graph-minimap"
            aria-label="Navigate dependency graph"
            data-panning={mapPanning || undefined}
            title="Drag to pan. Arrow keys pan; Home and End jump to the corners."
            onPointerDown={(event) => {
              if (
                event.button !== 0 ||
                !event.isPrimary ||
                drag.current ||
                canvasDrag.current ||
                mapDrag.current ||
                !viewport.current
              )
                return
              const rect = event.currentTarget.querySelector("svg")!.getBoundingClientRect()
              const next = minimapNavigation({
                point: {
                  x: ((event.clientX - rect.left) / rect.width) * graph.width,
                  y: ((event.clientY - rect.top) / rect.height) * graph.height,
                },
                graph,
                viewport: viewportState,
                zoom,
                padding: canvasPadding,
              })
              event.currentTarget.setPointerCapture(event.pointerId)
              mapDrag.current = { pointerID: event.pointerId, anchor: next.anchor }
              setMapPanning(true)
              viewport.current.scrollTo(next)
            }}
            onPointerMove={(event) => {
              const state = mapDrag.current
              if (!state || state.pointerID !== event.pointerId) return
              const rect = event.currentTarget.querySelector("svg")!.getBoundingClientRect()
              viewport.current?.scrollTo(
                minimapNavigation({
                  point: {
                    x: ((event.clientX - rect.left) / rect.width) * graph.width,
                    y: ((event.clientY - rect.top) / rect.height) * graph.height,
                  },
                  graph,
                  viewport: viewportState,
                  zoom,
                  padding: canvasPadding,
                  anchor: state.anchor,
                }),
              )
            }}
            onPointerUp={(event) => {
              if (mapDrag.current?.pointerID !== event.pointerId) return
              mapDrag.current = undefined
              setMapPanning(false)
              if (event.currentTarget.hasPointerCapture(event.pointerId))
                event.currentTarget.releasePointerCapture(event.pointerId)
            }}
            onLostPointerCapture={(event) => {
              if (mapDrag.current?.pointerID !== event.pointerId) return
              mapDrag.current = undefined
              setMapPanning(false)
            }}
            onPointerCancel={(event) => {
              if (mapDrag.current?.pointerID !== event.pointerId) return
              mapDrag.current = undefined
              setMapPanning(false)
            }}
            onKeyDown={(event) => {
              if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return
              event.preventDefault()
              if (event.key === "Home" || event.key === "End") {
                viewport.current?.scrollTo({
                  left: event.key === "Home" ? 0 : (viewport.current?.scrollWidth ?? graph.width * zoom),
                  top: event.key === "Home" ? 0 : (viewport.current?.scrollHeight ?? graph.height * zoom),
                })
                return
              }
              viewport.current?.scrollBy({
                left:
                  (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0) * viewportState.width * 0.65,
                top: (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0) * viewportState.height * 0.65,
              })
            }}
          >
            <span className="sr-only">Graph overview, colored by issue status. Drag or use arrow keys to pan.</span>
            <svg
              width={graph.width * mapScale}
              height={graph.height * mapScale}
              viewBox={`0 0 ${graph.width} ${graph.height}`}
              aria-hidden="true"
            >
              {paintedEdges.map((edge) => {
                const source = byID.get(edge.sourceIssueID)
                const target = byID.get(edge.targetIssueID)
                return source && target ? (
                  <line
                    key={edge.id}
                    x1={source.x + 138}
                    y1={source.y + GRAPH_NODE_HEIGHT / 2}
                    x2={target.x + 138}
                    y2={target.y + GRAPH_NODE_HEIGHT / 2}
                    vectorEffect="non-scaling-stroke"
                    className={`${edge.critical ? "edge-critical" : ""} ${edge.sourceIssueID === activeID || edge.targetIssueID === activeID ? "edge-active" : ""} ${focused && edge.sourceIssueID !== activeID && edge.targetIssueID !== activeID ? "graph-dim" : ""}`}
                  />
                ) : null
              })}
              {graph.nodes.map((node) => (
                <rect
                  key={node.id}
                  x={node.x}
                  y={node.y}
                  width={276}
                  height={GRAPH_NODE_HEIGHT}
                  rx={12}
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  className={`map-node map-${node.card.column === "closed" ? "closed" : isDeferred(node.card) ? "deferred" : node.card.issue.blocked ? "blocked" : node.card.column} ${node.id === props.selectedID ? "map-selected" : ""} ${focused && !related.has(node.id) ? "graph-dim" : ""}`}
                />
              ))}
              <rect
                className="map-window"
                x={Math.max(0, Math.min((viewportState.x - canvasPadding.x) / zoom, graph.width))}
                y={Math.max(0, Math.min((viewportState.y - canvasPadding.y) / zoom, graph.height))}
                width={Math.max(
                  0,
                  Math.min((viewportState.x - canvasPadding.x + viewportState.width) / zoom, graph.width) -
                    Math.max(0, (viewportState.x - canvasPadding.x) / zoom),
                )}
                height={Math.max(
                  0,
                  Math.min((viewportState.y - canvasPadding.y + viewportState.height) / zoom, graph.height) -
                    Math.max(0, (viewportState.y - canvasPadding.y) / zoom),
                )}
                strokeWidth={1.5 / mapScale}
              />
            </svg>
          </button>
        )}
      </div>
    </section>
  )
}

function revealGraphNode(viewport: HTMLDivElement, node: HTMLElement, immediate = false) {
  const bounds = viewport.getBoundingClientRect()
  const rect = node.getBoundingClientRect()
  const offset = graphRevealOffset({
    node: {
      x: rect.left - bounds.left - viewport.clientLeft,
      y: rect.top - bounds.top - viewport.clientTop,
      width: rect.width,
      height: rect.height,
    },
    viewport: { width: viewport.clientWidth, height: viewport.clientHeight },
  })
  if (!offset.x && !offset.y) return
  viewport.scrollBy({
    left: offset.x,
    top: offset.y,
    behavior: immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  })
}
