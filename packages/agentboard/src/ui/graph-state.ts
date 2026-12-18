import type { AgentBoardBoard, AgentBoardCard, AgentBoardDependency } from "../types"
import { allCards } from "./board-state"

export type AgentBoardGraphEdge = AgentBoardDependency & {
  id: string
  sourceIssueID: string
  targetIssueID: string
  critical: boolean
}

export type AgentBoardGraphNode = {
  id: string
  card: AgentBoardCard
  x: number
  y: number
  depth: number
  pinned: boolean
  blockedBy: number
  unblocks: number
  critical: boolean
}

export type AgentBoardGraph = {
  nodes: AgentBoardGraphNode[]
  edges: AgentBoardGraphEdge[]
  width: number
  height: number
}

const COLUMN_RANK = {
  blocked: 0,
  open: 0,
  in_progress: 1,
  needs_review: 2,
  closed: 3,
}

// The grab point is in graph coordinates, but click suppression is measured in
// screen pixels so zoom never changes how far a pointer must move to count as a drag.
export function graphDragUpdate(input: {
  point: { x: number; y: number }
  start: { x: number; y: number }
  canvas: { x: number; y: number }
  zoom: number
  grab: { x: number; y: number }
  moved: boolean
}) {
  return {
    x: Math.max(0, (input.point.x - input.canvas.x) / input.zoom - input.grab.x),
    y: Math.max(0, (input.point.y - input.canvas.y) / input.zoom - input.grab.y),
    moved: input.moved || Math.abs(input.point.x - input.start.x) > 3 || Math.abs(input.point.y - input.start.y) > 3,
  }
}

export function graphScopeCards(cards: AgentBoardCard[], dependencies: AgentBoardDependency[], connectedOnly: boolean) {
  if (!connectedOnly) return cards
  const ids = new Set(cards.map((card) => card.issue.id))
  const connected = new Set(
    dependencies
      .filter((edge) => ids.has(edge.fromIssueID) && ids.has(edge.toIssueID))
      .flatMap((edge) => [edge.fromIssueID, edge.toIssueID]),
  )
  return cards.filter((card) => connected.has(card.issue.id))
}

// Apply scope after calculating impact so hiding completed issues never changes
// the prerequisite and downstream counts used by the Critical view.
export function graphScopeNodes<T extends Pick<AgentBoardGraphNode, "card" | "critical">>(nodes: T[], scope: string) {
  return nodes.filter((node) =>
    scope === "unfinished" ? node.card.column !== "closed" : scope !== "critical" || node.critical,
  )
}

function priorityRank(card: AgentBoardCard) {
  const priority = card.issue.priority
  if (typeof priority === "number") return priority
  if (typeof priority === "string") {
    const parsed = Number(priority.replace(/^P/i, ""))
    if (Number.isFinite(parsed)) return parsed
  }
  return 5
}

