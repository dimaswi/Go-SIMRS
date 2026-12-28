import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bed,
  ChevronRight,
  Clock,
  DollarSign,
  LayoutGrid,
  Plus,
  RefreshCw,
  Stethoscope,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  dashboardApi,
  type BedMonitoringData,
  type DashboardCharts,
  type DashboardStats,
  type DashboardSummary,
} from '@/lib/api';
import { DashboardSkeleton } from '@/components/ui/page-skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuthStore } from '@/lib/store';
import { usePermission } from '@/hooks/usePermission';
import { setPageTitle } from '@/lib/page-title';
import { cn } from '@/lib/utils';
import {
  DASHBOARD_PERMISSION_GROUPS,
  DASHBOARD_WORKSPACES,
  type DashboardPermissionKey,
} from './config';

const formatCurrency = (value?: number): string => {
  const n = value || 0;
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)}jt`;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(n);
};

const formatNumber = (value?: number): string =>
  new Intl.NumberFormat('id-ID').format(value || 0);

const formatChartDate = (dateStr: string): string => {
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) {
      const parts = dateStr.split('-');
      return parts.length === 3 ? `${parts[2]}/${parts[1]}` : dateStr;
    }
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  } catch {
    return dateStr;
  }
};

const getVisitTypeLabel = (type: string): string => {
  const labels: Record<string, string> = {
    outpatient: 'Rawat Jalan',
    inpatient: 'Rawat Inap',
    emergency: 'IGD / UGD',
    consultation: 'Konsultasi',
    lab: 'Laboratorium',
    radiology: 'Radiologi',
    pharmacy: 'Farmasi',
    other: 'Lainnya',
  };
  return labels[type] || type;
};

const getPaymentMethodLabel = (method: string): string => {
  const labels: Record<string, string> = {
    cash: 'Umum / Tunai',
    bpjs: 'BPJS Kesehatan',
    insurance: 'Asuransi',
    company: 'Perusahaan',
  };
  return labels[method] || method;
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { hasAnyPermission, hasPermission } = usePermission();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [chartPeriod, setChartPeriod] = useState<'week' | 'month' | 'year'>('week');
  const [lastUpdated, setLastUpdated] = useState('');

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [charts, setCharts] = useState<DashboardCharts | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [bedMonitoring, setBedMonitoring] = useState<BedMonitoringData | null>(null);

  const permissionMatrix = useMemo<Record<DashboardPermissionKey, boolean>>(() => {
    return Object.entries(DASHBOARD_PERMISSION_GROUPS).reduce((acc, [key, perms]) => {
      acc[key as DashboardPermissionKey] = hasAnyPermission(perms);
      return acc;
    }, {} as Record<DashboardPermissionKey, boolean>);
  }, [hasAnyPermission]);

  const canShowSection = useCallback(
    (permissions: DashboardPermissionKey[]) =>
      permissions.some((p) => permissionMatrix[p]),
    [permissionMatrix]
  );

  const loadDashboardData = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) setRefreshing(true);
        const [statsRes, chartsRes, summaryRes, bedRes] = await Promise.all([
          dashboardApi.getStats(),
          dashboardApi.getCharts(chartPeriod),
          dashboardApi.getSummary(),
          dashboardApi.getBedMonitoring(),
        ]);
        if (statsRes.data.success) setStats(statsRes.data.data);
        if (chartsRes.data.success) setCharts(chartsRes.data.data);
        if (summaryRes.data.success) setSummary(summaryRes.data.data);
        if (bedRes.data.success) setBedMonitoring(bedRes.data.data);
        setLastUpdated(
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      } catch (error) {
        console.error('Failed to load dashboard data:', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [chartPeriod]
  );

  useEffect(() => {
    setPageTitle('Dashboard');
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (!loading) {
      dashboardApi
        .getCharts(chartPeriod)
        .then((res) => {
          if (res.data.success) setCharts(res.data.data);
        })
        .catch(() => {});
    }
  }, [chartPeriod, loading]);

  const registrationTrendData = useMemo(
    () =>
      charts?.registration_trends?.map((item) => ({
        date: formatChartDate(item.label),
        value: item.count,
      })) || [],
    [charts?.registration_trends]
  );

  const visitTypeData = useMemo(
    () =>
      charts?.visit_type_trends?.map((item) => ({
        name: getVisitTypeLabel(item.label),
        value: item.count,
      })) || [],
    [charts?.visit_type_trends]
  );

  const paymentMethodData = useMemo(
    () =>
      charts?.payment_method_trends?.map((item) => ({
        name: getPaymentMethodLabel(item.label),
        value: item.count,
      })) || [],
    [charts?.payment_method_trends]
  );

  const visitTypeTotal = useMemo(
    () => visitTypeData.reduce((sum, item) => sum + item.value, 0),
    [visitTypeData]
  );

  const paymentMethodTotal = useMemo(
    () => paymentMethodData.reduce((sum, item) => sum + item.value, 0),
    [paymentMethodData]
  );

  const accessibleWorkspaces = useMemo(
    () =>
      DASHBOARD_WORKSPACES.filter(
        (ws) => ws.href !== '/dashboard' && hasAnyPermission(ws.permissions)
      ).slice(0, 8),
    [hasAnyPermission]
  );

  const showFrontOffice = canShowSection(['frontOffice']);
  const showRooms = canShowSection(['rooms']);
  const showBilling = canShowSection(['billing']);
  const showPharmacy = canShowSection(['pharmacy']);
  const showProcedures = canShowSection(['procedures']);

  const bedOccupancy = bedMonitoring?.summary.occupancy_rate ?? stats?.bed_occupancy_rate ?? 0;
  const totalBeds = bedMonitoring?.summary.total_beds ?? stats?.total_beds ?? 0;
  const occupiedBeds = bedMonitoring?.summary.occupied_beds ?? stats?.occupied_beds ?? 0;
  const availableBeds = bedMonitoring?.summary.available_beds ?? stats?.available_beds ?? 0;
  const activeQueueCount = (stats?.visits_waiting || 0) + (stats?.visits_in_progress || 0);
  const regChange = summary?.today.registrations_change ?? 0;

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="w-full p-4 md:p-5 space-y-4">
      {/* Top Executive Workbench Container */}
      <div className="w-full border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] overflow-hidden shadow-none">
        {/* Header Bar */}
        <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--canvas)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
              <LayoutGrid className="size-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[13.5px] font-bold tracking-[-0.015em] text-[var(--ink)] truncate">
                Dashboard Operasional SIMRS
              </h1>
              <p className="text-[11.5px] text-[var(--ink-3)] font-mono flex flex-wrap items-center gap-1.5 mt-0.5">
                <span>{user?.full_name || user?.username}</span>
                {lastUpdated && (
                  <>
                    <span>•</span>
                    <span>Update: {lastUpdated}</span>
                  </>
                )}
                {refreshing && <RefreshCw className="size-3 animate-spin text-[var(--ink-3)] ml-1" />}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Select
              value={chartPeriod}
              onValueChange={(v) => setChartPeriod(v as 'week' | 'month' | 'year')}
            >
              <SelectTrigger className="h-8 w-[124px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week" className="text-xs">7 Hari Terakhir</SelectItem>
                <SelectItem value="month" className="text-xs">30 Hari Terakhir</SelectItem>
                <SelectItem value="year" className="text-xs">1 Tahun</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => loadDashboardData(true)}
              disabled={refreshing}
              title="Segarkan Data Dashboard"
            >
              <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
            </Button>

            {hasPermission('visits.view') && (
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/visits')}
                className="font-semibold"
              >
                <Stethoscope className="size-3.5 text-[var(--ink-3)]" />
                <span>Kunjungan</span>
              </Button>
            )}

            {hasPermission('registrations.create') && (
              <Button
                type="button"
                variant="brand"
                onClick={() => navigate('/registrations/create')}
                className="font-semibold"
              >
                <Plus className="size-3.5" />
                <span>Pendaftaran Baru</span>
              </Button>
            )}
          </div>
        </div>

        {/* Primary KPI Row (4-col workbench strip) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] border-b border-[var(--line)]">
          {showFrontOffice && (
            <div className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                <span>KUNJUNGAN HARI INI</span>
                <Users className="size-3.5 text-[var(--ink-3)]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-[var(--ink)] tabular-nums">
                  {formatNumber(stats?.registrations_today)}
                </span>
                {regChange !== 0 && (
                  <Badge variant={regChange > 0 ? 'success' : 'warning'}>
                    {regChange > 0 ? `+${regChange.toFixed(0)}%` : `${regChange.toFixed(0)}%`}
                  </Badge>
                )}
              </div>
              <p className="text-[11px] font-mono text-[var(--ink-3)]">
                RJ: {formatNumber(stats?.outpatient_today)} • RI: {formatNumber(stats?.inpatient_today)} • UGD: {formatNumber(stats?.emergency_today)}
              </p>
            </div>
          )}

          {showFrontOffice && (
            <div className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                <span>ANTRIAN &amp; PELAYANAN</span>
                <Clock className="size-3.5 text-[var(--ink-3)]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-[var(--ink)] tabular-nums">
                  {formatNumber(activeQueueCount)} Aktif
                </span>
                {(stats?.visits_waiting || 0) > 0 && (
                  <Badge variant="warning">
                    Tunggu: {stats?.visits_waiting}
                  </Badge>
                )}
              </div>
              <p className="text-[11px] font-mono text-[var(--ink-3)]">
                Dilayani: {formatNumber(stats?.visits_in_progress)} • Selesai hari ini: {formatNumber(stats?.visits_completed_today)}
              </p>
            </div>
          )}

          {showRooms && (
            <div className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                <span>UTILISASI BED (BOR)</span>
                <Bed className={cn('size-3.5', bedOccupancy >= 85 ? 'text-[var(--danger)]' : 'text-[var(--wa)]')} />
              </div>
              <div className="flex items-baseline gap-2">
                <span
                  className={cn(
                    'text-xl font-bold font-mono tabular-nums',
                    bedOccupancy >= 85
                      ? 'text-[var(--danger)]'
                      : bedOccupancy >= 65
                        ? 'text-[var(--warn-ink)]'
                        : 'text-[var(--wa)]'
                  )}
                >
                  {bedOccupancy.toFixed(1)}%
                </span>
                <span className="text-[11px] font-mono text-[var(--ink-2)]">
                  {occupiedBeds}/{totalBeds} bed
                </span>
              </div>
              <p className="text-[11px] font-mono text-[var(--ink-3)]">
                Tersedia: {formatNumber(availableBeds)} bed • Pasien RI: {formatNumber(stats?.current_inpatients)}
              </p>
            </div>
          )}

          {showBilling && (
            <div className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                <span>PENDAPATAN HARI INI</span>
                <DollarSign className="size-3.5 text-[var(--wa)]" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-[var(--ink)] tabular-nums">
                  {formatCurrency(stats?.revenue_today)}
                </span>
              </div>
              <p className="text-[11px] font-mono text-[var(--ink-3)]">
                Lunas: {formatNumber(stats?.paid_billings_today)} • Pending: {formatNumber(stats?.pending_billings)} ({formatCurrency(stats?.unpaid_billing_amount)})
              </p>
            </div>
          )}
        </div>

        {/* Operational Sub-Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] bg-[var(--subtle)] text-xs">
          <div className="px-4 py-3 space-y-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">
              ORDER FARMASI PENDING
            </span>
            <span className="font-mono font-bold text-[var(--ink)] tabular-nums">
              {showPharmacy ? `${formatNumber(stats?.pending_medicine_orders)} pending` : '-'}
              {showPharmacy && (
                <span className="font-normal text-[var(--ink-3)] ml-1.5">
                  ({formatNumber(stats?.medicine_orders_today)} hari ini)
                </span>
              )}
            </span>
          </div>

          <div className="px-4 py-3 space-y-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">
              ORDER LAB &amp; RADIOLOGI
            </span>
            <span className="font-mono font-bold text-[var(--staff-ink)] tabular-nums">
              {showProcedures
                ? `${formatNumber(stats?.pending_procedure_orders)} pending`
                : '-'}
              {showProcedures && (
                <span className="font-normal text-[var(--ink-3)] ml-1.5">
                  (Lab {formatNumber(stats?.lab_orders_today)} • Rad {formatNumber(stats?.radiology_orders_today)})
                </span>
              )}
            </span>
          </div>

          <div className="px-4 py-3 space-y-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">
              STOK OBAT MENIPIS
            </span>
            <span
              className={cn(
                'font-mono font-bold tabular-nums',
                (stats?.low_stock_medicines || 0) > 0 ? 'text-[var(--warn-ink)]' : 'text-[var(--wa)]'
              )}
            >
              {showPharmacy
                ? `${formatNumber(stats?.low_stock_medicines)} item`
                : '-'}
              {showPharmacy && (
                <span className="font-normal text-[var(--ink-3)] ml-1.5">
                  dari {formatNumber(stats?.total_medicines)} obat
                </span>
              )}
            </span>
          </div>

          <div className="px-4 py-3 space-y-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">
              TOTAL PASIEN TERDAFTAR
            </span>
            <span className="font-mono font-bold text-[var(--ink)] tabular-nums">
              {formatNumber(stats?.total_patients)}
              <span className="font-normal text-[var(--wa)] ml-1.5">
                +{formatNumber(stats?.new_patients_today)} baru
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Main 12-Column Workbench Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left 8 Columns: Trend Chart, Bed Table, Distribution */}
        <div className="lg:col-span-8 space-y-4">
          {/* Registration Trend Chart */}
          {showFrontOffice && (
            <div className="border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="size-4 text-[var(--wa)]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Tren Kunjungan Pasien
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[var(--ink-3)]">
                  {chartPeriod === 'week'
                    ? '7 Hari Terakhir'
                    : chartPeriod === 'month'
                      ? '30 Hari Terakhir'
                      : '12 Bulan Terakhir'}
                </span>
              </div>
              <div className="p-4 h-[230px]">
                {registrationTrendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={registrationTrendData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="wbVisitFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0e6f56" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#0e6f56" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: 'var(--ink-3)', fontFamily: '"JetBrains Mono", monospace' }}
                        axisLine={{ stroke: 'var(--line)' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: 'var(--ink-3)', fontFamily: '"JetBrains Mono", monospace' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--canvas)',
                          borderColor: 'var(--line-strong)',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontFamily: '"JetBrains Mono", monospace',
                          boxShadow: 'none',
                        }}
                        formatter={(val: any) => [`${formatNumber(Number(val))} pasien`, 'Kunjungan']}
                      />
                      <Area
                        type="monotone"
                        dataKey="value"
                        stroke="#0e6f56"
                        strokeWidth={2}
                        fill="url(#wbVisitFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs font-mono text-[var(--ink-3)]">
                    Belum ada data tren kunjungan pada periode ini.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bed Monitoring Table */}
          {showRooms && (
            <div className="border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bed className="size-4 text-[var(--wa)]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Ketersediaan Bed Rawat Inap per Ruangan
                  </h2>
                </div>
                <Link
                  to="/bed-monitoring"
                  className="text-xs font-mono text-[var(--ink-3)] hover:text-[var(--ink)] inline-flex items-center gap-0.5"
                >
                  <span>Monitoring Bed</span>
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[12px] border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--rail)] text-[var(--ink-2)] font-semibold uppercase text-[11px]">
                      <th className="h-9 px-3 text-left">Ruangan</th>
                      <th className="h-9 px-3 text-left">Kelas</th>
                      <th className="h-9 px-3 text-center">Terisi</th>
                      <th className="h-9 px-3 text-center">Kosong</th>
                      <th className="h-9 px-3 text-right">BOR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {(bedMonitoring?.rooms || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="h-16 text-center text-xs font-mono text-[var(--ink-3)]">
                          Belum ada data ruangan rawat inap.
                        </td>
                      </tr>
                    ) : (
                      (bedMonitoring?.rooms || []).slice(0, 8).map((room) => (
                        <tr
                          key={room.room_id}
                          className="h-[38px] even:bg-[var(--subtle)] hover:bg-[var(--hover)] transition-colors"
                        >
                          <td className="px-3 font-medium text-[var(--ink)] whitespace-nowrap">
                            {room.room_name}
                          </td>
                          <td className="px-3 text-[var(--ink-2)] whitespace-nowrap">
                            {room.room_class || '-'}
                          </td>
                          <td className="px-3 text-center font-mono text-[var(--ink)]">
                            {room.occupied_beds}/{room.total_beds}
                          </td>
                          <td className="px-3 text-center font-mono font-semibold text-[var(--wa)]">
                            {room.available_beds}
                          </td>
                          <td className="px-3 text-right whitespace-nowrap">
                            <Badge
                              variant={
                                room.occupancy_rate >= 85
                                  ? 'destructive'
                                  : room.occupancy_rate >= 65
                                    ? 'warning'
                                    : 'success'
                              }
                            >
                              {room.occupancy_rate.toFixed(0)}%
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Distribution Breakdown (Visit Types + Payment Methods) */}
          {showFrontOffice && (visitTypeData.length > 0 || paymentMethodData.length > 0) && (
            <div className="border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] overflow-hidden grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--line)]">
              <div className="p-4 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                  Distribusi Jenis Layanan
                </div>
                <div className="space-y-2.5">
                  {visitTypeData.slice(0, 5).map((item) => {
                    const pct = visitTypeTotal > 0 ? (item.value / visitTypeTotal) * 100 : 0;
                    return (
                      <div key={item.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--ink)] truncate pr-2">{item.name}</span>
                          <span className="font-mono text-[11px] text-[var(--ink-2)] shrink-0">
                            {formatNumber(item.value)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--rail)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--wa)]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                  Metode Pembayaran
                </div>
                <div className="space-y-2.5">
                  {paymentMethodData.slice(0, 5).map((item) => {
                    const pct = paymentMethodTotal > 0 ? (item.value / paymentMethodTotal) * 100 : 0;
                    return (
                      <div key={item.name} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--ink)] truncate pr-2">{item.name}</span>
                          <span className="font-mono text-[11px] text-[var(--ink-2)] shrink-0">
                            {formatNumber(item.value)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--rail)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--staff-ink)]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 4 Columns: Top Units/Doctors & Quick Access */}
        <div className="lg:col-span-4 space-y-4">
          {/* Top Rooms & Doctors */}
          {showFrontOffice && ((charts?.top_rooms?.length || 0) > 0 || (charts?.top_doctors?.length || 0) > 0) && (
            <div className="border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)] flex items-center gap-2">
                <Activity className="size-4 text-[var(--wa)]" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Unit &amp; Dokter Teraktif
                </h2>
              </div>

              {(charts?.top_rooms?.length || 0) > 0 && (
                <div className="divide-y divide-[var(--line)]">
                  <div className="px-4 py-2 bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Ruangan / Poliklinik
                  </div>
                  {(charts?.top_rooms || []).slice(0, 5).map((r) => (
                    <div key={r.room_id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--ink)] truncate">{r.room_name}</span>
                      <span className="font-mono font-semibold text-[var(--ink-2)] shrink-0">
                        {formatNumber(r.count)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {(charts?.top_doctors?.length || 0) > 0 && (
                <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                  <div className="px-4 py-2 bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Dokter / DPJP
                  </div>
                  {(charts?.top_doctors || []).slice(0, 5).map((d) => (
                    <div key={d.doctor_id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--ink)] truncate">{d.doctor_name}</span>
                      <span className="font-mono font-semibold text-[var(--ink-2)] shrink-0">
                        {formatNumber(d.count)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Access Rail (matching Estetika-Mata-Group) */}
          {accessibleWorkspaces.length > 0 && (
            <div className="border border-[var(--line)] rounded-[6px] bg-[var(--canvas)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--line)]">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Akses Cepat Modul
                </h2>
              </div>
              <div className="divide-y divide-[var(--line)]">
                {accessibleWorkspaces.map((ws) => {
                  const Icon = ws.icon;
                  return (
                    <button
                      key={ws.key}
                      type="button"
                      onClick={() => navigate(ws.href)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--hover)] text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="size-4 text-[var(--ink-2)] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ink)] truncate">
                            {ws.title}
                          </div>
                          <div className="text-[11px] text-[var(--ink-3)] truncate">
                            {ws.description}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="size-3.5 text-[var(--ink-3)] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
