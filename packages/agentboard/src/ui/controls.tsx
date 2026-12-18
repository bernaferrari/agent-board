import { Checkbox } from "@base-ui/react/checkbox"
import { SelectRoot, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select"
import { Toggle } from "@base-ui/react/toggle"
import { ToggleGroup } from "@base-ui/react/toggle-group"
import { Check, Columns3, List, Network } from "lucide-react"
import type { ReactNode } from "react"

export function Picker<Value extends string>(props: {
  compact?: boolean
  id?: string
  value: Value
  options: { value: Value; label: string; disabled?: boolean; icon?: ReactNode }[]
  onChange: (option: { value: Value; label: string }) => void
  disabled?: boolean
  size?: string
  "aria-label"?: string
}) {
  return (
    <SelectRoot
      value={props.value}
      items={props.options}
      disabled={props.disabled}
      onValueChange={(value) => {
        const option = props.options.find((option) => option.value === value)
        if (option) props.onChange(option)
      }}
    >
      <SelectTrigger
        id={props.id}
        aria-label={props["aria-label"]}
        className={`w-full min-h-9 ${props.compact ? "compact-status" : ""}`}
      >
        {props.options.find((option) => option.value === props.value)?.icon}
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {props.options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.icon}
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  )
}

export function CheckField(props: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
  className?: string
}) {
  return (
    <label className={`check-field ${props.className ?? ""}`}>
      <Checkbox.Root checked={props.checked} onCheckedChange={props.onCheckedChange} className="check-box">
        <Checkbox.Indicator>
          <Check />
        </Checkbox.Indicator>
      </Checkbox.Root>
      <span>{props.label}</span>
    </label>
  )
}

export function ViewSwitch(props: {
  value: "board" | "list" | "graph"
  onChange: (value: "board" | "list" | "graph") => void
}) {
  return (
    <ToggleGroup
      className="view-switch"
      value={[props.value]}
      aria-label="Issue view"
      onValueChange={(values) => {
        if (values[0]) props.onChange(values[0])
      }}
    >
      <Toggle value="board">
        <Columns3 aria-hidden="true" />
        Board
      </Toggle>
      <Toggle value="list">
        <List aria-hidden="true" />
        List
      </Toggle>
      <Toggle value="graph">
        <Network aria-hidden="true" />
        Graph
      </Toggle>
    </ToggleGroup>
  )
}
