import { folderFromDrop } from "./drop"

export function projectFolderFromDrop(transfer: { files: ArrayLike<File>; getData: (format: string) => string }) {
  const text = transfer.getData("text/uri-list") || transfer.getData("text/plain")
  if (text) return folderFromDrop(text)
  const file = transfer.files[0]
  // Some desktop hosts supply a local path; browser File names alone cannot identify a project.
  if (file && "path" in file && typeof file.path === "string" && file.path) return folderFromDrop(file.path)
  throw new Error("This drop did not include a local folder path. Use Open folder to choose it.")
}
