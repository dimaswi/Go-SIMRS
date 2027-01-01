import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { DataTable } from '@/components/ui/data-table';
import { TablePageSkeleton } from '@/components/ui/page-skeleton';
import { Button } from '@/components/ui/button';
import { SimpleTooltip } from '@/components/ui/tooltip';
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
  RefreshCw,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

export default function EklaimLogsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<EKlaimLocalLog[]>([]);
  const [selectedLog, setSelectedLog] = useState<EKlaimLocalLog | null>(null);
  const [copiedKey, setCopiedKey] = useState<'req' | 'res' | null>(null);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const response = await eklaimLocalApi.getLogs(Number(id));
      setLogs(response.data || []);
    } catch {
      toast({ variant: 'destructive', title: 'Gagal', description: 'Gagal memuat log komunikasi klaim.' });
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    setPageTitle('Log Komunikasi E-Klaim');
    loadData();
  }, [loadData]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd MMM yyyy HH:mm:ss', { locale: localeId });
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

  const successCount = logs.filter((l) => l.is_success).length;
  const failedCount = logs.length - successCount;
  const avgMs = logs.length > 0
    ? Math.round(logs.reduce((s, l) => s + (l.response_time_ms || 0), 0) / logs.length)
    : 0;

  const columns: ColumnDef<EKlaimLocalLog>[] = [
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
      header: 'Latensi',
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums text-[var(--ink-2)]">
          {row.original.response_time_ms || 0} ms
        </span>
      ),
    },
    {
      accessorKey: 'error_message',
      header: 'Keterangan / Error',
      cell: ({ row }) => (
        <span className="block max-w-[260px] truncate text-xs text-destructive">
          {row.original.error_message || <span className="text-[var(--ink-3)]">-</span>}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Aksi',
      cell: ({ row }) => (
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
      ),
    },
  ];

  if (loading && logs.length === 0) {
    return <TablePageSkeleton columns={6} rows={8} />;
  }

  return (
    <PageShell>
      <PageHeader
        icon={ScrollText}
        title="Log Komunikasi E-Klaim"
        description={`Riwayat request & response klaim #${id}`}
        count={logs.length}
        onBack={() => navigate(`/eklaim/data-klaim/${id}`)}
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

      {/* Flush KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--line)] border-b border-[var(--line)] bg-[var(--subtle)]">
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Total Request</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--ink)]">{logs.length}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Sukses</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--wa)]">{successCount}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Gagal</p>
          <p className={cn('mt-1 font-mono text-lg font-bold tabular-nums', failedCount > 0 ? 'text-destructive' : 'text-[var(--ink-3)]')}>
            {failedCount}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Rata-rata Latensi</p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--ink)]">{avgMs} ms</p>
        </div>
      </div>

      <PageContent>
        <DataTable
          columns={columns}
          data={logs}
          searchPlaceholder="Cari method, kode, atau error..."
          pageSize={20}
        />
      </PageContent>

      {/* 3-Band Warm Paper Detail Log Modal */}
      <Dialog open={!!selectedLog} onOpenChange={(o) => !o && setSelectedLog(null)}>
        <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0 overflow-hidden border-[var(--line)] bg-[var(--canvas)] p-0">
          <DialogHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
            <DialogTitle className="text-sm font-bold text-[var(--ink)]">
              Detail Log — {selectedLog?.method}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs text-[var(--ink-3)]">
              {selectedLog ? `${formatDate(selectedLog.created_at)} · ${selectedLog.response_time_ms || 0} ms` : ''}
            </DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Status</p>
                  <p className={cn('mt-0.5 font-semibold', selectedLog.is_success ? 'text-[var(--wa)]' : 'text-destructive')}>
                    {selectedLog.is_success ? 'Sukses' : 'Gagal'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Kode</p>
                  <p className="mt-0.5 font-mono font-medium text-[var(--ink)]">{selectedLog.response_code || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Latensi</p>
                  <p className="mt-0.5 font-mono font-medium text-[var(--ink)]">{selectedLog.response_time_ms || 0} ms</p>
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

          <div className="flex shrink-0 justify-end border-t border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] text-xs" onClick={() => setSelectedLog(null)}>
              Tutup
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
