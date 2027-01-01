import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "@/lib/utils"

const TooltipProvider: React.FC<
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider>
> = ({ delayDuration = 150, skipDelayDuration = 100, ...props }) => (
  <TooltipPrimitive.Provider
    delayDuration={delayDuration}
    skipDelayDuration={skipDelayDuration}
    {...props}
  />
)

const Tooltip = TooltipPrimitive.Root

const TooltipTrigger = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Trigger>
>(({ ...props }, ref) => (
  <TooltipPrimitive.Trigger
    ref={ref}
    data-shadcn-tooltip-trigger=""
    {...props}
  />
))
TooltipTrigger.displayName = TooltipPrimitive.Trigger.displayName

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 5, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        "z-[120] overflow-hidden rounded-[5px] bg-[var(--ink)] px-2.5 py-1 text-[11px] font-medium leading-snug text-[var(--canvas)] shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-[--radix-tooltip-content-transform-origin]",
        className
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

interface SimpleTooltipProps {
  content?: React.ReactNode
  children: React.ReactElement
  side?: "top" | "right" | "bottom" | "left"
  align?: "start" | "center" | "end"
  sideOffset?: number
}

function SimpleTooltip({
  content,
  children,
  side = "top",
  align = "center",
  sideOffset = 5,
}: SimpleTooltipProps) {
  if (!content) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} align={align} sideOffset={sideOffset}>
        {content}
      </TooltipContent>
    </Tooltip>
  )
}

interface ActiveNativeTooltip {
  id: number
  text: string
  rect: { left: number; top: number; width: number; height: number }
}

const SKIP_TITLE_TAGS = new Set(["IFRAME", "HTML", "HEAD", "BODY", "SCRIPT", "STYLE", "LINK", "META"])

const selfStrippedTitle = new WeakSet<HTMLElement>()

function migrateElementTitle(el: HTMLElement): string | null {
  if (SKIP_TITLE_TAGS.has(el.tagName)) return null
  const raw = el.getAttribute("title")
  if (raw !== null) {
    const trimmed = raw.trim()
    selfStrippedTitle.add(el)
    el.removeAttribute("title")
    if (trimmed) {
      el.setAttribute("data-shadcn-tooltip", trimmed)
      return trimmed
    }
    el.removeAttribute("data-shadcn-tooltip")
    return null
  }
  return el.getAttribute("data-shadcn-tooltip")?.trim() || null
}

function migrateSubtreeTitles(root: ParentNode) {
  if (root instanceof HTMLElement && root.hasAttribute("title")) {
    migrateElementTitle(root)
  }
  const nodes = root.querySelectorAll?.("[title]")
  if (!nodes) return
  nodes.forEach((node) => {
    if (node instanceof HTMLElement) {
      migrateElementTitle(node)
    }
  })
}

function findNativeTooltipHost(target: EventTarget | null): { el: HTMLElement; text: string } | null {
  let node: Element | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null

  while (node && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement && !SKIP_TITLE_TAGS.has(node.tagName)) {
      const text = migrateElementTitle(node)
      if (text) {
        // If already wrapped by an explicit shadcn <Tooltip>, we stripped any
        // duplicate native `title` above and let the explicit tooltip handle it.
        if (node.closest("[data-shadcn-tooltip-trigger]")) {
          return null
        }
        return { el: node, text }
      }
    }
    node = node.parentElement
  }

  return null
}

/**
 * Intercepts all remaining native HTML `title` attributes across the app before
 * the browser's OS tooltip can fire, rendering them through the exact same
 * shadcn/ui TooltipContent portal so every tooltip in the app is 100% uniform.
 */
