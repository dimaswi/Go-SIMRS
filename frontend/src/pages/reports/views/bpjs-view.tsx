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
import { reportBpjsApi } from '@/lib/api';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  exportReportTableToPdf,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  daily: 'Kunjungan BPJS Harian',
  sep: 'Data SEP',
  'surat-kontrol': 'Surat Kontrol',
  antrean: 'Antrean Mobile JKN',
  eklaim: 'E-Klaim',
  'by-poli': 'BPJS Per Poli',
};

export function BpjsReportView({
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

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        let res;
        switch (activeSubTab) {
          case 'daily':
            res = await reportBpjsApi.daily(startDate, endDate);
            break;
          case 'sep':
            res = await reportBpjsApi.sep(startDate, endDate);
            break;
          case 'surat-kontrol':
            res = await reportBpjsApi.suratKontrol(startDate, endDate);
            break;
          case 'antrean':
            res = await reportBpjsApi.antrean(startDate, endDate);
            break;
          case 'eklaim':
            res = await reportBpjsApi.eklaim(startDate, endDate);
            break;
          case 'by-poli':
            res = await reportBpjsApi.byPoli(startDate, endDate);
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
  }, [activeSubTab, startDate, endDate, refreshTick]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = useMemo(
    () => (Array.isArray(rawResp?.data) ? rawResp.data : Array.isArray(rawResp) ? rawResp : []),
    [rawResp],
  );
  const summary = rawResp?.summary || null;

  const columns = useMemo((): ReportColumn[] => {
    switch (activeSubTab) {
      case 'daily':
        return [
          { key: 'tanggal', label: 'Tanggal' },
          { key: 'rawat_jalan', label: 'Rawat Jalan', align: 'right', format: formatNumber },
          { key: 'rawat_inap', label: 'Rawat Inap', align: 'right', format: formatNumber },
          { key: 'igd', label: 'IGD', align: 'right', format: formatNumber },
          { key: 'total', label: 'Total', align: 'right', format: formatNumber },
        ];
      case 'sep':
        return [
          { key: 'no_sep', label: 'No SEP' },
          { key: 'tgl_sep', label: 'Tanggal' },
          { key: 'no_kartu', label: 'No Kartu' },
          { key: 'nama_pasien', label: 'Pasien', wrap: true },
          { key: 'jns_pelayanan', label: 'Jenis' },
          { key: 'nama_poli', label: 'Poli' },
          { key: 'diag_awal', label: 'Kode Diag' },
          { key: 'nama_diagnosa', label: 'Diagnosa', wrap: true },
          { key: 'nama_dpjp', label: 'DPJP', wrap: true },
          { key: 'nama_rujukan', label: 'Perujuk', wrap: true },
        ];
      case 'surat-kontrol':
        return [
          { key: 'no_surat_kontrol', label: 'No Surat' },
          { key: 'tgl_rencana_kontrol', label: 'Tgl Kontrol' },
          { key: 'no_kartu', label: 'No Kartu' },
          { key: 'nama', label: 'Pasien', wrap: true },
          { key: 'nama_poli', label: 'Poli' },
          { key: 'nama_dokter', label: 'Dokter', wrap: true },
          { key: 'nama_diagnosa', label: 'Diagnosa', wrap: true },
          { key: 'is_prb', label: 'PRB', format: (v: boolean) => (v ? 'Ya' : 'Tidak'), align: 'center' },
          { key: 'status', label: 'Status' },
        ];
      case 'antrean':
        return [
          { key: 'tanggal', label: 'Tanggal' },
          { key: 'total_booking', label: 'Booking', align: 'right', format: formatNumber },
          { key: 'checkin', label: 'Check-in', align: 'right', format: formatNumber },
          { key: 'dilayani', label: 'Dilayani', align: 'right', format: formatNumber },
          { key: 'selesai', label: 'Selesai', align: 'right', format: formatNumber },
          { key: 'batal', label: 'Batal', align: 'right', format: formatNumber },
          { key: 'jkn', label: 'JKN', align: 'right', format: formatNumber },
          { key: 'non_jkn', label: 'Non-JKN', align: 'right', format: formatNumber },
        ];
      case 'eklaim':
        return [
          { key: 'no_sep', label: 'No SEP' },
          { key: 'nama_pasien', label: 'Pasien', wrap: true },
          { key: 'tgl_masuk', label: 'Tgl Masuk' },
          { key: 'tgl_pulang', label: 'Tgl Pulang' },
          { key: 'jenis_rawat', label: 'Jenis Rawat' },
          { key: 'inacbg_code', label: 'Kode INACBG' },
          { key: 'total_tarif_rs', label: 'Tarif RS', align: 'right', format: formatCurrency },
          { key: 'inacbg_tariff', label: 'Tarif INACBG', align: 'right', format: formatCurrency },
          { key: 'selisih', label: 'Selisih', align: 'right', format: formatCurrency },
          { key: 'state', label: 'Status' },
        ];
      case 'by-poli':
        return [
          { key: 'kode_poli', label: 'Kode Poli' },
          { key: 'nama_poli', label: 'Poli' },
          { key: 'jumlah', label: 'Kunjungan', align: 'right', format: formatNumber },
          { key: 'sep_count', label: 'Jumlah SEP', align: 'right', format: formatNumber },
        ];
      default:
        return [];
    }
  }, [activeSubTab]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => rows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'eklaim' && summary) {
      const selisih = Number(summary.total_selisih ?? 0);
      return [
        { label: 'Total Kasus', value: formatNumber(summary.total_kasus) },
        { label: 'Total Tarif RS', value: formatCurrency(summary.total_tarif_rs) },
        { label: 'Total INACBG', value: formatCurrency(summary.total_inacbg) },
        { label: 'Total Selisih', value: formatCurrency(selisih), tone: selisih >= 0 ? 'good' : 'danger' },
      ];
    }
    if (activeSubTab === 'daily') {
      return [
        { label: 'Total Kunjungan BPJS', value: formatNumber(sumKey('total')), hint: `${rows.length} hari` },
        { label: 'Rawat Jalan', value: formatNumber(sumKey('rawat_jalan')) },
        { label: 'Rawat Inap', value: formatNumber(sumKey('rawat_inap')) },
        { label: 'IGD', value: formatNumber(sumKey('igd')) },
      ];
    }
    if (activeSubTab === 'antrean') {
      return [
        { label: 'Total Booking', value: formatNumber(sumKey('total_booking')) },
        { label: 'Check-in', value: formatNumber(sumKey('checkin')) },
        { label: 'Selesai', value: formatNumber(sumKey('selesai')), tone: 'good' },
        { label: 'Batal', value: formatNumber(sumKey('batal')), tone: sumKey('batal') > 0 ? 'warning' : 'default' },
      ];
    }
    if (activeSubTab === 'by-poli') {
      return [
        { label: 'Total Poli', value: formatNumber(rows.length) },
        { label: 'Total Kunjungan', value: formatNumber(sumKey('jumlah')) },
        { label: 'Total SEP', value: formatNumber(sumKey('sep_count')) },
      ];
    }
    return [{ label: `Total ${SUB_LABELS[activeSubTab] || 'Data'}`, value: formatNumber(rows.length), hint: 'baris' }];
  }, [activeSubTab, rows, summary]);

  const subtitle = `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan BPJS - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () => reportBpjsApi.exportExcel(activeSubTab, startDate, endDate),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: rows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: rows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, rows, reportTitle, subtitle, onExportHandlersChange]);

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && rows.length > 0 && (
        <>
          {activeSubTab === 'daily' && (
            <ReportChartCard title="Tren Kunjungan BPJS Harian">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="rawat_jalan" fill="#2563eb" name="Rajal" />
                  <Bar dataKey="rawat_inap" fill="#0f766e" name="Ranap" />
                  <Bar dataKey="igd" fill="#dc2626" name="IGD" />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'antrean' && (
            <ReportChartCard title="Tren Antrean Mobile JKN">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={rows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="total_booking" fill="#2563eb" name="Booking" />
                  <Bar dataKey="checkin" fill="#0f766e" name="Check-in" />
                  <Bar dataKey="selesai" fill="#7c3aed" name="Selesai" />
                  <Bar dataKey="batal" fill="#dc2626" name="Batal" />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-poli' && (
            <ReportChartCard title="Kunjungan & SEP Per Poli (Top 12)">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={rows.slice(0, 12)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="nama_poli" type="category" width={150} tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Kunjungan" />
                  <Bar dataKey="sep_count" fill="#0f766e" name="SEP" />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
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
