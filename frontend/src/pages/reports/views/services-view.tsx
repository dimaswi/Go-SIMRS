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
import { reportServicesApi } from '@/lib/api';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  CHART_COLORS,
  exportReportTableToPdf,
  formatDisplayDate,
  formatNumber,
  formatPercent,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  'per-patient': 'Volume Tindakan Per Pasien',
  summary: 'Rekap Tindakan Harian',
  'by-payment': 'Tindakan Per Cara Bayar',
  'by-class': 'Tindakan Per Kelas',
  'surgery-patients': 'Pasien Operasi',
  'surgery-schedule': 'Jadwal Operasi',
};

export function ServicesReportView({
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
          case 'per-patient':
            res = await reportServicesApi.perPatient(startDate, endDate);
            break;
          case 'summary':
            res = await reportServicesApi.summary(startDate, endDate);
            break;
          case 'by-payment':
            res = await reportServicesApi.byPayment(startDate, endDate);
            break;
          case 'by-class':
            res = await reportServicesApi.byClass(startDate, endDate);
            break;
          case 'surgery-patients':
            res = await reportServicesApi.surgeryPatients(startDate, endDate);
            break;
          case 'surgery-schedule':
            res = await reportServicesApi.surgerySchedule(startDate, endDate);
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

  const columns = useMemo((): ReportColumn[] => {
    switch (activeSubTab) {
      case 'per-patient':
        return [
          { key: 'no_rm', label: 'No RM' },
          { key: 'nama_pasien', label: 'Pasien', width: '1.5fr', wrap: true },
          { key: 'jenis_kelamin', label: 'JK', align: 'center' },
          { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          { key: 'selesai', label: 'Selesai', align: 'right', format: formatNumber },
          { key: 'terakhir', label: 'Terakhir' },
        ];
      case 'summary':
        return [
          { key: 'tanggal', label: 'Tanggal' },
          { key: 'jumlah', label: 'Jumlah Tindakan', align: 'right', format: formatNumber },
          { key: 'selesai', label: 'Selesai', align: 'right', format: formatNumber },
          { key: 'pasien_unik', label: 'Pasien Unik', align: 'right', format: formatNumber },
        ];
      case 'by-payment':
        return [
          { key: 'payment_method', label: 'Cara Bayar' },
          { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          { key: 'persentase', label: 'Proporsi', align: 'right', format: formatPercent, summary: 'none' },
        ];
      case 'by-class':
        return [
          { key: 'kelas', label: 'Kelas' },
          { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          { key: 'persentase', label: 'Proporsi', align: 'right', format: formatPercent, summary: 'none' },
        ];
      case 'surgery-patients':
        return [
          { key: 'no_rm', label: 'No RM' },
          { key: 'nama_pasien', label: 'Pasien', wrap: true },
          { key: 'tindakan', label: 'Tindakan', wrap: true },
          { key: 'dokter_bedah', label: 'Dokter Bedah', wrap: true },
          { key: 'ruangan', label: 'Ruangan' },
          { key: 'jadwal', label: 'Jadwal' },
          { key: 'status', label: 'Status' },
        ];
      case 'surgery-schedule':
        return [
          { key: 'tanggal', label: 'Tanggal' },
          { key: 'ruangan', label: 'Ruangan', wrap: true },
          { key: 'total', label: 'Total', align: 'right', format: formatNumber },
          { key: 'pending', label: 'Pending', align: 'right', format: formatNumber },
          { key: 'selesai', label: 'Selesai', align: 'right', format: formatNumber },
          { key: 'batal', label: 'Batal', align: 'right', format: formatNumber },
        ];
      default:
        return [];
    }
  }, [activeSubTab]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => rows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'surgery-schedule') {
      return [
        { label: 'Total Jadwal', value: formatNumber(sumKey('total')) },
        { label: 'Selesai', value: formatNumber(sumKey('selesai')), tone: 'good' },
        { label: 'Pending', value: formatNumber(sumKey('pending')), tone: sumKey('pending') > 0 ? 'warning' : 'default' },
        { label: 'Batal', value: formatNumber(sumKey('batal')), tone: sumKey('batal') > 0 ? 'danger' : 'default' },
      ];
    }
    if (activeSubTab === 'surgery-patients') {
      return [{ label: 'Total Pasien Operasi', value: formatNumber(rows.length) }];
    }
    return [
      { label: 'Total Baris', value: formatNumber(rows.length) },
      { label: 'Total Tindakan', value: formatNumber(sumKey('jumlah')) },
      ...(activeSubTab === 'per-patient' || activeSubTab === 'summary'
        ? [{ label: 'Selesai', value: formatNumber(sumKey('selesai')), tone: 'good' as const }]
        : []),
    ];
  }, [activeSubTab, rows]);

  const subtitle = `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Layanan - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () => reportServicesApi.exportExcel(activeSubTab, startDate, endDate),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: rows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: rows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, rows, reportTitle, subtitle, onExportHandlersChange]);

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && rows.length > 0 && (
        <>
          {activeSubTab === 'per-patient' && (
            <ReportChartCard title="Top 10 Pasien Berdasarkan Volume Tindakan">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={rows.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="nama_pasien" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Total" />
                  <Bar dataKey="selesai" fill="#0f766e" name="Selesai" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'summary' && (
            <ReportChartCard title="Tren Tindakan Harian">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Jumlah" />
                  <Bar dataKey="selesai" fill="#0f766e" name="Selesai" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-payment' && (
            <ReportChartCard title="Distribusi Tindakan Per Cara Bayar">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={rows} cx="50%" cy="50%" outerRadius={84} dataKey="jumlah" nameKey="payment_method" label={{ fontSize: 11 }}>
                    {rows.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-class' && (
            <ReportChartCard title="Distribusi Tindakan Per Kelas">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="kelas" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Jumlah" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'surgery-schedule' && (
            <ReportChartCard title="Jadwal Operasi Harian">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="selesai" fill="#0f766e" name="Selesai" />
                  <Bar dataKey="pending" fill="#d97706" name="Pending" />
                  <Bar dataKey="batal" fill="#dc2626" name="Batal" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}
        </>
      )}

      <ReportDataTable columns={columns} data={rows} loading={loading} />
    </div>
  );
}
