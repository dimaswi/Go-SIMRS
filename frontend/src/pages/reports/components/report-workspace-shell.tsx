import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  Download,
  FileText,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { PageShell, PageContent } from '@/components/layout/page-shell';
import {
  REPORT_CATEGORIES,
  type DatePresetId,
  type ReportCategoryId,
} from '../report-types';

const DATE_PRESETS: { id: Exclude<DatePresetId, 'custom'>; label: string }[] = [
  { id: 'today', label: 'Hari Ini' },
  { id: 'yesterday', label: 'Kemarin' },
  { id: '7d', label: '7 Hari' },
  { id: 'this_month', label: 'Bulan Ini' },
  { id: 'last_month', label: 'Bulan Lalu' },
  { id: 'this_year', label: 'Tahun Ini' },
];

export interface WorkspaceToolbarActions {
  onExcel?: () => void | Promise<void>;
  onPdf?: () => void;
  onPrint?: () => void;
  loading?: boolean;
  hasChart?: boolean;
  extraFilter?: ReactNode;
}

export function ReportWorkspaceShell({
  categoryId,
  subTabId,
  onSelectReport,
  datePreset,
  startDate,
  endDate,
  onPresetChange,
  onStartDateChange,
  onEndDateChange,
  showChart,
  onToggleChart,
  onRefresh,
  actions,
  children,
}: {
  categoryId: ReportCategoryId;
  subTabId: string;
  onSelectReport: (categoryId: ReportCategoryId, subTabId?: string) => void;
  datePreset: DatePresetId;
  startDate: string;
  endDate: string;
  onPresetChange: (preset: Exclude<DatePresetId, 'custom'>) => void;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  showChart: boolean;
  onToggleChart: () => void;
  onRefresh: () => void;
  actions: WorkspaceToolbarActions;
  children: ReactNode;
}) {
  const [quickQuery, setQuickQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const activeCategory = useMemo(
    () => REPORT_CATEGORIES.find((c) => c.id === categoryId) || REPORT_CATEGORIES[0],
    [categoryId],
  );
  const activeSubItem = useMemo(
    () => activeCategory.items.find((it) => it.id === subTabId) || activeCategory.items[0],
    [activeCategory, subTabId],
  );

  // Flattened index of all 66 sub-reports across all 10 categories for instant search
  const quickMatches = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    const all = REPORT_CATEGORIES.flatMap((cat) =>
      cat.items.map((item) => ({
        categoryId: cat.id,
        categoryLabel: cat.shortLabel,
        categoryIcon: cat.icon,
        itemId: item.id,
        itemLabel: item.label,
      })),
    );
    if (!q) return all.slice(0, 12);
    return all
      .filter(
        (entry) =>
          entry.itemLabel.toLowerCase().includes(q) ||
          entry.categoryLabel.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [quickQuery]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleExcelClick = async () => {
    if (!actions.onExcel || exportingExcel) return;
    setExportingExcel(true);
    try {
      await actions.onExcel();
    } finally {
      setExportingExcel(false);
    }
  };

  const usesDateRange = activeSubItem?.usesDateRange !== false;
  const hasChart = actions.hasChart ?? Boolean(activeSubItem?.hasChart);

  return (
    <PageShell>
      <PageContent noPadding>
        {/* Row 1: Top Category Tabs + Universal Quick Report Finder */}
        <div className="bg-background border-b border-border">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between px-4 py-2.5 border-b border-border/70">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <activeCategory.icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold tracking-tight text-foreground truncate">
                    Laporan {activeCategory.label}
                  </h1>
                  <Badge variant="secondary" className="hidden sm:inline-flex text-[10px] font-normal">
                    {activeSubItem?.label}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground truncate hidden md:block">
                  {activeCategory.description}
                </p>
              </div>
            </div>

            {/* Universal quick finder across all 10 categories */}
            <div ref={searchBoxRef} className="relative w-full lg:w-[290px] shrink-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={quickQuery}
                onFocus={() => setQuickOpen(true)}
                onChange={(e) => {
                  setQuickQuery(e.target.value);
                  setQuickOpen(true);
                }}
                placeholder="Cari cepat semua laporan (SEP, BOR, Kasir...)"
                className="h-8 pl-8 pr-7 text-xs"
              />
              {quickQuery ? (
                <button
                  type="button"
                  onClick={() => setQuickQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}

              {quickOpen ? (
                <div className="absolute right-0 top-full z-40 mt-1 w-full min-w-[290px] max-h-[360px] overflow-y-auto rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)] p-1 shadow-[0_8px_24px_rgba(24,23,21,0.12)]">
                  {quickMatches.length === 0 ? (
                    <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                      Laporan tidak ditemukan.
                    </div>
                  ) : (
                    quickMatches.map((m) => {
                      const Icon = m.categoryIcon;
                      const isCurrent = m.categoryId === categoryId && m.itemId === subTabId;
                      return (
                        <button
                          key={`${m.categoryId}-${m.itemId}`}
                          type="button"
                          onClick={() => {
                            onSelectReport(m.categoryId, m.itemId);
                            setQuickQuery('');
                            setQuickOpen(false);
                          }}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs transition-colors',
                            isCurrent
                              ? 'bg-primary/10 text-primary font-medium'
                              : 'hover:bg-accent hover:text-accent-foreground',
                          )}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{m.itemLabel}</span>
                          </span>
                          <Badge variant="outline" className="shrink-0 text-[10px] font-normal">
                            {m.categoryLabel}
                          </Badge>
                        </button>
                      );
                    })
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Row 1b: 10-Category Horizontal Switcher (1-click switching) */}
          <div className="flex items-center gap-0.5 overflow-x-auto px-3 bg-muted/20 border-b border-border/70">
            {REPORT_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isActive = cat.id === categoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectReport(cat.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'border-primary text-primary bg-background'
                      : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-background/60',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Row 2: Sub-report pills for the active category (full-width, no double sidebar) */}
          <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-2 bg-background border-b border-border/70">
            {activeCategory.items.map((item) => {
              const isActive = item.id === activeSubItem?.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectReport(categoryId, item.id)}
                  className={cn(
                    'shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Row 3: Unified Operational Filter & Export Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-muted/10">
            {/* Left: Date presets + date inputs OR Snapshot badge + extra filters */}
            <div className="flex flex-wrap items-center gap-2">
              {usesDateRange ? (
                <>
                  <div className="flex items-center rounded-md border border-border/80 bg-background p-0.5">
                    {DATE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onPresetChange(preset.id)}
                        className={cn(
                          'rounded-sm px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap',
                          datePreset === preset.id
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
                    <Input
                      type="date"
                      value={startDate}
                      onChange={(e) => onStartDateChange(e.target.value)}
                      className="h-7 w-[128px] px-2 text-xs bg-background"
                    />
                    <span className="text-xs text-muted-foreground">–</span>
                    <Input
                      type="date"
                      value={endDate}
                      onChange={(e) => onEndDateChange(e.target.value)}
                      className="h-7 w-[128px] px-2 text-xs bg-background"
                    />
                  </div>
                </>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-background px-2.5 py-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  <span>Data real-time (snapshot saat ini)</span>
                </div>
              )}
              {actions.extraFilter}
            </div>

            {/* Right: Chart toggle + Refresh + Excel + PDF + Print */}
            <div className="flex flex-wrap items-center gap-1.5">
              {hasChart ? (
                <Button
                  type="button"
                  size="sm"
                  variant={showChart ? 'secondary' : 'outline'}
                  onClick={onToggleChart}
                  className="h-7 px-2.5 text-xs"
                  title={showChart ? 'Sembunyikan grafik agar tabel lebih lega' : 'Tampilkan grafik'}
                >
                  <BarChart3 className="h-3.5 w-3.5 mr-1.5" />
                  {showChart ? 'Sembunyikan Grafik' : 'Grafik'}
                </Button>
              ) : null}

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRefresh}
                disabled={actions.loading}
                className="h-7 px-2 text-xs"
                title="Muat ulang data"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', actions.loading && 'animate-spin')} />
              </Button>

              {actions.onExcel ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleExcelClick}
                  disabled={exportingExcel || actions.loading}
                  className="h-7 px-2.5 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                >
                  <Download className="h-3.5 w-3.5 mr-1" />
                  Excel
                </Button>
              ) : null}

              {actions.onPdf ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={actions.onPdf}
                  disabled={actions.loading}
                  className="h-7 px-2.5 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 mr-1" />
                  PDF
                </Button>
              ) : null}

              {actions.onPrint ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={actions.onPrint}
                  disabled={actions.loading}
                  className="h-7 px-2.5 text-xs"
                >
                  <Printer className="h-3.5 w-3.5 mr-1" />
                  Cetak
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Full-width report body */}
        <div className="min-h-[480px]">{children}</div>
      </PageContent>
    </PageShell>
  );
}
