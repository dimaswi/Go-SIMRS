import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { DataTable } from '@/components/ui/data-table';
import { TablePageSkeleton } from '@/components/ui/page-skeleton';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { eklaimLocalApi } from '@/lib/api/eklaim-local';
import type { EKlaimLocalLog } from '@/lib/api/eklaim-local';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { cn } from '@/lib/utils';
import {
  ScrollText,
  Eye,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RotateCcw,
  Copy,
  Check,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

interface LogEntry extends EKlaimLocalLog {
  no_sep?: string;
  nama_pasien?: string;
}

const methodOptions = [
  { value: '_all', label: 'Semua Method' },
  { value: 'new_claim', label: 'new_claim' },
  { value: 'update_patient', label: 'update_patient' },
  { value: 'set_claim_data', label: 'set_claim_data' },
  { value: 'idrg_diagnosa_set', label: 'idrg_diagnosa_set' },
  { value: 'idrg_procedure_set', label: 'idrg_procedure_set' },
  { value: 'grouper', label: 'grouper' },
  { value: 'idrg_grouper_final', label: 'idrg_grouper_final' },
  { value: 'idrg_to_inacbg_import', label: 'idrg_to_inacbg_import' },
  { value: 'inacbg_diagnosa_set', label: 'inacbg_diagnosa_set' },
  { value: 'inacbg_procedure_set', label: 'inacbg_procedure_set' },
  { value: 'inacbg_grouper_final', label: 'inacbg_grouper_final' },
  { value: 'claim_final', label: 'claim_final' },
  { value: 'send_claim_individual', label: 'send_claim_individual' },
  { value: 'reedit_claim', label: 'reedit_claim' },
  { value: 'delete_claim', label: 'delete_claim' },
  { value: 'get_claim_data', label: 'get_claim_data' },
  { value: 'claim_print', label: 'claim_print' },
  { value: 'get_claim_status', label: 'get_claim_status' },
];

export default function AllEklaimLogsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [initialLoaded, setInitialLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [perPage, setPerPage] = useState(Number(searchParams.get('per_page')) || 20);
  const [selectedLog, setSelectedLog] = useState<LogEntry | null>(null);
  const [copiedKey, setCopiedKey] = useState<'req' | 'res' | null>(null);

  // Filters
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [method, setMethod] = useState(searchParams.get('method') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');

  const hasActiveFilters = search !== '' || method !== '' || status !== '';

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== search) {
        setSearch(searchInput);
        setPage(1);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await eklaimLocalApi.getAllLogs({
        page,
        per_page: perPage,
        method: method || undefined,
        status: status || undefined,
        search: search || undefined,
      });
      setLogs(response.data || []);
      setTotal(response.meta?.total || 0);
    } catch {
      toast({ variant: 'destructive', title: 'Gagal', description: 'Gagal memuat log integrasi E-Klaim.' });
    } finally {
      setLoading(false);
      setInitialLoaded(true);
    }
  }, [page, perPage, method, status, search, toast]);

  useEffect(() => {
    setPageTitle('Log E-Klaim');
    loadData();
  }, [loadData]);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (page > 1) params.page = String(page);
    if (perPage !== 20) params.per_page = String(perPage);
    if (method) params.method = method;
    if (status) params.status = status;
    if (search) params.search = search;
    setSearchParams(params, { replace: true });
  }, [page, perPage, method, status, search, setSearchParams]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd MMM yy HH:mm:ss', { locale: localeId });
    } catch {
      return dateString;
    }
  };

  const formatJson = (str?: string) => {
    if (!str) return '-';
    try {
      return JSON.stringify(JSON.parse(str), null, 2);
    } catch {
      return str;
    }
  };

  const handleCopyJson = async (key: 'req' | 'res', raw?: string) => {
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(formatJson(raw));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast({ variant: 'destructive', title: 'Gagal', description: 'Tidak dapat menyalin JSON.' });
    }
  };

  const pageStats = useMemo(() => {
    const ok = logs.filter((l) => l.is_success).length;
    const fail = logs.length - ok;
    const avgMs = logs.length > 0
      ? Math.round(logs.reduce((s, l) => s + (l.response_time_ms || 0), 0) / logs.length)
      : 0;
    return { ok, fail, avgMs };
  }, [logs]);

  const columns: ColumnDef<LogEntry>[] = [
    {
      accessorKey: 'created_at',
      header: 'Waktu',
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-xs text-[var(--ink-2)]">
          {formatDate(row.original.created_at)}
        </span>
      ),
    },
    {
      accessorKey: 'no_sep',
      header: 'No. SEP',
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-xs font-medium text-[var(--ink)]">
          {row.original.no_sep || '-'}
        </span>
      ),
    },
    {
      accessorKey: 'nama_pasien',
      header: 'Pasien',
      cell: ({ row }) => (
        <span className="block max-w-[160px] truncate text-xs font-medium text-[var(--ink)]">
          {row.original.nama_pasien || '-'}
        </span>
      ),
    },
    {
      accessorKey: 'method',
      header: 'Method',
      cell: ({ row }) => (
        <span className="inline-flex rounded-[4px] border border-[var(--line-strong)] bg-[var(--subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink)]">
          {row.original.method}
        </span>
      ),
    },
    {
      accessorKey: 'is_success',
      header: 'Status',
      cell: ({ row }) => (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold',
            row.original.is_success
              ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
              : 'border-rose-300/70 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
          )}
        >
          {row.original.is_success ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
          {row.original.is_success ? 'Sukses' : 'Gagal'}
        </span>
      ),
    },
    {
      accessorKey: 'response_code',
      header: 'Kode',
      cell: ({ row }) => (
        <span className="font-mono text-xs text-[var(--ink-2)]">{row.original.response_code || '-'}</span>
      ),
    },
    {
      accessorKey: 'response_time_ms',
      header: () => <div className="text-right">Latensi</div>,
      cell: ({ row }) => (
        <div className="text-right font-mono text-xs tabular-nums text-[var(--ink-2)]">
          {row.original.response_time_ms || 0} ms
        </div>
      ),
    },
    {
      accessorKey: 'error_message',
      header: 'Error',
      cell: ({ row }) => (
        <span className="block max-w-[200px] truncate text-xs text-destructive">
          {row.original.error_message || <span className="text-[var(--ink-3)]">-</span>}
        </span>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1">
          <SimpleTooltip content="Lihat Payload Request & Response">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
              onClick={() => setSelectedLog(row.original)}
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
          </SimpleTooltip>
          {row.original.eklaim_local_id && (
            <SimpleTooltip content="Buka Detail Klaim">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                onClick={() => navigate(`/eklaim/data-klaim/${row.original.eklaim_local_id}`)}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
          )}
        </div>
      ),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const startRow = total === 0 ? 0 : (page - 1) * perPage + 1;
  const endRow = Math.min(page * perPage, total);

  if (!initialLoaded && loading) {
    return <TablePageSkeleton columns={8} rows={10} />;
  }

  return (
    <PageShell>
      <PageHeader
        icon={ScrollText}
        title="Log Integrasi E-Klaim"
        description="Riwayat request & response komunikasi ke server E-Klaim lokal"
        count={total}
        actions={
          <SimpleTooltip content="Muat ulang log">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-[5px]"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
        }
      />

      {/* Flush 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--line)] border-b border-[var(--line)] bg-[var(--subtle)]">
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Log</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--ink)]">{total.toLocaleString('id-ID')}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Sukses (Halaman Ini)</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--wa)]">{pageStats.ok}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Gagal (Halaman Ini)</p>
          <p className={cn('mt-1 font-mono text-lg font-bold tabular-nums', pageStats.fail > 0 ? 'text-destructive' : 'text-[var(--ink-3)]')}>
            {pageStats.fail}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Rata-rata Latensi</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--ink)]">{pageStats.avgMs} ms</p>
        </div>
      </div>

      {/* Inline Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--canvas)] px-4 py-2.5">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
          <Input
            placeholder="Cari No. SEP, pasien, atau error..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] pl-8 text-xs"
          />
        </div>

        <Select
          value={method || '_all'}
          onValueChange={(v) => {
            setMethod(v === '_all' ? '' : v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-8 w-[195px] rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] font-mono text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {methodOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value} className="font-mono text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Segmented Status Toggle */}
        <div className="inline-flex h-8 items-center rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5 text-xs">
          {[
            { value: '', label: 'Semua' },
            { value: 'success', label: 'Sukses' },
            { value: 'failed', label: 'Gagal' },
          ].map((opt) => (
            <button
              key={opt.value || 'all'}
              type="button"
              onClick={() => {
                setStatus(opt.value);
                setPage(1);
              }}
              className={cn(
                'h-7 rounded-[4px] px-2.5 text-xs font-medium transition-colors',
                status === opt.value
                  ? 'bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.06)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {hasActiveFilters && (
          <SimpleTooltip content="Reset filter log">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-[5px] text-[var(--ink-2)]"
              onClick={() => {
                setSearchInput('');
                setSearch('');
                setMethod('');
                setStatus('');
                setPage(1);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </SimpleTooltip>
        )}
      </div>

      <PageContent>
        <DataTable
          columns={columns}
          data={logs}
          pageSize={perPage}
          showPagination={false}
          showSearch={false}
        />

        {/* Warm Paper Server Pagination Footer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3 text-xs text-[var(--ink-2)]">
          <div className="flex items-center gap-2">
            <span>Baris</span>
            <Select value={String(perPage)} onValueChange={(v) => { setPerPage(Number(v)); setPage(1); }}>
              <SelectTrigger className="h-7 w-[68px] rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] font-mono text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent side="top">
                {[10, 20, 30, 50, 100].map((size) => (
                  <SelectItem key={size} value={String(size)}>{size}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="font-mono text-[11px] text-[var(--ink-3)]">
              {startRow}–{endRow} dari {total.toLocaleString('id-ID')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[var(--ink-3)]">
              Hal {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="hidden h-7 w-7 rounded-[5px] sm:inline-flex" onClick={() => setPage(1)} disabled={page <= 1}>
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button variant="outline" size="icon" className="h-7 w-7 rounded-[5px]" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button variant="outline" size="icon" className="h-7 w-7 rounded-[5px]" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button variant="outline" size="icon" className="hidden h-7 w-7 rounded-[5px] sm:inline-flex" onClick={() => setPage(totalPages)} disabled={page >= totalPages}>
                <ChevronsRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </PageContent>

      {/* 3-Band Warm Paper Detail Log Modal */}
      <Dialog open={!!selectedLog} onOpenChange={(o) => !o && setSelectedLog(null)}>
        <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0 overflow-hidden border-[var(--line)] bg-[var(--canvas)] p-0">
          <DialogHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
            <DialogTitle className="text-sm font-bold text-[var(--ink)]">
              Detail Log — {selectedLog?.method}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs text-[var(--ink-3)]">
              {selectedLog
                ? `${selectedLog.no_sep || 'Tanpa SEP'} · ${formatDate(selectedLog.created_at)} · ${selectedLog.response_time_ms || 0} ms`
                : ''}
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Status</p>
                  <p className={cn('mt-0.5 font-semibold', selectedLog.is_success ? 'text-[var(--wa)]' : 'text-destructive')}>
                    {selectedLog.is_success ? 'Sukses' : 'Gagal'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Pasien</p>
                  <p className="mt-0.5 truncate font-medium text-[var(--ink)]">{selectedLog.nama_pasien || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Response Code</p>
                  <p className="mt-0.5 font-mono font-medium text-[var(--ink)]">{selectedLog.response_code || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">User</p>
                  <p className="mt-0.5 truncate font-medium text-[var(--ink)]">{selectedLog.user?.name || '-'}</p>
                </div>
              </div>

              {selectedLog.error_message && (
                <div className="rounded-[6px] border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <span className="font-semibold">Error: </span>
                  {selectedLog.error_message}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">Request Body</p>
                  <SimpleTooltip content="Salin Request JSON">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-6 w-6 rounded-[4px]"
                      onClick={() => handleCopyJson('req', selectedLog.request_body)}
                    >
                      {copiedKey === 'req' ? <Check className="h-3 w-3 text-[var(--wa)]" /> : <Copy className="h-3 w-3" />}
                    </Button>
                  </SimpleTooltip>
                </div>
                <pre className="max-h-[200px] overflow-auto rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 font-mono text-[11px] text-[var(--ink)]">
                  {formatJson(selectedLog.request_body)}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">Response Body</p>
                  <SimpleTooltip content="Salin Response JSON">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-6 w-6 rounded-[4px]"
                      onClick={() => handleCopyJson('res', selectedLog.response_body)}
                    >
                      {copiedKey === 'res' ? <Check className="h-3 w-3 text-[var(--wa)]" /> : <Copy className="h-3 w-3" />}
                    </Button>
                  </SimpleTooltip>
                </div>
                <pre className="max-h-[220px] overflow-auto rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 font-mono text-[11px] text-[var(--ink)]">
                  {formatJson(selectedLog.response_body)}
                </pre>
              </div>
            </div>
          )}

          <div className="flex shrink-0 items-center justify-between border-t border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
            <div>
              {selectedLog?.eklaim_local_id && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-[5px] text-xs"
                  onClick={() => {
                    const targetId = selectedLog.eklaim_local_id;
                    setSelectedLog(null);
                    navigate(`/eklaim/data-klaim/${targetId}`);
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka Detail Klaim
                </Button>
              )}
            </div>
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] text-xs" onClick={() => setSelectedLog(null)}>
              Tutup
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
