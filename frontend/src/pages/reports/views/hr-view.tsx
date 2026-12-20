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
import { reportHrApi } from '@/lib/api';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  aggregateByKey,
  exportReportTableToPdf,
  formatDecimal,
  formatDisplayDate,
  formatNumber,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  summary: 'Rekap Pegawai',
  doctors: 'Daftar Dokter',
  'by-specialization': 'Sebaran Spesialisasi',
  'license-expiry': 'Masa Berlaku STR / SIP',
  'doctor-workload': 'Beban Kerja Dokter',
};

export function HrReportView({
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
          case 'summary':
            res = await reportHrApi.summary();
            break;
          case 'doctors':
          case 'by-specialization':
            res = await reportHrApi.doctors();
            break;
          case 'license-expiry':
            res = await reportHrApi.licenseExpiry();
            break;
          case 'doctor-workload':
            res = await reportHrApi.doctorWorkload(startDate, endDate);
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

  const specializationRows = useMemo(() => {
    if (activeSubTab !== 'by-specialization') return [];
    return aggregateByKey(rows, 'spesialisasi', [], 'spesialisasi').map((row) => ({
      spesialisasi: row.spesialisasi,
      jumlah_dokter: rows.filter((item) => String(item?.spesialisasi ?? '-') === String(row.spesialisasi)).length,
    }));
  }, [activeSubTab, rows]);

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'summary':
        return {
          columns: [
            { key: 'tipe_karyawan', label: 'Tipe Pegawai' },
            { key: 'status_kepegawaian', label: 'Status' },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
            { key: 'laki', label: 'L', align: 'right', format: formatNumber },
            { key: 'perempuan', label: 'P', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'doctors':
        return {
          columns: [
            { key: 'nama_lengkap', label: 'Nama Dokter', width: '1.4fr', wrap: true },
            { key: 'spesialisasi', label: 'Spesialisasi' },
            { key: 'no_str', label: 'No STR' },
            { key: 'masa_berlaku_str', label: 'Berlaku STR' },
            { key: 'no_sip', label: 'No SIP' },
            { key: 'masa_berlaku_sip', label: 'Berlaku SIP' },
            { key: 'status_kepegawaian', label: 'Status Pegawai' },
            { key: 'status_str', label: 'Status STR' },
          ],
          tableRows: rows,
        };
      case 'by-specialization':
        return {
          columns: [
            { key: 'spesialisasi', label: 'Spesialisasi' },
            { key: 'jumlah_dokter', label: 'Jumlah Dokter', align: 'right', format: formatNumber },
          ],
          tableRows: specializationRows,
        };
      case 'license-expiry':
        return {
          columns: [
            { key: 'nama_lengkap', label: 'Nama', width: '1.4fr', wrap: true },
            { key: 'tipe_karyawan', label: 'Tipe' },
            { key: 'spesialisasi', label: 'Spesialisasi' },
            { key: 'jenis_surat', label: 'Jenis' },
            { key: 'nomor_surat', label: 'Nomor' },
            { key: 'tgl_berlaku', label: 'Berlaku s/d' },
            { key: 'sisa_hari', label: 'Sisa Hari', align: 'right', format: formatNumber, summary: 'none' },
            { key: 'status', label: 'Status' },
          ],
          tableRows: rows,
        };
      case 'doctor-workload':
        return {
          columns: [
            { key: 'nama_dokter', label: 'Dokter', width: '1.4fr', wrap: true },
            { key: 'spesialisasi', label: 'Spesialisasi' },
            { key: 'jumlah_pasien', label: 'Total Pasien', align: 'right', format: formatNumber },
            { key: 'rawat_jalan', label: 'Rajal', align: 'right', format: formatNumber },
            { key: 'rawat_inap', label: 'Ranap', align: 'right', format: formatNumber },
            { key: 'avg_per_hari', label: 'Avg/Hari', align: 'right', format: formatDecimal, summary: 'avg' },
          ],
          tableRows: rows,
        };
      default:
        return { columns: [], tableRows: [] };
    }
  }, [activeSubTab, rows, specializationRows]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => tableRows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'summary') {
      return [
        { label: 'Total Pegawai', value: formatNumber(sumKey('jumlah')) },
        { label: 'Laki-laki', value: formatNumber(sumKey('laki')) },
        { label: 'Perempuan', value: formatNumber(sumKey('perempuan')) },
      ];
    }
    if (activeSubTab === 'license-expiry') {
      const expired = tableRows.filter((r) => Number(r?.sisa_hari ?? 999) <= 0).length;
      const soon = tableRows.filter((r) => {
        const d = Number(r?.sisa_hari ?? 999);
        return d > 0 && d <= 90;
      }).length;
      return [
        { label: 'Total Dokumen STR/SIP', value: formatNumber(tableRows.length) },
        { label: 'Kedaluwarsa', value: formatNumber(expired), tone: expired > 0 ? 'danger' : 'good' },
        { label: 'Habis ≤ 90 Hari', value: formatNumber(soon), tone: soon > 0 ? 'warning' : 'good' },
      ];
    }
    if (activeSubTab === 'doctor-workload') {
      return [
        { label: 'Dokter Aktif', value: formatNumber(tableRows.length) },
        { label: 'Total Pasien', value: formatNumber(sumKey('jumlah_pasien')) },
        { label: 'Rajal / Ranap', value: `${formatNumber(sumKey('rawat_jalan'))} / ${formatNumber(sumKey('rawat_inap'))}` },
      ];
    }
    return [{ label: `Total ${SUB_LABELS[activeSubTab]}`, value: formatNumber(tableRows.length) }];
  }, [activeSubTab, tableRows]);

  const subtitle =
    activeSubTab === 'doctor-workload'
      ? `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`
      : 'Data kepegawaian saat ini';
  const reportTitle = `Laporan SDM - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () =>
        reportHrApi.exportExcel(
          activeSubTab === 'by-specialization' ? 'doctors' : activeSubTab,
          startDate,
          endDate,
        ),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: tableRows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: tableRows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, tableRows, reportTitle, subtitle, onExportHandlersChange]);

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && tableRows.length > 0 && (
        <>
          {activeSubTab === 'summary' && (
            <ReportChartCard title="Komposisi Pegawai">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tipe_karyawan" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="laki" fill="#2563eb" name="Laki-laki" />
                  <Bar dataKey="perempuan" fill="#db2777" name="Perempuan" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-specialization' && (
            <ReportChartCard title="Sebaran Spesialisasi Dokter">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="spesialisasi" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah_dokter" fill="#2563eb" name="Jumlah Dokter" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'doctor-workload' && (
            <ReportChartCard title="Top 15 Beban Kerja Dokter">
              <ResponsiveContainer width="100%" height={270}>
                <BarChart data={tableRows.slice(0, 15)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="nama_dokter" type="category" width={160} tick={{ fontSize: 10 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="rawat_jalan" fill="#2563eb" name="Rajal" stackId="a" />
                  <Bar dataKey="rawat_inap" fill="#0f766e" name="Ranap" stackId="a" />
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
