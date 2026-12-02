import { expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { RichText } from "../src/ui/rich-text"

test("issue Markdown only gives valid external links a clickable affordance", () => {
  const html = renderToStaticMarkup(
    <RichText>
      {
        "[Docs](https://example.com/docs?q=board) [Mail](mailto:hello@example.com) [Script](javascript:alert%281%29) [Relative](./notes) [Broken](https://)"
      }
    </RichText>,
  )
  expect(html.match(/<a /g)).toHaveLength(2)
  expect(html).toContain('href="https://example.com/docs?q=board"')
  expect(html).toContain('href="mailto:hello@example.com"')
  expect(html).not.toContain('href=""')
  expect(html).not.toContain("javascript:")
  expect(html).toContain("Script Relative Broken")
})

test("issue Markdown keeps useful formatting without admitting embedded UI or image requests", () => {
  const html = renderToStaticMarkup(
    <RichText>
      {
        "## Brief\n\n**Readable** and `code`.\n\n![External image](https://example.com/image.png)\n\n<form><input /></form>"
      }
    </RichText>,
  )
  expect(html).toContain("<h2>Brief</h2>")
  expect(html).toContain("<strong>Readable</strong>")
  expect(html).toContain("<code>code</code>")
  expect(html).not.toContain("<img")
  expect(html).not.toContain("<form")
  expect(html).not.toContain("<input")
})
