import "./style.css"
import { Popover } from "@base-ui/react/popover"
import { HostPopoverPositioner } from "./host-layout"
import { useEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { ActionButton } from "../components/ui/button"
import { TextInput } from "../components/ui/input"
import { ViewSwitch } from "./controls"
import { Picker } from "./controls"
import {
  ChevronDown,
  Copy,
  FolderPlus,
  Unlink,
  Search,
  SearchX,
  Columns3,
  Plus,
  ExternalLink,
  Pencil,
  X,
} from "lucide-react"
import { app, call, connect, extensions, send, hostSelections, canAttachContext, updateIssueContext } from "./bridge"
import { ActivityPage, activityLink } from "../activity"
import { Graph } from "./graph"
import { labelToAdd } from "./issue-labels"
import { IssueComposer } from "./issue-composer"
import { IssueDetails } from "./issue-details"
import { DeleteIssueDialog } from "./issue-delete"
import { Kanban, IssueList } from "./board-views"
import { ProjectPicker } from "./project-picker"
import { Feedback, Modal } from "./modal"
import {
  epicMembers,
  filterCards,
  orderedBoardGroups,
  selectedCardLimit,
  TITLES,
  isDeferred,
  extraStatus,
} from "./presentation"
import { IssueFilters, IssueFilterChips } from "./issue-filters"
import type { IssueFilterValues } from "./issue-filters"
import { BoardOptions } from "./board-options"
import { persistCardMove } from "./board-order"
import { draftFromDrop } from "./drop"
import type { IssueDraft } from "./drop"
import { planningPrompt, setupPrompt } from "../prompts"
import { IssueType, REVIEW_LABEL } from "../types"
import type { BoardLayout, Snapshot, TrackerStatus } from "../types"

const initialLimits = {
  blocked: 50,
  open: 50,
  in_progress: 50,
  needs_review: 50,
  closed: 50,
  deferred: 50,
  other: 50,
  list: 100,
  graph: 200,
}

function Workspace() {
  const [snapshot, setSnapshot] = useState<Snapshot>({ projects: [], suggestions: [], board: null })
  const [ready, setReady] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [view, setView] = useState<"board" | "list" | "graph">("board")
  const [query, setQuery] = useState("")
  const [type, setType] = useState("all")
  const [epic, setEpic] = useState("all")
  const [sort, setSort] = useState("priority")
  const [workflow, setWorkflow] = useState("all")
  const [previews, setPreviews] = useState(true)
  const [choosing, setChoosing] = useState(true)
  const [showProjects, setShowProjects] = useState(false)
  const [quickProject, setQuickProject] = useState<string>()
  const quickInput = useRef<HTMLInputElement>(null)
  const [quickTitles, setQuickTitles] = useState<Record<string, string>>({})
  const [sheet, setSheet] = useState<{ issueID?: string; open: boolean }>({ open: false })
  const selected = sheet.open ? sheet.issueID : undefined
  const setSelected = (issueID?: string) =>
    setSheet((value) => (issueID ? { issueID, open: true } : { ...value, open: false }))
  const [deleting, setDeleting] = useState<{
    projectID: string
    issueID: string
    title: string
    project: string
    relationships: number
  }>()
  const [draft, setDraft] = useState<IssueDraft>()
  const [savedDrafts, setSavedDrafts] = useState<Record<string, IssueDraft>>({})
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [setup, setSetup] = useState<{ name: string; directory: string; tracker?: TrackerStatus }>()
  const [selection, setSelection] = useState<{ title: string; text: string }>()
  const selectionField = useRef<HTMLTextAreaElement>(null)
  const canSend = !!extensions.message || !!app.getHostCapabilities()?.message?.text
  const [setupRequestSent, setSetupRequestSent] = useState("")
  const checkSetup = !canSend || setupRequestSent === setup?.directory
  const [limits, setLimits] = useState(initialLimits)
  const [dragID, setDragID] = useState<string>()
  const [dropColumn, setDropColumn] = useState<string>()
  const [externalDrop, setExternalDrop] = useState(false)
  const searchInput = useRef<HTMLInputElement>(null)
  const toolbar = useRef<HTMLElement>(null)
  const boardViewport = useRef<HTMLElement>(null)
  const projectLoad = useRef<AbortController | undefined>(undefined)
  const request = useRef({ revision: 0, busy: false, polling: false })
  const hostNavigation = useRef({ link: "", context: "" })
  const publishedContext = useRef("")
  const board = snapshot.board
  const quickTitle = quickTitles[board?.project.id ?? ""] ?? ""
  const setQuickTitle = (value: string) => {
    if (board) setQuickTitles((titles) => ({ ...titles, [board.project.id]: value }))
  }
  const allCards = useMemo(() => board?.columns.flatMap((column) => column.cards) ?? [], [board])
  const members = useMemo(() => (board && epic !== "all" ? epicMembers(board, epic) : undefined), [board, epic])
  const cards = useMemo(() => {
    const result = filterCards(allCards, query, type, false, sort, members, workflow)
    if (sort !== "manual") return result
    const order = new Map((board?.layout?.cards ?? []).map((id, index) => [id, index]))
    return result.sort((a, b) => (order.get(a.issue.id) ?? order.size) - (order.get(b.issue.id) ?? order.size))
  }, [allCards, query, type, sort, members, workflow, board?.layout])
  const browse = useMemo(
    () =>
      view === "graph" ? cards : orderedBoardGroups(cards, board?.layout?.columns).flatMap((group) => group.cards),
    [cards, board?.layout?.columns, view],
  )
  const position = selected ? browse.findIndex((item) => item.issue.id === selected) : -1
  const previous = browse[position - 1]?.issue.id
  const next = position >= 0 ? browse[position + 1]?.issue.id : undefined
  const card = allCards.find((item) => item.issue.id === sheet.issueID)
  const graphLimit = selectedCardLimit(cards, limits.graph, selected)
  const filterCount = Number(type !== "all") + Number(epic !== "all") + Number(workflow !== "all")
  const filterProps = {
    board: board!,
    cards: allCards,
    value: { type, epic, workflow },
    onChange: (field: keyof IssueFilterValues, value: string) =>
      ({ type: setType, epic: setEpic, workflow: setWorkflow })[field](value),
  }
  const filtered = !!query.trim() || filterCount > 0
  const visibleBoard = !!board && !choosing
  const modal = !!selection || !!draft || !!card || !!setup || !!deleting
  const current = useRef({ snapshot, ready, choosing, modal, dragID, allCards, deleting: !!deleting })
  current.current = { snapshot, ready, choosing, modal, dragID, allCards, deleting: !!deleting }
  const projectName =
    snapshot.suggestions.find((project) => project.directory === board?.project.directory)?.name ??
    board?.project.name ??
    ""
  const noteKey = `${board?.project.id}:${card?.issue.id}`
  const draftKey = (issueID?: string) => `${board?.project.id}:${issueID ?? "new"}`
  const clearFeedback = () => {
    setError("")
    setNotice("")
  }
  const clearFilters = () => {
    setQuery("")
    setType("all")
    setEpic("all")
    setWorkflow("all")
    setLimits(initialLimits)
  }
  const accept = (value: Snapshot) => {
    if (!value.writeCommitted || value.board) setSnapshot(value)
    setLoaded(true)
    if (value.problem) setError(value.problem)
  }
  const perform = async (label: string, action: () => Promise<unknown>, focus?: () => HTMLElement | null) => {
    if (request.current.busy) return false
    const active = document.activeElement
    request.current.busy = true
    const revision = ++request.current.revision
    setBusy(label)
    clearFeedback()
    const success = await action()
      .then(() => true)
      .catch((cause: unknown) => {
        if (revision === request.current.revision) setError(cause instanceof Error ? cause.message : String(cause))
        return false
      })
    if (revision !== request.current.revision) return false
    request.current.busy = false
    setBusy("")
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return
      const target =
        active instanceof HTMLElement &&
        active !== document.body &&
        active.isConnected &&
        active.getAttribute("role") !== "option"
          ? active
          : focus?.()
      if (target?.isConnected) target.focus({ preventScroll: true })
    })
    return success
  }
  const refresh = async () => {
    if (current.current.choosing || !current.current.snapshot.board) {
      const choices = await call<Pick<Snapshot, "projects" | "suggestions" | "projectProblem">>("project_list")
      setSnapshot((value) => ({ ...value, ...choices }))
      setLoaded(true)
      return
    }
    accept(await call<Snapshot>("board_read", { projectID: current.current.snapshot.board.project.id }))
  }
  const start = async () => {
    let receivedBoard = false
    const opened = (value: Snapshot) => {
      accept(value)
      if (value.board) {
        receivedBoard = true
        setChoosing(false)
        setSort(value.board.layout?.cards.length ? "manual" : "priority")
        setSelected(value.selectedIssueID)
      }
    }
    await connect(
      (value) => {
        if (!request.current.busy && !current.current.deleting) opened(value)
      },
      (message) => {
        setError(message)
        setLoaded(true)
      },
      (read) => {
        if (request.current.busy || current.current.deleting) return
        receivedBoard = true
        const controller = new AbortController()
        projectLoad.current = controller
        void perform("Opening linked board…", async () => {
          const value = await read({
            signal: controller.signal,
            progress: (message) => !controller.signal.aborted && setBusy(message),
          })
          controller.signal.throwIfAborted()
          opened(value)
        }).finally(() => {
          if (projectLoad.current === controller) projectLoad.current = undefined
          setLoaded(true)
        })
      },
    )
    setReady(true)
    if (
      (!receivedBoard || projectLoad.current) &&
      !current.current.snapshot.projects.length &&
      !current.current.snapshot.suggestions.length &&
      !current.current.snapshot.board
    ) {
      await refresh().catch((cause: unknown) => {
        if (!receivedBoard) throw cause
      })
    }
    setLoaded(true)
  }
  useEffect(() => {
    if (!ready) return
    const navigate = () => {
      if (request.current.busy || draft || setup || deleting) return
      const incoming = hostSelections().find(
        (item) => item.key && item.selection && hostNavigation.current[item.source] !== item.key,
      )
      if (!incoming?.key || !incoming.selection) return
      hostNavigation.current[incoming.source] = incoming.key
      const selection = incoming.selection
      publishedContext.current = JSON.stringify(selection)
      if (board?.project.id === selection.projectID && selected === selection.issueID) return
      void perform("Opening chat issue…", async () => {
        const value = await call<Snapshot>("board_read", { projectID: selection.projectID })
        if (
          selection.issueID &&
          !value.board?.columns.some((column) => column.cards.some((item) => item.issue.id === selection.issueID))
        )
          throw new Error("The issue linked by this chat is unavailable. Refresh its project to check for changes.")
        accept(value)
        clearFilters()
        setSort(value.board?.layout?.cards.length ? "manual" : "priority")
        setChoosing(false)
        setShowProjects(false)
        setSelected(selection.issueID)
      })
    }
    app.addEventListener("hostcontextchanged", navigate)
    navigate()
    return () => app.removeEventListener("hostcontextchanged", navigate)
  }, [ready, busy, draft, setup, deleting, board?.project.id, selected])
  useEffect(() => {
    if (!ready || !board || choosing || busy || !canAttachContext()) return
    const selection = { projectID: board.project.id, ...(selected ? { issueID: selected } : {}) }
    const key = JSON.stringify(selection)
    if (publishedContext.current === key) return
    publishedContext.current = key
    void updateIssueContext({
      content: [
        {
          type: "text",
          text:
            card && selected
              ? `The user is viewing Beads issue ${card.issue.id}: ${card.issue.title} in ${board.project.directory}. This selection supplies context for the next user message. Reload issue_context before acting; selection does not request work or a status change.`
              : `The user is viewing the Beads board for ${board.project.directory}. No issue is selected.`,
        },
      ],
      structuredContent: { agentboard: selection },
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
  }, [ready, board?.project.id, selected, choosing, busy])
  useEffect(() => {
    void start().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : String(cause))
      setLoaded(true)
    })
    const interval = setInterval(() => {
      const state = current.current
      if (
        !state.ready ||
        state.choosing ||
        !state.snapshot.board ||
        state.modal ||
        state.dragID ||
        request.current.busy ||
        request.current.polling ||
        document.visibilityState !== "visible" ||
        (state.allCards.length > 500 && Date.now() - state.snapshot.board.generatedAt < 60000)
      )
        return
      const revision = request.current.revision
      request.current.polling = true
      void call<Snapshot | { unchanged: true; generatedAt: number }>("board_read", {
        projectID: state.snapshot.board.project.id,
        knownRevision: state.snapshot.board.revision,
      })
        .then((value) => {
          // A read that began before a user action must never overwrite its result.
          if (
            revision === request.current.revision &&
            !request.current.busy &&
            !current.current.choosing &&
            !current.current.dragID &&
            !current.current.modal
          )
            if ("unchanged" in value) {
              setSnapshot((previous) =>
                previous.board
                  ? { ...previous, board: { ...previous.board, generatedAt: value.generatedAt } }
                  : previous,
              )
            } else accept(value)
        })
        .catch((cause: unknown) => {
          if (revision === request.current.revision) setError(cause instanceof Error ? cause.message : String(cause))
        })
        .finally(() => {
          request.current.polling = false
        })
    }, 15000)
    return () => clearInterval(interval)
  }, [])
  useEffect(() => {
    const element = toolbar.current
    if (!element) return
    const update = () =>
      document.documentElement.style.setProperty(
        "--board-toolbar-height",
        `${element.getBoundingClientRect().height}px`,
      )
    const observer = new ResizeObserver(update)
    observer.observe(element)
    update()
    return () => observer.disconnect()
  }, [visibleBoard])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(""), 8000)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (quickProject && quickProject === board?.project.id) quickInput.current?.focus()
  }, [quickProject, board?.project.id])
  const startIssue = () => {
    if (!board) return
    if (savedDrafts[draftKey()]) return openDraft()
    setQuickProject(board.project.id)
    quickInput.current?.focus()
  }
  const closeQuickEntry = () => {
    setQuickProject(undefined)
    toolbar.current?.querySelector<HTMLButtonElement>(".new-issue")?.focus()
  }
  const openDraft = (value?: IssueDraft) => {
    if (draft) closeDraft(true)
    clearFeedback()
    const saved = savedDrafts[draftKey()]
    setDraft(
      value ??
        (quickTitle
          ? {
              ...saved,
              title: quickTitle,
              description: saved?.description ?? "",
              priority: saved?.priority ?? 2,
              type: saved?.type ?? "task",
            }
          : saved) ?? { title: "", description: "", priority: 2, type: "task" },
    )
    if (!value?.issueID) {
      setQuickTitle("")
      setQuickProject(undefined)
    }
  }
  const closeDraft = (keep: boolean) => {
    if (!draft || request.current.busy) return
    const original = allCards.find((item) => item.issue.id === draft.issueID)?.issue
    const changed =
      !!draft.pendingLabel?.trim() ||
      (original
        ? draft.title !== original.title ||
          draft.description !== (original.description ?? "") ||
          draft.priority !== Number(original.priority ?? 2) ||
          draft.type !== String(original.raw.issue_type ?? "task") ||
          JSON.stringify(draft.labels ?? []) !==
            JSON.stringify((original.labels ?? []).filter((label) => label !== REVIEW_LABEL))
        : !!draft.title.trim() ||
          !!draft.description.trim() ||
          draft.priority !== 2 ||
          draft.type !== "task" ||
          !!draft.labels?.length)
    setSavedDrafts((values) => {
      const next = { ...values }
      if (keep && changed) next[draftKey(draft.issueID)] = draft
      if (!keep || !changed) delete next[draftKey(draft.issueID)]
      return next
    })
    setDraft(undefined)
    clearFeedback()
  }
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        current.current.dragID ||
        !visibleBoard ||
        !!draft ||
        !!setup ||
        !!deleting ||
        document.querySelector("[aria-expanded=true][aria-haspopup]") ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,[role=combobox],[role=listbox],[role=menu],[contenteditable]"))
      )
        return
      if (selected && !request.current.busy && (event.key === "j" || event.key === "k")) {
        const target = event.key === "j" ? next : previous
        if (target) {
          event.preventDefault()
          select(target)
        }
        return
      }
      if (card && window.matchMedia("(max-width: 659px)").matches) return
      if (event.key === "/") {
        event.preventDefault()
        searchInput.current?.focus()
        searchInput.current?.select()
      }
      if (event.key.toLowerCase() === "n" && !request.current.busy) {
        event.preventDefault()
        startIssue()
      }
    }
    document.addEventListener("keydown", shortcut)
    return () => document.removeEventListener("keydown", shortcut)
  }, [visibleBoard, draft, setup, deleting, card, savedDrafts, board, quickTitle, previous, next, selected])
  const select = (id: string) => {
    if (!allCards.some((item) => item.issue.id === id)) {
      setError("This issue is outside the current board. Refresh to check for changes.")
      return
    }
    if (id !== selected && draft?.issueID) closeDraft(true)
    clearFeedback()
    setSelected(id)
  }
  const update = (issueID: string, status: string) => {
    const issue = allCards.find((item) => item.issue.id === issueID)
    if (
      !board ||
      (issue?.column === status && issue.issue.status !== "blocked" && !isDeferred(issue) && !extraStatus(issue))
    )
      return
    void perform(
      "Changing status…",
      async () => {
        accept(await call<Snapshot>("issue_update", { projectID: board.project.id, issueID, status }))
        setNotice(`Moved to ${TITLES[status as keyof typeof TITLES]}.`)
      },
      () => document.getElementById(selected === issueID ? "issue-status" : `status-${issueID}`),
    )
  }
  const saveLayout = async (layout: BoardLayout) => {
    if (!board) return
    await perform("Saving board order…", async () => {
      setSnapshot({ ...snapshot, board: { ...board, layout } })
      await call("board_save_layout", { projectID: board.project.id, layout }).catch((cause: unknown) => {
        setSnapshot(snapshot)
        throw cause
      })
    })
  }
  const moveCard = (id: string, status: string, before?: string) => {
    if (!board || id === before) return
    void perform("Moving issue…", async () => {
      const result = await persistCardMove({
        snapshot,
        id,
        target: status,
        sort,
        before,
        updateStatus: (issueID, status) =>
          call<Snapshot>("issue_update", { projectID: board.project.id, issueID, status }),
        saveLayout: (layout) => call("board_save_layout", { projectID: board.project.id, layout }),
        onPreview: (value) => {
          accept(value)
          setSort("manual")
        },
      }).catch((cause: unknown) => {
        accept(snapshot)
        setSort(sort)
        throw cause
      })
      accept(result.snapshot)
      if (!result.saved) {
        setSort(sort)
        throw new Error(result.error)
      }
      setSort("manual")
    })
  }
  const cancelProjectLoad = () => {
    if (!projectLoad.current) return
    projectLoad.current.abort()
    projectLoad.current = undefined
    request.current.revision += 1
    request.current.busy = false
    setBusy("")
  }
  const chooseProject = async (directory: string, projectID?: string) => {
    if (draft?.issueID) closeDraft(true)
    cancelProjectLoad()
    if (request.current.busy) return
    const controller = new AbortController()
    projectLoad.current = controller
    const name =
      snapshot.projects.find((project) => project.id === projectID)?.name ??
      directory.split(/[\\/]/).filter(Boolean).at(-1) ??
      "board"
    await perform(`Opening ${name}…`, async () => {
      if (!projectID) {
        const project = await call<{ directory: string; name: string; tracker: TrackerStatus }>("project_inspect", {
          directory,
        })
        controller.signal.throwIfAborted()
        if (project.tracker === "missing" || project.tracker === "unavailable") {
          setSetup(project)
          if (setup && project.tracker === "unavailable")
            setError("Still unavailable. Check the path or reconnect the drive.")
          return
        }
      }
      const value = await call<Snapshot>(
        projectID ? "board_read" : "project_connect",
        projectID ? { projectID } : { directory },
        { signal: controller.signal, progress: (value) => !controller.signal.aborted && setBusy(`${name} · ${value}`) },
      )
      controller.signal.throwIfAborted()
      accept(value)
      clearFilters()
      setSort(value.board?.layout?.cards.length ? "manual" : "priority")
      setChoosing(false)
      setShowProjects(false)
      setSetup(undefined)
      setSelected(undefined)
    })
    if (projectLoad.current === controller) projectLoad.current = undefined
  }
  const openChat = (issueID: string, intent: "work" | "discuss" = "discuss") =>
    void perform(extensions.message ? "Sending to ChatGPT…" : "Preparing draft…", async () => {
      if (!board) return
      const result = await call<{ prompt: string }>("issue_context", { projectID: board.project.id, issueID, intent })
      if (!extensions.message) return setSelection({ title: "Chat draft", text: result.prompt })
      if ((await send(result.prompt, "new")) === "cancelled") return
      setNotice(
        intent === "work"
          ? `Asked ChatGPT to work on ${issueID} in a new chat.`
          : `Sent ${issueID} to a new ChatGPT chat for discussion.`,
      )
    })
  const attach = async () => {
    if (!card || !board) throw new Error("Select an issue first.")
    const result = await call<{ prompt: string }>("issue_context", {
      projectID: board.project.id,
      issueID: card.issue.id,
      intent: "discuss",
    })
    const content = [{ type: "text" as const, text: result.prompt, _meta: { "openai/title": card.issue.title } }]
    await updateIssueContext({
      content,
      structuredContent: { agentboard: { projectID: board.project.id, issueID: card.issue.id } },
    })
    setNotice(`Added ${card.issue.id} to this chat. Type a message to discuss it.`)
  }
  const saveDraft = (startChat?: boolean) => {
    if (!draft || !board) return
    void perform("Saving issue…", async () => {
      const original = draft.original
      const title = draft.title.trim()
      const changed = {
        ...(title !== original?.title ? { title } : {}),
        ...(draft.description !== original?.description ? { description: draft.description } : {}),
        ...(draft.priority !== original?.priority ? { priority: draft.priority } : {}),
        ...(draft.type !== original?.type && IssueType.safeParse(draft.type).success ? { type: draft.type } : {}),
      }
      const pending = labelToAdd(draft.pendingLabel ?? "")
      const labels = [...new Set([...(draft.labels ?? []), ...(pending ? [pending] : [])])]
      const added = labels.filter((label) => !original?.labels?.includes(label))
      const removed = original?.labels?.filter((label) => !labels.includes(label)) ?? []
      if (original && !Object.keys(changed).length && !added.length && !removed.length) {
        setDraft(undefined)
        setSavedDrafts((values) =>
          Object.fromEntries(Object.entries(values).filter(([key]) => key !== draftKey(draft.issueID))),
        )
        return
      }
      const value = await call<Snapshot>(draft.issueID ? "issue_update" : "issue_create", {
        projectID: board.project.id,
        ...changed,
        ...(original
          ? { issueID: draft.issueID, expected: original, addLabels: added, removeLabels: removed }
          : { labels }),
      })
      accept(value)
      if (!draft.issueID && value.createdIssueID) setSelected(value.createdIssueID)
      setSavedDrafts((values) => {
        const next = { ...values }
        delete next[draftKey(draft.issueID)]
        return next
      })
      setDraft(undefined)
      setNotice(draft.issueID ? "Issue updated." : "Issue created.")
      if (startChat && value.createdIssueID) {
        const created = value.createdIssueID
        await call<{ prompt: string }>("issue_context", { projectID: board.project.id, issueID: created })
          .then((result) => send(result.prompt, "new"))
          .then((outcome) => {
            if (outcome === "sent") setNotice(`Created ${created} and asked ChatGPT to work on it in a new chat.`)
          })
          .catch((cause: unknown) => {
            setNotice("")
            setError(`Issue ${created} was saved. ${cause instanceof Error ? cause.message : String(cause)}`)
          })
      }
    })
  }
  const copy = (text: string, message: string) =>
    perform("Copying…", async () => {
      if (!navigator.clipboard) return setSelection({ title: "Copy text", text })
      await navigator.clipboard.writeText(text).then(
        () => setNotice(message),
        () => setSelection({ title: "Copy text", text }),
      )
    })
  return (
    <main
      className={`workspace ${visibleBoard ? "workspace-board" : "workspace-projects"} ${card && (!draft || draft.issueID === card.issue.id) && visibleBoard ? `has-sheet ${sheet.open ? "sheet-open" : ""}` : ""}`}
      onDragOver={(event) => {
        if (
          !visibleBoard ||
          event.dataTransfer.types.includes("application/x-agentboard-lane") ||
          dragID ||
          request.current.busy ||
          modal ||
          (event.target instanceof HTMLElement && event.target.closest("input,textarea"))
        )
          return
        event.preventDefault()
        setExternalDrop(true)
      }}
      onDragLeave={(event) => {
        if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget as Node)) setExternalDrop(false)
      }}
      onDrop={(event) => {
        setExternalDrop(false)
        if (
          !visibleBoard ||
          event.dataTransfer.types.includes("application/x-agentboard-lane") ||
          dragID ||
          request.current.busy ||
          modal ||
          (event.target instanceof HTMLElement && event.target.closest("input,textarea"))
        )
          return
        event.preventDefault()
        void draftFromDrop(event.dataTransfer)
          .then(openDraft)
          .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
      }}
    >
      {externalDrop && (
        <div className="drop-overlay" aria-hidden="true">
          <strong>Drop to draft an issue</strong>
          <span>Text or a .md / .txt file · review before creating</span>
        </div>
      )}
      {visibleBoard && (
        <header ref={toolbar} className="toolbar">
          <div className="board-context">
            <Popover.Root
              open={showProjects}
              onOpenChange={(open) => {
                if (!open) cancelProjectLoad()
                setShowProjects(open)
              }}
            >
              <Popover.Trigger
                render={
                  <ActionButton
                    variant="ghost"
                    size="lg"
                    className="project-switch"
                    disabled={!!busy}
                    title={board!.project.directory}
                  >
                    <strong>{projectName}</strong>
                    <ChevronDown />
                  </ActionButton>
                }
              />
              <Popover.Portal>
                <HostPopoverPositioner sideOffset={8} align="start" className="popover-positioner">
                  <Popover.Popup className="project-popup">
                    <ProjectPicker
                      compact
                      snapshot={snapshot}
                      busy={!!busy}
                      loading={projectLoad.current && busy ? { message: busy, cancel: cancelProjectLoad } : undefined}
                      error={error}
                      onClose={() => setShowProjects(false)}
                      onConnect={(directory) => void chooseProject(directory)}
                      onSelect={(id) => void chooseProject("", id)}
                      onSetup={(project) => {
                        cancelProjectLoad()
                        setShowProjects(false)
                        clearFeedback()
                        setSetup(project)
                      }}
                      onRefresh={() =>
                        void perform("Refreshing projects…", async () => {
                          const value =
                            await call<Pick<Snapshot, "projects" | "suggestions" | "projectProblem">>("project_list")
                          setSnapshot((snapshot) => ({ ...snapshot, ...value }))
                        })
                      }
                      onError={setError}
                    />
                  </Popover.Popup>
                </HostPopoverPositioner>
              </Popover.Portal>
            </Popover.Root>
            <ViewSwitch value={view} onChange={setView} />
          </div>
          <div className="board-tools">
            <div className="issue-search">
              <label className="sr-only" htmlFor="issue-search">
                Search issues
              </label>
              <div className="input-group">
                <span className="input-leading" aria-hidden="true">
                  {<Search />}
                </span>
                <TextInput
                  id="issue-search"
                  ref={searchInput}
                  type="search"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Search issues"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return
                    if (event.key === "Enter" && query.trim() && cards.length === 1 && !busy) {
                      event.preventDefault()
                      select(cards[0].issue.id)
                      requestAnimationFrame(() => {
                        const match = document.querySelector<HTMLElement>(
                          ".issue-card.is-selected .card-open, .list-group li.is-selected .list-title, .graph-node.is-selected",
                        )
                        if (window.innerWidth >= 660) (match ?? searchInput.current)?.focus({ preventScroll: true })
                      })
                      return
                    }
                    if (event.key !== "Escape" || !query) return
                    event.preventDefault()
                    setQuery("")
                  }}
                />
                <span className="input-trailing">
                  {
                    <span className="search-adornment">
                      {query && (
                        <button
                          type="button"
                          className="clear-search"
                          aria-label="Clear search"
                          onClick={() => {
                            setQuery("")
                            searchInput.current?.focus()
                          }}
                        >
                          <X />
                        </button>
                      )}
                      <span
                        className="search-count"
                        role="status"
                        aria-atomic="true"
                        aria-label={`${cards.length} of ${allCards.length} issues`}
                      >
                        {filtered ? `${cards.length}/${allCards.length}` : allCards.length}
                      </span>
                    </span>
                  }
                </span>
              </div>
            </div>
            <IssueFilters {...filterProps} />
            <BoardOptions
              sort={sort}
              onSort={setSort}
              previews={previews}
              onPreviews={setPreviews}
              view={view}
              disabled={!ready || !!busy}
              onRefresh={() => void perform("Refreshing board…", refresh)}
            />

            <ActionButton
              variant="outline"
              size="lg"
              disabled={!!busy}
              className="new-issue"
              aria-label={savedDrafts[draftKey()] ? "Resume draft" : "New issue"}
              title={savedDrafts[draftKey()] ? "Resume draft (N)" : "New issue (N)"}
              onClick={startIssue}
            >
              <Plus />
              <span className="toolbar-label">{savedDrafts[draftKey()] ? "Resume draft" : "New issue"}</span>
            </ActionButton>
          </div>
          <IssueFilterChips {...filterProps} />
        </header>
      )}
      {!modal && !choosing && <Feedback error={error} onDismiss={clearFeedback} />}
      {!loaded || !ready ? (
        <div className="loading-state">
          <h1>{error ? "Couldn’t load your projects" : "Loading projects…"}</h1>
          <p>{error || "Connecting to your desktop workspace."}</p>
          {error && (
            <ActionButton
              size="lg"
              disabled={!!busy}
              onClick={() => {
                clearFeedback()
                if (ready) void perform("Loading projects…", refresh)
                if (!ready)
                  void app
                    .close()
                    .then(start)
                    .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
              }}
            >
              Retry loading
            </ActionButton>
          )}
        </div>
      ) : choosing || !board ? (
        <ProjectPicker
          snapshot={snapshot}
          busy={!!busy}
          loading={projectLoad.current && busy ? { message: busy, cancel: cancelProjectLoad } : undefined}
          error={modal ? "" : error}
          onClose={() => {
            cancelProjectLoad()
            clearFeedback()
            setChoosing(false)
          }}
          onConnect={(directory) => void chooseProject(directory)}
          onSelect={(id) => void chooseProject("", id)}
          onSetup={(project) => {
            cancelProjectLoad()
            clearFeedback()
            setSetup(project)
          }}
          onRefresh={() => void perform("Refreshing projects…", refresh)}
          onError={setError}
        />
      ) : (
        <>
          {!cards.length ? (
            <div className="empty-state">
              {filtered ? <SearchX aria-hidden="true" /> : <Columns3 aria-hidden="true" />}
              <h2>{filtered ? "No matching issues" : "Create your first issue"}</h2>
              <p>
                {filtered
                  ? query.trim()
                    ? "Try a different title, issue ID or label."
                    : "Clear the filters to see all issues."
                  : "Start with a title or drop a text file here to turn it into a draft."}
              </p>
              <ActionButton
                size="lg"
                disabled={!!busy}
                onClick={() => {
                  if (!filtered) return openDraft()
                  clearFilters()
                  searchInput.current?.focus()
                }}
              >
                {filtered
                  ? query.trim() && filterCount > 0
                    ? "Clear search and filters"
                    : query.trim()
                      ? "Clear search"
                      : "Clear filters"
                  : "Create an issue"}
              </ActionButton>
            </div>
          ) : view === "board" ? (
            <Kanban
              viewport={boardViewport}
              selectedID={selected}
              cards={cards}
              busy={!!busy}
              filtered={filtered}
              allCards={allCards}
              dependencies={board.graph.dependencies}
              layout={board.layout}
              previews={previews}
              dragID={dragID}
              onDrag={setDragID}
              onSelect={select}
              onChat={ready && extensions.message ? openChat : undefined}
              onMove={moveCard}
              onColumns={(columns) => void saveLayout({ columns, cards: board.layout?.cards ?? [] })}
              limits={limits}
              onMore={(status, limit) => setLimits((value) => ({ ...value, [status]: limit + 50 }))}
              dropColumn={dropColumn}
              onDropColumn={setDropColumn}
            />
          ) : view === "list" ? (
            <IssueList
              selectedID={selected}
              cards={browse}
              busy={!!busy}
              limit={limits.list}
              onMore={(limit) => setLimits((value) => ({ ...value, list: limit + 100 }))}
              onSelect={select}
              onStatus={update}
              allCards={allCards}
              dependencies={board.graph.dependencies}
              layout={board.layout}
              onChat={ready && extensions.message ? openChat : undefined}
            />
          ) : (
            <>
              {cards.length > graphLimit && (
                <div className="graph-limit">
                  <span>
                    Showing {graphLimit} of {cards.length} issues. Search to focus the graph.
                  </span>
                  <ActionButton
                    variant="ghost"
                    size="lg"
                    onClick={() => setLimits((value) => ({ ...value, graph: graphLimit + 200 }))}
                  >
                    Show {Math.min(200, cards.length - graphLimit)} more
                  </ActionButton>
                </div>
              )}
              <Graph
                key={board.project.id}
                board={board}
                cards={cards.slice(0, graphLimit)}
                busy={!!busy}
                selectedID={selected}
                filtered={filtered}
                limit={graphLimit}
                onSelect={select}
                onChat={ready && extensions.message ? openChat : undefined}
                onSave={(positions) =>
                  perform("Saving layout…", async () => {
                    await call("graph_save_positions", { projectID: board.project.id, positions })
                    setSnapshot((value) => ({
                      ...value,
                      board: value.board
                        ? {
                            ...value.board,
                            graph: {
                              ...value.board.graph,
                              positions: [
                                ...value.board.graph.positions.filter(
                                  (position) => !positions.some((item) => item.issueID === position.issueID),
                                ),
                                ...positions,
                              ],
                            },
                          }
                        : null,
                    }))
                  })
                }
              />
            </>
          )}
          {quickProject === board.project.id && (
            <form
              onKeyDown={(event) => {
                if (event.key !== "Escape" || event.nativeEvent.isComposing) return
                event.preventDefault()
                event.stopPropagation()
                closeQuickEntry()
              }}
              className="quick-create"
              onSubmit={(event) => {
                event.preventDefault()
                if (!quickTitle.trim()) return
                void perform("Creating issue…", async () => {
                  const value = await call<Snapshot>("issue_create", {
                    projectID: board.project.id,
                    title: quickTitle.trim(),
                  })
                  accept(value)
                  setQuickTitle("")
                  setQuickProject(undefined)
                  setSelected(value.createdIssueID)
                  setNotice("Issue created.")
                })
              }}
            >
              <label className="sr-only" htmlFor="quick-title">
                New issue title
              </label>
              <TextInput
                ref={quickInput}
                id="quick-title"
                placeholder="New issue…"
                value={quickTitle}
                maxLength={500}
                disabled={!!busy}
                onChange={(event) => setQuickTitle(event.target.value)}
              />
              <ActionButton
                type="button"
                variant="ghost"
                size="lg"
                disabled={!!busy}
                aria-label="Add issue details"
                title="Add issue details"
                className="quick-details"
                onClick={() => openDraft()}
              >
                <Pencil />
                <span className="quick-label">Details</span>
              </ActionButton>
              <ActionButton
                type="submit"
                size="lg"
                aria-label="Create issue"
                title="Create issue (Enter)"
                disabled={!!busy || !quickTitle.trim()}
              >
                <Plus />
                <span className="quick-label">Create</span>
              </ActionButton>
              <ActionButton
                type="button"
                variant="ghost"
                size="icon-lg"
                disabled={!!busy}
                aria-label="Close quick entry"
                title="Close quick entry (Esc)"
                onClick={closeQuickEntry}
              >
                <X />
              </ActionButton>
            </form>
          )}
        </>
      )}
      {card && board && (!draft || draft.issueID === card.issue.id) && (
        <IssueDetails
          sheet={{
            open: sheet.open,
            // An interrupted exit must not clear the issue that reopened this sheet.
            onClosed: () => setSheet((value) => (value.open ? value : { open: false })),
          }}
          board={board}
          card={card}
          cards={allCards}
          busy={!!busy}
          ready={ready}
          canHandoff={!!extensions.message}
          canAttach={canAttachContext()}
          onReadActivity={async (issueID) =>
            ActivityPage.parse(await call("issue_activity_read", { projectID: board.project.id, issueID }))
          }
          onOpenActivityLink={(link) =>
            void perform("Opening link…", async () => {
              const url = activityLink(link)
              if (!url) throw new Error("This activity link is invalid.")
              if (/^(?:\/|[a-zA-Z]:[\\/])/.test(url)) {
                if (!extensions.files)
                  throw new Error("This host cannot open local files. Open the artifact path in your file browser.")
                await extensions.files.open(url)
                return
              }
              const result = await app.openLink({ url })
              if (result.isError) throw new Error("The host could not open this link.")
            })
          }
          knownLabels={allCards.flatMap((item) => item.issue.labels ?? []).filter((label) => label !== REVIEW_LABEL)}
          onReadData={async (issueID) => {
            const result = await call<{ issue: { raw: Record<string, unknown> } }>("issue_context", {
              projectID: board.project.id,
              issueID,
              intent: "discuss",
            })
            return result.issue.raw
          }}
          error={deleting ? "" : error}
          notice={notice}
          editDraft={draft?.issueID === card.issue.id ? draft : undefined}
          onDraftChange={setDraft}
          onDraftSave={() => saveDraft()}
          onDraftClose={() => closeDraft(false)}
          onDraftError={setError}
          notes={noteDrafts[noteKey] ?? ""}
          onNotes={(value) => setNoteDrafts((notes) => ({ ...notes, [noteKey]: value }))}
          onClose={() => {
            if (draft?.issueID) closeDraft(true)
            setSelected(undefined)
            clearFeedback()
          }}
          onSelect={select}
          onReveal={
            cards.some((item) => item.issue.id === card.issue.id)
              ? undefined
              : () => {
                  clearFilters()
                  setView("board")
                }
          }
          onEdit={() => {
            const original = {
              title: card.issue.title,
              description: card.issue.description ?? "",
              priority: Number(card.issue.priority ?? 2),
              type: String(card.issue.raw.issue_type ?? "task"),
              labels: (card.issue.labels ?? []).filter((label) => label !== REVIEW_LABEL),
            }
            openDraft(savedDrafts[draftKey(card.issue.id)] ?? { ...original, issueID: card.issue.id, original })
          }}
          previous={previous}
          next={next}
          onProperty={(value) =>
            void perform(
              "Updating issue…",
              async () => {
                accept(
                  await call<Snapshot>("issue_update", {
                    projectID: board.project.id,
                    issueID: card.issue.id,
                    ...value,
                  }),
                )
                setNotice("Issue updated.")
              },
              () => document.getElementById(value.type === undefined ? "issue-priority" : "issue-type"),
            )
          }
          onStatus={(status) => update(card.issue.id, status)}
          onHandoff={() =>
            openChat(
              card.issue.id,
              card.issue.blocked ||
                isDeferred(card) ||
                extraStatus(card) ||
                ["needs_review", "closed"].includes(card.column)
                ? "discuss"
                : "work",
            )
          }
          onAttach={() => void perform("Attaching issue…", attach)}
          onCopy={() => void copy(card.issue.id, "Issue ID copied.")}
          onDelete={() => {
            clearFeedback()
            setDeleting({
              projectID: board.project.id,
              issueID: card.issue.id,
              title: card.issue.title,
              project: projectName,
              relationships: board.graph.dependencies.filter(
                (edge) => edge.fromIssueID === card.issue.id || edge.toIssueID === card.issue.id,
              ).length,
            })
          }}
          onCopyData={(value) => void copy(value, "Issue data copied.")}
          onDependency={(id, action) =>
            void perform(action === "add" ? "Adding prerequisite…" : "Removing prerequisite…", async () => {
              accept(
                await call<Snapshot>("dependency_update", {
                  projectID: board.project.id,
                  issueID: card.issue.id,
                  dependsOnID: id,
                  action,
                }),
              )
              setNotice(action === "add" ? "Prerequisite added." : "Prerequisite removed.")
            })
          }
          onAddNote={() => {
            if (!noteDrafts[noteKey]?.trim()) return
            void perform("Adding note…", async () => {
              accept(
                await call<Snapshot>("issue_update", {
                  projectID: board.project.id,
                  issueID: card.issue.id,
                  notes: noteDrafts[noteKey].trim(),
                }),
              )
              setNoteDrafts((value) => ({ ...value, [noteKey]: "" }))
              setNotice("Note added.")
            })
          }}
        />
      )}
      {deleting && (
        <DeleteIssueDialog
          {...deleting}
          busy={!!busy}
          error={error}
          onCancel={() => {
            setDeleting(undefined)
            clearFeedback()
          }}
          onDelete={() =>
            void perform("Deleting issue…", async () => {
              const value = await call<Snapshot>("issue_delete", {
                projectID: deleting.projectID,
                issueID: deleting.issueID,
                confirmed: true,
              })
              accept(value)
              setSelected(undefined)
              setDeleting(undefined)
              if (!value.board) setChoosing(true)
              if (epic === deleting.issueID) setEpic("all")
              const key = `${deleting.projectID}:${deleting.issueID}`
              setSavedDrafts((drafts) => Object.fromEntries(Object.entries(drafts).filter(([id]) => id !== key)))
              setNoteDrafts((notes) => Object.fromEntries(Object.entries(notes).filter(([id]) => id !== key)))
              setNotice(`Deleted ${deleting.issueID}.`)
            })
          }
        />
      )}
      {draft && board && !draft.issueID && (
        <IssueComposer
          draft={draft}
          busy={!!busy}
          error={error}
          canPlan={ready && !!extensions.message}
          knownLabels={allCards.flatMap((item) => item.issue.labels ?? []).filter((label) => label !== REVIEW_LABEL)}
          project={projectName}
          onChange={setDraft}
          onClose={() => closeDraft(true)}
          onDiscard={() => closeDraft(false)}
          onError={setError}
          onSave={saveDraft}
          onPlan={() =>
            void perform("Sending planning request…", async () => {
              if (
                (await send(planningPrompt(board.project, `${draft.title}\n${draft.description}`), "new")) ===
                "cancelled"
              )
                return
              const hasDraft =
                !!draft.title.trim() ||
                !!draft.description.trim() ||
                !!draft.labels?.length ||
                !!draft.pendingLabel?.trim() ||
                draft.type !== "task" ||
                draft.priority !== 2
              setSavedDrafts((values) => {
                const next = { ...values }
                if (hasDraft) next[draftKey()] = draft
                if (!hasDraft) delete next[draftKey()]
                return next
              })
              setDraft(undefined)
              setNotice(
                hasDraft
                  ? "Planning request sent to ChatGPT. Resume your saved draft from New issue."
                  : "Sent a request to a new chat to inspect this project and suggest useful work.",
              )
            })
          }
        />
      )}
      {setup && (
        <Modal
          title={setup.tracker === "unavailable" ? "Folder unavailable" : `Set up ${setup.name}`}
          subtitle={
            setup.tracker === "unavailable" ? "Check the folder path" : "Create an issue board for this local folder"
          }
          busy={!!busy}
          onClose={() => {
            setSetup(undefined)
            clearFeedback()
          }}
          error={error}
          notice={notice}
          footer={
            setup.tracker === "unavailable" ? (
              <ActionButton size="lg" disabled={!!busy} onClick={() => void chooseProject(setup.directory)}>
                {busy ? "Checking…" : "Try again"}
              </ActionButton>
            ) : (
              <>
                <ActionButton
                  variant="outline"
                  size="lg"
                  disabled={!!busy}
                  onClick={() =>
                    !canSend
                      ? setSelection({ title: "Setup draft", text: setupPrompt(setup.directory) })
                      : void copy(
                          setupPrompt(setup.directory),
                          "Setup request copied. Paste it into a chat to continue.",
                        )
                  }
                >
                  <Copy />
                  {canSend ? "Copy setup request" : "Prepare setup draft"}
                </ActionButton>
                <ActionButton
                  size="lg"
                  disabled={!!busy || !ready}
                  onClick={() =>
                    void perform(checkSetup ? "Checking folder…" : "Opening setup chat…", async () => {
                      if (checkSetup) {
                        const project = await call<{ directory: string; name: string; tracker: TrackerStatus }>(
                          "project_inspect",
                          { directory: setup.directory },
                        )
                        if (project.tracker !== "present") {
                          setNotice("Still waiting for setup. Finish it in chat, then check again.")
                          return
                        }
                        accept(await call<Snapshot>("project_connect", { directory: setup.directory }))
                        clearFilters()
                        setChoosing(false)
                        setSetup(undefined)
                        setSetupRequestSent("")
                        return
                      }
                      if (
                        (await send(setupPrompt(setup.directory), extensions.message ? "new" : "active")) ===
                        "cancelled"
                      )
                        return
                      setSetupRequestSent(setup.directory)
                      setNotice("Setup request sent. Finish setup in ChatGPT, then check for your board here.")
                    })
                  }
                >
                  <ExternalLink />
                  {checkSetup ? "Check for board" : extensions.message ? "Set up in new chat" : "Set up in this chat"}
                </ActionButton>
              </>
            )
          }
        >
          <div className="setup-intro">
            {setup.tracker === "unavailable" ? <Unlink aria-hidden="true" /> : <FolderPlus aria-hidden="true" />}
            <p>
              {setup.tracker === "unavailable"
                ? "Reconnect the drive and try again, or close this dialog to choose another folder."
                : "Send the setup request in chat, then check for the new board here."}
            </p>
            <code>{setup.directory}</code>
          </div>
          {setup.tracker !== "unavailable" && (
            <p className="hint">
              Beads stores issues and dependencies in your project folder. Opening this dialog makes no changes.
            </p>
          )}
        </Modal>
      )}
      {selection && (
        <Modal
          title={selection.title}
          subtitle="Select the text and press ⌘C or Ctrl+C to copy it."
          busy={!!busy}
          onClose={() => {
            setSelection(undefined)
            clearFeedback()
          }}
          error={error}
          notice={notice}
          footer={
            <ActionButton
              onClick={() => {
                selectionField.current?.focus()
                selectionField.current?.select()
              }}
            >
              Select all
            </ActionButton>
          }
        >
          <textarea
            className="w-full resize-none"
            rows={10}
            ref={selectionField}
            aria-label={selection.title}
            readOnly
            value={selection.text}
            onFocus={(event) => event.currentTarget.select()}
          />
        </Modal>
      )}
      {!busy && !modal && !card && notice && (
        <div className="success-toast">
          <Feedback notice={notice} onDismiss={() => setNotice("")} />
        </div>
      )}
      {busy && !(projectLoad.current && loaded && (choosing || !board || showProjects)) && (
        <div className="operation-status" role="status">
          <span className="load-spinner" aria-hidden="true" />
          {busy}
          {projectLoad.current && (
            <ActionButton variant="ghost" size="sm" onClick={cancelProjectLoad}>
              Cancel
            </ActionButton>
          )}
        </div>
      )}
    </main>
  )
}

const root = document.getElementById("root")
if (!root) throw new Error("AgentBoard root element is missing.")
createRoot(root).render(<Workspace />)
