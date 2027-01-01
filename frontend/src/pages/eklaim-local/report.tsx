import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { DataTable } from '@/components/ui/data-table';
import { TablePageSkeleton } from '@/components/ui/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SimpleTooltip } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  eklaimLocalApi,
  eklaimLocalStatusLabels,
  eklaimLocalStatusColors,
  jenisRawatOptions,
} from '@/lib/api/eklaim-local';
import type { EKlaimLocalStatus } from '@/lib/api/eklaim-local';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { cn } from '@/lib/utils';
import {
  FileBarChart2,
  RefreshCw,
  Download,
  Eye,
  RotateCcw,
  Search,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

interface ClaimStatusItem {
  id: number;
  no_sep: string;
  nama_pasien: string;
  tgl_masuk: string;
  tgl_pulang: string;
  jenis_rawat: string;
  kelas_rawat: string;
  status: EKlaimLocalStatus;
  diagnosa: string;
  procedure: string;
  nama_dokter: string;
  idrg_code: string;
  idrg_description: string;
  idrg_cost_weight: string;
  inacbg_cbg_code: string;
  inacbg_cbg_description: string;
  inacbg_tariff: string;
  tarif_rs: number;
  los: number;
}

function getMonthRange(offsetMonths = 0): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  const end = offsetMonths === 0
    ? now
    : new Date(now.getFullYear(), now.getMonth() + offsetMonths + 1, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { from: fmt(start), to: fmt(end) };
}

export default function EklaimReportPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const thisMonth = useMemo(() => getMonthRange(0), []);

  const [initialLoaded, setInitialLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ClaimStatusItem[]>([]);

  const [tglFrom, setTglFrom] = useState(thisMonth.from);
  const [tglTo, setTglTo] = useState(thisMonth.to);
  const [jenisRawat, setJenisRawat] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const hasActiveFilters =
    tglFrom !== thisMonth.from ||
    tglTo !== thisMonth.to ||
    jenisRawat !== 'all' ||
    statusFilter !== 'all';

  const fetchReport = useCallback(async (overrides?: {
    tglFrom?: string;
    tglTo?: string;
    jenisRawat?: string;
    statusFilter?: string;
  }) => {
    const nextFrom = overrides?.tglFrom ?? tglFrom;
    const nextTo = overrides?.tglTo ?? tglTo;
    const nextJenis = overrides?.jenisRawat ?? jenisRawat;
    const nextStatus = overrides?.statusFilter ?? statusFilter;

    if (!nextFrom || !nextTo) {
      toast({ variant: 'destructive', title: 'Tanggal belum lengkap', description: 'Tanggal mulai dan tanggal akhir wajib diisi.' });
      return;
    }

    setLoading(true);
    try {
      const params: Record<string, string> = {
        tgl_masuk_from: nextFrom,
        tgl_masuk_to: nextTo,
      };
      if (nextJenis !== 'all') params.jenis_rawat = nextJenis;
      if (nextStatus !== 'all') params.status = nextStatus;

      const response = await eklaimLocalApi.getClaimStatus(params as never);
      setData(response.data || []);
    } catch {
      toast({ variant: 'destructive', title: 'Gagal', description: 'Gagal memuat laporan E-Klaim.' });
    } finally {
      setLoading(false);
      setInitialLoaded(true);
    }
  }, [tglFrom, tglTo, jenisRawat, statusFilter, toast]);

  useEffect(() => {
    setPageTitle('Laporan E-Klaim');
    void fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd MMM yy', { locale: localeId });
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (value?: number) => {
    if (value === undefined || value === null) return '-';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
  };

  const kelasLabel = (k: string) => ({ '1': 'Kls 1', '2': 'Kls 2', '3': 'Kls 3' }[k] || k || '-');

  const totalINACBG = useMemo(
    () => data.reduce((sum, item) => sum + (item.inacbg_tariff ? Number(item.inacbg_tariff) : 0), 0),
    [data]
  );
  const totalRS = useMemo(
    () => data.reduce((sum, item) => sum + (item.tarif_rs || 0), 0),
    [data]
  );
  const totalSelisih = totalINACBG - totalRS;
  const sentCount = useMemo(
    () => data.filter((d) => d.status === 'claim_sent' || d.status === 'claim_final').length,
    [data]
  );

  const applyPreset = (offset: number) => {
    const range = getMonthRange(offset);
    setTglFrom(range.from);
    setTglTo(range.to);
    void fetchReport({ tglFrom: range.from, tglTo: range.to });
  };

  const resetFilters = () => {
    setTglFrom(thisMonth.from);
    setTglTo(thisMonth.to);
    setJenisRawat('all');
    setStatusFilter('all');
    void fetchReport({
      tglFrom: thisMonth.from,
      tglTo: thisMonth.to,
      jenisRawat: 'all',
      statusFilter: 'all',
    });
  };

  const handleExportCSV = () => {
    if (data.length === 0) {
      toast({ variant: 'destructive', title: 'Tidak ada data', description: 'Tidak ada baris laporan untuk diekspor.' });
      return;
    }
    const headers = [
      'No SEP',
      'Nama Pasien',
      'DPJP',
      'Tgl Masuk',
      'Tgl Pulang',
      'LOS (hari)',
      'Jenis Rawat',
      'Kelas',
      'Status',
      'Diagnosa',
      'Kode iDRG',
      'Deskripsi iDRG',
      'Cost Weight',
      'Kode INA-CBG',
      'Deskripsi INA-CBG',
      'Tarif INA-CBG',
      'Tarif RS',
      'Selisih',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = data.map((item) => {
      const inacbg = item.inacbg_tariff ? Number(item.inacbg_tariff) : 0;
      const rs = item.tarif_rs || 0;
      const jenis = jenisRawatOptions.find((o) => o.value === item.jenis_rawat)?.label || item.jenis_rawat || '';
      return [
        item.no_sep,
        item.nama_pasien,
        item.nama_dokter,
        item.tgl_masuk,
        item.tgl_pulang,
        item.los,
        jenis,
        kelasLabel(item.kelas_rawat),
        eklaimLocalStatusLabels[item.status] || item.status,
        item.diagnosa,
        item.idrg_code,
        item.idrg_description,
        item.idrg_cost_weight,
        item.inacbg_cbg_code,
        item.inacbg_cbg_description,
        inacbg,
        rs,
        inacbg - rs,
      ].map(esc).join(',');
    });
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laporan-eklaim_${tglFrom}_sd_${tglTo}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast({ variant: 'success', title: 'Export berhasil', description: `${data.length} baris laporan diekspor ke CSV.` });
  };

  const columns: ColumnDef<ClaimStatusItem>[] = [
    {
      accessorKey: 'no_sep',
      header: 'No. SEP',
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-[var(--ink)]">
          {row.original.no_sep}
        </span>
      ),
    },
    {
      accessorKey: 'nama_pasien',
      header: 'Pasien & DPJP',
      cell: ({ row }) => (
        <div className="min-w-[150px]">
          <p className="truncate text-xs font-semibold text-[var(--ink)]">{row.original.nama_pasien}</p>
          {row.original.nama_dokter && (
            <p className="truncate text-[11px] text-[var(--ink-3)]">{row.original.nama_dokter}</p>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'tgl_masuk',
      header: 'Periode Rawat',
      cell: ({ row }) => (
        <div className="whitespace-nowrap text-xs">
          <span className="font-mono text-[var(--ink)]">{formatDate(row.original.tgl_masuk)}</span>
          <span className="mx-1 text-[var(--ink-3)]">→</span>
          <span className="font-mono text-[var(--ink-2)]">{formatDate(row.original.tgl_pulang)}</span>
          <span className="ml-1.5 rounded-[3px] bg-[var(--subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--ink-3)]">
            {row.original.los}h
          </span>
        </div>
      ),
    },
    {
      accessorKey: 'jenis_rawat',
      header: 'Rawat',
      cell: ({ row }) => {
        const opt = jenisRawatOptions.find((o) => o.value === row.original.jenis_rawat);
        return (
          <div className="whitespace-nowrap text-xs">
            <span className="font-medium text-[var(--ink)]">{opt?.label || row.original.jenis_rawat || '-'}</span>
            <span className="ml-1.5 text-[11px] text-[var(--ink-3)]">· {kelasLabel(row.original.kelas_rawat)}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const status = row.original.status as EKlaimLocalStatus;
        return (
          <Badge className={`rounded-[4px] px-2 py-0.5 text-[10px] font-semibold ${eklaimLocalStatusColors[status] || ''}`}>
            {eklaimLocalStatusLabels[status] || status}
          </Badge>
        );
      },
    },
    {
      id: 'idrg',
      header: 'iDRG',
      cell: ({ row }) => {
        const item = row.original;
        if (!item.idrg_code) return <span className="text-xs text-[var(--ink-3)]">-</span>;
        return (
          <div className="max-w-[150px]">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-semibold text-[var(--ink)]">{item.idrg_code}</span>
              {item.idrg_cost_weight && (
                <span className="font-mono text-[10px] text-[var(--ink-3)]">CW {item.idrg_cost_weight}</span>
              )}
            </div>
            <p className="truncate text-[11px] text-[var(--ink-3)]">{item.idrg_description}</p>
          </div>
        );
      },
    },
    {
      id: 'inacbg',
      header: 'INA-CBG',
      cell: ({ row }) => {
        const item = row.original;
        if (!item.inacbg_cbg_code) return <span className="text-xs text-[var(--ink-3)]">-</span>;
        return (
          <div className="max-w-[160px]">
            <p className="font-mono text-xs font-semibold text-[var(--wa)]">{item.inacbg_cbg_code}</p>
            <p className="truncate text-[11px] text-[var(--ink-3)]">{item.inacbg_cbg_description}</p>
          </div>
        );
      },
    },
    {
      id: 'inacbg_tariff',
      header: () => <div className="text-right">Tarif INA-CBG</div>,
      cell: ({ row }) => {
        const value = row.original.inacbg_tariff ? Number(row.original.inacbg_tariff) : 0;
        return (
          <div className="text-right font-mono text-xs font-semibold tabular-nums text-[var(--ink)]">
            {value ? formatCurrency(value) : '-'}
          </div>
        );
      },
    },
    {
      accessorKey: 'tarif_rs',
      header: () => <div className="text-right">Tarif RS</div>,
      cell: ({ row }) => (
        <div className="text-right font-mono text-xs tabular-nums text-[var(--ink-2)]">
          {row.original.tarif_rs ? formatCurrency(row.original.tarif_rs) : '-'}
        </div>
      ),
    },
    {
      id: 'selisih',
      header: () => <div className="text-right">Selisih</div>,
      cell: ({ row }) => {
        const inacbg = row.original.inacbg_tariff ? Number(row.original.inacbg_tariff) : 0;
        const rs = row.original.tarif_rs || 0;
        if (!inacbg && !rs) return <div className="text-right font-mono text-xs text-[var(--ink-3)]">-</div>;
        const diff = inacbg - rs;
        return (
          <div
            className={cn(
              'text-right font-mono text-xs font-semibold tabular-nums',
              diff > 0 ? 'text-[var(--wa)]' : diff < 0 ? 'text-destructive' : 'text-[var(--ink-3)]'
            )}
          >
            {diff > 0 ? '+' : ''}
            {formatCurrency(diff)}
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <SimpleTooltip content="Buka Detail Klaim">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
              onClick={() => navigate(`/eklaim/data-klaim/${row.original.id}`)}
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      ),
    },
  ];

  if (!initialLoaded && loading) {
    return <TablePageSkeleton columns={8} rows={8} />;
  }

  return (
    <PageShell>
      <PageHeader
        icon={FileBarChart2}
        title="Laporan E-Klaim"
        description={`Rekap klaim BPJS periode ${formatDate(tglFrom)} – ${formatDate(tglTo)}`}
        count={data.length}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] text-xs"
              onClick={() => applyPreset(0)}
            >
              Bulan Ini
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] text-xs"
              onClick={() => applyPreset(-1)}
            >
              Bulan Lalu
            </Button>
            <SimpleTooltip content="Muat ulang laporan">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-[5px]"
                onClick={() => void fetchReport()}
                disabled={loading}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              </Button>
            </SimpleTooltip>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-8 gap-1.5 rounded-[5px] text-xs"
              onClick={handleExportCSV}
              disabled={data.length === 0}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        }
      />

      {/* Flush 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--line)] border-b border-[var(--line)] bg-[var(--subtle)]">
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Klaim</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-lg font-bold tabular-nums text-[var(--ink)]">{data.length}</span>
            <span className="text-[11px] text-[var(--ink-3)]">{sentCount} final/terkirim</span>
          </div>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Tarif INA-CBG</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--wa)]">{formatCurrency(totalINACBG)}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Tarif RS</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--ink)]">{formatCurrency(totalRS)}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Selisih (INA-CBG − RS)</p>
          <p
            className={cn(
              'mt-1 font-mono text-lg font-bold tabular-nums',
              totalSelisih > 0 ? 'text-[var(--wa)]' : totalSelisih < 0 ? 'text-destructive' : 'text-[var(--ink-2)]'
            )}
          >
            {totalSelisih > 0 ? '+' : ''}
            {formatCurrency(totalSelisih)}
          </p>
        </div>
      </div>

      {/* Inline Filter Bar (zero modal click friction) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--canvas)] px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Periode</span>
          <Input
            type="date"
            value={tglFrom}
            onChange={(e) => setTglFrom(e.target.value)}
            className="h-8 w-[138px] rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] font-mono text-xs"
          />
          <span className="text-xs text-[var(--ink-3)]">s/d</span>
          <Input
            type="date"
            value={tglTo}
            onChange={(e) => setTglTo(e.target.value)}
            className="h-8 w-[138px] rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] font-mono text-xs"
          />
        </div>

        <Select
          value={jenisRawat}
          onValueChange={(val) => {
            setJenisRawat(val);
            void fetchReport({ jenisRawat: val });
          }}
        >
          <SelectTrigger className="h-8 w-[150px] rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs">
            <SelectValue placeholder="Jenis Rawat" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Rawat</SelectItem>
            {jenisRawatOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter(val);
            void fetchReport({ statusFilter: val });
          }}
        >
          <SelectTrigger className="h-8 w-[155px] rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs">
            <SelectValue placeholder="Status Klaim" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="new_claim">New Claim</SelectItem>
            <SelectItem value="set_claim_data">Data Terisi</SelectItem>
            <SelectItem value="idrg_grouped">iDRG Grouped</SelectItem>
            <SelectItem value="idrg_final">iDRG Final</SelectItem>
            <SelectItem value="inacbg_grouped">INA-CBG Grouped</SelectItem>
            <SelectItem value="inacbg_final">INA-CBG Final</SelectItem>
            <SelectItem value="claim_final">Claim Final</SelectItem>
            <SelectItem value="claim_sent">Terkirim</SelectItem>
          </SelectContent>
        </Select>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 rounded-[5px] border-[var(--wa)]/40 bg-[var(--wa-tint)] text-xs font-medium text-[var(--wa)] hover:bg-[var(--wa-tint)]/80"
          onClick={() => void fetchReport()}
          disabled={loading}
        >
          <Search className="h-3.5 w-3.5" />
          Tampilkan
        </Button>

        {hasActiveFilters && (
          <SimpleTooltip content="Reset semua filter ke bulan ini">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-[5px] text-[var(--ink-2)]"
              onClick={resetFilters}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </SimpleTooltip>
        )}
      </div>

      <PageContent>
        <DataTable
          columns={columns}
          data={data}
          searchPlaceholder="Filter No. SEP, pasien, DPJP, kode iDRG/INA-CBG..."
        />
      </PageContent>
    </PageShell>
  );
}