function uniqueDependencies(board: AgentBoardBoard, cards: AgentBoardCard[]) {
  const ids = new Set(cards.map((card) => card.issue.id))
  const seen = new Set<string>()
  return (board.graph?.dependencies ?? [])
    .filter((dependency) => ids.has(dependency.fromIssueID) && ids.has(dependency.toIssueID))
    .filter((dependency) => {
      const key = `${dependency.fromIssueID}:${dependency.toIssueID}:${dependency.type}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

// Collapse strongly connected components before assigning depth. Imported parent and
// blocking cycles must not stretch the canvas on every layout pass.
function computeDepths(cards: AgentBoardCard[], dependencies: AgentBoardDependency[]) {
  const outgoing = new Map(cards.map((card) => [card.issue.id, [] as string[]]))
  const incoming = new Map(cards.map((card) => [card.issue.id, [] as string[]]))
  dependencies.forEach((edge) => {
    if (edge.type !== "blocks" && edge.type !== "parent-child") return
    outgoing.get(edge.toIssueID)?.push(edge.fromIssueID)
    incoming.get(edge.fromIssueID)?.push(edge.toIssueID)
  })
  const visited = new Set<string>()
  const order: string[] = []
  cards.forEach((card) => {
    if (visited.has(card.issue.id)) return
    const stack = [{ id: card.issue.id, exit: false }]
    while (stack.length) {
      const item = stack.pop()!
      if (item.exit) {
        order.push(item.id)
        continue
      }
      if (visited.has(item.id)) continue
      visited.add(item.id)
      stack.push({ id: item.id, exit: true })
      outgoing.get(item.id)?.forEach((id) => {
        if (!visited.has(id)) stack.push({ id, exit: false })
      })
    }
  })
  const components = new Map<string, string>()
  order.reverse().forEach((id) => {
    if (components.has(id)) return
    const stack = [id]
    while (stack.length) {
      const next = stack.pop()!
      if (components.has(next)) continue
      components.set(next, id)
      stack.push(...(incoming.get(next) ?? []))
    }
  })
  const links = new Map([...new Set(components.values())].map((id) => [id, new Set<string>()]))
  outgoing.forEach((targets, source) =>
    targets.forEach((target) => {
      if (components.get(source) !== components.get(target))
        links.get(components.get(source)!)!.add(components.get(target)!)
    }),
  )
  const pending = new Map([...links.keys()].map((id) => [id, 0]))
  links.forEach((targets) => targets.forEach((id) => pending.set(id, pending.get(id)! + 1)))
  const depths = new Map([...links.keys()].map((id) => [id, 0]))
  const queue = [...pending.keys()].filter((id) => pending.get(id) === 0)
  for (let index = 0; index < queue.length; index++) {
    const source = queue[index]
    links.get(source)!.forEach((target) => {
      depths.set(target, Math.max(depths.get(target)!, depths.get(source)! + 1))
      pending.set(target, pending.get(target)! - 1)
      if (pending.get(target) === 0) queue.push(target)
    })
  }
  return new Map(cards.map((card) => [card.issue.id, depths.get(components.get(card.issue.id)!)!]))
}

function downstreamCounts(cards: AgentBoardCard[], dependencies: AgentBoardDependency[], targets: AgentBoardCard[]) {
  const active = new Set(cards.filter((card) => card.column !== "closed").map((card) => card.issue.id))
  const outgoing = new Map<string, string[]>()
  for (const card of cards) outgoing.set(card.issue.id, [])
  for (const dependency of dependencies) {
    if (dependency.type !== "blocks" || !active.has(dependency.toIssueID) || !active.has(dependency.fromIssueID))
      continue
    outgoing.get(dependency.toIssueID)?.push(dependency.fromIssueID)
  }
  const count = (id: string) => {
    const seen = new Set([id])
    const queue = [...(outgoing.get(id) ?? [])]
    for (let index = 0; index < queue.length; index++) {
      const next = queue[index]
      if (seen.has(next)) continue
      seen.add(next)
      queue.push(...(outgoing.get(next) ?? []))
    }
    return seen.size - 1
  }
  return new Map(targets.map((card) => [card.issue.id, count(card.issue.id)]))
}

export function buildAgentBoardGraph(
  board: AgentBoardBoard,
  query = "",
  view?: {
    cards: AgentBoardCard[]
    scope: string
  },
): AgentBoardGraph {
  const all = allCards(board)
  const term = query.trim().toLowerCase()
  const matches =
    view?.cards ??
    all.filter((card) => {
      if (!term) return true
      return [card.issue.id, card.issue.title, card.issue.description, card.issue.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term)
    })
  const scoped = graphScopeCards(matches, board.graph.dependencies, view?.scope === "dependencies")
  const links = uniqueDependencies(board, all)
  const downstream = downstreamCounts(all, links, scoped)
  const blockedBy = new Map<string, number>()
  const completed = new Set(all.filter((card) => card.column === "closed").map((card) => card.issue.id))
  for (const dependency of links) {
    if (dependency.type !== "blocks" || completed.has(dependency.toIssueID)) continue
    blockedBy.set(dependency.fromIssueID, (blockedBy.get(dependency.fromIssueID) ?? 0) + 1)
  }
  const cards = graphScopeNodes(
    scoped.map((card) => ({
      card,
      critical: (downstream.get(card.issue.id) ?? 0) >= 2 || (blockedBy.get(card.issue.id) ?? 0) >= 2,
    })),
    view?.scope ?? "all",
  ).map((item) => item.card)
  const dependencies = uniqueDependencies(board, cards)
  const depths = computeDepths(cards, dependencies)
  const connected = new Set(dependencies.flatMap((edge) => [edge.fromIssueID, edge.toIssueID]))
  const byDepth = new Map<number, AgentBoardCard[]>()
  for (const card of cards.filter((card) => connected.has(card.issue.id))) {
    const depth = depths.get(card.issue.id) ?? 0
    const group = byDepth.get(depth) ?? []
    group.push(card)
    byDepth.set(depth, group)
  }
  const compareCards = (a: AgentBoardCard, b: AgentBoardCard) => {
    const impact = (downstream.get(b.issue.id) ?? 0) - (downstream.get(a.issue.id) ?? 0)
    if (impact !== 0) return impact
    const column = COLUMN_RANK[a.column] - COLUMN_RANK[b.column]
    if (column !== 0) return column
    const priority = priorityRank(a) - priorityRank(b)
    if (priority !== 0) return priority
    return a.issue.id.localeCompare(b.issue.id)
  }
  for (const cardsInDepth of byDepth.values()) cardsInDepth.sort(compareCards)
  const nodes: AgentBoardGraphNode[] = []
  const xGap = 368
  const yGap = 184
  const padding = 112
  const depthEntries = Array.from(byDepth.entries()).sort((a, b) => a[0] - b[0])
  const blockersFor = new Map(cards.map((card) => [card.issue.id, [] as string[]]))
  for (const dependency of dependencies) {
    if (dependency.type !== "blocks") continue
    blockersFor.get(dependency.fromIssueID)?.push(dependency.toIssueID)
  }
  const visualOrder = new Map<string, number>()
  for (const [, cardsInDepth] of depthEntries) {
    cardsInDepth.sort((a, b) => {
      const anchor = (card: AgentBoardCard) => {
        const blockers = blockersFor.get(card.issue.id) ?? []
        const visible = blockers
          .map((id) => visualOrder.get(id))
          .filter((value): value is number => value !== undefined)
        if (visible.length === 0) return Number.POSITIVE_INFINITY
        return visible.reduce((sum, value) => sum + value, 0) / visible.length
      }
      const aAnchor = anchor(a)
      const bAnchor = anchor(b)
      if (aAnchor !== bAnchor) return aAnchor - bAnchor
      return compareCards(a, b)
    })
    cardsInDepth.forEach((card, index) => visualOrder.set(card.issue.id, index))
  }
  const maxRows = Math.max(1, ...depthEntries.map(([, cardsInDepth]) => cardsInDepth.length))
  for (const [depth, cardsInDepth] of depthEntries) {
    const yOffset = ((maxRows - cardsInDepth.length) * yGap) / 2
    cardsInDepth.forEach((card, index) => {
      const unblocks = downstream.get(card.issue.id) ?? 0
      const blockers = blockedBy.get(card.issue.id) ?? 0
      nodes.push({
        id: card.issue.id,
        card,
        x: padding + depth * xGap,
        y: padding + yOffset + index * yGap,
        depth,
        pinned: false,
        blockedBy: blockers,
        unblocks,
        critical: unblocks >= 2 || blockers >= 2,
      })
    })
  }
  const isolatedY = nodes.length ? Math.max(...nodes.map((node) => node.y + yGap)) + padding : padding
  const isolated = cards.filter((card) => !connected.has(card.issue.id))
  const columns = Math.max(3, Math.ceil(Math.sqrt(isolated.length)))
  isolated.sort(compareCards).forEach((card, index) =>
    nodes.push({
      id: card.issue.id,
      card,
      x: padding + (index % columns) * xGap,
      y: isolatedY + Math.floor(index / columns) * yGap,
      depth: 0,
      pinned: false,
      blockedBy: blockedBy.get(card.issue.id) ?? 0,
      unblocks: downstream.get(card.issue.id) ?? 0,
      critical: (downstream.get(card.issue.id) ?? 0) >= 2 || (blockedBy.get(card.issue.id) ?? 0) >= 2,
    }),
  )
  const nodeIDs = new Set(nodes.map((node) => node.id))
  const edges = dependencies
    .filter((dependency) => nodeIDs.has(dependency.toIssueID) && nodeIDs.has(dependency.fromIssueID))
    .map(
      (dependency): AgentBoardGraphEdge => ({
        ...dependency,
        id: `${dependency.toIssueID}->${dependency.fromIssueID}:${dependency.type}`,
        sourceIssueID: dependency.toIssueID,
        targetIssueID: dependency.fromIssueID,
        critical:
          dependency.type === "blocks" &&
          ((downstream.get(dependency.toIssueID) ?? 0) >= 2 || (blockedBy.get(dependency.fromIssueID) ?? 0) >= 2),
      }),
    )
  const width = Math.max(1200, ...nodes.map((node) => node.x + 400))
  const height = Math.max(720, ...nodes.map((node) => node.y + 240))
  return { nodes, edges, width, height }
}
