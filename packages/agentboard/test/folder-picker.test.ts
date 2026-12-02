import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { chooseProjectFolder, FOLDER_PICKER_COMMAND } from "../src/folder-picker"
import { createServer } from "../src/server"
import { createStore } from "../src/store"
import { projectFolderFromDrop } from "../src/ui/folder-drop"

test("native folder result distinguishes cancellation, failure and invalid paths", async () => {
  expect(
    await chooseProjectFolder(async () => ({ exitCode: 0, stdout: "/Users/person/Project Name/\n" }), "darwin"),
  ).toBe("/Users/person/Project Name/")
  expect(await chooseProjectFolder(async () => ({ exitCode: 0, stdout: "\n" }), "darwin")).toBeNull()
  await expect(chooseProjectFolder(async () => ({ exitCode: 143, stdout: "" }), "darwin")).rejects.toThrow(
    "did not complete",
  )
  await expect(chooseProjectFolder(async () => ({ exitCode: 0, stdout: "relative" }), "darwin")).rejects.toThrow(
    "invalid path",
  )
  await expect(chooseProjectFolder(async () => ({ exitCode: 0, stdout: "/folder" }), "win32")).rejects.toThrow(
    "unavailable",
  )
  expect(FOLDER_PICKER_COMMAND.slice(0, 2)).toEqual(["/usr/bin/osascript", "-e"])
  expect(FOLDER_PICKER_COMMAND[2]).toContain("on error number -128")
})

test("folder chooser is app-only and cancellation does not save or connect any folder", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agentboard-folder-choice-"))
  const store = await createStore(path.join(directory, "data"))
  const server = createServer(store, "<!doctype html>", {
    desktopState: path.join(directory, "missing.json"),
    chooseFolder: async () => null,
  })
  const client = new Client({ name: "folder-choice-test", version: "1.0.0" })
  const transport = InMemoryTransport.createLinkedPair()
  await server.connect(transport[0])
  await client.connect(transport[1])
  const tools = await client.listTools()
  const result = await client.callTool({ name: "project_choose_folder", arguments: {} })
  const workspace = await client.callTool({ name: "board_open", arguments: {} })
  expect(tools.tools.find((tool) => tool.name === "project_choose_folder")?._meta).toMatchObject({
    ui: { visibility: ["app"] },
  })
  expect(result.structuredContent).toEqual({ directory: null })
  expect(workspace.structuredContent).toMatchObject({ folderPickerAvailable: true, board: null })
  expect(store.list()).toEqual([])
  expect(store.suggestions()).toEqual([])
  await client.close()
  await server.close()
  store.close()
  await rm(directory, { recursive: true, force: true })
})

test("folder drops accept local links and desktop paths without guessing from file names", () => {
  expect(projectFolderFromDrop({ files: [], getData: () => "file:///Users/person/My%20Project" })).toBe(
    "/Users/person/My Project",
  )
  expect(projectFolderFromDrop({ files: [], getData: () => "/Users/person/Project" })).toBe("/Users/person/Project")
  const file = Object.assign(new File([], "Project"), { path: "/Users/person/Project" })
  expect(projectFolderFromDrop({ files: [file], getData: () => "" })).toBe("/Users/person/Project")
  expect(() => projectFolderFromDrop({ files: [new File([], "Project")], getData: () => "" })).toThrow(
    "Use Open folder",
  )
  expect(() => projectFolderFromDrop({ files: [], getData: () => "file://other-computer/Project" })).toThrow(
    "this computer",
  )
})
