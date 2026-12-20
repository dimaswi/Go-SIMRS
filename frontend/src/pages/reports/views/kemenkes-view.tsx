import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import { reportKemenkesApi } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  aggregateByKey,
  exportReportTableToPdf,
  formatDisplayDate,
  formatNumber,
  formatPercent,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  'quality-indicators': 'Indikator Mutu RS',
  'rl12-beds': 'RL 1.2 Tempat Tidur',
  'bed-summary': 'Ringkasan Tempat Tidur',
  'rl31-outpatient': 'RL 3.1 10 Besar Penyakit Rawat Jalan',
  'rl32-inpatient': 'RL 3.2 10 Besar Penyakit Rawat Inap',
  'rl4a-visits': 'RL 4A Kunjungan Bulanan',
  'rl51-workforce': 'RL 5.1 Ketenagaan',
};

const EXCEL_ENDPOINT_MAP: Record<string, string> = {
  'quality-indicators': 'quality-indicators',
  'rl12-beds': 'rl12-beds',
  'bed-summary': 'rl12-beds',
  'rl31-outpatient': 'rl31-top-diseases-outpatient',
  'rl32-inpatient': 'rl32-top-diseases-inpatient',
  'rl4a-visits': 'rl4a-visits',
  'rl51-workforce': 'rl51-workforce',
};

