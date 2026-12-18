import { useState, useEffect, useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable } from "@/components/ui/data-table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  FileText,
  Search,
  X,
  Copy,
  Check,
  ArrowUpRight,
} from "lucide-react";
import { api } from "@/lib/api";

interface SyncLog {
  id: number;
  integration: string;
  endpoint: string;
  method: string;
  request_body: string;
  response_code: number;
  response_body: string;
  status: "success" | "failed" | "timeout";
  error_message: string;
  request_at: string;
  response_at: string;
  duration_ms: number;
  reference_type: string;
  reference_id: number;
  created_at: string;
}

function getMethodStyle(method: string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300";
    case "POST":
      return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
    case "PUT":
    case "PATCH":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
    case "DELETE":
      return "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300";
    default:
      return "border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300";
  }
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

function formatJSON(jsonStr: string): string {
  if (!jsonStr) return "";
  try {
    return JSON.stringify(JSON.parse(jsonStr), null, 2);
  } catch {
    return jsonStr;
  }
}

export default function SatuSehatLogsPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [selectedLog, setSelectedLog] = useState<SyncLog | null>(null);
  const [copiedKey, setCopiedKey] = useState<"req" | "res" | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "failed" | "timeout">("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [limit, setLimit] = useState("100");

  useEffect(() => {
    setPageTitle("Log SatuSehat");
  }, []);

  useEffect(() => {
    loadLogs(limit);
  }, [limit]);

  const loadLogs = async (reqLimit = limit) => {
    setLoading(true);
    try {
      const response = await api.get<{ data: SyncLog[] }>("/integrations/sync-logs", {
        params: {
          integration: "satusehat",
          limit: parseInt(reqLimit, 10),
        },
      });
      setLogs(response.data.data || []);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal memuat log SatuSehat.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string, key: "req" | "res") => {
    try {
      await navigator.clipboard.writeText(text || "");
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Tidak dapat menyalin ke clipboard.",
      });
    }
  };

  const stats = useMemo(() => {
    const total = logs.length;
    const success = logs.filter((l) => l.status === "success").length;
    const failed = logs.filter((l) => l.status === "failed").length;
    const timeout = logs.filter((l) => l.status === "timeout").length;
    const avgDuration =
      total > 0 ? Math.round(logs.reduce((sum, l) => sum + (l.duration_ms || 0), 0) / total) : 0;
    const successRate = total > 0 ? Math.round((success / total) * 100) : 0;
    return { total, success, failed, timeout, avgDuration, successRate };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (methodFilter !== "all" && log.method.toUpperCase() !== methodFilter) return false;
      if (q) {
        const hitEndpoint = log.endpoint?.toLowerCase().includes(q);
        const hitError = log.error_message?.toLowerCase().includes(q);
        const hitCode = String(log.response_code || "").includes(q);
        if (!hitEndpoint && !hitError && !hitCode) return false;
      }
      return true;
    });
  }, [logs, statusFilter, methodFilter, searchQuery]);

  const columns: ColumnDef<SyncLog>[] = [
    {
      accessorKey: "request_at",
      header: "Waktu",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap tabular-nums">
          {formatDate(row.original.request_at)}
        </span>
      ),
    },
    {
      accessorKey: "method",
      header: "Method",
      cell: ({ row }) => (
        <span
          className={`inline-block font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${getMethodStyle(
            row.original.method
          )}`}
        >
          {row.original.method}
        </span>
      ),
    },
    {
      accessorKey: "endpoint",
      header: "Endpoint",
      cell: ({ row }) => (
        <span
          className="font-mono text-xs text-foreground max-w-[320px] truncate block"
          title={row.original.endpoint}
        >
          {row.original.endpoint}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const { status, response_code } = row.original;
        const ok = status === "success" && response_code >= 200 && response_code < 300;
        const isTimeout = status === "timeout";
        return (
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold ${
              ok
                ? "text-emerald-700 dark:text-emerald-400"
                : isTimeout
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-red-600 dark:text-red-400"
            }`}
          >
            {ok ? (
              <CheckCircle className="h-3.5 w-3.5" />
            ) : isTimeout ? (
              <Clock className="h-3.5 w-3.5" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            <span>{response_code || status.toUpperCase()}</span>
          </span>
        );
      },
    },
    {
      accessorKey: "duration_ms",
      header: "Durasi",
      cell: ({ row }) => {
        const ms = row.original.duration_ms || 0;
        return (
          <span
            className={`font-mono text-[11px] tabular-nums ${
              ms >= 1500
                ? "text-red-600 dark:text-red-400 font-semibold"
                : ms >= 700
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-muted-foreground"
            }`}
          >
            {ms}ms
          </span>
        );
      },
    },
    {
      accessorKey: "error_message",
      header: "Keterangan",
      cell: ({ row }) => (
        <span
          className={`text-xs max-w-[180px] truncate block ${
            row.original.error_message
              ? "text-red-600 dark:text-red-400"
              : "text-muted-foreground"
          }`}
          title={row.original.error_message || ""}
        >
          {row.original.error_message || "—"}
        </span>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Inspeksi</div>,
      cell: ({ row }) => (
        <div className="text-right">
          <Button
            variant="outline"
            size="sm"
            className="h-7 rounded-none px-2.5 text-[11px] font-semibold"
            onClick={() => setSelectedLog(row.original)}
          >
            Detail
            <ArrowUpRight className="h-3 w-3 ml-1" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageShell>
      <PageHeader
        title="Log Request SatuSehat"
        description="Riwayat transaksi API FHIR ke platform SatuSehat Kemenkes"
        icon={FileText}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
            onClick={() => loadLogs(limit)}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <PageContent noPadding className="space-y-0">
        {/* Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-neutral-200 dark:border-neutral-800 divide-y lg:divide-y-0 divide-x divide-neutral-200 dark:divide-neutral-800 bg-background">
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Total Request
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground leading-none">
              {stats.total}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Sukses
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400 leading-none">
                {stats.success}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {stats.successRate}%
              </span>
            </div>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Gagal / Timeout
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-red-600 dark:text-red-400 leading-none">
              {stats.failed + stats.timeout}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Rata-rata Durasi
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground leading-none">
              {stats.avgDuration}ms
            </p>
          </div>
        </div>

        {/* Unified Filter Bar */}
        <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-4 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Quick Status Pills */}
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: "all", label: "Semua", count: stats.total },
                { id: "success", label: "Sukses", count: stats.success },
                { id: "failed", label: "Gagal", count: stats.failed },
                { id: "timeout", label: "Timeout", count: stats.timeout },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`h-8 px-2.5 text-xs font-semibold transition-colors flex items-center gap-1.5 border shrink-0 ${
                    active
                      ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? "opacity-80" : "text-neutral-400"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Method + Limit */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
              <Input
                placeholder="Cari endpoint, kode, atau error..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-7 h-8 rounded-none text-xs bg-background border-neutral-300 dark:border-neutral-700"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Select value={methodFilter} onValueChange={setMethodFilter}>
              <SelectTrigger className="w-[100px] h-8 rounded-none text-xs bg-background">
                <SelectValue placeholder="Method" />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="GET">GET</SelectItem>
                <SelectItem value="POST">POST</SelectItem>
                <SelectItem value="PUT">PUT</SelectItem>
                <SelectItem value="DELETE">DELETE</SelectItem>
              </SelectContent>
            </Select>

            <Select value={limit} onValueChange={setLimit}>
              <SelectTrigger className="w-[95px] h-8 rounded-none text-xs bg-background font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                <SelectItem value="50">50 log</SelectItem>
                <SelectItem value="100">100 log</SelectItem>
                <SelectItem value="200">200 log</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredLogs}
          loading={loading}
          pageSize={15}
          tableId="satusehat-logs"
          showSearch={false}
        />
      </PageContent>

      {/* Log Inspector Drawer */}
      <Sheet open={!!selectedLog} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <SheetContent
          side="right"
          className="w-full sm:w-[720px] sm:max-w-[720px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          {selectedLog && (
            <div
              className={`h-1 w-full shrink-0 ${
                selectedLog.status === "success"
                  ? "bg-emerald-600"
                  : selectedLog.status === "timeout"
                    ? "bg-amber-500"
                    : "bg-red-600"
              }`}
            />
          )}

          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1.5 text-left shrink-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                SATUSEHAT · INSPEKTOR LOG
              </span>
              {selectedLog?.method && (
                <span
                  className={`font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${getMethodStyle(
                    selectedLog.method
                  )}`}
                >
                  {selectedLog.method}
                </span>
              )}
            </div>
            <SheetTitle className="text-base font-bold tracking-tight text-foreground">
              Log #{selectedLog?.id}
            </SheetTitle>
            <SheetDescription className="font-mono text-xs text-muted-foreground break-all">
              {selectedLog?.endpoint}
            </SheetDescription>
          </SheetHeader>

          {selectedLog && (
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Metadata Matrix */}
              <div className="border border-neutral-200 dark:border-neutral-800 grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-neutral-200 dark:divide-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 text-xs">
                <div className="p-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    Waktu
                  </p>
                  <p className="font-mono text-[11px] font-medium text-foreground mt-1">
                    {formatDate(selectedLog.request_at)}
                  </p>
                </div>
                <div className="p-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    Status
                  </p>
                  <p
                    className={`font-mono text-xs font-semibold uppercase mt-1 ${
                      selectedLog.status === "success"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : selectedLog.status === "timeout"
                          ? "text-amber-700 dark:text-amber-400"
                          : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {selectedLog.status}
                  </p>
                </div>
                <div className="p-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    HTTP Code
                  </p>
                  <p
                    className={`font-mono text-xs font-semibold mt-1 ${
                      selectedLog.response_code >= 200 && selectedLog.response_code < 300
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {selectedLog.response_code || "—"}
                  </p>
                </div>
                <div className="p-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    Durasi
                  </p>
                  <p className="font-mono text-xs font-semibold tabular-nums text-foreground mt-1">
                    {selectedLog.duration_ms}ms
                  </p>
                </div>
              </div>

              {/* Error Banner */}
              {selectedLog.error_message && (
                <div className="border border-red-200 dark:border-red-900 border-l-2 border-l-red-600 bg-red-50/40 dark:bg-red-950/20 px-4 py-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-red-700 dark:text-red-400 mb-1">
                    Pesan Error
                  </p>
                  <p className="text-xs text-red-800 dark:text-red-300 break-words">
                    {selectedLog.error_message}
                  </p>
                </div>
              )}

              {/* Payload Tabs */}
              <Tabs defaultValue="response" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <TabsList className="rounded-none h-8 p-0.5 bg-neutral-100 dark:bg-neutral-900">
                    <TabsTrigger value="response" className="rounded-none text-xs font-semibold h-7">
                      Response Body
                    </TabsTrigger>
                    <TabsTrigger value="request" className="rounded-none text-xs font-semibold h-7">
                      Request Body
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="response" className="mt-0 space-y-2">
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-none px-2.5 text-[11px] font-mono"
                      onClick={() => handleCopy(formatJSON(selectedLog.response_body), "res")}
                    >
                      {copiedKey === "res" ? (
                        <>
                          <Check className="h-3 w-3 mr-1 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 mr-1" />
                          Salin JSON
                        </>
                      )}
                    </Button>
                  </div>
                  <ScrollArea className="h-[420px] border border-neutral-800 bg-neutral-950">
                    <pre className="p-4 text-[11px] leading-relaxed font-mono whitespace-pre-wrap break-all text-neutral-100">
                      {formatJSON(selectedLog.response_body) || "(kosong)"}
                    </pre>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="request" className="mt-0 space-y-2">
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-none px-2.5 text-[11px] font-mono"
                      onClick={() => handleCopy(formatJSON(selectedLog.request_body), "req")}
                    >
                      {copiedKey === "req" ? (
                        <>
                          <Check className="h-3 w-3 mr-1 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 mr-1" />
                          Salin JSON
                        </>
                      )}
                    </Button>
                  </div>
                  <ScrollArea className="h-[420px] border border-neutral-800 bg-neutral-950">
                    <pre className="p-4 text-[11px] leading-relaxed font-mono whitespace-pre-wrap break-all text-neutral-100">
                      {formatJSON(selectedLog.request_body) || "(kosong)"}
                    </pre>
                  </ScrollArea>
                </TabsContent>
              </Tabs>
            </div>
          )}

          <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setSelectedLog(null)}
            >
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}
