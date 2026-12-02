import { expect, test } from "bun:test"
import { issueResourceURI, readIssueLink, readIssueSelection } from "../src/issue-selection"

const projectID = "e0c3e51b-0f51-4f48-8b89-4e61d72a72a8"

test("host selections and issue resources preserve explicit project and issue identity", () => {
  const selection = { projectID, issueID: "board-abc.2" }
  expect(readIssueLink(issueResourceURI(selection))).toEqual(selection)
  expect(readIssueSelection({ agentboard: selection, unrelated: "retained by host" })).toEqual(selection)
  expect(readIssueSelection({ agentboard: { projectID } })).toEqual({ projectID })
})

test("foreign context and malformed deep links never navigate the board", () => {
  ;[
    null,
    { projectID },
    { agentboard: { projectID: "../private", issueID: "-x" } },
    { agentboard: { projectID, issueID: "../../other" } },
  ].forEach((value) => expect(readIssueSelection(value)).toBeUndefined())
  const links = [
    "https://example.com/projects/x",
    `agentboard://projects/${projectID}/issues/../secret`,
    `agentboard://projects/${projectID}/issues/abc?execute=true`,
    `agentboard://projects/${projectID}/issues/abc#fragment`,
    `agentboard://other/${projectID}/issues/abc`,
  ]
  links.forEach((value) => expect(readIssueLink(value)).toBeUndefined())
})