export function KemenkesReportView({
  activeSubTab,
  startDate,
  endDate,
  showChart,
  refreshTick,
  onExportHandlersChange,
}: ReportViewSharedProps) {
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        let res;
        switch (activeSubTab) {
          case 'quality-indicators':
            res = await reportKemenkesApi.qualityIndicators(startDate, endDate);
            break;
          case 'rl12-beds':
          case 'bed-summary':
            res = await reportKemenkesApi.rl12Beds();
            break;
          case 'rl31-outpatient':
            res = await reportKemenkesApi.rl31OutpatientDiseases(startDate, endDate);
            break;
          case 'rl32-inpatient':
            res = await reportKemenkesApi.rl32InpatientDiseases(startDate, endDate);
            break;
          case 'rl4a-visits':
            res = await reportKemenkesApi.rl4aVisits(startDate, endDate);
            break;
          case 'rl51-workforce':
            res = await reportKemenkesApi.rl51Workforce();
            break;
        }
        if (active) setRows(Array.isArray(res?.data?.data) ? res.data.data : []);
      } catch {
        if (active) setRows([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeSubTab, startDate, endDate, refreshTick]);

  const bedSummaryRows = useMemo(() => {
    if (activeSubTab !== 'bed-summary') return [];
    return aggregateByKey(rows, 'kelas', ['total_bed', 'bed_terisi', 'bed_kosong'], 'kelas').map((row) => ({
      kelas: row.kelas,
      total_bed: Number(row.total_bed ?? 0),
      bed_terisi: Number(row.bed_terisi ?? 0),
      bed_kosong: Number(row.bed_kosong ?? 0),
      persentase: Number(row.total_bed ?? 0) > 0 ? (Number(row.bed_terisi ?? 0) / Number(row.total_bed ?? 0)) * 100 : 0,
    }));
  }, [activeSubTab, rows]);

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'quality-indicators':
        return {
          columns: [
            { key: 'indikator', label: 'Indikator Mutu' },
            { key: 'nilai', label: 'Nilai', align: 'right', summary: 'none' },
            { key: 'standar', label: 'Standar' },
            { key: 'status', label: 'Status' },
          ],
          tableRows: rows,
        };
      case 'rl12-beds':
        return {
          columns: [
            { key: 'ruang_perawatan', label: 'Ruang Perawatan', width: '1.4fr' },
            { key: 'kelas', label: 'Kelas' },
            { key: 'total_bed', label: 'Total TT', align: 'right', format: formatNumber },
            { key: 'bed_terisi', label: 'Terisi', align: 'right', format: formatNumber },
            { key: 'bed_kosong', label: 'Kosong', align: 'right', format: formatNumber },
            { key: 'persentase', label: '% Terisi', align: 'right', format: formatPercent, summary: 'avg' },
          ],
          tableRows: rows,
        };
      case 'bed-summary':
        return {
          columns: [
            { key: 'kelas', label: 'Kelas Perawatan' },
            { key: 'total_bed', label: 'Total TT', align: 'right', format: formatNumber },
            { key: 'bed_terisi', label: 'Terisi', align: 'right', format: formatNumber },
            { key: 'bed_kosong', label: 'Kosong', align: 'right', format: formatNumber },
            { key: 'persentase', label: '% Terisi', align: 'right', format: formatPercent, summary: 'avg' },
          ],
          tableRows: bedSummaryRows,
        };
      case 'rl31-outpatient':
        return {
          columns: [
            { key: 'ranking', label: '#', align: 'right', summary: 'none' },
            { key: 'icd10_code', label: 'Kode ICD-10' },
            { key: 'icd10_name', label: 'Penyakit', width: '1.6fr', wrap: true },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
            { key: 'laki_laki', label: 'L', align: 'right', format: formatNumber },
            { key: 'perempuan', label: 'P', align: 'right', format: formatNumber },
            { key: 'baru_laki', label: 'Baru L', align: 'right', format: formatNumber },
            { key: 'baru_wanita', label: 'Baru P', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'rl32-inpatient':
        return {
          columns: [
            { key: 'ranking', label: '#', align: 'right', summary: 'none' },
            { key: 'icd10_code', label: 'Kode ICD-10' },
            { key: 'icd10_name', label: 'Penyakit', width: '1.6fr', wrap: true },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
            { key: 'laki_laki', label: 'L', align: 'right', format: formatNumber },
            { key: 'perempuan', label: 'P', align: 'right', format: formatNumber },
            { key: 'baru_laki', label: 'Baru L', align: 'right', format: formatNumber },
            { key: 'baru_wanita', label: 'Baru P', align: 'right', format: formatNumber },
            { key: 'lama_laki', label: 'Lama L', align: 'right', format: formatNumber },
            { key: 'lama_wanita', label: 'Lama P', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'rl4a-visits':
        return {
          columns: [
            { key: 'bulan', label: 'Bulan' },
            { key: 'rawat_jalan', label: 'Rawat Jalan', align: 'right', format: formatNumber },
            { key: 'rawat_inap', label: 'Rawat Inap', align: 'right', format: formatNumber },
            { key: 'igd', label: 'IGD', align: 'right', format: formatNumber },
            { key: 'total_pasien', label: 'Total', align: 'right', format: formatNumber },
            { key: 'pasien_baru', label: 'Baru', align: 'right', format: formatNumber },
            { key: 'pasien_lama', label: 'Lama', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'rl51-workforce':
        return {
          columns: [
            { key: 'tipe_karyawan', label: 'Tipe Ketenagaan' },
            { key: 'pns', label: 'PNS', align: 'right', format: formatNumber },
            { key: 'kontrak', label: 'Kontrak', align: 'right', format: formatNumber },
            { key: 'honorer', label: 'Honorer', align: 'right', format: formatNumber },
            { key: 'magang', label: 'Magang', align: 'right', format: formatNumber },
            { key: 'lainnya', label: 'Lainnya', align: 'right', format: formatNumber },
            { key: 'total', label: 'Total', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      default:
        return { columns: [], tableRows: [] };
    }
  }, [activeSubTab, rows, bedSummaryRows]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => tableRows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'quality-indicators') {
      const ideal = tableRows.filter((r) => String(r?.status ?? '').toLowerCase() === 'ideal').length;
      return [
        { label: 'Total Indikator', value: formatNumber(tableRows.length) },
        { label: 'Sesuai Standar (Ideal)', value: formatNumber(ideal), tone: 'good' },
        { label: 'Perlu Perhatian', value: formatNumber(tableRows.length - ideal), tone: tableRows.length - ideal > 0 ? 'warning' : 'good' },
      ];
    }
    if (activeSubTab === 'rl12-beds' || activeSubTab === 'bed-summary') {
      const total = sumKey('total_bed');
      const used = sumKey('bed_terisi');
      return [
        { label: 'Total Tempat Tidur', value: formatNumber(total) },
        { label: 'Terisi', value: formatNumber(used), tone: 'good' },
        { label: 'Kosong', value: formatNumber(sumKey('bed_kosong')) },
        { label: 'Okupansi', value: total > 0 ? formatPercent((used / total) * 100) : '0.0%' },
      ];
    }
    if (activeSubTab === 'rl4a-visits') {
      return [
        { label: 'Total Kunjungan', value: formatNumber(sumKey('total_pasien')) },
        { label: 'Rawat Jalan', value: formatNumber(sumKey('rawat_jalan')) },
        { label: 'Rawat Inap / IGD', value: `${formatNumber(sumKey('rawat_inap'))} / ${formatNumber(sumKey('igd'))}` },
      ];
    }
    if (activeSubTab === 'rl51-workforce') {
      return [
        { label: 'Total Tenaga', value: formatNumber(sumKey('total')) },
        { label: 'Kategori Ketenagaan', value: formatNumber(tableRows.length) },
      ];
    }
    return [
      { label: 'Total Diagnosa', value: formatNumber(tableRows.length) },
      { label: 'Total Kasus', value: formatNumber(sumKey('jumlah')) },
    ];
  }, [activeSubTab, tableRows]);

  const subtitle =
    activeSubTab === 'rl12-beds' || activeSubTab === 'bed-summary' || activeSubTab === 'rl51-workforce'
      ? 'Data Kemenkes / RL saat ini'
      : `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Kemenkes - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () =>
        reportKemenkesApi.exportExcel(EXCEL_ENDPOINT_MAP[activeSubTab] || activeSubTab, startDate, endDate),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: tableRows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: tableRows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, tableRows, reportTitle, subtitle, onExportHandlersChange]);

  if (activeSubTab === 'quality-indicators') {
    return (
      <div>
        <ReportKpiStrip items={kpiItems} />
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Memuat indikator mutu...
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-xs text-muted-foreground">Tidak ada data untuk periode ini.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-b border-border/70 divide-y sm:divide-x divide-border/70">
            {rows.map((row: { indikator: string; nilai: string; standar: string; status: string }, i: number) => {
              const isIdeal = String(row.status || '').toLowerCase() === 'ideal';
              return (
                <div key={i} className="bg-background p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">{row.indikator}</span>
                    <Badge variant={isIdeal ? 'default' : 'destructive'} className="text-[10px]">
                      {row.status || '-'}
                    </Badge>
                  </div>
                  <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{String(row.nilai)}</div>
                  <div className="mt-1 text-xs text-muted-foreground">Standar: {row.standar}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && tableRows.length > 0 && (
        <>
          {activeSubTab === 'bed-summary' && (
            <ReportChartCard title="Ringkasan Tempat Tidur Per Kelas">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="kelas" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="bed_terisi" fill="#0f766e" name="Terisi" />
                  <Bar dataKey="bed_kosong" fill="#cbd5e1" name="Kosong" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'rl4a-visits' && (
            <ReportChartCard title="Tren Kunjungan Bulanan (RL 4A)">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="rawat_jalan" fill="#2563eb" name="Rawat Jalan" />
                  <Bar dataKey="rawat_inap" fill="#0f766e" name="Rawat Inap" />
                  <Bar dataKey="igd" fill="#dc2626" name="IGD" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'rl51-workforce' && (
            <ReportChartCard title="Komposisi Ketenagaan (RL 5.1)">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tipe_karyawan" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="pns" fill="#2563eb" name="PNS" stackId="a" />
                  <Bar dataKey="kontrak" fill="#0f766e" name="Kontrak" stackId="a" />
                  <Bar dataKey="honorer" fill="#d97706" name="Honorer" stackId="a" />
                  <Bar dataKey="magang" fill="#7c3aed" name="Magang" stackId="a" />
                  <Bar dataKey="lainnya" fill="#db2777" name="Lainnya" stackId="a" />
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
