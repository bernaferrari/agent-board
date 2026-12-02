import { expect, test } from "bun:test"
import { gunzipSync } from "node:zlib"
import { randomBytes } from "node:crypto"
import { boardTransfers } from "../src/board-transfer"

test("large unicode snapshots round-trip through bounded text-only pages", async () => {
  const transfers = boardTransfers()
  const source = { title: "依存関係", content: randomBytes(32000).toString("hex") }
  const first = await transfers.start(async () => source)
  const id = String(first.transferID)
  const pages = await Promise.all(Array.from({ length: Number(first.pages) }, (_, i) => transfers.page(id, i)))
  expect(pages.length).toBeGreaterThan(1)
  expect(pages.every((page) => JSON.stringify(page).length < 8500)).toBe(true)
  expect(JSON.parse(gunzipSync(Buffer.from(pages.map((page) => page.chunk).join(""), "base64")).toString())).toEqual(
    source,
  )
  transfers.drop(id)
  await expect(transfers.page(id, 0)).rejects.toThrow("expired")
})

test("cancelling a pending read signals the loader and releases the transfer", async () => {
  const transfers = boardTransfers()
  let aborted = false
  const pending = await transfers.start(
    (signal) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => {
          aborted = true
          reject(signal.reason)
        }),
      ),
  )
  expect(pending.waiting).toBe(true)
  transfers.drop(String(pending.transferID))
  expect(aborted).toBe(true)
})
