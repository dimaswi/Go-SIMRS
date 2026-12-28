import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export const BPJS_SHEET_FONT_FAMILY = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const BPJS_SHEET_MONO_FAMILY = '"JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace';

export const BPJS_PANEL_CLASS = "rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]";
export const BPJS_MUTED_PANEL_CLASS = "rounded-[6px] border border-[var(--line)] bg-[var(--subtle)]";
export const BPJS_SECTION_CLASS = "last:pb-0";
export const BPJS_FIELD_CLASS = "h-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] shadow-none text-xs";
export const BPJS_COMPACT_FIELD_CLASS = "h-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] shadow-none text-xs";
export const BPJS_ICON_BUTTON_CLASS = "h-8 w-8 rounded-[5px] border-[var(--line-strong)] px-0";
export const BPJS_FOOTER_CLASS = "border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3";

interface BPJSSheetHeroProps {
  eyebrow: string;
  title: string;
  description: ReactNode;
  icon: LucideIcon;
  meta?: ReactNode;
}

export function BPJSSheetHero({ title, description, icon: Icon, meta }: BPJSSheetHeroProps) {
  return (
    <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 shrink-0" style={{ fontFamily: BPJS_SHEET_FONT_FAMILY }}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0 space-y-0.5 text-left">
            <h2 className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight truncate">{title}</h2>
            <div className="text-[11px] font-mono text-[var(--ink-3)] leading-tight truncate">{description}</div>
          </div>
        </div>
        {meta ? <div className="shrink-0">{meta}</div> : null}
      </div>
    </div>
  );
}

interface BPJSSectionHeaderProps {
  eyebrow: string;
  title: string;
  action?: ReactNode;
}

export function BPJSSectionHeader({ title, action }: BPJSSectionHeaderProps) {
  return (
    <div className="flex flex-col gap-1.5 pb-1 sm:flex-row sm:items-center sm:justify-between">
      <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
        {title}
      </div>
      {action}
    </div>
  );
}

interface BPJSInfoItem {
  label: string;
  value: ReactNode;
  span?: number;
  mono?: boolean;
}

interface BPJSInfoGridProps {
  items: BPJSInfoItem[];
  columns?: number;
  className?: string;
}

export function BPJSInfoGrid({ items, columns = 2, className }: BPJSInfoGridProps) {
  return (
    <div className={cn(BPJS_PANEL_CLASS, "overflow-hidden", className)}>
      <div className="grid gap-px bg-border/70" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <div
            key={`${item.label}-${typeof item.value === "string" ? item.value : "content"}`}
            className="space-y-0.5 bg-background px-3 py-2"
            style={item.span ? { gridColumn: `span ${item.span} / span ${item.span}` } : undefined}
          >
            <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground" style={{ fontFamily: BPJS_SHEET_MONO_FAMILY }}>
              {item.label}
            </div>
            <div className={cn("text-xs font-medium leading-snug text-foreground", item.mono && "font-mono")}>{item.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface BPJSStatePanelProps {
  tone?: "neutral" | "success" | "danger";
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  extra?: ReactNode;
  className?: string;
}

export function BPJSStatePanel({
  tone = "neutral",
  icon,
  title,
  description,
  extra,
  className,
}: BPJSStatePanelProps) {
  const toneClass = {
    neutral: "border-[var(--line)] bg-[var(--canvas)]",
    success: "border-[var(--wa)]/25 bg-[var(--wa-tint)]",
    danger: "border-rose-200/80 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/30",
  }[tone];

  return (
    <div className={cn("rounded-[6px] border px-3.5 py-2.5", toneClass, className)}>
      <div className="flex items-start gap-2.5">
        {icon ? <div className="mt-0.5 text-[var(--ink-2)]">{icon}</div> : null}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="text-xs font-semibold text-[var(--ink)]">{title}</div>
          {description ? <div className="text-[11px] leading-relaxed text-[var(--ink-2)]">{description}</div> : null}
          {extra}
        </div>
      </div>
    </div>
  );
}
