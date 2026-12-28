import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

type TabsVariant = "default" | "inline"

const TabsVariantContext = React.createContext<TabsVariant>("default")

interface TabsProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> {
  variant?: TabsVariant
}

const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  TabsProps
>(({ variant = "default", ...props }, ref) => (
  <TabsVariantContext.Provider value={variant}>
    <TabsPrimitive.Root ref={ref} {...props} />
  </TabsVariantContext.Provider>
))
Tabs.displayName = TabsPrimitive.Root.displayName

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => {
  const variant = React.useContext(TabsVariantContext)
  return (
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        variant === "inline"
          ? "inline-flex h-auto items-center w-full justify-start rounded-none border-b border-[var(--line)] bg-transparent p-0 gap-1 text-[var(--ink-3)]"
          : "inline-flex h-8 items-center justify-center rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5 text-[var(--ink-2)]",
        className
      )}
      {...props}
    />
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => {
  const variant = React.useContext(TabsVariantContext)
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        variant === "inline"
          ? "inline-flex items-center justify-center whitespace-nowrap px-3 py-2 -mb-px text-xs font-medium text-[var(--ink-3)] border-b-2 border-transparent transition-colors hover:text-[var(--ink)] data-[state=active]:text-[var(--ink)] data-[state=active]:font-semibold data-[state=active]:border-[var(--wa)] data-[state=active]:shadow-none focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
          : "inline-flex items-center justify-center whitespace-nowrap rounded-[4px] px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 hover:text-[var(--ink)] data-[state=active]:bg-[var(--canvas)] data-[state=active]:text-[var(--ink)] data-[state=active]:font-semibold data-[state=active]:shadow-[0_1px_2px_rgba(24,23,21,0.06)]",
        className
      )}
      {...props}
    />
  )
})
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
      className
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
