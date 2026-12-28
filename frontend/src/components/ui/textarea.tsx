import * as React from "react"

import { cn } from "@/lib/utils"

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-[60px] w-full rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 py-2 text-[12.5px] text-[var(--ink)] placeholder:text-[var(--ink-3)] shadow-none outline-none transition-colors focus-visible:border-[var(--ink)] focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-55",
        className
      )}
      ref={ref}
      {...props}
    />
  )
})
Textarea.displayName = "Textarea"

export { Textarea }
