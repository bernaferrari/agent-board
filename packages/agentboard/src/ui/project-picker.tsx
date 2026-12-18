import { useEffect, useMemo, useRef, useState } from "react"
import type { DragEvent } from "react"
import { ActionButton } from "../components/ui/button"
import { TextInput } from "../components/ui/input"
import {
  X,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FolderPlus,
  Search,
  RefreshCw,
  Unlink,
} from "lucide-react"
import type { Snapshot, TrackerStatus } from "../types"
import { projectFolderFromDrop } from "./folder-drop"
import { call } from "./bridge"
import "./project-picker.css"
import { projectAction, projectChoices } from "./presentation"
import { Feedback } from "./modal"
import { CheckField } from "./controls"

export function ProjectPicker(props: {
  compact?: boolean
  snapshot: Snapshot
  loading?: { message: string; cancel: () => void }
  busy: boolean
  error: string
  onClose: () => void
  onConnect: (directory: string) => void
  onSelect: (id: string) => void
  onSetup: (project: { name: string; directory: string; tracker?: TrackerStatus }) => void
  onRefresh: () => void
  onError: (message: string) => void
}) {
  const [query, setQuery] = useState("")
  const [directory, setDirectory] = useState("")
  const [opening, setOpening] = useState("")
  const [boardsOnly, setBoardsOnly] = useState(false)
  const [manual, setManual] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const pending = props.busy || choosing
  const selectionLocked = choosing || (props.busy && !props.loading)
  const searchInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const projectList = useRef<HTMLDivElement>(null)
  const projects = useMemo(() => projectChoices(props.snapshot), [props.snapshot.projects, props.snapshot.suggestions])
  const filtered = projects.filter(
    (item) =>
      (!boardsOnly || item.tracker === "present") &&
      `${item.name} ${item.directory}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  useEffect(() => {
    projectList.current?.scrollTo({ top: 0 })
  }, [query, boardsOnly])
  useEffect(() => {
    if (manual && props.error && !pending) folderInput.current?.focus()
  }, [manual, props.error, pending])
  const open = (
    project: { directory: string; id?: string; name?: string; tracker?: TrackerStatus },
    manual = false,
  ) => {
    if (selectionLocked || (props.loading && opening === project.directory)) return
    setManual(manual)
    setOpening(project.directory)
    if (project.tracker === "missing" || project.tracker === "unavailable")
      return props.onSetup({
        ...project,
        name: project.name ?? project.directory.split(/[\\/]/).filter(Boolean).at(-1) ?? "Project",
      })
    if (project.id) return props.onSelect(project.id)
    props.onConnect(project.directory)
  }
  const drop = (event: DragEvent<HTMLElement>, connect: boolean) => {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    if (pending) return
    const text = event.dataTransfer.getData("text/uri-list") || event.dataTransfer.getData("text/plain")
    const files = Array.from(event.dataTransfer.files)
    setManual(!connect)
    Promise.resolve()
      .then(() => {
        const path = projectFolderFromDrop({ files, getData: () => text })
        setDirectory(path)
        if (connect) open({ directory: path })
      })
      .catch((cause: unknown) => props.onError(cause instanceof Error ? cause.message : String(cause)))
  }
  return (
    <section
      className={`project-picker ${props.compact ? "project-picker-compact" : ""}`}
      aria-labelledby="projects-heading"
    >
      {props.snapshot.board && !props.compact && (
        <ActionButton variant="ghost" size="lg" disabled={selectionLocked} onClick={props.onClose}>
          <ArrowLeft />
          Back to board
        </ActionButton>
      )}
      <div className="section-heading">
        <div>
          <h1 id="projects-heading">{props.compact ? "Projects" : "AgentBoard"}</h1>
          {!props.compact && <p>Open a project board.</p>}
        </div>
        <ActionButton
          variant="ghost"
          size="icon-lg"
          disabled={pending}
          aria-label="Refresh project list"
          title="Refresh project list"
          onClick={() => {
            setOpening("")
            setManual(false)
            props.onRefresh()
          }}
        >
          <RefreshCw />
        </ActionButton>
      </div>
      {props.snapshot.projectProblem && <Feedback notice={props.snapshot.projectProblem} />}
      <label className="sr-only" htmlFor="project-search">
        Search projects
      </label>
      <div className="input-group">
        <span className="input-leading" aria-hidden="true">
          {<Search />}
        </span>
        <TextInput
          id="project-search"
          ref={searchInput}
          type="search"
          placeholder="Search projects or paths"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          autoFocus
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Escape" && query) {
              event.preventDefault()
              setQuery("")
            }
            if (event.key === "ArrowDown" && !selectionLocked) {
              event.preventDefault()
              projectList.current?.querySelector<HTMLButtonElement>(".project-choice:not(:disabled)")?.focus()
            }
            if (event.key !== "Enter" || !query.trim() || filtered.length !== 1 || selectionLocked) return
            event.preventDefault()
            open(filtered[0])
          }}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            className="clear-search"
            onClick={() => {
              setQuery("")
              searchInput.current?.focus()
            }}
          >
            <X />
          </button>
        )}
      </div>
      {props.loading && (
        <div className="project-loading">
          <span className="load-spinner" aria-hidden="true" />
          <span role="status">{props.loading.message}</span>
          <ActionButton size="sm" variant="ghost" onClick={props.loading.cancel}>
            Cancel
          </ActionButton>
        </div>
      )}
      {!manual && <Feedback error={props.error} />}
      <div className="result-summary">
        <span>
          {filtered.length} {filtered.length === 1 ? "project" : "projects"}
          {query.trim() || boardsOnly ? ` of ${projects.length}` : ""}
        </span>
        <div className="project-filters">
          <CheckField
            checked={boardsOnly}
            onCheckedChange={setBoardsOnly}
            label={`With boards (${projects.filter((project) => project.tracker === "present").length})`}
          />
        </div>
      </div>
      <div
        ref={projectList}
        className="project-choices"
        role="list"
        aria-label="Local projects"
        onKeyDown={(event) => {
          if (
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
          )
            return
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(".project-choice:not(:disabled)"),
          )
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
          if (index < 0) return
          event.preventDefault()
          if (event.key === "ArrowUp" && index === 0) return searchInput.current?.focus()
          buttons[
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : Math.min(buttons.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))
          ]?.focus()
        }}
      >
        {filtered.map((project) => (
          <div role="listitem" key={project.directory}>
            <button
              className="project-choice"
              disabled={selectionLocked || (!!props.loading && opening === project.directory)}
              aria-busy={!!props.loading && opening === project.directory}
              title={project.directory}
              aria-label={`${projectAction(project.tracker)} for ${project.name}`}
              aria-current={project.id && props.snapshot.board?.project.id === project.id ? "page" : undefined}
              onClick={() => open(project)}
            >
              <span className="project-icon" aria-hidden="true">
                {project.tracker === "present" ? (
                  <svg viewBox="0 0 24 24">
                    <rect
                      x="3"
                      y="4"
                      width="18"
                      height="16"
                      rx="3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M9 4v16M15 4v16M5.5 8h1M11.5 8h1M17.5 8h1M5.5 11h1M11.5 11h1"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : project.tracker === "missing" ? (
                  <FolderPlus />
                ) : project.tracker === "unavailable" ? (
                  <Unlink />
                ) : (
                  <Folder />
                )}
              </span>
              <span className="project-path">
                <strong>{project.name}</strong>
                <small>{project.directory}</small>
              </span>
              <span
                className={`project-state ${project.tracker === "unavailable" ? "unavailable" : ""} ${project.tracker === "present" && project.id !== props.snapshot.board?.project.id && !selectionLocked && !(props.loading && opening === project.directory) ? "project-ready" : ""}`}
              >
                {props.loading && opening === project.directory ? (
                  "Opening…"
                ) : project.id && props.snapshot.board?.project.id === project.id ? (
                  "Current board"
                ) : project.tracker === "present" ? (
                  <ArrowRight aria-hidden="true" />
                ) : (
                  projectAction(project.tracker)
                )}
              </span>
            </button>
          </div>
        ))}
        {!filtered.length && (
          <div className="empty-state">
            <h2>
              {query.trim() ? "No matching projects" : boardsOnly ? "No boards found" : "No saved local projects"}
            </h2>
            <p>
              {query.trim()
                ? "Try another name or folder path."
                : boardsOnly
                  ? "Show all projects to set up a board, or open another folder below."
                  : "Choose a folder below to open its board."}
            </p>
            {boardsOnly && (
              <ActionButton variant="ghost" size="lg" onClick={() => setBoardsOnly(false)}>
                Show all projects
              </ActionButton>
            )}
          </div>
        )}
      </div>
      <div
        className={`project-folder-drop ${dragging ? "is-dragging" : ""}`}
        onDragEnter={(event) => {
          if (pending) return
          event.preventDefault()
          setDragging(true)
        }}
        onDragOver={(event) => {
          if (!pending) event.preventDefault()
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={(event) => drop(event, true)}
      >
        <FolderOpen className="project-folder-glyph" aria-hidden="true" />
        <div className="project-folder-copy">
          <strong>Open a project folder</strong>
          <span>
            {dragging
              ? "Drop to open its board"
              : props.snapshot.folderPickerAvailable
                ? "Choose a folder or drop a folder link here."
                : "Drop a folder link here, or enter its path."}
          </span>
        </div>
        <ActionButton
          variant="outline"
          size="lg"
          disabled={pending}
          aria-busy={choosing || undefined}
          onClick={() => {
            if (!props.snapshot.folderPickerAvailable) {
              setManual(true)
              requestAnimationFrame(() => folderInput.current?.focus())
              return
            }
            setManual(false)
            setChoosing(true)
            void call<{ directory: unknown }>("project_choose_folder")
              .then((result) => {
                if (result.directory === null) return
                if (typeof result.directory !== "string" || !result.directory)
                  throw new Error("The folder chooser did not return a folder. Try again.")
                setDirectory(result.directory)
                open({ directory: result.directory })
              })
              .catch(() => props.onError("Couldn’t choose a folder. Try again, or enter a folder path."))
              .finally(() => setChoosing(false))
          }}
        >
          {choosing ? "Choosing…" : props.snapshot.folderPickerAvailable ? "Open folder" : "Enter folder path"}
        </ActionButton>
      </div>
      <details className="project-manual" open={manual} onToggle={(event) => setManual(event.currentTarget.open)}>
        <summary>
          Enter a folder path
          <ChevronDown aria-hidden="true" />
        </summary>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            open({ directory: directory.trim() }, true)
          }}
        >
          <label className="sr-only" htmlFor="folder">
            Folder path
          </label>
          <div className="path-form">
            <TextInput
              id="folder"
              ref={folderInput}
              placeholder="/Users/you/project"
              value={directory}
              disabled={pending}
              autoComplete="off"
              spellCheck={false}
              required
              aria-invalid={(manual && !!props.error) || undefined}
              aria-describedby={manual && props.error ? "folder-error" : undefined}
              onChange={(event) => {
                setDirectory(event.target.value)
                if (props.error) props.onError("")
              }}
              onDragOver={(event) => {
                if (!pending) event.preventDefault()
              }}
              onDrop={(event) => drop(event, false)}
            />
            <ActionButton size="lg" type="submit" disabled={pending || !directory.trim()}>
              Open
            </ActionButton>
          </div>
          {manual && props.error && (
            <div id="folder-error">
              <Feedback error={props.error} />
            </div>
          )}
        </form>
      </details>
    </section>
  )
}
