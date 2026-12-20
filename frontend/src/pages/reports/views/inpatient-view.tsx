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
import { reportInpatientApi } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  aggregateByKey,
  CHART_COLORS,
  exportReportTableToPdf,
  formatDecimal,
  formatDisplayDate,
  formatNumber,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  indicators: 'Indikator BOR/ALOS/BTO/TOI',
  census: 'Sensus Tempat Tidur',
  list: 'Daftar Pasien Rawat Inap',
  'by-payment': 'Rawat Inap Per Cara Bayar',
  'by-room': 'Rawat Inap Per Ruangan',
};

function IndicatorCard({
  label,
  value,
  standard,
  status,
}: {
  label: string;
  value: string;
  standard: string;
  status?: 'good' | 'warning' | 'bad';
}) {
  return (
    <div className="bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
        {status ? (
          <Badge
            variant={status === 'good' ? 'default' : status === 'warning' ? 'secondary' : 'destructive'}
            className="text-[10px]"
          >
            {status === 'good' ? 'Ideal' : status === 'warning' ? 'Perhatian' : 'Di Luar Standar'}
          </Badge>
        ) : null}
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{standard}</div>
    </div>
  );
}

export function InpatientReportView({
  activeSubTab,
  startDate,
  endDate,
  showChart,
  refreshTick,
  onExportHandlersChange,
}: ReportViewSharedProps) {
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rawData, setRawData] = useState<any>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        let res;
        switch (activeSubTab) {
          case 'indicators':
            res = await reportInpatientApi.indicators(startDate, endDate);
            break;
          case 'census':
            res = await reportInpatientApi.census();
            break;
          case 'list':
          case 'by-payment':
            res = await reportInpatientApi.list(startDate, endDate);
            break;
          case 'by-room':
            res = await reportInpatientApi.byRoom(startDate, endDate);
            break;
        }
        if (active) setRawData(res?.data?.data ?? res?.data ?? null);
      } catch {
        if (active) setRawData(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeSubTab, startDate, endDate, refreshTick]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = useMemo(() => (Array.isArray(rawData) ? rawData : []), [rawData]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ind: any = activeSubTab === 'indicators' && rawData && !Array.isArray(rawData) ? rawData : null;

  const inpatientPaymentRows = useMemo(() => {
    if (activeSubTab !== 'by-payment') return [];
    return aggregateByKey(rows, 'metode_bayar', ['los'], 'metode_bayar').map((row) => {
      const subset = rows.filter((item) => String(item?.metode_bayar ?? '-') === String(row.metode_bayar));
      return {
        metode_bayar: row.metode_bayar,
        jumlah_pasien: subset.length,
        total_los: Number(row.los ?? 0),
        avg_los: subset.length ? Number(row.los ?? 0) / subset.length : 0,
      };
    });
  }, [activeSubTab, rows]);

  const indicatorTableRows = useMemo(() => {
    if (!ind) return [];
    return [
      { indikator: 'Total Tempat Tidur', nilai: formatNumber(ind.total_beds), standar: '-' },
      { indikator: 'Hari Rawat (Occupied Days)', nilai: formatNumber(ind.occupied_days), standar: '-' },
      { indikator: 'Pasien Keluar (Discharges)', nilai: formatNumber(ind.total_discharges), standar: '-' },
      { indikator: 'Total Kematian (<48j)', nilai: `${formatNumber(ind.total_deaths)} (${formatNumber(ind.deaths_less_48h)})`, standar: '-' },
      { indikator: 'BOR (%)', nilai: `${formatDecimal(ind.bor)}%`, standar: '60% - 85%' },
      { indikator: 'ALOS (hari)', nilai: `${formatDecimal(ind.alos)} hari`, standar: '6 - 9 hari' },
      { indikator: 'BTO (kali)', nilai: `${formatDecimal(ind.bto)} kali`, standar: '40 - 50 kali' },
      { indikator: 'TOI (hari)', nilai: `${formatDecimal(ind.toi)} hari`, standar: '1 - 3 hari' },
      { indikator: 'GDR (‰)', nilai: `${formatDecimal(ind.gdr)}‰`, standar: '≤ 45‰' },
      { indikator: 'NDR (‰)', nilai: `${formatDecimal(ind.ndr)}‰`, standar: '≤ 25‰' },
    ];
  }, [ind]);

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'indicators':
        return {
          columns: [
            { key: 'indikator', label: 'Indikator' },
            { key: 'nilai', label: 'Nilai', align: 'right', summary: 'none' },
            { key: 'standar', label: 'Standar Ideal' },
          ],
          tableRows: indicatorTableRows,
        };
      case 'census':
        return {
          columns: [
            { key: 'nama_ruangan', label: 'Ruangan' },
            { key: 'room_class', label: 'Kelas' },
            { key: 'total_bed', label: 'Total TT', align: 'right', format: formatNumber },
            { key: 'terisi', label: 'Terisi', align: 'right', format: formatNumber },
            { key: 'kosong', label: 'Kosong', align: 'right', format: formatNumber },
            { key: 'bor', label: 'BOR (%)', align: 'right', format: formatDecimal, summary: 'avg' },
          ],
          tableRows: rows,
        };
      case 'list':
        return {
          columns: [
            { key: 'no_rm', label: 'No RM' },
            { key: 'nama_pasien', label: 'Pasien', wrap: true },
            { key: 'jenis_kelamin', label: 'JK', align: 'center' },
            { key: 'nama_ruangan', label: 'Ruangan' },
            { key: 'nama_bed', label: 'Bed' },
            { key: 'dokter_dpjp', label: 'DPJP', wrap: true },
            { key: 'tgl_masuk', label: 'Tgl Masuk' },
            { key: 'tgl_keluar', label: 'Tgl Keluar' },
            { key: 'los', label: 'LOS', align: 'right', format: formatNumber },
            { key: 'metode_bayar', label: 'Bayar' },
            { key: 'status', label: 'Status' },
          ],
          tableRows: rows,
        };
      case 'by-payment':
        return {
          columns: [
            { key: 'metode_bayar', label: 'Cara Bayar' },
            { key: 'jumlah_pasien', label: 'Pasien', align: 'right', format: formatNumber },
            { key: 'total_los', label: 'Total LOS (Hari)', align: 'right', format: formatNumber },
            { key: 'avg_los', label: 'Rata-rata LOS', align: 'right', format: formatDecimal, summary: 'avg' },
          ],
          tableRows: inpatientPaymentRows,
        };
      case 'by-room':
        return {
          columns: [
            { key: 'nama_ruangan', label: 'Ruangan' },
            { key: 'room_class', label: 'Kelas' },
            { key: 'jumlah_masuk', label: 'Masuk', align: 'right', format: formatNumber },
            { key: 'jumlah_keluar', label: 'Keluar', align: 'right', format: formatNumber },
            { key: 'masih_rawat', label: 'Masih Rawat', align: 'right', format: formatNumber },
            { key: 'rata_rata_los', label: 'Avg LOS', align: 'right', format: formatDecimal, summary: 'avg' },
          ],
          tableRows: rows,
        };
      default:
        return { columns: [], tableRows: [] };
    }
  }, [activeSubTab, rows, inpatientPaymentRows, indicatorTableRows]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => tableRows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'indicators') return [];
    if (activeSubTab === 'census') {
      const totalBed = sumKey('total_bed');
      const terisi = sumKey('terisi');
      const bor = totalBed > 0 ? (terisi / totalBed) * 100 : 0;
      return [
        { label: 'Total Tempat Tidur', value: formatNumber(totalBed) },
        { label: 'Terisi', value: formatNumber(terisi), tone: 'good' },
        { label: 'Kosong', value: formatNumber(sumKey('kosong')) },
        { label: 'Okupansi (BOR)', value: `${bor.toFixed(1)}%` },
      ];
    }
    if (activeSubTab === 'by-room') {
      return [
        { label: 'Total Masuk', value: formatNumber(sumKey('jumlah_masuk')) },
        { label: 'Total Keluar', value: formatNumber(sumKey('jumlah_keluar')) },
        { label: 'Masih Dirawat', value: formatNumber(sumKey('masih_rawat')), tone: 'good' },
      ];
    }
    return [
      { label: 'Total Baris', value: formatNumber(tableRows.length) },
      { label: 'Total LOS', value: `${formatNumber(sumKey('los') || sumKey('total_los'))} hari` },
    ];
  }, [activeSubTab, tableRows]);

  const subtitle =
    activeSubTab === 'census'
      ? 'Snapshot sensus tempat tidur saat ini'
      : `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Rawat Inap - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () =>
        reportInpatientApi.exportExcel(
          activeSubTab === 'by-payment' ? 'list' : activeSubTab,
          startDate,
          endDate,
        ),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: tableRows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: tableRows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, tableRows, reportTitle, subtitle, onExportHandlersChange]);

  const getStatus = (val: number, min: number, max: number, warnMin: number, warnMax: number) => {
    if (val >= min && val <= max) return 'good' as const;
    if (val >= warnMin && val <= warnMax) return 'warning' as const;
    return 'bad' as const;
  };

  if (activeSubTab === 'indicators') {
    if (loading) {
      return (
        <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat indikator rawat inap...
        </div>
      );
    }
    if (!ind) {
      return <div className="py-16 text-center text-xs text-muted-foreground">Tidak ada data untuk periode ini.</div>;
    }
    return (
      <div>
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-border/70 divide-y lg:divide-y-0 divide-x divide-border/70">
          <IndicatorCard label="Total TT" value={formatNumber(ind.total_beds)} standard="Tempat Tidur Aktif" />
          <IndicatorCard label="Hari Rawat" value={formatNumber(ind.occupied_days)} standard="Occupied Days" />
          <IndicatorCard label="Pasien Keluar" value={formatNumber(ind.total_discharges)} standard="Total Discharges" />
          <IndicatorCard label="Kematian" value={formatNumber(ind.total_deaths)} standard={`< 48 jam: ${formatNumber(ind.deaths_less_48h)}`} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-b border-border/70 divide-y sm:divide-x divide-border/70">
          <IndicatorCard label="BOR" value={`${formatDecimal(ind.bor)}%`} standard="Standar ideal: 60–85%" status={getStatus(Number(ind.bor), 60, 85, 50, 90)} />
          <IndicatorCard label="ALOS" value={`${formatDecimal(ind.alos)} hari`} standard="Standar ideal: 6–9 hari" status={getStatus(Number(ind.alos), 6, 9, 4, 12)} />
          <IndicatorCard label="BTO" value={`${formatDecimal(ind.bto)} kali`} standard="Standar ideal: 40–50 kali" status={getStatus(Number(ind.bto), 40, 50, 30, 60)} />
          <IndicatorCard label="TOI" value={`${formatDecimal(ind.toi)} hari`} standard="Standar ideal: 1–3 hari" status={getStatus(Number(ind.toi), 1, 3, 0, 5)} />
          <IndicatorCard label="GDR" value={`${formatDecimal(ind.gdr)}‰`} standard="Standar ideal: ≤ 45‰" status={Number(ind.gdr) <= 45 ? 'good' : 'bad'} />
          <IndicatorCard label="NDR" value={`${formatDecimal(ind.ndr)}‰`} standard="Standar ideal: ≤ 25‰" status={Number(ind.ndr) <= 25 ? 'good' : 'bad'} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && tableRows.length > 0 && (
        <>
          {activeSubTab === 'census' && (
            <ReportChartCard title="Okupansi Tempat Tidur Per Ruangan">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="nama_ruangan" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="terisi" fill="#0f766e" name="Terisi" stackId="a" />
                  <Bar dataKey="kosong" fill="#cbd5e1" name="Kosong" stackId="a" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-payment' && (
            <ReportChartCard title="Proporsi Rawat Inap Per Cara Bayar">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={tableRows} cx="50%" cy="50%" outerRadius={84} dataKey="jumlah_pasien" nameKey="metode_bayar" label={{ fontSize: 11 }}>
                    {tableRows.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-room' && (
            <ReportChartCard title="Pasien Masuk & Keluar Per Ruangan">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="nama_ruangan" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah_masuk" fill="#2563eb" name="Masuk" />
                  <Bar dataKey="jumlah_keluar" fill="#0f766e" name="Keluar" />
                  <Bar dataKey="masih_rawat" fill="#d97706" name="Masih Rawat" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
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
