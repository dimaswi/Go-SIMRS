import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SimpleTooltip } from '@/components/ui/tooltip';
import { DashboardSkeleton } from '@/components/ui/page-skeleton';
import {
  eklaimLocalApi,
  eklaimLocalStatusLabels,
  eklaimLocalStatusColors,
  jenisRawatOptions,
} from '@/lib/api/eklaim-local';
import type { DashboardData } from '@/lib/api/eklaim-local';
import {
  qualityCostApi,
  type QualityMetricsResponse,
  type CostAnalysisSummary,
  type CostCaseDetail,
  type TopLossCase,
  type CostByCategory,
  type PendingClaimSummary,
  type QualityTrendPoint,
} from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import {
  Loader2,
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  FileText,
  Clock,
  Send,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { PageHeader, PageShell } from '@/components/layout/page-shell';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';

// Warm Paper chart palette
const CHART_COLORS = ['#0d7c5f', '#2a9d8f', '#64748b', '#d97706', '#0f766e', '#475569', '#94a3b8', '#b45309'];

const fmtQcCurrency = (value: number): string => {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)}jt`;
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
};

const qcVisitTypeLabel = (type: string): string => {
  const labels: Record<string, string> = {
    outpatient: 'Rawat Jalan',
    inpatient: 'Rawat Inap',
    emergency: 'IGD',
    consultation: 'Konsultasi',
    lab: 'Lab',
    radiology: 'Radiologi',
  };
  return labels[type] || type;
};

const getIndicatorStatus = (value: number, min?: number, max?: number): 'success' | 'warning' | 'danger' => {
  if (min !== undefined && max !== undefined) {
    if (value >= min && value <= max) return 'success';
    if (value < min * 0.8 || value > max * 1.2) return 'danger';
    return 'warning';
  }
  if (max !== undefined) {
    if (value <= max) return 'success';
    if (value > max * 1.5) return 'danger';
    return 'warning';
  }
  return 'success';
};

const indicatorPillClass = (status: 'success' | 'warning' | 'danger') => {
  switch (status) {
    case 'success':
      return 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]';
    case 'warning':
      return 'border-amber-300/70 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300';
    case 'danger':
      return 'border-rose-300/70 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300';
  }
};

const indicatorLabel = (status: 'success' | 'warning' | 'danger') => {
  if (status === 'success') return 'Normal';
  if (status === 'warning') return 'Perhatian';
  return 'Kritis';
};

export default function EKlaimDashboard() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardData | null>(null);
  const [bulan, setBulan] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [activeTab, setActiveTab] = useState('klaim');

  // Quality-Cost states
  const [qcLoading, setQcLoading] = useState(false);
  const [qualityMetrics, setQualityMetrics] = useState<QualityMetricsResponse | null>(null);
  const [qualityTrends, setQualityTrends] = useState<QualityTrendPoint[]>([]);
  const [costSummary, setCostSummary] = useState<CostAnalysisSummary | null>(null);
  const [costCases, setCostCases] = useState<CostCaseDetail[]>([]);
  const [topLossCases, setTopLossCases] = useState<TopLossCase[]>([]);
  const [costByCategory, setCostByCategory] = useState<CostByCategory[]>([]);
  const [pendingClaims, setPendingClaims] = useState<PendingClaimSummary | null>(null);

  const loadDashboard = useCallback(async (month: string) => {
    setLoading(true);
    try {
      const result = await eklaimLocalApi.getDashboard(month);
      setData(result);
    } catch {
      toast({ variant: 'destructive', title: 'Gagal', description: 'Gagal memuat data dashboard E-Klaim.' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadQualityCostData = useCallback(async () => {
    try {
      setQcLoading(true);
      const [qualityRes, trendsRes, costRes, casesRes, lossRes, categoryRes, claimsRes] = await Promise.all([
        qualityCostApi.getQualityMetrics('month', bulan),
        qualityCostApi.getQualityTrends('year', bulan),
        qualityCostApi.getCostSummary('month', undefined, bulan),
        qualityCostApi.getCostCases({ period: 'month', sort_by: 'date', sort_order: 'desc', month: bulan }),
        qualityCostApi.getTopLossCases('month', bulan),
        qualityCostApi.getCostByCategory('month', bulan),
        qualityCostApi.getPendingClaims(),
      ]);

      if (qualityRes.data.success) setQualityMetrics(qualityRes.data.data);
      if (trendsRes.data.success) setQualityTrends(trendsRes.data.data);
      if (costRes.data.success) setCostSummary(costRes.data.data);
      if (casesRes.data.success) setCostCases(casesRes.data.data);
      if (lossRes.data.success) setTopLossCases(lossRes.data.data);
      if (categoryRes.data.success) setCostByCategory(categoryRes.data.data);
      if (claimsRes.data.success) setPendingClaims(claimsRes.data.data);
    } catch (error) {
      console.error('Failed to load quality-cost data:', error);
    } finally {
      setQcLoading(false);
    }
  }, [bulan]);

  useEffect(() => {
    setPageTitle('Dashboard E-Klaim');
    void loadDashboard(bulan);
  }, [bulan, loadDashboard]);

  useEffect(() => {
    if (activeTab === 'kendali-mutu' || activeTab === 'analisis-biaya') {
      void loadQualityCostData();
    }
  }, [activeTab, loadQualityCostData]);

  const handleRefresh = () => {
    void loadDashboard(bulan);
    if (activeTab === 'kendali-mutu' || activeTab === 'analisis-biaya') {
      void loadQualityCostData();
    }
  };

  const fmtCurrency = (value?: number | string) => {
    const num = typeof value === 'string' ? parseFloat(value) : value;
    if (!num) return 'Rp 0';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num);
  };

  const fmtDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd MMM yy', { locale: localeId });
    } catch {
      return dateString;
    }
  };

  const jenisLabel = (val: string) => jenisRawatOptions.find((o) => o.value === val)?.label || val || '-';
  const kelasLabel = (k: string) => ({ '1': 'Kelas 1', '2': 'Kelas 2', '3': 'Kelas 3' }[k] || k || '-');

  const prevMonth = () => {
    const [y, m] = bulan.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    setBulan(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const nextMonth = () => {
    const [y, m] = bulan.split('-').map(Number);
    const d = new Date(y, m, 1);
    setBulan(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const bulanLabel = useMemo(() => {
    try {
      const [y, m] = bulan.split('-').map(Number);
      return format(new Date(y, m - 1, 1), 'MMMM yyyy', { locale: localeId });
    } catch {
      return bulan;
    }
  }, [bulan]);

  const totalPending = data
    ? data.pending_actions.draft +
      data.pending_actions.new_claim +
      data.pending_actions.pending_grouper +
      data.pending_actions.pending_final +
      data.pending_actions.pending_send
    : 0;

  const selisihKlaim = data
    ? (data.financial.total_inacbg_tariff || 0) - (data.financial.total_tarif_rs || 0)
    : 0;

  const dailyChartData = useMemo(
    () =>
      (data?.daily_claims || []).map((d) => ({
        day: d.date.split('-')[2] || d.date,
        date: d.date,
        inacbg: d.total_inacbg || 0,
        rs: d.total_tarif_rs || 0,
        count: d.count || 0,
      })),
    [data]
  );

  const indicators = qualityMetrics?.indicators;
  const standards = indicators?.standards;

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  return (
    <PageShell>
      <PageHeader
        title="Dashboard E-Klaim"
        description={`Ringkasan klaim BPJS, indikator mutu, dan analisis biaya · ${bulanLabel}`}
        count={data?.total_claims || 0}
        icon={LayoutDashboard}
        actions={
          <div className="flex items-center gap-1.5">
            <div className="inline-flex h-8 items-center rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)]">
              <SimpleTooltip content="Bulan sebelumnya">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-none rounded-l-[4px] border-r border-[var(--line)] text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]"
                  onClick={prevMonth}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
              <span className="min-w-[126px] px-2.5 text-center text-xs font-semibold capitalize text-[var(--ink)]">
                {bulanLabel}
              </span>
              <SimpleTooltip content="Bulan berikutnya">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-none rounded-r-[4px] border-l border-[var(--line)] text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]"
                  onClick={nextMonth}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            </div>

            <SimpleTooltip content="Muat ulang dashboard">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-[5px]"
                onClick={handleRefresh}
                disabled={loading || qcLoading}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', (loading || qcLoading) && 'animate-spin')} />
              </Button>
            </SimpleTooltip>
          </div>
        }
      />

      {/* Flush 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--line)] border-b border-[var(--line)] bg-[var(--subtle)]">
        <div className="px-5 py-3.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Jumlah Klaim</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-[var(--ink)]">
              {data?.total_claims || 0}
            </span>
            <span className="text-[11px] text-[var(--ink-3)]">
              {totalPending > 0 ? `${totalPending} belum tuntas` : 'semua tuntas'}
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total INA-CBG</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--wa)]">
            {fmtCurrency(data?.financial.total_inacbg_tariff)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
            Rata-rata {fmtCurrency(data?.financial.avg_inacbg_tariff)}
          </p>
        </div>

        <div className="px-5 py-3.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Tarif RS</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--ink)]">
            {fmtCurrency(data?.financial.total_tarif_rs)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
            Rata-rata {fmtCurrency(data?.financial.avg_tarif_rs)}
          </p>
        </div>

        <div className="px-5 py-3.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Selisih (INA-CBG − RS)</p>
          <p
            className={cn(
              'mt-1 font-mono text-lg font-bold tabular-nums',
              selisihKlaim > 0 ? 'text-[var(--wa)]' : selisihKlaim < 0 ? 'text-destructive' : 'text-[var(--ink-2)]'
            )}
          >
            {selisihKlaim > 0 ? '+' : ''}
            {fmtCurrency(selisihKlaim)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            {selisihKlaim > 0 ? 'Surplus terhadap tarif RS' : selisihKlaim < 0 ? 'Defisit terhadap tarif RS' : 'Seimbang'}
          </p>
        </div>
      </div>

      {/* Inline Tabs (flush hairline — zero double border) */}
      <Tabs value={activeTab} onValueChange={setActiveTab} variant="inline" className="flex w-full flex-1 flex-col">
        <TabsList className="gap-6 overflow-x-auto bg-[var(--canvas)] px-5">
          <TabsTrigger value="klaim" className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]">
            <span className="inline-flex items-center gap-1.5">
              Ringkasan Klaim
              {totalPending > 0 && (
                <span className="rounded-[4px] border border-amber-300/70 bg-amber-50 px-1.5 py-0 font-mono text-[10px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  {totalPending}
                </span>
              )}
            </span>
          </TabsTrigger>
          <TabsTrigger value="kendali-mutu" className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]">
            Kendali Mutu
          </TabsTrigger>
          <TabsTrigger value="analisis-biaya" className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]">
            Analisis Biaya
          </TabsTrigger>
        </TabsList>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--ink-3)]" />
          </div>
        ) : data ? (
          <>
            {/* ================= TAB 1: RINGKASAN KLAIM ================= */}
            <TabsContent value="klaim" className="mt-0 divide-y divide-[var(--line)]">
              {/* Pending Actions Strip */}
              {totalPending > 0 && (
                <div className="flex flex-wrap items-center gap-2 bg-[var(--subtle)] px-5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)] mr-1">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    Perlu Tindak Lanjut
                  </span>
                  {data.pending_actions.draft > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                      onClick={() => navigate('/eklaim/data-klaim?status=draft')}
                    >
                      <Pencil className="h-3 w-3 text-[var(--ink-3)]" />
                      <span className="font-mono font-semibold">{data.pending_actions.draft}</span> Draft
                    </Button>
                  )}
                  {data.pending_actions.new_claim > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                      onClick={() => navigate('/eklaim/data-klaim?status=new_claim')}
                    >
                      <FileText className="h-3 w-3 text-[var(--ink-3)]" />
                      <span className="font-mono font-semibold">{data.pending_actions.new_claim}</span> Set Data
                    </Button>
                  )}
                  {data.pending_actions.pending_grouper > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                      onClick={() => navigate('/eklaim/data-klaim?status=set_claim_data')}
                    >
                      <Clock className="h-3 w-3 text-[var(--ink-3)]" />
                      <span className="font-mono font-semibold">{data.pending_actions.pending_grouper}</span> Grouper
                    </Button>
                  )}
                  {data.pending_actions.pending_final > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                      onClick={() => navigate('/eklaim/data-klaim?status=idrg_grouped')}
                    >
                      <CheckCircle2 className="h-3 w-3 text-[var(--ink-3)]" />
                      <span className="font-mono font-semibold">{data.pending_actions.pending_final}</span> Final
                    </Button>
                  )}
                  {data.pending_actions.pending_send > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                      onClick={() => navigate('/eklaim/data-klaim?status=claim_final')}
                    >
                      <Send className="h-3 w-3 text-[var(--ink-3)]" />
                      <span className="font-mono font-semibold">{data.pending_actions.pending_send}</span> Kirim
                    </Button>
                  )}
                </div>
              )}

              {/* Row 1: Daily Chart + Status Distribution + Jenis/Kelas */}
              <div className="grid grid-cols-1 divide-y divide-[var(--line)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Daily Tariff Bar Chart */}
                <div className="bg-[var(--canvas)] p-5 lg:col-span-6">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                        Tarif Harian (INA-CBG vs RS)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-3)]">Perbandingan nilai klaim harian sepanjang periode</p>
                    </div>
                  </div>
                  {dailyChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={dailyChartData} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                        <XAxis dataKey="day" fontSize={10} tickLine={false} axisLine={false} />
                        <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}jt`} />
                        <RechartsTooltip
                          formatter={(value: number, name: string) => [fmtCurrency(value), name]}
                          labelFormatter={(label) => `Tanggal ${label}`}
                          contentStyle={{ fontSize: 11, borderRadius: 6, borderColor: 'var(--line)' }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="inacbg" name="INA-CBG" fill="#0d7c5f" radius={[3, 3, 0, 0]} maxBarSize={18} />
                        <Bar dataKey="rs" name="Tarif RS" fill="#94a3b8" radius={[3, 3, 0, 0]} maxBarSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-[200px] items-center justify-center text-xs text-[var(--ink-3)]">
                      Belum ada transaksi klaim pada bulan ini
                    </div>
                  )}
                </div>

                {/* Status Distribution */}
                <div className="bg-[var(--canvas)] p-5 lg:col-span-4">
                  <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                    Distribusi Status
                  </h3>
                  {data.status_counts?.length > 0 ? (
                    <div className="space-y-2.5">
                      {data.status_counts.map((s) => {
                        const pct = data.total_claims > 0 ? Math.round((s.count / data.total_claims) * 100) : 0;
                        return (
                          <div key={s.status} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <Badge className={`rounded-[4px] px-1.5 py-0 text-[10px] font-semibold ${eklaimLocalStatusColors[s.status] || ''}`}>
                                {eklaimLocalStatusLabels[s.status] || s.status}
                              </Badge>
                              <span className="font-mono text-[11px] tabular-nums text-[var(--ink-2)]">
                                <strong className="text-[var(--ink)]">{s.count}</strong> ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--rail)]">
                              <div className="h-full rounded-full bg-[var(--wa)]" style={{ width: `${Math.max(pct, 3)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[var(--ink-3)]">Belum ada data status</p>
                  )}
                </div>

                {/* Jenis & Kelas Rawat */}
                <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]/50 lg:col-span-2">
                  <div className="p-4">
                    <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                      Jenis Rawat
                    </h3>
                    {data.jenis_rawat_counts?.length > 0 ? (
                      <div className="space-y-1.5">
                        {data.jenis_rawat_counts.map((j) => (
                          <div key={j.jenis_rawat} className="flex items-center justify-between text-xs">
                            <span className="text-[var(--ink-2)]">{jenisLabel(j.jenis_rawat)}</span>
                            <span className="font-mono font-bold tabular-nums text-[var(--ink)]">{j.count}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--ink-3)]">-</p>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                      Kelas Rawat
                    </h3>
                    {data.kelas_rawat_counts?.length > 0 ? (
                      <div className="space-y-1.5">
                        {data.kelas_rawat_counts.map((k) => (
                          <div key={k.kelas_rawat} className="flex items-center justify-between text-xs">
                            <span className="text-[var(--ink-2)]">{kelasLabel(k.kelas_rawat)}</span>
                            <span className="font-mono font-bold tabular-nums text-[var(--ink)]">{k.count}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--ink-3)]">-</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 2: Top INA-CBG + Recent Claims */}
              <div className="grid grid-cols-1 divide-y divide-[var(--line)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                {/* Top INA-CBG */}
                <div className="bg-[var(--canvas)] p-5">
                  <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                    Top Kode INA-CBG
                  </h3>
                  {data.top_cbg?.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[var(--line)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                            <th className="pb-2 text-left">#</th>
                            <th className="pb-2 text-left">Kode</th>
                            <th className="pb-2 text-left">Deskripsi</th>
                            <th className="pb-2 text-right">Jml</th>
                            <th className="pb-2 text-right">Total Tarif</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line)]">
                          {data.top_cbg.map((cbg, i) => (
                            <tr key={cbg.cbg_code} className="hover:bg-[var(--subtle)]/50">
                              <td className="py-2 font-mono text-[var(--ink-3)]">{i + 1}</td>
                              <td className="py-2 pr-2 font-mono font-semibold text-[var(--wa)]">{cbg.cbg_code}</td>
                              <td className="max-w-[220px] truncate py-2 pr-2 text-[var(--ink)]" title={cbg.cbg_description}>
                                {cbg.cbg_description}
                              </td>
                              <td className="py-2 text-right font-mono tabular-nums text-[var(--ink)]">{cbg.count}</td>
                              <td className="py-2 pl-2 text-right font-mono font-semibold tabular-nums text-[var(--ink)]">
                                {fmtCurrency(cbg.total_tariff)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs text-[var(--ink-3)]">Belum ada data grouping INA-CBG</p>
                  )}
                </div>

                {/* Recent Claims */}
                <div className="bg-[var(--canvas)] p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                      Klaim Terbaru
                    </h3>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                      onClick={() => navigate('/eklaim/data-klaim')}
                    >
                      Semua Klaim <ArrowRight className="h-3 w-3" />
                    </Button>
                  </div>
                  {data.recent_claims?.length > 0 ? (
                    <div className="divide-y divide-[var(--line)]">
                      {data.recent_claims.map((claim) => (
                        <div
                          key={claim.id}
                          className="-mx-2 flex cursor-pointer items-center gap-3 rounded-[5px] px-2 py-2 transition-colors hover:bg-[var(--subtle)]"
                          onClick={() => navigate(`/eklaim/data-klaim/${claim.id}`)}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-xs font-semibold text-[var(--ink)]">{claim.nama_pasien}</span>
                              <Badge className={`rounded-[4px] px-1.5 py-0 text-[10px] font-semibold ${eklaimLocalStatusColors[claim.status] || ''}`}>
                                {eklaimLocalStatusLabels[claim.status] || claim.status}
                              </Badge>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-3)]">
                              <span className="font-mono text-[var(--ink-2)]">{claim.no_sep}</span>
                              <span>·</span>
                              <span>{fmtDate(claim.tgl_masuk)}</span>
                              {claim.inacbg_cbg_code && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono font-semibold text-[var(--ink)]">{claim.inacbg_cbg_code}</span>
                                  {claim.inacbg_tariff && (
                                    <span className="font-mono font-semibold text-[var(--wa)]">{fmtCurrency(claim.inacbg_tariff)}</span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs text-[var(--ink-3)]">Belum ada klaim pada bulan ini</p>
                  )}
                </div>
              </div>
            </TabsContent>

            {/* ================= TAB 2: KENDALI MUTU ================= */}
            <TabsContent value="kendali-mutu" className="mt-0 divide-y divide-[var(--line)]">
              {qcLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--ink-3)]" />
                </div>
              ) : (
                <>
                  {/* 6-Cell Indikator Mutu Hairline Grid */}
                  <div className="-mr-px grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 bg-[var(--canvas)]">
                    {[
                      {
                        title: 'BOR (Bed Occupancy Rate)',
                        desc: 'Tingkat hunian tempat tidur',
                        val: `${indicators?.bor?.toFixed(1) || 0}%`,
                        std: `Standar ${standards?.bor_min || 60}% – ${standards?.bor_max || 85}%`,
                        status: getIndicatorStatus(indicators?.bor || 0, standards?.bor_min, standards?.bor_max),
                        progress: Math.min(indicators?.bor || 0, 100),
                      },
                      {
                        title: 'ALOS (Average Length of Stay)',
                        desc: 'Rata-rata lama rawat inap',
                        val: `${indicators?.alos?.toFixed(1) || 0} hari`,
                        std: `Standar ${standards?.alos_min || 6} – ${standards?.alos_max || 9} hari`,
                        status: getIndicatorStatus(indicators?.alos || 0, standards?.alos_min, standards?.alos_max),
                      },
                      {
                        title: 'TOI (Turn Over Interval)',
                        desc: 'Interval pergantian pasien',
                        val: `${indicators?.toi?.toFixed(1) || 0} hari`,
                        std: `Standar ${standards?.toi_min || 1} – ${standards?.toi_max || 3} hari`,
                        status: getIndicatorStatus(indicators?.toi || 0, standards?.toi_min, standards?.toi_max),
                      },
                      {
                        title: 'BTO (Bed Turn Over)',
                        desc: 'Frekuensi pemakaian tempat tidur / tahun',
                        val: `${indicators?.bto?.toFixed(1) || 0}x`,
                        std: `Standar ${standards?.bto_min || 40} – ${standards?.bto_max || 50}x / tahun`,
                        status: getIndicatorStatus(indicators?.bto || 0, standards?.bto_min, standards?.bto_max),
                      },
                      {
                        title: 'NDR (Net Death Rate)',
                        desc: 'Angka kematian > 48 jam (per 1000)',
                        val: `${indicators?.ndr?.toFixed(1) || 0}‰`,
                        std: `Standar < ${standards?.ndr_max || 25}‰`,
                        status: getIndicatorStatus(indicators?.ndr || 0, undefined, standards?.ndr_max),
                      },
                      {
                        title: 'GDR (Gross Death Rate)',
                        desc: 'Angka kematian keseluruhan (per 1000)',
                        val: `${indicators?.gdr?.toFixed(1) || 0}‰`,
                        std: `Standar < ${standards?.gdr_max || 45}‰`,
                        status: getIndicatorStatus(indicators?.gdr || 0, undefined, standards?.gdr_max),
                      },
                    ].map((ind) => (
                      <div key={ind.title} className="border-b border-r border-[var(--line)] p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-bold text-[var(--ink)]">{ind.title}</h4>
                            <p className="text-[11px] text-[var(--ink-3)]">{ind.desc}</p>
                          </div>
                          <span className={cn('shrink-0 rounded-[4px] border px-2 py-0.5 text-[10px] font-semibold', indicatorPillClass(ind.status))}>
                            {indicatorLabel(ind.status)}
                          </span>
                        </div>
                        <div className="mt-3 flex items-baseline justify-between gap-2">
                          <span className="font-mono text-2xl font-bold tabular-nums text-[var(--ink)]">{ind.val}</span>
                          <span className="font-mono text-[11px] text-[var(--ink-3)]">{ind.std}</span>
                        </div>
                        {ind.progress !== undefined && (
                          <Progress value={ind.progress} className="mt-2.5 h-1.5" />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Statistik Periode Flush Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--line)] bg-[var(--subtle)]">
                    <div className="px-5 py-3">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Tempat Tidur</p>
                      <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--ink)]">{qualityMetrics?.total_beds || 0}</p>
                    </div>
                    <div className="px-5 py-3">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Pasien Keluar</p>
                      <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--ink)]">{qualityMetrics?.total_discharges || 0}</p>
                    </div>
                    <div className="px-5 py-3">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Hari Perawatan</p>
                      <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--ink)]">{qualityMetrics?.total_patient_days || 0}</p>
                    </div>
                    <div className="px-5 py-3">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Kematian</p>
                      <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--ink)]">{qualityMetrics?.total_deaths || 0}</p>
                    </div>
                  </div>

                  {/* Quality Trends Chart */}
                  <div className="bg-[var(--canvas)] p-5">
                    <div className="mb-3">
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                        Tren Indikator Mutu (BOR &amp; ALOS)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-3)]">Perkembangan bulanan BOR (%) dan ALOS (hari)</p>
                    </div>
                    <ResponsiveContainer width="100%" height={260}>
                      <LineChart data={qualityTrends}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                        <XAxis dataKey="period" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis fontSize={11} tickLine={false} axisLine={false} />
                        <RechartsTooltip contentStyle={{ fontSize: 11, borderRadius: 6, borderColor: 'var(--line)' }} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Line type="monotone" dataKey="bor" name="BOR (%)" stroke="#0d7c5f" strokeWidth={2} dot={{ r: 3 }} />
                        <Line type="monotone" dataKey="alos" name="ALOS (hari)" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </TabsContent>

            {/* ================= TAB 3: ANALISIS BIAYA ================= */}
            <TabsContent value="analisis-biaya" className="mt-0 divide-y divide-[var(--line)]">
              {qcLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-[var(--ink-3)]" />
                </div>
              ) : (
                <>
                  {/* 4-Column Cost KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--line)] bg-[var(--subtle)]">
                    <div className="px-5 py-3.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Cost Recovery Rate</p>
                      <p
                        className={cn(
                          'mt-1 font-mono text-2xl font-bold tabular-nums',
                          (costSummary?.cost_recovery_rate || 0) >= 100 ? 'text-[var(--wa)]' : 'text-destructive'
                        )}
                      >
                        {costSummary?.cost_recovery_rate?.toFixed(1) || 0}%
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">Target ideal ≥ 100%</p>
                    </div>

                    <div className="px-5 py-3.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Saldo Bersih</p>
                      <p
                        className={cn(
                          'mt-1 font-mono text-xl font-bold tabular-nums',
                          (costSummary?.net_balance || 0) >= 0 ? 'text-[var(--wa)]' : 'text-destructive'
                        )}
                      >
                        {(costSummary?.net_balance || 0) >= 0 ? '+' : ''}
                        {fmtQcCurrency(costSummary?.net_balance || 0)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                        {costSummary?.surplus_cases || 0} surplus · {costSummary?.deficit_cases || 0} defisit
                      </p>
                    </div>

                    <div className="px-5 py-3.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Klaim Tertunda</p>
                      <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--ink)]">
                        {pendingClaims?.total_pending_claims || 0}
                        <span className="ml-1.5 text-xs font-normal text-[var(--ink-3)]">
                          ({fmtQcCurrency(pendingClaims?.total_pending_amount || 0)})
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                        Terlama: {pendingClaims?.oldest_pending_days || 0} hari
                      </p>
                    </div>

                    <div className="px-5 py-3.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Rasio Biaya Obat</p>
                      <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[var(--ink)]">
                        {costSummary?.drug_cost_ratio?.toFixed(1) || 0}%
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">Standar ideal 20–30%</p>
                    </div>
                  </div>

                  {/* Charts Split */}
                  <div className="grid grid-cols-1 divide-y divide-[var(--line)] lg:grid-cols-2 lg:divide-x lg:divide-y-0 bg-[var(--canvas)]">
                    <div className="p-5">
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                        Perbandingan Biaya Aktual vs Klaim BPJS
                      </h3>
                      <p className="mb-3 text-[11px] text-[var(--ink-3)]">
                        Surplus: {fmtQcCurrency(costSummary?.total_surplus || 0)} · Defisit: -{fmtQcCurrency(costSummary?.total_deficit || 0)}
                      </p>
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart
                          data={[
                            { name: 'Biaya Aktual', value: costSummary?.total_actual_cost || 0 },
                            { name: 'Klaim BPJS', value: costSummary?.total_claim_amount || 0 },
                          ]}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                          <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1_000_000).toFixed(0)}jt`} />
                          <RechartsTooltip
                            formatter={(value: number) => fmtQcCurrency(value)}
                            contentStyle={{ fontSize: 11, borderRadius: 6, borderColor: 'var(--line)' }}
                          />
                          <Bar dataKey="value" fill="#0d7c5f" radius={[4, 4, 0, 0]} maxBarSize={64} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="p-5">
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                        Distribusi Biaya per Kategori
                      </h3>
                      <p className="mb-3 text-[11px] text-[var(--ink-3)]">Komposisi biaya aktual berdasarkan kategori layanan</p>
                      {costByCategory && costByCategory.length > 0 ? (
                        <ResponsiveContainer width="100%" height={220}>
                          <PieChart>
                            <Pie
                              data={costByCategory}
                              cx="50%"
                              cy="50%"
                              innerRadius={48}
                              outerRadius={78}
                              paddingAngle={2}
                              dataKey="amount"
                              nameKey="category"
                              label={({ category, percentage }) => `${category} ${percentage?.toFixed(0) || 0}%`}
                              labelLine={false}
                            >
                              {costByCategory.map((_, i) => (
                                <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                              ))}
                            </Pie>
                            <RechartsTooltip
                              formatter={(value: number) => fmtQcCurrency(value)}
                              contentStyle={{ fontSize: 11, borderRadius: 6, borderColor: 'var(--line)' }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-[220px] items-center justify-center text-xs text-[var(--ink-3)]">
                          Belum ada distribusi biaya kategori
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Top Loss Cases Table */}
                  <div className="bg-[var(--canvas)] p-5 space-y-3">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                        <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
                        Kasus dengan Selisih Defisit Terbesar
                      </h3>
                      <p className="text-[11px] text-[var(--ink-3)]">Kasus BPJS dengan biaya aktual melebihi tarif INA-CBG</p>
                    </div>
                    <div className="overflow-x-auto rounded-[6px] border border-[var(--line)]">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-[var(--subtle)]">
                            <TableHead className="text-[10.5px] uppercase tracking-wider">No. Billing</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">Pasien</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">Diagnosis</TableHead>
                            <TableHead className="text-right text-[10.5px] uppercase tracking-wider">Biaya Aktual</TableHead>
                            <TableHead className="text-right text-[10.5px] uppercase tracking-wider">Tarif INA-CBG</TableHead>
                            <TableHead className="text-right text-[10.5px] uppercase tracking-wider">Selisih</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">LOS</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">Alasan</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {!topLossCases || topLossCases.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={8} className="py-8 text-center text-xs text-[var(--ink-3)]">
                                Tidak ada kasus defisit pada periode ini
                              </TableCell>
                            </TableRow>
                          ) : (
                            topLossCases.map((c) => (
                              <TableRow key={c.id}>
                                <TableCell className="font-mono text-xs">{c.billing_number}</TableCell>
                                <TableCell>
                                  <p className="text-xs font-semibold text-[var(--ink)]">{c.patient_name || '-'}</p>
                                  <p className="font-mono text-[11px] text-[var(--ink-3)]">{c.mrn}</p>
                                </TableCell>
                                <TableCell className="max-w-[200px] truncate text-xs">{c.diagnosis || '-'}</TableCell>
                                <TableCell className="text-right font-mono text-xs font-medium tabular-nums">
                                  {fmtQcCurrency(c.actual_cost)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums">
                                  {fmtQcCurrency(c.inacbg_tariff)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs font-semibold tabular-nums text-destructive">
                                  -{fmtQcCurrency(Math.abs(c.difference))}
                                  <span className="ml-1 font-normal text-[var(--ink-3)]">
                                    ({c.difference_percent?.toFixed(1) || 0}%)
                                  </span>
                                </TableCell>
                                <TableCell className="font-mono text-xs">{c.los} hr</TableCell>
                                <TableCell>
                                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 text-[11px]">
                                    {c.loss_reason}
                                  </span>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* All Cost Cases Table */}
                  <div className="bg-[var(--canvas)] p-5 space-y-3">
                    <div>
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                        Daftar Kasus Analisis Biaya
                      </h3>
                      <p className="text-[11px] text-[var(--ink-3)]">20 kasus terbaru periode berjalan</p>
                    </div>
                    <div className="overflow-x-auto rounded-[6px] border border-[var(--line)]">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-[var(--subtle)]">
                            <TableHead className="text-[10.5px] uppercase tracking-wider">No. Billing</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">Pasien</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">Tipe</TableHead>
                            <TableHead className="text-right text-[10.5px] uppercase tracking-wider">Biaya</TableHead>
                            <TableHead className="text-right text-[10.5px] uppercase tracking-wider">Klaim</TableHead>
                            <TableHead className="text-right text-[10.5px] uppercase tracking-wider">Selisih</TableHead>
                            <TableHead className="text-[10.5px] uppercase tracking-wider">Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {!costCases || costCases.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="py-8 text-center text-xs text-[var(--ink-3)]">
                                Belum ada data analisis biaya
                              </TableCell>
                            </TableRow>
                          ) : (
                            costCases.slice(0, 20).map((c) => (
                              <TableRow key={c.id}>
                                <TableCell className="font-mono text-xs">{c.billing_number}</TableCell>
                                <TableCell>
                                  <p className="text-xs font-semibold text-[var(--ink)]">{c.patient_name || '-'}</p>
                                  <p className="font-mono text-[11px] text-[var(--ink-3)]">{c.mrn}</p>
                                </TableCell>
                                <TableCell>
                                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 text-[11px]">
                                    {qcVisitTypeLabel(c.visit_type)}
                                  </span>
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums">
                                  {fmtQcCurrency(c.actual_cost)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs tabular-nums">
                                  {fmtQcCurrency(c.inacbg_tariff)}
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
                                  <span className={c.difference >= 0 ? 'text-[var(--wa)]' : 'text-destructive'}>
                                    {c.difference >= 0 ? '+' : ''}
                                    {fmtQcCurrency(c.difference)}
                                  </span>
                                </TableCell>
                                <TableCell>
                                  <span
                                    className={cn(
                                      'rounded-[4px] border px-2 py-0.5 text-[10.5px] font-semibold',
                                      c.status === 'paid'
                                        ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                                        : 'border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)]'
                                    )}
                                  >
                                    {c.status === 'paid' ? 'Lunas' : c.status === 'pending' ? 'Pending' : c.status}
                                  </span>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </>
              )}
            </TabsContent>
          </>
        ) : null}
      </Tabs>
    </PageShell>
  );
}
