import { useEffect, useState } from "react"
import { Popover } from "@base-ui/react/popover"
import { app, hostInsets } from "./bridge"

export function useHostCollisionPadding() {
  const [insets, setInsets] = useState(hostInsets)
  useEffect(() => {
    const update = () => setInsets(hostInsets())
    app.addEventListener("hostcontextchanged", update)
    update()
    return () => app.removeEventListener("hostcontextchanged", update)
  }, [])
  return {
    top: insets.top + 8,
    right: insets.right + 8,
    bottom: Math.max(insets.bottom, app.getHostContext()?.displayMode === "fullscreen" ? 128 : 0) + 8,
    left: insets.left + 8,
  }
}

export function HostPopoverPositioner(props: Popover.Positioner.Props) {
  return <Popover.Positioner collisionPadding={useHostCollisionPadding()} {...props} />
}
