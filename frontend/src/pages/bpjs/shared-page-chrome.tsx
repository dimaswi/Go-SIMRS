import { type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { cn } from "@/lib/utils";
import { PageContent, PageHeader, PageShell } from "@/components/layout/page-shell";

interface BPJSPageFrameProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
}

export function BPJSPageFrame({
  title,
  description,
  icon,
  actions,
  children,
  className,
  noPadding,
}: BPJSPageFrameProps) {
  return (
    <PageShell>
      <PageHeader
        icon={icon}
        title={title}
        description={description}
        actions={actions}
      />
      <PageContent noPadding={noPadding} className={cn("min-h-0 space-y-4", className)}>
        {children}
      </PageContent>
    </PageShell>
  );
}

interface BPJSSectionPanelProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function BPJSSectionPanel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: BPJSSectionPanelProps) {
  return (
    <section className={cn("space-y-4", className)}>
      {(title || description || actions) && (
        <div className="border-b border-[var(--line)] pb-2.5">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              {title && (
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-0.5 text-[11px] font-mono text-[var(--ink-3)]">
                  {description}
                </p>
              )}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </div>
      )}
      <div className={cn("space-y-4", bodyClassName)}>{children}</div>
    </section>
  );
}

interface BPJSMetricCueProps {
  label: string;
  value: ReactNode;
  hint?: string;
  className?: string;
}

export function BPJSMetricCue({ label, value, hint, className }: BPJSMetricCueProps) {
  return (
    <div className={cn("bg-[var(--canvas)] p-3.5", className)}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
        {label}
      </p>
      <div className="mt-1 font-mono text-lg font-bold leading-none text-[var(--ink)]">{value}</div>
      {hint && <p className="mt-1 font-mono text-[11px] text-[var(--ink-3)]">{hint}</p>}
    </div>
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toHumanLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function toHumanValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  return String(value);
}

function isMonoKey(key: string): boolean {
  return /(^|\b|_)(no|nomor|nik|kode|kd|tgl|tanggal|sep|kartu|rm|id|jam|waktu|tarif|biaya|jumlah|kuota|hp|telp)/i.test(
    key,
  );
}

function extractPrimitiveEntries(obj: Record<string, unknown>) {
  return Object.entries(obj).filter(([, value]) => {
    const t = typeof value;
    return value == null || t === "string" || t === "number" || t === "boolean";
  });
}

export function EmptyResult({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <div className="w-full py-12 text-center">
      <p className="text-xs font-medium text-[var(--ink-2)]">{title}</p>
      <p className="mt-1 text-[11px] text-[var(--ink-3)]">{message}</p>
    </div>
  );
}

export function ResultCards({ entries }: { entries: Array<[string, unknown]> }) {
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(([key, value]) => {
        const display = toHumanValue(value);
        return (
          <div
            key={key}
            className="border-b border-r border-[var(--line)] px-3.5 py-2.5 -mb-px -mr-px transition-colors hover:bg-[var(--subtle)]/50"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
              {toHumanLabel(key)}
            </p>
            <p
              className={cn(
                "mt-0.5 break-words text-xs font-medium text-[var(--ink)]",
                isMonoKey(key) && "font-mono",
              )}
            >
              {display}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function ResultTable({ rows }: { rows: unknown[] }) {
  if (!rows.length) {
    return <EmptyResult title="Data kosong" message="Tidak ada baris yang dapat ditampilkan." />;
  }

  const normalizedRows = rows.map((row) => {
    if (isPlainObject(row)) {
      return row;
    }
    return { hasil: row };
  });

  const columns = Array.from(
    new Set(
      normalizedRows.flatMap((row) => extractPrimitiveEntries(row).map(([key]) => key)),
    ),
  );

  const visibleColumns = columns.length ? columns : ["hasil"];

  const tableColumns: ColumnDef<Record<string, unknown>>[] = visibleColumns.map((column) => ({
    id: column,
    header: toHumanLabel(column),
    cell: ({ row }) => {
      const val = toHumanValue(row.original[column]);
      return (
        <span
          className={cn(
            "block max-w-[260px] truncate text-xs text-[var(--ink)]",
            isMonoKey(column) && "font-mono",
          )}
          title={val !== "-" ? val : undefined}
        >
          {val}
        </span>
      );
    },
  }));

  return (
    <DataTable
      columns={tableColumns}
      data={normalizedRows}
      showSearch={true}
      showPagination={true}
      pageSize={10}
    />
  );
}

export function FriendlyResult({ data }: { data: unknown }) {
  if (!data) {
    return (
      <EmptyResult
        title="Belum ada hasil"
        message="Isi parameter di atas lalu jalankan pencarian untuk melihat data."
      />
    );
  }

  if (Array.isArray(data)) {
    return <ResultTable rows={data} />;
  }

  if (!isPlainObject(data)) {
    return <ResultCards entries={[["hasil", data]]} />;
  }

  const summaryEntries = extractPrimitiveEntries(data);
  const directArrayEntries = Object.entries(data)
    .filter(([, value]) => Array.isArray(value))
    .map(([key, value]) => ({
      key,
      label: toHumanLabel(key),
      rows: value as unknown[],
    }));
  const nestedArrayEntries = Object.entries(data)
    .filter(([, value]) => isPlainObject(value))
    .flatMap(([parentKey, value]) =>
      Object.entries(value as Record<string, unknown>)
        .filter(([, nestedValue]) => Array.isArray(nestedValue))
        .map(([key, nestedValue]) => ({
          key: `${parentKey}.${key}`,
          label: `${toHumanLabel(parentKey)} — ${toHumanLabel(key)}`,
          rows: nestedValue as unknown[],
        })),
    );
  const arraySections = [...directArrayEntries, ...nestedArrayEntries];

  if (!summaryEntries.length && !arraySections.length) {
    return (
      <EmptyResult
        title="Hasil tidak terbaca"
        message="Data diterima, tetapi tidak ada rincian atau daftar yang dapat ditampilkan."
      />
    );
  }

  return (
    <div className="space-y-4">
      {summaryEntries.length > 0 && <ResultCards entries={summaryEntries} />}
      {arraySections.map((section) => (
        <div key={section.key} className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
            {section.label}
          </p>
          <ResultTable rows={section.rows} />
        </div>
      ))}
    </div>
  );
}

export function ToolWorkspace({
  form,
  result,
  resultMeta,
}: {
  eyebrow?: string;
  title?: string;
  description?: string;
  formTitle?: string;
  formDescription?: string;
  form: ReactNode;
  resultTitle?: string;
  resultDescription?: string;
  result: ReactNode;
  resultMeta?: ReactNode;
}) {
  return (
    <section className="w-full max-w-full min-w-0 flex flex-col">
      {/* Parameter Band */}
      <div className="w-full max-w-full border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
        <div className="flex flex-wrap items-end justify-between gap-3 [&_label]:mb-1 [&_label]:block [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-3)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:bg-[var(--canvas)] [&_input]:text-xs [&_button[role=combobox]]:h-8 [&_button[role=combobox]]:rounded-[5px] [&_button[role=combobox]]:bg-[var(--canvas)] [&_button[role=combobox]]:text-xs">
          <div className="min-w-0 flex-1">{form}</div>
          {resultMeta && <div className="flex shrink-0 items-center gap-2">{resultMeta}</div>}
        </div>
      </div>

      {/* Result Band */}
      <div className="w-full max-w-full min-w-0 bg-[var(--canvas)] px-5 py-5">{result}</div>
    </section>
  );
}
