import { useId, useMemo, useState } from "react"
import type { ReactNode } from "react"
import { PopoverRoot, PopoverTrigger, PopoverContent } from "../components/ui/popover"
import { ActionButton } from "../components/ui/button"
import { X, SlidersHorizontal, ListFilter } from "lucide-react"
import { SelectRoot, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../components/ui/select"
import { IssueTypeMarker } from "./issue-badges"
import type { AgentBoardBoard, AgentBoardCard } from "../types"
import "./issue-filters.css"
import { epicMembers, matchesWorkflow, typeLabel, WORKFLOWS } from "./presentation"

export type IssueFilterValues = { type: string; epic: string; workflow: string }
type FilterProps = {
  board: AgentBoardBoard
  cards: AgentBoardCard[]
  value: IssueFilterValues
  onChange: (field: keyof IssueFilterValues, value: string) => void
}

export function IssueFilters(props: FilterProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const workflows = useMemo(
    () =>
      WORKFLOWS.map((item) => ({
        ...item,
        count: props.cards.filter((card) => matchesWorkflow(card, item.value)).length,
      })),
    [props.cards],
  )
  const epics = useMemo(
    () =>
      (open ? props.cards : [])
        .filter((card) => card.issue.raw.issue_type === "epic")
        .map((card) => {
          const members = epicMembers(props.board, card.issue.id)
          const work = props.cards.filter((item) => item.issue.id !== card.issue.id && members.has(item.issue.id))
          return {
            id: card.issue.id,
            title: card.issue.title,
            done: work.filter((item) => item.column === "closed").length,
            total: work.length,
          }
        }),
    [props.cards, props.board, open],
  )
  const labels = activeLabels(props)
  const types = [
    ...new Set([
      ...props.cards.map((card) => String(card.issue.raw.issue_type ?? "") || "unspecified"),
      ...(props.value.type === "all" ? [] : [props.value.type]),
    ]),
  ]
  const selectedEpic = epics.find((epic) => epic.id === props.value.epic)
  const epicOptions = [
    { value: "all", label: "All epics", icon: <IssueTypeMarker type="epic" /> },
    ...epics.map((epic) => ({
      value: epic.id,
      label: epic.title,
      icon: <IssueTypeMarker type="epic" />,
      count: `${epic.done}/${epic.total}`,
      countLabel: `${epic.done} of ${epic.total} child issues done`,
      title: `${epic.id} · ${epic.title}`,
    })),
    ...(!selectedEpic && props.value.epic !== "all"
      ? [{ value: props.value.epic, label: props.value.epic, icon: <IssueTypeMarker type="epic" /> }]
      : []),
  ]
  return (
    <PopoverRoot open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <ActionButton
            variant="ghost"
            size="lg"
            className="filter-trigger"
            aria-label="Filter issues"
            title={labels.length ? `Active filters: ${labels.map((item) => item.label).join(" · ")}` : "Filter issues"}
            data-active={labels.length > 0 || undefined}
          >
            <SlidersHorizontal />
            <span className="toolbar-label">Filters</span>
            {labels.length > 0 && <span className="filter-number">{labels.length}</span>}
          </ActionButton>
        }
      />
      <PopoverContent align="end" className="issue-filter-content" id="issue-filters" aria-label="Filter issues">
        <header className="issue-filter-heading">
          <h2>Filters</h2>
          <ActionButton
            variant="ghost"
            size="sm"
            disabled={!labels.length}
            onClick={() => (["workflow", "type", "epic"] as const).forEach((field) => props.onChange(field, "all"))}
          >
            Clear
          </ActionButton>
        </header>
        <div className="issue-filter-fields">
          <FilterSelect
            id={`${id}-workflow`}
            label="Show"
            value={props.value.workflow}
            options={workflows
              .filter(
                (item) =>
                  !["deferred", "other"].includes(item.value) || item.count || props.value.workflow === item.value,
              )
              .map((item) => ({
                value: item.value,
                label: item.label,
                count: String(item.count),
                countLabel: `${item.count} ${item.count === 1 ? "issue" : "issues"}`,
              }))}
            onChange={(value) => props.onChange("workflow", value)}
          />
          <FilterSelect
            id={`${id}-type`}
            label="Type"
            value={props.value.type}
            options={[
              {
                value: "all",
                label: "All types",
                icon: <ListFilter />,
                count: String(props.cards.length),
                countLabel: `${props.cards.length} issues`,
              },
              ...types.map((value) => {
                const count = props.cards.filter(
                  (card) => (String(card.issue.raw.issue_type ?? "") || "unspecified") === value,
                ).length
                return {
                  value,
                  label: typeLabel(value),
                  icon: <IssueTypeMarker type={value} />,
                  count: String(count),
                  countLabel: `${count} ${count === 1 ? "issue" : "issues"}`,
                }
              }),
            ]}
            onChange={(value) => props.onChange("type", value)}
          />
          {(epics.length > 0 || props.value.epic !== "all") && (
            <FilterSelect
              id={`${id}-epic`}
              label="Epic"
              value={props.value.epic}
              options={epicOptions}
              onChange={(value) => props.onChange("epic", value)}
            />
          )}
        </div>
      </PopoverContent>
    </PopoverRoot>
  )
}

export function IssueFilterChips(props: FilterProps) {
  const labels = activeLabels(props)
  if (!labels.length) return null
  return (
    <div className="active-filters" aria-label="Active filters">
      {labels.map((item) => (
        <button
          key={item.field}
          aria-label={`Remove ${item.label} filter`}
          title={item.label}
          onClick={() => props.onChange(item.field, "all")}
        >
          <span className="filter-chip-label">{item.label}</span>
          <X aria-hidden="true" />
        </button>
      ))}
    </div>
  )
}

type FilterOption = {
  value: string
  label: string
  icon?: ReactNode
  count?: string
  countLabel?: string
  title?: string
}

function FilterSelect(props: {
  id: string
  label: string
  value: string
  options: FilterOption[]
  onChange: (value: string) => void
}) {
  const selected = props.options.find((option) => option.value === props.value)
  return (
    <div className="issue-filter-field">
      <label htmlFor={props.id}>{props.label}</label>
      <SelectRoot
        value={props.value}
        items={props.options}
        onValueChange={(value) => value !== null && props.onChange(value)}
      >
        <SelectTrigger id={props.id} className="issue-filter-select" title={selected?.title}>
          {selected?.icon && <span className="issue-filter-icon">{selected.icon}</span>}
          <SelectValue />
          {selected?.count !== undefined && (
            <span className="issue-filter-count" aria-label={selected.countLabel}>
              {selected.count}
            </span>
          )}
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false} className="issue-filter-select-options">
          {props.options.map((option) => (
            <SelectItem key={option.value} value={option.value} title={option.title}>
              {option.icon && <span className="issue-filter-icon">{option.icon}</span>}
              <span className="issue-filter-option-label">{option.label}</span>
              {option.count !== undefined && (
                <span className="issue-filter-count" aria-label={option.countLabel}>
                  {option.count}
                </span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </SelectRoot>
    </div>
  )
}

function activeLabels(props: FilterProps) {
  return (["workflow", "type", "epic"] as const)
    .filter((field) => props.value[field] !== "all")
    .map((field) => ({
      field,
      label:
        field === "workflow"
          ? (WORKFLOWS.find((item) => item.value === props.value.workflow)?.label ?? props.value.workflow)
          : field === "type"
            ? typeLabel(props.value.type)
            : (props.cards.find((card) => card.issue.id === props.value.epic)?.issue.title ?? props.value.epic),
    }))
}
