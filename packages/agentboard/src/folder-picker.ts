import path from "node:path"

// No project text enters this script. Standard Additions presents the native macOS chooser.
export const FOLDER_PICKER_COMMAND = [
  "/usr/bin/osascript",
  "-e",
  'try\nreturn POSIX path of (choose folder with prompt "Choose a project folder for AgentBoard")\non error number -128\nreturn ""\nend try',
]

export async function chooseProjectFolder(run = runFolderPicker, platform: NodeJS.Platform = process.platform) {
  if (platform !== "darwin")
    throw new Error("Folder browsing is unavailable on this computer. Enter a folder path instead.")
  const result = await run()
  if (result.exitCode !== 0) throw new Error("The folder chooser did not complete. Try again, or enter a folder path.")
  const directory = result.stdout.trim()
  if (!directory) return null
  if (!path.isAbsolute(directory) || directory.includes("\0"))
    throw new Error("The folder chooser returned an invalid path. Choose the folder again.")
  return directory
}

async function runFolderPicker() {
  const process = Bun.spawn(FOLDER_PICKER_COMMAND, { stdout: "pipe", stderr: "pipe", timeout: 60000 })
  const [exitCode, stdout] = await Promise.all([
    process.exited,
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
  ])
  return { exitCode, stdout }
}
