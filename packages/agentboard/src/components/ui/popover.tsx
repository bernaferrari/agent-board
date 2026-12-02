import { Popover } from "@base-ui/react/popover"
import { cn } from "cn"
import { HostPopoverPositioner } from "../../ui/host-layout"

const PopoverRoot = Popover.Root
const PopoverTrigger = Popover.Trigger

function PopoverContent({
  className,
  children,
  side = "bottom",
  sideOffset = 8,
  align = "start",
  alignOffset = 0,
  ...props
}: Popover.Popup.Props & Pick<Popover.Positioner.Props, "side" | "sideOffset" | "align" | "alignOffset">) {
  return (
    <Popover.Portal>
      <HostPopoverPositioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        className="isolate z-50"
      >
        <Popover.Popup
          data-slot="popover-content"
          className={cn(
            "relative z-50 max-h-(--available-height) w-80 max-w-[min(calc(100vw_-_24px),var(--available-width))] overflow-y-auto rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-md outline-none",
            className,
          )}
          {...props}
        >
          {children}
        </Popover.Popup>
      </HostPopoverPositioner>
    </Popover.Portal>
  )
}

export { PopoverRoot, PopoverTrigger, PopoverContent }
