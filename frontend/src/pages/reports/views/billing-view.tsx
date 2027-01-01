import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import { printApi, reportBillingApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  CHART_COLORS,
  exportReportTableToPdf,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  'daily-revenue': 'Pendapatan Harian',
  'by-payment': 'Pendapatan Per Cara Bayar',
  'by-room': 'Pendapatan Per Ruangan',
  'by-doctor': 'Pendapatan Per Dokter',
  receivables: 'Piutang Pasien',
  'aging-receivables': 'Aging Piutang',
  'by-item-type': 'Billing Per Tipe Item',
  'by-shift': 'Kasir Per Shift',
  'by-shift-unit': 'Pendapatan Per Unit',
};

export function BillingReportView({
  activeSubTab,
  startDate,
  endDate,
  showChart,
  refreshTick,
  onExportHandlersChange,
}: ReportViewSharedProps) {
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rawResp, setRawResp] = useState<any>(null);

  // Shift-specific state
  const [selectedCashierId, setSelectedCashierId] = useState('all');
  const [shiftPaymentMethod, setShiftPaymentMethod] = useState('all');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [shiftsList, setShiftsList] = useState<any[]>([]);
  const [shiftCashiers, setShiftCashiers] = useState<{ id: number; name: string }[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<number | null>(null);
  const [shiftReportType, setShiftReportType] = useState<'all' | 'cash' | 'non_cash' | 'otc_cash' | 'otc_non_cash'>('all');
  const [shiftUnitFilter, setShiftUnitFilter] = useState('all');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [shiftDepositData, setShiftDepositData] = useState<any>(null);
  const [shiftDepositError, setShiftDepositError] = useState<string | null>(null);
  const [loadingShiftDeposit, setLoadingShiftDeposit] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        if (activeSubTab === 'by-shift') {
          const res = await reportBillingApi.cashierShifts({
            cashier_id: selectedCashierId !== 'all' ? selectedCashierId : undefined,
            payment_method: shiftPaymentMethod !== 'all' ? shiftPaymentMethod : undefined,
            start_date: startDate,
            end_date: endDate,
          });
          if (!active) return;
          const list = Array.isArray(res?.data?.data) ? res.data.data : [];
          setShiftsList(list);
          setShiftCashiers(Array.isArray(res?.data?.cashiers) ? res.data.cashiers : []);
          if (list.length > 0) {
            setSelectedShiftId((prev) =>
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              prev && list.some((s: any) => s.shift_id === prev) ? prev : list[0].shift_id,
            );
          } else {
            setSelectedShiftId(null);
            setShiftDepositData(null);
          }
          return;
        }

        let res;
        switch (activeSubTab) {
          case 'daily-revenue':
            res = await reportBillingApi.dailyRevenue(startDate, endDate);
            break;
          case 'by-payment':
            res = await reportBillingApi.byPayment(startDate, endDate);
            break;
          case 'by-room':
            res = await reportBillingApi.byRoom(startDate, endDate);
            break;
          case 'by-doctor':
            res = await reportBillingApi.byDoctor(startDate, endDate);
            break;
          case 'receivables':
          case 'aging-receivables':
            res = await reportBillingApi.receivables();
            break;
          case 'by-item-type':
            res = await reportBillingApi.byItemType(startDate, endDate);
            break;
          case 'by-shift-unit':
            res = await reportBillingApi.byShiftUnit(startDate, endDate, selectedCashierId);
            break;
        }
        if (active) setRawResp(res?.data || null);
      } catch {
        if (active) setRawResp(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeSubTab, startDate, endDate, selectedCashierId, shiftPaymentMethod, refreshTick]);

  useEffect(() => {
    if (activeSubTab !== 'by-shift' || !selectedShiftId) return;
    let active = true;
    const loadDeposit = async () => {
      setLoadingShiftDeposit(true);
      setShiftDepositError(null);
      try {
        const res = await reportBillingApi.shiftDeposit(selectedShiftId, {
          report_type: shiftReportType,
          payment_method: shiftPaymentMethod,
          unit: shiftUnitFilter,
        });
        if (active) setShiftDepositData(res.data || null);
      } catch (err: unknown) {
        if (active) {
          setShiftDepositData(null);
          const msg =
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (err as any)?.response?.data?.error ||
            (err as Error)?.message ||
            'Gagal memuat laporan setoran shift.';
          setShiftDepositError(msg);
        }
      } finally {
        if (active) setLoadingShiftDeposit(false);
      }
    };
    void loadDeposit();
    return () => {
      active = false;
    };
  }, [activeSubTab, selectedShiftId, shiftReportType, shiftPaymentMethod, shiftUnitFilter]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = useMemo(
    () => (Array.isArray(rawResp?.data) ? rawResp.data : Array.isArray(rawResp) ? rawResp : []),
    [rawResp],
  );
  const summary = rawResp?.summary || null;

  const receivableAgingRows = useMemo(() => {
    const buckets = [
      { bucket: '0-30 Hari', jumlah_billing: 0, total_piutang: 0 },
      { bucket: '31-60 Hari', jumlah_billing: 0, total_piutang: 0 },
      { bucket: '61-90 Hari', jumlah_billing: 0, total_piutang: 0 },
      { bucket: '> 90 Hari', jumlah_billing: 0, total_piutang: 0 },
    ];
    rows.forEach((row) => {
      const umur = Number(row?.umur_hari ?? 0);
      const nominal = Number(row?.sisa_piutang ?? 0);
      const target =
        umur <= 30 ? buckets[0] : umur <= 60 ? buckets[1] : umur <= 90 ? buckets[2] : buckets[3];
      target.jumlah_billing += 1;
      target.total_piutang += nominal;
    });
    return buckets;
  }, [rows]);

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'daily-revenue':
        return {
          columns: [
            { key: 'tanggal', label: 'Tanggal' },
            { key: 'total_tagihan', label: 'Tagihan', align: 'right', format: formatCurrency },
            { key: 'total_bayar', label: 'Bayar', align: 'right', format: formatCurrency },
            { key: 'total_piutang', label: 'Piutang', align: 'right', format: formatCurrency },
            { key: 'jumlah_billing', label: 'Billing', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'by-payment':
        return {
          columns: [
            { key: 'metode_bayar', label: 'Metode' },
            { key: 'jumlah', label: 'Transaksi', align: 'right', format: formatNumber },
            { key: 'total_tagihan', label: 'Tagihan', align: 'right', format: formatCurrency },
            { key: 'total_bayar', label: 'Bayar', align: 'right', format: formatCurrency },
          ],
          tableRows: rows,
        };
      case 'by-room':
        return {
          columns: [
            { key: 'nama_ruangan', label: 'Ruangan' },
            { key: 'service_type', label: 'Layanan' },
            { key: 'jumlah', label: 'Transaksi', align: 'right', format: formatNumber },
            { key: 'total_tagihan', label: 'Tagihan', align: 'right', format: formatCurrency },
            { key: 'total_bayar', label: 'Bayar', align: 'right', format: formatCurrency },
          ],
          tableRows: rows,
        };
      case 'by-doctor':
        return {
          columns: [
            { key: 'nama_dokter', label: 'Dokter', wrap: true },
            { key: 'spesialisasi', label: 'Spesialisasi' },
            { key: 'jumlah', label: 'Transaksi', align: 'right', format: formatNumber },
            { key: 'total_tagihan', label: 'Tagihan', align: 'right', format: formatCurrency },
            { key: 'total_bayar', label: 'Bayar', align: 'right', format: formatCurrency },
          ],
          tableRows: rows,
        };
      case 'receivables':
        return {
          columns: [
            { key: 'billing_number', label: 'No Billing' },
            { key: 'nama_pasien', label: 'Pasien', wrap: true },
            { key: 'no_rm', label: 'No RM' },
            { key: 'metode_bayar', label: 'Metode' },
            { key: 'total_tagihan', label: 'Tagihan', align: 'right', format: formatCurrency },
            { key: 'total_bayar', label: 'Bayar', align: 'right', format: formatCurrency },
            { key: 'sisa_piutang', label: 'Sisa Piutang', align: 'right', format: formatCurrency },
            { key: 'tgl_billing', label: 'Tanggal' },
            { key: 'umur_hari', label: 'Umur (Hr)', align: 'right', format: formatNumber, summary: 'none' },
            { key: 'status', label: 'Status' },
          ],
          tableRows: rows,
        };
      case 'aging-receivables':
        return {
          columns: [
            { key: 'bucket', label: 'Umur Piutang' },
            { key: 'jumlah_billing', label: 'Jumlah Billing', align: 'right', format: formatNumber },
            { key: 'total_piutang', label: 'Total Piutang', align: 'right', format: formatCurrency },
          ],
          tableRows: receivableAgingRows,
        };
      case 'by-item-type':
        return {
          columns: [
            { key: 'item_type', label: 'Tipe Item' },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
            { key: 'total_nilai', label: 'Total Nilai', align: 'right', format: formatCurrency },
          ],
          tableRows: rows,
        };
      case 'by-shift-unit':
        return {
          columns: [
            { key: 'nama_unit', label: 'Ruangan', width: '1.5fr' },
            { key: 'administrasi', label: 'Admin', align: 'right', format: formatCurrency },
            { key: 'sarana', label: 'Sarana', align: 'right', format: formatCurrency },
            { key: 'bhp', label: 'BHP', align: 'right', format: formatCurrency },
            { key: 'dokter_operator', label: 'Dr. Op', align: 'right', format: formatCurrency },
            { key: 'dokter_anastesi', label: 'Dr. Anast', align: 'right', format: formatCurrency },
            { key: 'dokter_lainnya', label: 'Dr. Lain', align: 'right', format: formatCurrency },
            { key: 'penata_anastesi', label: 'Penata', align: 'right', format: formatCurrency },
            { key: 'paramedis', label: 'Paramedis', align: 'right', format: formatCurrency },
            { key: 'non_medis', label: 'Non Medis', align: 'right', format: formatCurrency },
            { key: 'kamar', label: 'Kamar', align: 'right', format: formatCurrency },
            { key: 'total', label: 'Total', align: 'right', format: formatCurrency },
          ],
          tableRows: rows,
        };
      default:
        return { columns: [], tableRows: [] };
    }
  }, [activeSubTab, rows, receivableAgingRows]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => tableRows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'by-shift') {
      if (!shiftDepositData?.summary) return [];
      const s = shiftDepositData.summary;
      return [
        { label: 'Total Tagihan', value: formatCurrency(s.total_tagihan) },
        { label: 'Total Jaminan', value: formatCurrency(s.total_jaminan) },
        { label: 'Total Non Tunai', value: formatCurrency(s.total_non_tunai) },
        { label: 'Total Penerimaan', value: formatCurrency(s.total_penerimaan), tone: 'good' },
      ];
    }
    if (activeSubTab === 'daily-revenue') {
      return [
        { label: 'Total Tagihan', value: formatCurrency(summary?.total_tagihan ?? sumKey('total_tagihan')) },
        { label: 'Total Terbayar', value: formatCurrency(summary?.total_bayar ?? sumKey('total_bayar')), tone: 'good' },
        { label: 'Total Piutang', value: formatCurrency(summary?.total_piutang ?? sumKey('total_piutang')), tone: 'warning' },
        { label: 'Jumlah Billing', value: formatNumber(sumKey('jumlah_billing')) },
      ];
    }
    if (activeSubTab === 'receivables' || activeSubTab === 'aging-receivables') {
      const totalPiutang = activeSubTab === 'receivables' ? sumKey('sisa_piutang') : sumKey('total_piutang');
      const totalCount = activeSubTab === 'receivables' ? tableRows.length : sumKey('jumlah_billing');
      return [
        { label: 'Total Piutang Aktif', value: formatCurrency(totalPiutang), tone: totalPiutang > 0 ? 'warning' : 'good' },
        { label: 'Jumlah Billing Piutang', value: formatNumber(totalCount) },
      ];
    }
    if (activeSubTab === 'by-item-type') {
      return [
        { label: 'Total Nilai Item', value: formatCurrency(sumKey('total_nilai')), tone: 'good' },
        { label: 'Total Item', value: formatNumber(sumKey('jumlah')) },
      ];
    }
    if (activeSubTab === 'by-shift-unit') {
      return [
        { label: 'Total Pendapatan Unit', value: formatCurrency(sumKey('total')), tone: 'good' },
        { label: 'Unit Aktif', value: formatNumber(tableRows.length) },
      ];
    }
    return [
      { label: 'Total Tagihan', value: formatCurrency(sumKey('total_tagihan')) },
      { label: 'Total Terbayar', value: formatCurrency(sumKey('total_bayar')), tone: 'good' },
      { label: 'Total Transaksi', value: formatNumber(sumKey('jumlah')) },
    ];
  }, [activeSubTab, tableRows, summary, shiftDepositData]);

  const subtitle =
    activeSubTab === 'receivables' || activeSubTab === 'aging-receivables'
      ? 'Snapshot piutang saat ini'
      : `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Keuangan - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading: loading || loadingShiftDeposit,
      onExcel: () => {
        if (activeSubTab === 'by-shift' && selectedShiftId) {
          return reportBillingApi.exportShiftDepositExcel(selectedShiftId, {
            report_type: shiftReportType,
            payment_method: shiftPaymentMethod,
            unit: shiftUnitFilter,
          });
        }
        return reportBillingApi.exportExcel(
          activeSubTab === 'aging-receivables' ? 'receivables' : activeSubTab,
          startDate,
          endDate,
          activeSubTab === 'by-shift-unit' && selectedCashierId !== 'all'
            ? { cashier_id: selectedCashierId }
            : undefined,
        );
      },
      onPdf: () => {
        if (activeSubTab === 'by-shift') {
          if (!selectedShiftId) return;
          printApi.cashierShiftReport(selectedShiftId, {
            report_type: shiftReportType,
            payment_method: shiftPaymentMethod,
            unit: shiftUnitFilter,
          });
          return;
        }
        exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: tableRows });
      },
      onPrint:
        activeSubTab === 'by-shift'
          ? () => {
              if (!selectedShiftId) return;
              printApi.cashierShiftReport(selectedShiftId, {
                report_type: shiftReportType,
                payment_method: shiftPaymentMethod,
                unit: shiftUnitFilter,
              });
            }
          : () => printReportTable({ title: reportTitle, subtitle, columns, data: tableRows }),
    });
  }, [
    activeSubTab,
    startDate,
    endDate,
    selectedCashierId,
    selectedShiftId,
    shiftReportType,
    shiftPaymentMethod,
    shiftUnitFilter,
    loading,
    loadingShiftDeposit,
    columns,
    tableRows,
    reportTitle,
    subtitle,
    onExportHandlersChange,
  ]);

  if (activeSubTab === 'by-shift') {
    return (
      <div>
        <ReportKpiStrip items={kpiItems} />
        <div className="flex flex-col lg:flex-row min-h-[500px] divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)]">
          {/* Left: Shift list */}
          <div className="w-full lg:w-[270px] shrink-0 flex flex-col bg-[var(--subtle)]">
            <div className="p-3 space-y-2 border-b border-[var(--line)]">
              <Select value={shiftPaymentMethod} onValueChange={setShiftPaymentMethod}>
                <SelectTrigger className="h-8 text-xs bg-[var(--canvas)] rounded-[5px]">
                  <SelectValue placeholder="Cara Bayar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Cara Bayar</SelectItem>
                  <SelectItem value="cash">Umum / Tunai</SelectItem>
                  <SelectItem value="bpjs">BPJS Kesehatan</SelectItem>
                  <SelectItem value="insurance">Asuransi</SelectItem>
                </SelectContent>
              </Select>
              <Select value={selectedCashierId} onValueChange={setSelectedCashierId}>
                <SelectTrigger className="h-8 text-xs bg-[var(--canvas)] rounded-[5px]">
                  <SelectValue placeholder="Semua Kasir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kasir</SelectItem>
                  {shiftCashiers.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 overflow-y-auto max-h-[560px] divide-y divide-[var(--line)]">
              {loading ? (
                <div className="flex items-center justify-center py-8 text-xs text-[var(--ink-3)] gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat shift...
                </div>
              ) : shiftsList.length === 0 ? (
                <div className="p-4 text-center text-xs text-[var(--ink-3)]">
                  Tidak ada shift kasir pada periode ini.
                </div>
              ) : (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                shiftsList.map((s: any) => {
                  const isSelected = selectedShiftId === s.shift_id;
                  return (
                    <button
                      key={s.shift_id}
                      type="button"
                      onClick={() => {
                        setSelectedShiftId(s.shift_id);
                        setShiftUnitFilter('all');
                      }}
                      className={cn(
                        'w-full text-left px-3 py-2.5 transition-colors flex items-start justify-between gap-2',
                        isSelected
                          ? 'bg-[var(--wa-tint)] border-l-2 border-l-[var(--wa)]'
                          : 'hover:bg-[var(--hover)]',
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-bold text-[var(--ink)]">Shift #{s.shift_id}</div>
                        <div className="text-[11px] font-medium text-[var(--ink-2)] truncate">{s.nama_kasir}</div>
                        <div className="text-[10px] font-mono text-[var(--ink-3)]">{s.waktu_mulai}</div>
                        <div className="text-[10px] font-mono text-[var(--ink-3)]">
                          {s.waktu_selesai || 'Masih Aktif'}
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-[11px] font-medium shrink-0',
                          s.status === 'active' ? 'text-[var(--wa)]' : 'text-[var(--ink-3)]',
                        )}
                      >
                        {s.status === 'active' ? 'Buka' : 'Tutup'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Shift deposit breakdown */}
          <div className="flex-1 min-w-0 flex flex-col bg-[var(--canvas)]">
            <div className="border-b border-[var(--line)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[var(--subtle)]">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { value: 'all', label: 'Setoran Per Pasien' },
                  { value: 'cash', label: 'Penerimaan Tunai' },
                  { value: 'non_cash', label: 'Non Tunai' },
                  { value: 'otc_cash', label: 'Apotek Tunai' },
                  { value: 'otc_non_cash', label: 'Apotek Non Tunai' },
                ].map((rt) => (
                  <Button
                    key={rt.value}
                    type="button"
                    size="sm"
                    variant={shiftReportType === rt.value ? 'brand' : 'outline'}
                    className="h-7 text-[11px] px-2.5 rounded-[5px]"
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    onClick={() => setShiftReportType(rt.value as any)}
                  >
                    {rt.label}
                  </Button>
                ))}
              </div>
              {Array.isArray(shiftDepositData?.units) && shiftDepositData.units.length > 0 && (
                <Select value={shiftUnitFilter} onValueChange={setShiftUnitFilter}>
                  <SelectTrigger className="h-7 w-[180px] text-xs bg-background">
                    <SelectValue placeholder="Semua Unit" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Unit</SelectItem>
                    {shiftDepositData.units.map((u: string) => (
                      <SelectItem key={u} value={u}>
                        {u}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {loadingShiftDeposit ? (
              <div className="flex items-center justify-center py-14 text-xs text-muted-foreground gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Memuat laporan setoran shift...
              </div>
            ) : shiftDepositError ? (
              <div className="py-14 text-center text-xs text-destructive">{shiftDepositError}</div>
            ) : !shiftDepositData ? (
              <div className="py-14 text-center text-xs text-muted-foreground">
                Pilih shift kasir di sebelah kiri untuk melihat rincian setoran.
              </div>
            ) : (
              <div className="p-4 space-y-4 text-xs">
                <div className="border-b border-dashed border-border pb-3 space-y-0.5">
                  <div className="text-sm font-bold">{shiftDepositData.title}</div>
                  <div className="text-[11px] font-mono text-muted-foreground">
                    PERIODE: {shiftDepositData.shift?.waktu_mulai} s/d {shiftDepositData.shift?.waktu_selesai}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Kasir: </span>
                    <span className="font-semibold">{shiftDepositData.shift?.nama_kasir}</span>
                  </div>
                </div>

                {!shiftDepositData.groups || shiftDepositData.groups.length === 0 ? (
                  <div className="py-10 text-center text-xs text-muted-foreground border border-dashed border-border rounded-md">
                    Tidak ada transaksi pembayaran pada shift dan filter ini.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {shiftDepositData.groups.map((grp: any, gIdx: number) => (
                      <div key={gIdx} className="space-y-1.5">
                        <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                          <span>
                            <span className="text-muted-foreground">Unit: </span>
                            <span className="font-semibold">{grp.unit_name}</span>
                          </span>
                          <span>
                            <span className="text-muted-foreground">Tanggal: </span>
                            <span>{grp.tanggal}</span>
                          </span>
                          <span>
                            <span className="text-muted-foreground">Cara Bayar: </span>
                            <span>{grp.cara_bayar}</span>
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs border-collapse border border-border">
                            <thead>
                              <tr className="bg-muted/50 border-b border-border">
                                <th className="border border-border px-2 py-1.5 text-center w-9">No</th>
                                <th className="border border-border px-2 py-1.5 text-left">Nopen/No.RM</th>
                                <th className="border border-border px-2 py-1.5 text-left">Nama Pasien</th>
                                <th className="border border-border px-2 py-1.5 text-right">Tagihan</th>
                                <th className="border border-border px-2 py-1.5 text-right">Jaminan</th>
                                <th className="border border-border px-2 py-1.5 text-right">Non Tunai</th>
                                <th className="border border-border px-2 py-1.5 text-right">Piutang</th>
                                <th className="border border-border px-2 py-1.5 text-right">Discount</th>
                                <th className="border border-border px-2 py-1.5 text-right">Penerimaan</th>
                              </tr>
                            </thead>
                            <tbody>
                              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                              {grp.items.map((it: any, idx: number) => (
                                <tr key={idx} className="hover:bg-muted/30">
                                  <td className="border border-border/70 px-2 py-1 text-center">{idx + 1}</td>
                                  <td className="border border-border/70 px-2 py-1 font-mono">{it.nopen_norm}</td>
                                  <td className="border border-border/70 px-2 py-1">{it.nama_pasien}</td>
                                  <td className="border border-border/70 px-2 py-1 text-right tabular-nums">{formatNumber(it.tagihan)}</td>
                                  <td className="border border-border/70 px-2 py-1 text-right tabular-nums">{formatNumber(it.jaminan)}</td>
                                  <td className="border border-border/70 px-2 py-1 text-right tabular-nums">{formatNumber(it.non_tunai)}</td>
                                  <td className="border border-border/70 px-2 py-1 text-right tabular-nums">{formatNumber(it.piutang)}</td>
                                  <td className="border border-border/70 px-2 py-1 text-right tabular-nums">{formatNumber(it.discount)}</td>
                                  <td className="border border-border/70 px-2 py-1 text-right tabular-nums font-medium">{formatNumber(it.penerimaan)}</td>
                                </tr>
                              ))}
                              <tr className="bg-muted/40 font-semibold">
                                <td colSpan={3} className="border border-border px-2 py-1.5 text-right">Sub Total:</td>
                                <td className="border border-border px-2 py-1.5 text-right tabular-nums">{formatNumber(grp.tagihan)}</td>
                                <td className="border border-border px-2 py-1.5 text-right tabular-nums">{formatNumber(grp.jaminan)}</td>
                                <td className="border border-border px-2 py-1.5 text-right tabular-nums">{formatNumber(grp.non_tunai)}</td>
                                <td className="border border-border px-2 py-1.5 text-right tabular-nums">{formatNumber(grp.piutang)}</td>
                                <td className="border border-border px-2 py-1.5 text-right tabular-nums">{formatNumber(grp.discount)}</td>
                                <td className="border border-border px-2 py-1.5 text-right tabular-nums">{formatNumber(grp.penerimaan)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && tableRows.length > 0 && (
        <>
          {activeSubTab === 'daily-revenue' && (
            <ReportChartCard title="Tren Pendapatan Harian">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000000).toFixed(0)}jt`} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} formatter={(v: number) => formatCurrency(v)} />
                  <Bar dataKey="total_tagihan" fill="#2563eb" name="Tagihan" />
                  <Bar dataKey="total_bayar" fill="#0f766e" name="Bayar" />
                  <Bar dataKey="total_piutang" fill="#dc2626" name="Piutang" />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-payment' && (
            <ReportChartCard title="Proporsi Pendapatan Per Cara Bayar">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={tableRows} cx="50%" cy="50%" innerRadius={48} outerRadius={84} dataKey="total_tagihan" nameKey="metode_bayar">
                    {tableRows.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} formatter={(v: number) => formatCurrency(v)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {(activeSubTab === 'by-room' || activeSubTab === 'by-doctor' || activeSubTab === 'by-item-type') && (
            <ReportChartCard title={`Top ${SUB_LABELS[activeSubTab]}`}>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={tableRows.slice(0, 12)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000000).toFixed(0)}jt`} />
                  <YAxis
                    dataKey={
                      activeSubTab === 'by-room'
                        ? 'nama_ruangan'
                        : activeSubTab === 'by-doctor'
                          ? 'nama_dokter'
                          : 'item_type'
                    }
                    type="category"
                    width={150}
                    tick={{ fontSize: 11 }}
                  />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} formatter={(v: number) => formatCurrency(v)} />
                  <Bar
                    dataKey={activeSubTab === 'by-item-type' ? 'total_nilai' : 'total_tagihan'}
                    fill="#2563eb"
                    name="Nominal"
                  />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'aging-receivables' && (
            <ReportChartCard title="Distribusi Aging Piutang">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000000).toFixed(0)}jt`} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} formatter={(v: number) => formatCurrency(v)} />
                  <Bar dataKey="total_piutang" fill="#d97706" name="Total Piutang" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}
        </>
      )}

      <ReportDataTable columns={columns} data={tableRows} loading={loading} />
    </div>
  );
}
