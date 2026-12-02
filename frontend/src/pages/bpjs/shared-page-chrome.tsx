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
      <PageContent noPadding={noPadding} className={cn("min-h-0 space-y-4", className)}>{children}</PageContent>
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
        <div className="border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              {title && (
                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-0.5 text-[11px] font-mono text-neutral-500">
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
    <div className={cn("bg-white dark:bg-neutral-950 p-3.5", className)}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        {label}
      </p>
      <div className="mt-1 font-mono text-lg font-bold leading-none text-neutral-900 dark:text-white">{value}</div>
      {hint && <p className="mt-1 font-mono text-[11px] text-neutral-500">{hint}</p>}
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
    <div className="rounded-2xl border border-dashed bg-muted/10 px-5 py-10 text-center">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{message}</p>
    </div>
  );
}

export function ResultCards({ entries }: { entries: Array<[string, unknown]> }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {entries.map(([key, value]) => (
        <div key={key} className="rounded-2xl border bg-background px-4 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {toHumanLabel(key)}
          </p>
          <p className="mt-2 break-words text-sm font-medium text-foreground">
            {toHumanValue(value)}
          </p>
        </div>
      ))}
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
    cell: ({ row }) => (
      <div className="text-sm text-foreground">{toHumanValue(row.original[column])}</div>
    ),
  }));

  return (
    <DataTable
      columns={tableColumns}
      data={normalizedRows}
      showSearch={true}
      showPagination={true}
      pageSize={15}
    />
  );
}

export function FriendlyResult({ data }: { data: unknown }) {
  if (!data) {
    return <EmptyResult title="Belum ada hasil" message="Isi parameter lalu jalankan tool untuk melihat hasilnya." />;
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
          label: `${toHumanLabel(parentKey)} - ${toHumanLabel(key)}`,
          rows: nestedValue as unknown[],
        })),
    );
  const arraySections = [...directArrayEntries, ...nestedArrayEntries];

  if (!summaryEntries.length && !arraySections.length) {
    return <EmptyResult title="Hasil tidak terbaca" message="Data diterima, tetapi tidak ada deskripsi atau daftar yang bisa ditampilkan." />;
  }

  return (
    <div className="space-y-4">
      {summaryEntries.length > 0 && <ResultCards entries={summaryEntries} />}
      {arraySections.map((section) => (
        <div key={section.key} className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {section.label}
          </p>
          <ResultTable rows={section.rows} />
        </div>
      ))}
    </div>
  );
}

export function ToolWorkspace({
  eyebrow,
  title,
  description,
  formTitle,
  formDescription,
  form,
  resultTitle,
  resultDescription,
  result,
  resultMeta,
}: {
  eyebrow: string;
  title: string;
  description: string;
  formTitle: string;
  formDescription: string;
  form: ReactNode;
  resultTitle: string;
  resultDescription: string;
  result: ReactNode;
  resultMeta?: ReactNode;
}) {
  return (
    <section className="space-y-5">
      <div className="space-y-1 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <p className="text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-500">
          {eyebrow}
        </p>
        <h2 className="text-base font-bold uppercase tracking-tight text-foreground">{title}</h2>
        <p className="max-w-3xl text-xs text-muted-foreground">{description}</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)] xl:divide-x xl:divide-neutral-200 dark:xl:divide-neutral-800 items-start">
        <div className="space-y-3">
          <div className="space-y-0.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">{formTitle}</h3>
            <p className="text-xs text-muted-foreground">{formDescription}</p>
          </div>
          <div className="space-y-3">{form}</div>
        </div>

        <div className="space-y-3 min-h-[360px] xl:pl-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">{resultTitle}</h3>
              <p className="text-xs text-muted-foreground">{resultDescription}</p>
            </div>
            {resultMeta}
          </div>
          <div>{result}</div>
        </div>
      </div>
    </section>
  );
}
