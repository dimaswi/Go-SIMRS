import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] text-xs font-medium transition-colors outline-none select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--wa)] disabled:pointer-events-none disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:size-3.5 [&_svg]:shrink-0 shadow-none cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--ink)] text-[var(--canvas)] border border-[var(--ink)] hover:opacity-90",
        brand:
          "bg-[var(--wa)] text-white border border-[var(--wa)] hover:bg-[var(--wa-hover)]",
        destructive:
          "bg-[var(--danger)] text-white border border-[var(--danger)] hover:opacity-90",
        outline:
          "border border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--subtle)] hover:border-[var(--ink-3)]",
        secondary:
          "border border-[var(--line)] bg-[var(--rail)] text-[var(--ink)] hover:bg-[var(--hover)]",
        ghost:
          "border border-transparent bg-transparent text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
        link:
          "text-[var(--wa)] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 px-3 py-1.5",
        xs: "h-6 px-2 text-[11px]",
        sm: "h-7 px-2.5 text-xs",
        lg: "h-9 px-4 text-[13px]",
        icon: "size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
