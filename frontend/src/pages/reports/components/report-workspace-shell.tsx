import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  PanelLeft,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SimpleTooltip } from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { PageShell, PageContent } from '@/components/layout/page-shell';
import {
  REPORT_CATEGORIES,
  type DatePresetId,
  type ReportCategoryId,
} from '../report-types';
import { formatDisplayDate } from '../report-helpers';

const DATE_PRESETS: { id: Exclude<DatePresetId, 'custom'>; label: string }[] = [
  { id: 'today', label: 'Hari Ini' },
  { id: 'yesterday', label: 'Kemarin' },
  { id: '7d', label: '7 Hari Terakhir' },
  { id: '30d', label: '30 Hari Terakhir' },
  { id: 'this_month', label: 'Bulan Ini' },
  { id: 'last_month', label: 'Bulan Lalu' },
  { id: 'this_quarter', label: 'Kuartal Ini' },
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
  const [catalogQuery, setCatalogQuery] = useState('');
  const [railOpen, setRailOpen] = useState(true);
  const [mobileCatalogOpen, setMobileCatalogOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    [categoryId]: true,
  });
  const [exportingExcel, setExportingExcel] = useState(false);

  // Ensure active category stays expanded when navigated externally
  useEffect(() => {
    setExpandedCategories((prev) => (prev[categoryId] ? prev : { ...prev, [categoryId]: true }));
  }, [categoryId]);

  const activeCategory = useMemo(
    () => REPORT_CATEGORIES.find((c) => c.id === categoryId) || REPORT_CATEGORIES[0],
    [categoryId],
  );
  const activeSubItem = useMemo(
    () => activeCategory.items.find((it) => it.id === subTabId) || activeCategory.items[0],
    [activeCategory, subTabId],
  );

  // Filter categories & items by catalog search
  const filteredCatalog = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return REPORT_CATEGORIES;
    return REPORT_CATEGORIES.map((cat) => {
      const catMatches =
        cat.label.toLowerCase().includes(q) || cat.shortLabel.toLowerCase().includes(q);
      const matchedItems = catMatches
        ? cat.items
        : cat.items.filter((it) => it.label.toLowerCase().includes(q));
      if (matchedItems.length === 0) return null;
      return { ...cat, items: matchedItems };
    }).filter(Boolean) as typeof REPORT_CATEGORIES;
  }, [catalogQuery]);

  const totalReportCount = useMemo(
    () => REPORT_CATEGORIES.reduce((sum, c) => sum + c.items.length, 0),
    [],
  );

  const toggleCategory = (id: ReportCategoryId) => {
    setExpandedCategories((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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
  const hasAnyExport = Boolean(actions.onExcel || actions.onPdf || actions.onPrint);
  const isSearching = catalogQuery.trim().length > 0;

  const renderCatalogContent = (onPicked?: () => void) => (
    <div className="flex flex-col h-full">
      {/* Catalog Search */}
      <div className="p-3 border-b border-[var(--line)] bg-[var(--subtle)] shrink-0">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-3)]">
            Katalog Laporan
          </span>
          <span className="font-mono text-[10.5px] text-[var(--ink-3)]">
            {totalReportCount} jenis
          </span>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
          <Input
            value={catalogQuery}
            onChange={(e) => setCatalogQuery(e.target.value)}
            placeholder="Cari SEP, BOR, Kasir..."
            className="h-8 pl-8 pr-7 text-[12px] rounded-[5px] bg-[var(--canvas)]"
          />
          {catalogQuery ? (
            <button
              type="button"
              onClick={() => setCatalogQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
              aria-label="Hapus pencarian laporan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Category Tree */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {filteredCatalog.length === 0 ? (
          <div className="px-3 py-8 text-center text-[12px] text-[var(--ink-3)]">
            Laporan tidak ditemukan.
          </div>
        ) : (
          filteredCatalog.map((cat) => {
            const Icon = cat.icon;
            const isCatActive = cat.id === categoryId;
            const isExpanded = isSearching || Boolean(expandedCategories[cat.id]);
            return (
              <div key={cat.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-[12px] font-semibold transition-colors',
                    isCatActive
                      ? 'text-[var(--ink)] bg-[var(--canvas)]/80'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)]',
                  )}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        isCatActive ? 'text-[var(--wa)]' : 'text-[var(--ink-3)]',
                      )}
                    />
                    <span className="truncate">{cat.shortLabel}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0 text-[var(--ink-3)]">
                    <span className="font-mono text-[10px]">{cat.items.length}</span>
                    {isExpanded ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </span>
                </button>

                {isExpanded ? (
                  <div className="ml-3 pl-2.5 border-l border-[var(--line)] space-y-0.5 py-0.5">
                    {cat.items.map((item) => {
                      const isActive = cat.id === categoryId && item.id === activeSubItem?.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectReport(cat.id, item.id);
                            onPicked?.();
                          }}
                          className={cn(
                            'flex w-full items-center justify-between gap-1.5 rounded-[5px] px-2.5 py-1.5 text-left text-[12px] transition-colors',
                            isActive
                              ? 'bg-[var(--wa-tint)] text-[var(--wa)] font-semibold'
                              : 'text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]',
                          )}
                        >
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <PageShell>
      <PageContent noPadding>
        <div className="flex h-[calc(100vh-100px)] min-h-[520px] overflow-hidden rounded-[6px] bg-[var(--canvas)]">
          {/* Desktop Left Catalog Rail — scrolls internally */}
          {railOpen ? (
            <aside className="hidden lg:flex w-[248px] shrink-0 h-full min-h-0 flex-col border-r border-[var(--line)] bg-[var(--subtle)] overflow-hidden">
              {renderCatalogContent()}
            </aside>
          ) : null}

          {/* Mobile Catalog Drawer */}
          <Sheet open={mobileCatalogOpen} onOpenChange={setMobileCatalogOpen}>
            <SheetContent side="left" className="w-[290px] p-0 flex flex-col gap-0">
              <SheetHeader className="px-4 py-3 border-b border-[var(--line)] bg-[var(--subtle)]">
                <SheetTitle>Katalog Laporan</SheetTitle>
                <SheetDescription>Pilih kategori dan jenis laporan SIMRS.</SheetDescription>
              </SheetHeader>
              <div className="flex-1 min-h-0 overflow-hidden bg-[var(--subtle)]">
                {renderCatalogContent(() => setMobileCatalogOpen(false))}
              </div>
            </SheetContent>
          </Sheet>

          {/* Main Report Workspace — header & filter pinned, body scrolls internally */}
          <div className="flex-1 min-w-0 h-full min-h-0 flex flex-col bg-[var(--canvas)] overflow-hidden">
            {/* Row 1: Compact Report Header + Unified Export Menu */}
            <div className="shrink-0 border-b border-[var(--line)] bg-[var(--canvas)] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {/* Rail toggle (Desktop) / Catalog drawer trigger (Mobile) */}
                <SimpleTooltip content={railOpen ? 'Sembunyikan katalog laporan' : 'Tampilkan katalog laporan'}>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setRailOpen((v) => !v)}
                    className="hidden lg:inline-flex h-8 w-8 rounded-[5px] shrink-0"
                  >
                    <PanelLeft className="h-4 w-4" />
                  </Button>
                </SimpleTooltip>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMobileCatalogOpen(true)}
                  className="lg:hidden h-8 px-2.5 text-[12px] rounded-[5px] shrink-0"
                >
                  <PanelLeft className="h-3.5 w-3.5 mr-1.5" />
                  Katalog
                </Button>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[var(--ink-3)]">
                    <span>{activeCategory.label}</span>
                    {usesDateRange ? (
                      <>
                        <span>·</span>
                        <span className="font-mono normal-case tracking-normal text-[var(--ink-2)]">
                          {formatDisplayDate(startDate)} – {formatDisplayDate(endDate)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>·</span>
                        <span className="normal-case tracking-normal text-[var(--wa)]">
                          Real-Time Snapshot
                        </span>
                      </>
                    )}
                  </div>
                  <h1 className="text-[15.5px] font-bold tracking-[-0.015em] text-[var(--ink)] truncate">
                    {activeSubItem?.label}
                  </h1>
                </div>
              </div>

              {/* Right Actions: Chart Toggle + Refresh + Unified Export */}
              <div className="flex items-center gap-1.5 shrink-0">
                {hasChart ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onToggleChart}
                    className={cn(
                      'h-8 px-2.5 text-[12px] rounded-[5px]',
                      showChart &&
                        'border-[var(--wa)]/40 bg-[var(--wa-tint)] text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]',
                    )}
                  >
                    <BarChart3 className="h-3.5 w-3.5 mr-1.5" />
                    <span>{showChart ? 'Grafik Aktif' : 'Grafik'}</span>
                  </Button>
                ) : null}

                <SimpleTooltip content="Muat ulang data laporan">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={onRefresh}
                    disabled={actions.loading}
                    className="h-8 w-8 rounded-[5px]"
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', actions.loading && 'animate-spin')} />
                  </Button>
                </SimpleTooltip>

                {hasAnyExport ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        variant="brand"
                        disabled={actions.loading || exportingExcel}
                        className="h-8 px-3 text-[12px] rounded-[5px]"
                      >
                        {exportingExcel ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        <span>{exportingExcel ? 'Mengekspor...' : 'Export'}</span>
                        <ChevronDown className="h-3.5 w-3.5 ml-1 opacity-80" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuLabel className="text-[11px] text-[var(--ink-3)] font-medium">
                        Format Ekspor Laporan
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {actions.onExcel ? (
                        <DropdownMenuItem onClick={handleExcelClick} disabled={exportingExcel}>
                          <FileSpreadsheet className="h-3.5 w-3.5 mr-2 text-[var(--wa)]" />
                          <span>Export Excel (.xlsx)</span>
                        </DropdownMenuItem>
                      ) : null}
                      {actions.onPdf ? (
                        <DropdownMenuItem onClick={actions.onPdf}>
                          <FileText className="h-3.5 w-3.5 mr-2 text-rose-600" />
                          <span>Export PDF (.pdf)</span>
                        </DropdownMenuItem>
                      ) : null}
                      {actions.onPrint ? (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={actions.onPrint}>
                            <Printer className="h-3.5 w-3.5 mr-2 text-[var(--ink-2)]" />
                            <span>Cetak Laporan</span>
                          </DropdownMenuItem>
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            </div>

            {/* Row 2: Clean Unified Filter Bar */}
            <div className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {usesDateRange ? (
                  <>
                    <Select
                      value={datePreset}
                      onValueChange={(v) => {
                        if (v !== 'custom') {
                          onPresetChange(v as Exclude<DatePresetId, 'custom'>);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 w-[152px] text-[12px] rounded-[5px] bg-[var(--canvas)]">
                        <Calendar className="h-3.5 w-3.5 mr-1.5 text-[var(--ink-3)] shrink-0" />
                        <SelectValue placeholder="Pilih periode" />
                      </SelectTrigger>
                      <SelectContent>
                        {DATE_PRESETS.map((p) => (
                          <SelectItem key={p.id} value={p.id} className="text-[12px]">
                            {p.label}
                          </SelectItem>
                        ))}
                        {datePreset === 'custom' ? (
                          <SelectItem value="custom" className="text-[12px]">
                            Rentang Kustom
                          </SelectItem>
                        ) : null}
                      </SelectContent>
                    </Select>

                    <div className="inline-flex items-center rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => onStartDateChange(e.target.value)}
                        className="h-8 w-[132px] border-0 rounded-none px-2.5 text-[12px] font-mono bg-transparent focus-visible:ring-0"
                        aria-label="Tanggal mulai"
                      />
                      <span className="px-1.5 text-[11px] text-[var(--ink-3)] select-none">s/d</span>
                      <Input
                        type="date"
                        value={endDate}
                        onChange={(e) => onEndDateChange(e.target.value)}
                        className="h-8 w-[132px] border-0 rounded-none px-2.5 text-[12px] font-mono bg-transparent focus-visible:ring-0"
                        aria-label="Tanggal selesai"
                      />
                    </div>

                    {datePreset !== 'this_month' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onPresetChange('this_month')}
                        className="h-8 px-2 text-[11.5px] text-[var(--ink-2)] hover:text-[var(--ink)] rounded-[5px]"
                        title="Kembalikan ke Bulan Ini"
                      >
                        <RotateCcw className="h-3 w-3 mr-1" />
                        <span>Reset</span>
                      </Button>
                    ) : null}
                  </>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-2.5 h-8 text-[12px] text-[var(--ink-2)]">
                    <Clock className="h-3.5 w-3.5 text-[var(--wa)]" />
                    <span>Menampilkan data kondisi saat ini (snapshot real-time)</span>
                  </div>
                )}

                {actions.extraFilter}
              </div>
            </div>

            {/* Report Body (KPI Strip + Optional Chart + Bordered DataTable) — scrolls inside card */}
            <div className="flex-1 min-w-0 min-h-0 overflow-y-auto">{children}</div>
          </div>
        </div>
      </PageContent>
    </PageShell>
  );
}