function NativeTitleTooltipBridge() {
  const [active, setActive] = React.useState<ActiveNativeTooltip | null>(null)
  const hostElRef = React.useRef<HTMLElement | null>(null)
  const timerRef = React.useRef<number | null>(null)
  const lastClosedAtRef = React.useRef<number>(0)
  const idCounterRef = React.useRef<number>(0)

  React.useEffect(() => {
    migrateSubtreeTitles(document.body)

    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }

    const hide = () => {
      clearTimer()
      if (hostElRef.current) {
        lastClosedAtRef.current = Date.now()
      }
      hostElRef.current = null
      setActive((prev) => (prev ? null : prev))
    }

    const showForHost = (el: HTMLElement, text: string) => {
      if (!el.isConnected) {
        hide()
        return
      }
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) {
        hide()
        return
      }
      idCounterRef.current += 1
      setActive({
        id: idCounterRef.current,
        text,
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
      })
    }

    const scheduleShow = (el: HTMLElement, text: string) => {
      clearTimer()
      hostElRef.current = el
      const withinSkipWindow = Date.now() - lastClosedAtRef.current < 150
      if (withinSkipWindow) {
        showForHost(el, text)
        return
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (hostElRef.current === el) {
          showForHost(el, text)
        }
      }, 150)
    }

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && mutation.attributeName === "title") {
          const target = mutation.target
          if (!(target instanceof HTMLElement) || SKIP_TITLE_TAGS.has(target.tagName)) continue
          if (target.hasAttribute("title")) {
            selfStrippedTitle.delete(target)
            const nextText = migrateElementTitle(target)
            if (hostElRef.current === target) {
              if (nextText) {
                setActive((prev) => (prev ? { ...prev, text: nextText } : prev))
              } else {
                hide()
              }
            }
          } else if (selfStrippedTitle.has(target)) {
            selfStrippedTitle.delete(target)
          } else {
            target.removeAttribute("data-shadcn-tooltip")
            if (hostElRef.current === target) {
              hide()
            }
          }
        } else if (mutation.type === "childList") {
          mutation.addedNodes.forEach((node) => {
            if (node instanceof HTMLElement) {
              migrateSubtreeTitles(node)
            }
          })
        }
      }
    })

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["title"],
    })

    const handlePointerOver = (e: PointerEvent) => {
      const found = findNativeTooltipHost(e.target)
      if (!found) {
        if (hostElRef.current) hide()
        return
      }
      if (hostElRef.current === found.el) {
        setActive((prev) => (prev && prev.text !== found.text ? { ...prev, text: found.text } : prev))
        return
      }
      scheduleShow(found.el, found.text)
    }

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target
      if (target instanceof HTMLElement && !target.matches(":focus-visible")) {
        return
      }
      const found = findNativeTooltipHost(target)
      if (!found) {
        if (hostElRef.current) hide()
        return
      }
      scheduleShow(found.el, found.text)
    }

    const handleFocusOut = (e: FocusEvent) => {
      if (hostElRef.current && (e.target === hostElRef.current || hostElRef.current.contains(e.target as Node | null))) {
        hide()
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide()
    }

    document.addEventListener("pointerover", handlePointerOver, true)
    document.addEventListener("pointerdown", hide, true)
    document.addEventListener("scroll", hide, true)
    document.addEventListener("wheel", hide, { passive: true, capture: true })
    document.addEventListener("focusin", handleFocusIn, true)
    document.addEventListener("focusout", handleFocusOut, true)
    document.addEventListener("keydown", handleKeyDown, true)
    document.documentElement.addEventListener("pointerleave", hide)
    window.addEventListener("blur", hide)

    return () => {
      clearTimer()
      observer.disconnect()
      document.removeEventListener("pointerover", handlePointerOver, true)
      document.removeEventListener("pointerdown", hide, true)
      document.removeEventListener("scroll", hide, true)
      document.removeEventListener("wheel", hide, true)
      document.removeEventListener("focusin", handleFocusIn, true)
      document.removeEventListener("focusout", handleFocusOut, true)
      document.removeEventListener("keydown", handleKeyDown, true)
      document.documentElement.removeEventListener("pointerleave", hide)
      window.removeEventListener("blur", hide)
    }
  }, [])

  if (!active) return null

  return (
    <Tooltip key={active.id} open>
      <TooltipTrigger asChild>
        <span
          aria-hidden="true"
          style={{
            position: "fixed",
            left: active.rect.left,
            top: active.rect.top,
            width: Math.max(active.rect.width, 1),
            height: Math.max(active.rect.height, 1),
            pointerEvents: "none",
            opacity: 0,
          }}
        />
      </TooltipTrigger>
      <TooltipContent
        side="top"
        align="center"
        sideOffset={6}
        className="max-w-[320px] break-words pointer-events-none"
      >
        {active.text}
      </TooltipContent>
    </Tooltip>
  )
}

export {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  SimpleTooltip,
  NativeTitleTooltipBridge,
}
