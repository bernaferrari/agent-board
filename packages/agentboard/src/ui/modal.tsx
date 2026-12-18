import "./sheet-layout.css"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { ReactNode, RefObject } from "react"
import { Dialog } from "@base-ui/react/dialog"
import { ActionButton } from "../components/ui/button"
import { X, TriangleAlert } from "lucide-react"

export function Feedback(props: { error?: string; notice?: string; onDismiss?: () => void }) {
  if (!props.error && !props.notice) return null
  return (
    <div className={`feedback ${props.error ? "feedback-error" : ""}`} role={props.error ? "alert" : "status"}>
      {props.error && <TriangleAlert className="feedback-icon" aria-hidden="true" />}
      <span>{props.error || props.notice}</span>
      {props.onDismiss && (
        <ActionButton variant="ghost" size="icon-lg" aria-label="Dismiss message" onClick={props.onDismiss}>
          <X />
        </ActionButton>
      )}
    </div>
  )
}

function SheetTitle(props: { title: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflow, setOverflow] = useState(false)
  useLayoutEffect(() => {
    const element = heading.current
    if (!element || expanded) return
    const measure = () => setOverflow(element.scrollHeight > element.clientHeight + 1)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    return () => observer.disconnect()
  }, [expanded, props.title])
  return (
    <>
      <Dialog.Title ref={heading} className={expanded ? "expanded" : undefined}>
        {props.title}
      </Dialog.Title>
      {overflow && (
        <button className="title-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "Show full title"}
        </button>
      )}
    </>
  )
}

export function Modal(props: {
  sheet?: { section: string; open: boolean; onClosed: () => void }
  title: string
  subtitle?: string
  subtitleIcon?: ReactNode
  busy: boolean
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  error?: string
  notice?: string
  className?: string
  headerActions?: ReactNode
  bodyHeader?: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  restoreFocus?: () => boolean
}) {
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 659px)").matches)
  const sheet = !!props.sheet
  const [entered, setEntered] = useState(!sheet)
  useEffect(() => {
    if (!sheet) return
    // Base UI skips entrance transitions when Root mounts already open.
    // Open on the next frame, as the original drawer did, without replaying on issue changes.
    const frame = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(frame)
  }, [sheet])
  useEffect(() => {
    const media = window.matchMedia("(max-width: 659px)")
    const change = () => setNarrow(media.matches)
    media.addEventListener("change", change)
    return () => media.removeEventListener("change", change)
  }, [])
  const popup = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!sheet || !popup.current) return
    popup.current.scrollTop = 0
    popup.current.querySelector(".modal-body")?.scrollTo(0, 0)
  }, [sheet, props.subtitle, props.sheet?.section])
  const returnFocus = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null)
  useEffect(() => {
    if (!sheet || narrow) return
    const active = document.activeElement
    if (active instanceof HTMLElement && active !== document.body && !active.closest(".details-modal"))
      returnFocus.current = active
  }, [sheet, narrow, props.subtitle])
  return (
    <Dialog.Root
      open={(props.sheet?.open ?? true) && entered}
      modal={!sheet || narrow}
      disablePointerDismissal={props.busy || (sheet && !narrow)}
      onOpenChange={(open, details) => {
        if (props.busy) return details.cancel()
        if (open) return
        props.onClose()
      }}
      onOpenChangeComplete={(open) => {
        if (!open) props.sheet?.onClosed()
      }}
    >
      <Dialog.Portal>
        {(!sheet || narrow) && <Dialog.Backdrop className={`modal-overlay ${sheet ? "sheet-overlay" : ""}`} />}
        <Dialog.Popup
          ref={popup}
          className={`modal ${props.className ?? ""}`}
          inert={sheet && !props.sheet?.open}
          initialFocus={sheet && !narrow ? false : props.initialFocus}
          finalFocus={() => {
            if (props.restoreFocus?.() === false) return false
            // Closing a nonmodal sheet must not pull focus out of search or the board.
            const active = document.activeElement
            if (sheet && !narrow && active && active !== document.body && !active.closest(".details-modal"))
              return false
            return returnFocus.current?.isConnected ? returnFocus.current : false
          }}
        >
          {sheet ? (
            <header className="modal-header sheet-header">
              <div className="sheet-heading-row">
                <Dialog.Description title={props.subtitle}>
                  {props.subtitleIcon}
                  <span>{props.subtitle ?? "Issue details"}</span>
                </Dialog.Description>
                <div className="sheet-heading-actions">
                  {props.headerActions}
                  <Dialog.Close
                    disabled={props.busy}
                    render={
                      <ActionButton variant="ghost" size="icon-lg" aria-label="Close issue">
                        <X />
                      </ActionButton>
                    }
                  />
                </div>
              </div>
              <SheetTitle key={props.subtitle} title={props.title} />
            </header>
          ) : (
            <header className="modal-header">
              <div className="modal-title-row">
                <Dialog.Title>{props.title}</Dialog.Title>
                <Dialog.Close
                  disabled={props.busy}
                  render={
                    <ActionButton variant="ghost" size="icon-lg" aria-label="Close dialog">
                      <X />
                    </ActionButton>
                  }
                />
              </div>
              <div className="modal-subtitle-row">
                <Dialog.Description>{props.subtitle ?? "Issue details and actions"}</Dialog.Description>
                {props.headerActions}
              </div>
            </header>
          )}
          {props.bodyHeader}
          <Feedback error={props.error} notice={props.notice} />
          <div className={`modal-body ${sheet ? "sheet-content" : ""}`}>{props.children}</div>
          {props.footer && <footer className="modal-footer">{props.footer}</footer>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
