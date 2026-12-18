# AgentBoard walkthrough

Run these commands from `packages/agentboard` after installing the package dependencies. The renderer uses Bun, local Google Chrome and FFmpeg with libx264. The reference render uses macOS system fonts.

```sh
bun script/video/render.js --preview
bun script/video/render.js
```

Preview writes 15 selected JPEGs to `build/video/frames`. The full render writes all 810 frames, synthesizes the soundtrack and exports `build/video/AgentBoard.mp4` at 1440 × 1080, 30 fps. Both commands overwrite the frames they render. Generated files stay in the ignored build directory.

## Editing

- `film.js` draws the scene at a given time in seconds. Camera keyframes track zoom and the top-left corner of the viewport. Pointer positions use the same coordinates as the screen captures.
- `screens/` contains light-theme captures of the Trailhead demo project at 1300 × 868 CSS pixels and 2× resolution. Beads status changes and activity reports were staged in a disposable tracker. Chat attachment used the local test host. Rendering reads only these files and never opens a tracker or chat.
- `music.js` synthesizes the score and interaction sounds. Keep click times aligned with the pointer cues in `film.js`.

To inspect a single frame, open `index.html` in Chrome and call `run(6.5)` in the console. When replacing captures, check the graph positions, drawer bounds and menu targets in the preview before rendering the full video.
