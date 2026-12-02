import { gzipSync } from "node:zlib"

// Every page stays below desktop text-result limits, including on text-only hosts.
const pageSize = 8192
export function boardTransfers() {
  const pending = new Map<
    string,
    {
      controller: AbortController
      ready: Promise<{ data: Record<string, unknown>; pages: string[] }>
      expiry: ReturnType<typeof setTimeout>
    }
  >()
  const drop = (id: string) => {
    const item = pending.get(id)
    if (!item) return
    clearTimeout(item.expiry)
    item.controller.abort()
    pending.delete(id)
  }
  return {
    async start(load: (signal: AbortSignal) => Promise<Record<string, unknown>>) {
      const transferID = crypto.randomUUID()
      const controller = new AbortController()
      const ready = load(controller.signal).then((data) => {
        const json = JSON.stringify(data)
        if (Buffer.byteLength(json) < pageSize) return { data, pages: [] }
        const encoded = gzipSync(json, { level: 1 }).toString("base64")
        const pages = Array.from({ length: Math.ceil(encoded.length / pageSize) }, (_, page) =>
          encoded.slice(page * pageSize, (page + 1) * pageSize),
        )
        return { data: {}, pages }
      })
      // A reader may return for the first page after the query has already failed.
      void ready.catch(() => {})
      const expiry = setTimeout(() => drop(transferID), 300000)
      expiry.unref()
      pending.set(transferID, { controller, ready, expiry })
      return this.page(transferID, 0)
    },
    async page(transferID: string, page: number): Promise<Record<string, unknown>> {
      const item = pending.get(transferID)
      if (!item) throw new Error("This board load expired. Open the project again.")
      item.expiry.refresh()
      const result = await Promise.race([item.ready, Bun.sleep(1000).then(() => undefined)]).catch((cause) => {
        drop(transferID)
        throw cause
      })
      if (!result) return { transferID, waiting: true }
      if (!result.pages.length) {
        drop(transferID)
        return result.data
      }
      if (page >= result.pages.length) throw new Error("Invalid board page.")
      return { transferID, page, pages: result.pages.length, chunk: result.pages[page] }
    },
    drop,
  }
}
