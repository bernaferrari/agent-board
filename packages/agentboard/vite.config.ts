import path from "node:path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "base-ui-only",
      generateBundle(_, bundle) {
        if (
          Object.values(bundle).some(
            (chunk) =>
              chunk.type === "chunk" &&
              Object.keys(chunk.modules).some((id) => /\/(?:radix-ui|@radix-ui|@openai\/apps-sdk-ui)\//.test(id)),
          )
        ) {
          throw new Error(
            "UI controls must use local shadcn/Base UI components; a legacy UI dependency entered the bundle.",
          )
        }
      },
    },
  ],
  build: {
    outDir: "build/ui",
    assetsInlineLimit: 1000000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
