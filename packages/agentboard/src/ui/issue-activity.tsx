import "./issue-activity.css"
import { useEffect, useRef, useState } from "react"
import { CircleCheck, CircleDot, CircleX, Eye, ExternalLink, LockKeyhole, Play, RefreshCw } from "lucide-react"
import { activityLink } from "../activity"
import type { ActivityPage, IssueActivity } from "../activity"
import { ActionButton } from "../components/ui/button"
import { formatDate } from "./presentation"
import { RichText } from "./rich-text"

const ACTIVITY_KINDS = {
  started: { label: "Started", icon: Play },
  progress: { label: "Progress", icon: CircleDot },
  blocked: { label: "Blocked", icon: LockKeyhole },
  review: { label: "Ready for review", icon: Eye },
  completed: { label: "Completed", icon: CircleCheck },
  failed: { label: "Failed", icon: CircleX },
}

export function IssueActivityPanel(props: {
  issueID: string
  onRead: (issueID: string) => Promise<ActivityPage>
  onOpenLink?: (url: string) => void
}) {
  const reader = useRef(props.onRead)
  reader.current = props.onRead
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ page?: ActivityPage; loading: boolean; error: string }>({
    loading: true,
    error: "",
  })
  useEffect(() => {
    let active = true
    let pending = false
    let interval: ReturnType<typeof setInterval> | undefined
    const read = () => {
      if (!active || pending) return
      pending = true
      setState((current) => ({ ...current, loading: true, error: "" }))
      void reader
        .current(props.issueID)
        .then((page) => {
          if (active) setState({ page, loading: false, error: "" })
        })
        .catch((cause: unknown) => {
          if (active)
            setState((current) => ({
              ...current,
              loading: false,
              error: cause instanceof Error ? cause.message : String(cause),
            }))
        })
        .finally(() => {
          pending = false
        })
    }
    const schedule = () => {
      clearInterval(interval)
      interval = undefined
      if (document.visibilityState === "visible" && document.hasFocus()) interval = setInterval(read, 15_000)
    }
    read()
    schedule()
    document.addEventListener("visibilitychange", schedule)
    window.addEventListener("focus", schedule)
    window.addEventListener("blur", schedule)
    return () => {
      active = false
      clearInterval(interval)
      document.removeEventListener("visibilitychange", schedule)
      window.removeEventListener("focus", schedule)
      window.removeEventListener("blur", schedule)
    }
  }, [props.issueID, attempt])
  return (
    <section className="issue-activity" aria-label="Chat agent activity">
      <div className="activity-heading">
        <p className="hint">Reported by the chat agent</p>
        <ActionButton
          variant="ghost"
          size="icon-lg"
          disabled={state.loading}
          aria-busy={state.loading}
          aria-label="Refresh activity"
          title="Refresh reported activity"
          onClick={() => setAttempt((value) => value + 1)}
        >
          <RefreshCw />
        </ActionButton>
      </div>
      {state.loading && !state.page && (
        <p className="activity-empty hint" role="status">
          Loading chat updates…
        </p>
      )}
      {state.error && (
        <div className="activity-error">
          <p role="alert">{state.error}</p>
          <ActionButton variant="outline" size="lg" onClick={() => setAttempt((value) => value + 1)}>
            Retry
          </ActionButton>
        </div>
      )}
      {state.page && !state.page.events.length && !state.error && (
        <p className="activity-empty hint">No chat updates yet. The agent can report progress and results here.</p>
      )}
      {!!state.page?.events.length && (
        <>
          {state.page.hasMore && (
            <p className="hint activity-limit">
              Latest {Math.min(state.page.events.length, 100)} of {state.page.total} updates
            </p>
          )}
          <ol className="activity-list" aria-label="Reported updates, newest first">
            {state.page.events.slice(0, 100).map((event) => (
              <ActivityEntry key={event.id} event={event} onOpenLink={props.onOpenLink} />
            ))}
          </ol>
        </>
      )}
    </section>
  )
}

function ActivityEntry(props: { event: IssueActivity; onOpenLink?: (url: string) => void }) {
  const kind = ACTIVITY_KINDS[props.event.kind]
  const Icon = kind.icon
  const links = [
    ...(props.event.chat ? [{ ...props.event.chat, chat: true }] : []),
    ...(props.event.artifacts ?? []).map((artifact) => ({ ...artifact, chat: false })),
  ].flatMap((link) => {
    const url = activityLink(link.url)
    return url ? [{ ...link, url }] : []
  })
  return (
    <li className={`activity-entry activity-${props.event.kind}`}>
      <Icon className="activity-icon" aria-hidden="true" />
      <div className="activity-body">
        <div className="activity-meta">
          <strong>{kind.label}</strong>
          <time dateTime={props.event.recordedAt} title={props.event.recordedAt}>
            {formatDate(props.event.recordedAt)}
          </time>
        </div>
        <RichText>{props.event.summary}</RichText>
        {props.onOpenLink && !!links.length && (
          <div className="activity-links" aria-label="Update links">
            {links.map((link, index) => (
              <ActionButton
                key={`${link.url}:${index}`}
                variant="ghost"
                size="lg"
                title={link.url}
                aria-label={`${link.chat ? "Open chat" : "Open artifact"}: ${link.title}`}
                onClick={() => props.onOpenLink?.(link.url)}
              >
                <ExternalLink />
                <span>{link.chat ? "Open chat" : link.title}</span>
              </ActionButton>
            ))}
          </div>
        )}
      </div>
    </li>
  )
}
