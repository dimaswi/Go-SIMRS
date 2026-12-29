import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { UtensilsCrossed } from "lucide-react";

export function NutritionSummaryCue({
  label,
  description,
}: {
  label: string;
  description: string;
  tone?: string;
}) {
  return (
    <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">{label}</div>
      <div className="mt-0.5 text-xs font-medium text-[var(--ink)]">{description}</div>
    </div>
  );
}

export function NutritionSectionPanel({
  icon: Icon = UtensilsCrossed,
  title,
  description,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="border-b border-[var(--line)] pb-2.5">
        <div className="flex items-center gap-2">
          <Icon className="size-4 text-[var(--wa)] shrink-0" />
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">{title}</h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">{description}</p>
          </div>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
