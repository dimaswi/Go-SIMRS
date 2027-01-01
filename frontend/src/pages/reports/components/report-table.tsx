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
  Download,
  Inbox,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { ReportColumn, ReportKpiItem } from '../report-types';
import {
  computeColumnSummary,
  exportReportTableToCsv,
  formatNumber,
  renderReportBadge,
} from '../report-helpers';

/**
 * Dense horizontal Warm Paper summary bar (replaces bulky AI-slop KPI boxes)
 */
export function ReportKpiStrip({ items }: { items: ReportKpiItem[] }) {
  if (!items.length) return null;

  return (
    <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-y-2">
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={cn(
            'flex flex-col min-w-[130px] pr-5',
            idx > 0 && 'sm:border-l sm:border-[var(--line)] sm:pl-5',
          )}
        >
          <span className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--ink-3)]">
            {item.label}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span
              className={cn(
                'text-[15px] font-bold tracking-tight tabular-nums text-[var(--ink)]',
                item.tone === 'good' && 'text-[var(--wa)]',
                item.tone === 'warning' && 'text-amber-700',
                item.tone === 'danger' && 'text-rose-700',
              )}
            >
              {item.value}
            </span>
            {item.hint ? (
              <span className="text-[11px] text-[var(--ink-3)] truncate max-w-[140px]">
                {item.hint}
              </span>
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
    <div className={cn('border-b border-[var(--line)] bg-[var(--canvas)] px-4 sm:px-5 py-4', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-[11.5px] text-[var(--ink-2)] mt-0.5">{subtitle}</p>
          ) : null}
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
  searchPlaceholder = 'Filter data di dalam tabel...',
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
      else setSortKey(null);
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
    setPage(1);
  };

  return (
    <div className="p-4 sm:p-5 bg-[var(--canvas)]">
      <div className="border border-[var(--line)] rounded-[6px] overflow-hidden bg-[var(--canvas)]">
        {/* Compact Table Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2">
          <div className="relative w-full sm:w-[260px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="h-8 pl-8 pr-7 text-[12px] rounded-[5px] bg-[var(--canvas)]"
            />
            {search ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--ink-2)]">
            <span className="font-mono text-[11px] rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-2 py-1 text-[var(--ink-2)]">
              {search
                ? `${formatNumber(sortedData.length)} / ${formatNumber(safeData.length)} baris`
                : `${formatNumber(safeData.length)} baris`}
            </span>

            {sortedData.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  exportReportTableToCsv({
                    filename: document.title || 'laporan',
                    columns,
                    data: sortedData,
                  })
                }
                className="h-8 px-2.5 text-[11.5px] rounded-[5px] bg-[var(--canvas)]"
                title="Unduh data tabel yang tampil saat ini sebagai CSV"
              >
                <Download className="h-3 w-3 mr-1" />
                <span>CSV</span>
              </Button>
            ) : null}

            <div className="flex items-center gap-1.5">
              <span className="hidden sm:inline text-[11px] text-[var(--ink-3)]">Baris</span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-8 w-[82px] text-[12px] rounded-[5px] bg-[var(--canvas)]">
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

        {/* Full 4-Sided Bordered Table — horizontal scroll only; vertical scroll handled cleanly by card pane */}
        <div className="relative overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-14 text-[12.5px] text-[var(--ink-3)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
              <span>Memuat data laporan...</span>
            </div>
          ) : sortedData.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-[12.5px] text-[var(--ink-3)]">
              <Inbox className="h-7 w-7 opacity-40" />
              <p>{search ? 'Tidak ada data yang cocok dengan kata kunci pencarian.' : emptyText}</p>
            </div>
          ) : (
            <table className="w-full border-collapse text-[12px]">
              <thead className="sticky top-0 z-10 bg-[var(--subtle)]">
                <tr className="bg-[var(--subtle)]">
                  <th className="w-11 border-b border-r border-[var(--line)] px-3 py-2.5 text-center text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
                    No
                  </th>
                  {columns.map((col) => {
                    const isSorted = sortKey === col.key;
                    return (
                      <th
                        key={col.key}
                        onClick={() => toggleSort(col.key)}
                        className={cn(
                          'cursor-pointer select-none border-b border-r border-[var(--line)] last:border-r-0 px-3.5 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)] whitespace-nowrap',
                          col.align === 'right' && 'text-right',
                          col.align === 'center' && 'text-center',
                          col.align !== 'right' && col.align !== 'center' && 'text-left',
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
                              <ArrowUp className="h-3 w-3 text-[var(--wa)]" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-[var(--wa)]" />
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
              <tbody className="divide-y divide-[var(--line)]">
                {pagedData.map((row, rowIdx) => {
                  const rowNumber =
                    pageSize <= 0 ? rowIdx + 1 : (safePage - 1) * pageSize + rowIdx + 1;
                  return (
                    <tr
                      key={rowIdx}
                      className="bg-[var(--canvas)] transition-colors hover:bg-[var(--hover)]"
                    >
                      <td className="border-r border-[var(--line)] px-3 py-2 text-center text-[11px] font-mono tabular-nums text-[var(--ink-3)]">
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
                              'border-r border-[var(--line)] last:border-r-0 px-3.5 py-2 text-[var(--ink)]',
                              col.align === 'right' && 'text-right font-mono tabular-nums',
                              col.align === 'center' && 'text-center',
                              'whitespace-nowrap max-w-[300px] truncate',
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
                <tfoot className="sticky bottom-0 z-10 bg-[var(--subtle)]">
                  <tr className="bg-[var(--subtle)] font-semibold text-[var(--ink)]">
                    <td className="border-t border-r border-[var(--line)] px-3 py-2.5 text-center text-[11px] font-mono text-[var(--ink-3)]">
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
                            'border-t border-r border-[var(--line)] last:border-r-0 px-3.5 py-2.5 text-[12px] whitespace-nowrap',
                            col.align === 'right' && 'text-right font-mono tabular-nums',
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

        {/* Pagination Footer */}
        {!loading && pageSize > 0 && sortedData.length > pageSize ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2 text-[11.5px] text-[var(--ink-2)]">
            <div>
              Menampilkan{' '}
              <span className="font-mono font-semibold text-[var(--ink)]">
                {formatNumber((safePage - 1) * pageSize + 1)}–
                {formatNumber(Math.min(safePage * pageSize, sortedData.length))}
              </span>{' '}
              dari{' '}
              <span className="font-mono font-semibold text-[var(--ink)]">
                {formatNumber(sortedData.length)}
              </span>{' '}
              data
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="px-2 text-[11.5px] font-mono font-medium text-[var(--ink)]">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
