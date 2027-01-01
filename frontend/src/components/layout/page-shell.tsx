import * as React from "react"
import { cn } from "@/lib/utils"
import { type LucideIcon, ArrowLeft, LayoutGrid } from "lucide-react"
import { SimpleTooltip } from "@/components/ui/tooltip"

// ── PageShell ──────────────────────────────────────────────────────────────
// Wrapper utama setiap halaman dengan Unified Single Card Container ala Go-Akuntansi
interface PageShellProps {
  children: React.ReactNode
  className?: string
}

export function PageShell({ children, className }: PageShellProps) {
  return (
    <div className={cn("akuntansi-page-shell flex flex-1 min-w-0 flex-col bg-[var(--subtle)] p-4 md:p-5", className)}>
      <div className="w-full max-w-full min-w-0 border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] shadow-none flex flex-col">
        {children}
      </div>
    </div>
  )
}

// ── PageHeader ─────────────────────────────────────────────────────────────
// Header Bar pada Unified Card Container: Kembali + Icon Kotak Hitam + Judul & Subtitle di Kiri, Aksi di Kanan
interface PageHeaderProps {
  title: string
  description?: React.ReactNode
  count?: number
  icon?: LucideIcon
  actions?: React.ReactNode
  className?: string
  onBack?: () => void | Promise<void>
  children?: React.ReactNode
  badges?: React.ReactNode
}

export function PageHeader({
  title,
  description,
  count,
  icon: Icon,
  actions,
  className,
  onBack,
  children,
  badges,
}: PageHeaderProps) {
  const DisplayIcon = Icon || LayoutGrid

  return (
    <div className={cn("border-b border-[var(--line)] bg-[var(--canvas)]", className)}>
      <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--canvas)]">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {onBack && (
            <SimpleTooltip content="Kembali">
              <button
                type="button"
                onClick={onBack}
                className="size-8 p-0 rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] shadow-none flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ArrowLeft className="size-3.5" />
              </button>
            </SimpleTooltip>
          )}
          <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center font-bold text-sm shrink-0">
            <DisplayIcon className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] break-words">
                {title}
              </h1>
              {badges && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {badges}
                </div>
              )}
            </div>
            {(description || count !== undefined) && (
              <div className="text-[11px] text-[var(--ink-3)] font-mono flex flex-wrap items-center gap-1.5 mt-0.5">
                {count !== undefined && <span>Total: {count.toLocaleString("id-ID")} Data</span>}
                {count !== undefined && description && <span>•</span>}
                {description && <span className="truncate">{description}</span>}
              </div>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>

      {children && (
        <div className="border-t border-[var(--line)] bg-[var(--subtle)] px-4 py-2.5">
          {children}
        </div>
      )}
    </div>
  )
}

// ── PageToolbar ────────────────────────────────────────────────────────────
// Shaded Filter Strip di bawah Header Bar
interface PageToolbarProps {
  children: React.ReactNode
  className?: string
}

export function PageToolbar({ children, className }: PageToolbarProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2.5 border-b border-[var(--line)] bg-[var(--subtle)] px-4 py-2.5",
        className
      )}
    >
      {children}
    </div>
  )
}

// ── FilterBar ──────────────────────────────────────────────────────────────
interface FilterBarProps {
  children: React.ReactNode
  className?: string
}

export function FilterBar({ children, className }: FilterBarProps) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {children}
    </div>
  )
}

// ── FilterPill ─────────────────────────────────────────────────────────────
interface FilterPillProps {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  count?: number
  className?: string
}

export function FilterPill({ active, onClick, children, count, className }: FilterPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors focus-visible:outline-none cursor-pointer",
        active
          ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--canvas)]"
          : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]",
        className
      )}
    >
      {children}
      {count !== undefined && (
        <span
          className={cn(
            "inline-flex h-[18px] min-w-[18px] items-center justify-center px-1 font-mono text-[10px] font-semibold tabular-nums rounded-[4px]",
            active
              ? "bg-[var(--canvas)]/20 text-[var(--canvas)]"
              : "border border-[var(--line)] bg-[var(--rail)] text-[var(--ink-2)]"
          )}
        >
          {count.toLocaleString("id-ID")}
        </span>
      )}
    </button>
  )
}

// ── PageContent ────────────────────────────────────────────────────────────
interface PageContentProps {
  children: React.ReactNode
  className?: string
  noPadding?: boolean
}

export function PageContent({ children, className, noPadding }: PageContentProps) {
  return (
    <div
      className={cn(
        "akuntansi-page-content flex flex-col flex-1 min-h-0",
        !noPadding && "p-3 sm:p-4",
        className
      )}
    >
      {children}
    </div>
  )
}
