import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { ReportColumn, ReportKpiItem } from '../report-types';
import { computeColumnSummary, formatNumber, renderReportBadge } from '../report-helpers';

export function ReportKpiStrip({ items }: { items: ReportKpiItem[] }) {
  if (!items.length) return null;
  const colsClass =
    items.length <= 2
      ? 'grid-cols-2'
      : items.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';

  return (
    <div
      className={cn(
        'grid border-b border-border/70 divide-y sm:divide-y-0 sm:divide-x divide-border/70 bg-muted/20',
        colsClass,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="px-4 py-3">
          <div className="text-[11px] font-medium text-muted-foreground">{item.label}</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={cn(
                'text-lg font-bold tracking-tight tabular-nums',
                item.tone === 'good' && 'text-emerald-600 dark:text-emerald-400',
                item.tone === 'warning' && 'text-amber-600 dark:text-amber-400',
                item.tone === 'danger' && 'text-red-600 dark:text-red-400',
              )}
            >
              {item.value}
            </span>
            {item.hint ? (
              <span className="text-[11px] text-muted-foreground truncate">{item.hint}</span>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReportChartCard({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('border-b border-border/70 bg-background px-4 py-3.5', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            {title}
          </h3>
          {subtitle ? <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p> : null}
        </div>
      </div>
      {children}
    </div>
  );
}

export function ReportDataTable({
  columns,
  data,
  loading = false,
  emptyText = 'Tidak ada data untuk periode yang dipilih.',
  showTotalRow = true,
  searchPlaceholder = 'Cari di dalam tabel...',
}: {
  columns: ReportColumn[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
  loading?: boolean;
  emptyText?: string;
  showTotalRow?: boolean;
  searchPlaceholder?: string;
}) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);

  const safeData = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return safeData;
    return safeData.filter((row) =>
      columns.some((col) => {
        const raw = row?.[col.key];
        const formatted = col.format ? col.format(raw, row) : raw != null ? String(raw) : '';
        return String(raw ?? '').toLowerCase().includes(q) || formatted.toLowerCase().includes(q);
      }),
    );
  }, [safeData, columns, search]);

  const sortedData = useMemo(() => {
    if (!sortKey) return filteredData;
    const copy = [...filteredData];
    copy.sort((a, b) => {
      const av = a?.[sortKey];
      const bv = b?.[sortKey];
      const an = Number(av);
      const bn = Number(bv);
      const bothNum =
        av !== '' && bv !== '' && av != null && bv != null && !Number.isNaN(an) && !Number.isNaN(bn);
      const cmp = bothNum
        ? an - bn
        : String(av ?? '').localeCompare(String(bv ?? ''), 'id-ID', { numeric: true });
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filteredData, sortKey, sortDir]);

  const totalPages = pageSize <= 0 ? 1 : Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedData = useMemo(() => {
    if (pageSize <= 0) return sortedData;
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, pageSize, safePage]);

  const summaries = useMemo(() => {
    if (!showTotalRow || sortedData.length === 0) return null;
    const vals = columns.map((col) => computeColumnSummary(col, sortedData));
    return vals.some((v) => v !== null) ? vals : null;
  }, [showTotalRow, columns, sortedData]);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      if (sortDir === 'desc') setSortDir('asc');
      else {
        setSortKey(null);
      }
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  return (
    <div className="bg-background">
      {/* Compact table toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-2.5">
        <div className="relative w-full sm:w-[280px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className="h-8 pl-8 pr-7 text-xs"
          />
          {search ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary" className="font-normal text-[11px] tabular-nums">
            {search
              ? `${formatNumber(sortedData.length)} dari ${formatNumber(safeData.length)} baris`
              : `${formatNumber(safeData.length)} baris`}
          </Badge>
          <div className="flex items-center gap-1.5">
            <span className="hidden sm:inline text-[11px]">Tampil</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-[84px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="15">15</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
                <SelectItem value="0">Semua</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Table body — internal scroll with sticky header & total footer */}
      <div className="relative max-h-[calc(100vh-380px)] min-h-[280px] overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat data laporan...
          </div>
        ) : sortedData.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-xs text-muted-foreground">
            <Inbox className="h-8 w-8 text-muted-foreground/40" />
            <p>{search ? 'Tidak ada data yang cocok dengan kata kunci pencarian.' : emptyText}</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-muted shadow-[inset_0_-1px_0_0_hsl(var(--border))]">
              <tr className="bg-muted">
                <th className="w-10 border-r border-border/60 px-2.5 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  No
                </th>
                {columns.map((col) => {
                  const isSorted = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      className={cn(
                        'cursor-pointer select-none border-r border-border/60 last:border-r-0 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground',
                        col.align === 'right' && 'text-right',
                        col.align === 'center' && 'text-center',
                      )}
                    >
                      <span
                        className={cn(
                          'inline-flex items-center gap-1',
                          col.align === 'right' && 'flex-row-reverse',
                        )}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-primary" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-30" />
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {pagedData.map((row, rowIdx) => {
                const rowNumber = pageSize <= 0 ? rowIdx + 1 : (safePage - 1) * pageSize + rowIdx + 1;
                return (
                  <tr
                    key={rowIdx}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="border-r border-border/50 px-2.5 py-2 text-center text-[11px] tabular-nums text-muted-foreground">
                      {rowNumber}
                    </td>
                    {columns.map((col) => {
                      const raw = row?.[col.key];
                      const badge = renderReportBadge(raw, col.key);
                      const formatted = col.format
                        ? col.format(raw, row)
                        : raw != null && raw !== ''
                          ? String(raw)
                          : '-';
                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'border-r border-border/50 last:border-r-0 px-3 py-2',
                            col.align === 'right' && 'text-right tabular-nums',
                            col.align === 'center' && 'text-center',
                            col.wrap ? 'whitespace-normal break-words max-w-[340px]' : 'whitespace-nowrap max-w-[280px] truncate',
                          )}
                          title={!badge ? formatted : undefined}
                        >
                          {badge ?? formatted}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            {summaries ? (
              <tfoot className="sticky bottom-0 z-10 bg-muted shadow-[inset_0_2px_0_0_hsl(var(--border))]">
                <tr className="bg-muted font-semibold">
                  <td className="border-r border-border/60 px-2.5 py-2 text-center text-[11px] text-muted-foreground">
                    Σ
                  </td>
                  {columns.map((col, idx) => {
                    const summaryVal = summaries[idx];
                    const display =
                      idx === 0 && !summaryVal
                        ? `TOTAL (${formatNumber(sortedData.length)} baris)`
                        : summaryVal || '';
                    return (
                      <td
                        key={col.key}
                        className={cn(
                          'border-r border-border/60 last:border-r-0 px-3 py-2 text-xs',
                          col.align === 'right' && 'text-right tabular-nums',
                          col.align === 'center' && 'text-center',
                        )}
                      >
                        {display}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            ) : null}
          </table>
        )}
      </div>

      {/* Pagination footer */}
      {!loading && pageSize > 0 && sortedData.length > pageSize ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-4 py-2 text-xs text-muted-foreground">
          <div>
            Menampilkan{' '}
            <span className="font-medium text-foreground tabular-nums">
              {formatNumber((safePage - 1) * pageSize + 1)}–
              {formatNumber(Math.min(safePage * pageSize, sortedData.length))}
            </span>{' '}
            dari <span className="font-medium text-foreground tabular-nums">{formatNumber(sortedData.length)}</span> data
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="px-2 text-xs font-medium text-foreground tabular-nums">
              Hal {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
