import { BugIcon, CheckSquareIcon, LayersIcon, SparklesIcon, WrenchIcon, CircleHelpIcon } from "lucide-react"
import type { BeadsIssue } from "../types"
import { priorityLabel, typeLabel } from "./presentation"
import "./issue-badges.css"

const typeIcons = {
  bug: BugIcon,
  task: CheckSquareIcon,
  epic: LayersIcon,
  feature: SparklesIcon,
  chore: WrenchIcon,
  decision: CircleHelpIcon,
}

export function IssueTypeMarker(props: { type: string }) {
  const Icon = typeIcons[props.type as keyof typeof typeIcons] ?? CircleHelpIcon
  return (
    <span className="issue-badges issue-marker" aria-hidden="true">
      <span className={`type-badge type-${props.type}`}>
        <Icon />
      </span>
    </span>
  )
}

export function PriorityMarker(props: { priority: number }) {
  return (
    <span className="issue-badges issue-marker">
      <span className={`priority-badge priority-${props.priority}`}>P{props.priority}</span>
    </span>
  )
}

export function IssueBadges(props: { issue: BeadsIssue; density?: "compact" | "full" }) {
  const type = String(props.issue.raw.issue_type ?? "")
  const TypeIcon = typeIcons[type as keyof typeof typeIcons] ?? CircleHelpIcon
  return (
    <div className="issue-badges">
      {!!type && (
        <span className={`type-badge type-${type}`} title={`Type: ${typeLabel(type)}`}>
          <TypeIcon aria-hidden="true" />
          {typeLabel(type)}
        </span>
      )}
      {props.issue.priority !== undefined && priorityLabel(props.issue.priority) !== "Unspecified" && (
        <span
          className={`priority-badge priority-${props.issue.priority}`}
          title={`Priority: ${priorityLabel(props.issue.priority)}`}
        >
          P{props.issue.priority}
        </span>
      )}
    </div>
  )
}
