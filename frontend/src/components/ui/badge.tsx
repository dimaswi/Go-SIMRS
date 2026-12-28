import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 rounded-[4px] border px-1.5 py-0.5 font-mono text-[10.5px] font-medium uppercase tracking-tight whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--wa-tint)] text-[var(--wa)] border-[var(--wa)]/20",
        secondary:
          "bg-[var(--rail)] text-[var(--ink-2)] border-[var(--line)]",
        destructive:
          "bg-[var(--danger-tint)] text-[var(--danger)] border-[var(--danger)]/20",
        outline:
          "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)]",
        success:
          "bg-[var(--wa-tint)] text-[var(--wa)] border-[var(--wa)]/20",
        info:
          "bg-[var(--staff-tint)] text-[var(--staff-ink)] border-[var(--staff-ink)]/20",
        warning:
          "bg-[var(--warn-tint)] text-[var(--warn-ink)] border-[var(--warn-ink)]/20",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
