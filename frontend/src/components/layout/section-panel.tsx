import type { ComponentType, ReactNode } from "react";

import { cn } from "@/lib/utils";

interface SectionPanelProps {
  icon?: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
}

export function SectionPanel({
  icon: Icon,
  title,
  description,
  actions,
  children,
  className,
  headerClassName,
  contentClassName,
}: SectionPanelProps) {
  return (
    <section className={cn("space-y-4", className)}>
      <div className={cn("border-b border-[var(--line)] pb-2.5", headerClassName)}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            {Icon ? (
              <Icon className="mt-0.5 size-3.5 shrink-0 text-[var(--wa)]" />
            ) : null}
            <div className="min-w-0">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                {title}
              </h2>
              {description ? (
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">{description}</p>
              ) : null}
            </div>
          </div>

          {actions ? (
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
          ) : null}
        </div>
      </div>

      <div className={cn("space-y-4", contentClassName)}>{children}</div>
    </section>
  );
}
