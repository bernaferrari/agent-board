import { expect, test } from "bun:test"
import { labelSuggestions, labelToAdd } from "../src/ui/issue-labels"

test("label entry trims and removes hashtag prefixes without losing readable labels", () => {
  expect(labelToAdd("  ## front end  ")).toBe("front end")
  expect(labelToAdd("bug-report")).toBe("bug-report")
  expect(labelToAdd(" ## ")).toBeUndefined()
})

test("label entry rejects reserved review labels and CLI separators", () => {
  for (const input of [
    "agentboard:review",
    "#agentboard:review",
    "one,two",
    "line\nbreak",
    "line\rbreak",
    "null\0byte",
    "x".repeat(101),
  ])
    expect(() => labelToAdd(input)).toThrow()
  expect(labelToAdd("x".repeat(100))).toHaveLength(100)
})

test("project suggestions keep existing spelling and order without duplicate, selected or review entries", () => {
  expect(labelSuggestions(["UI", "api", "UI", "agentboard:review", "front end"], ["api"], "")).toEqual([
    "UI",
    "front end",
  ])
  expect(labelSuggestions(["UI", "api", "front end"], [], " #FRONT ")).toEqual(["front end"])
})

test("suggestions match anywhere, cap the popup at six and allow entirely new labels", () => {
  expect(labelSuggestions(["one", "two", "three", "four", "five", "six", "seven"], [], "")).toEqual([
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
  ])
  expect(labelSuggestions(["front-end", "back-end"], [], "END")).toEqual(["front-end", "back-end"])
  expect(labelSuggestions(["bug"], [], "release")).toEqual([])
  expect(labelToAdd("release")).toBe("release")
})
