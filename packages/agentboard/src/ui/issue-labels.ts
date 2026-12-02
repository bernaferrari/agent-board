import { REVIEW_LABEL } from "../types"

export function labelToAdd(input: string) {
  const label = input.trim().replace(/^#+/, "").trim()
  if (!label) return undefined
  if (label.length > 100 || /[\0,\r\n]/.test(label) || label === REVIEW_LABEL)
    throw new Error("Use at most 100 characters without commas or line breaks. In review is managed by Status.")
  return label
}

export function labelSuggestions(known: string[], selected: string[], input: string) {
  const query = input.trim().replace(/^#+/, "").toLowerCase()
  return [...new Set(known)]
    .filter((label) => label !== REVIEW_LABEL && !selected.includes(label))
    .filter((label) => !query || label.toLowerCase().includes(query))
    .slice(0, 6)
}
