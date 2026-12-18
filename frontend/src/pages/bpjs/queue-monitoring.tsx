import { useState, useEffect, useCallback, useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  Activity,
  Send,
  Search,
  X,
  ClipboardList,
  ListOrdered,
  ArrowUpRight,
} from "lucide-react";
import {
  bpjsApi,
  type BPJSQueue,
  type BPJSPendaftaranAntreanItem,
  type BPJSListTaskItem,
} from "@/lib/api/bpjs";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { BPJSPageFrame } from "./shared-page-chrome";

interface TaskLog {
  task_id: number;
  task_name: string;
  sent_at?: string;
  response_code?: number;
  response_message?: string;
  is_success: boolean;
}

interface QueueWithTaskLogs extends BPJSQueue {
  task_logs?: TaskLog[];
}

const TASK_STEPS = [
  { num: 1, name: "Mulai Tunggu Admisi" },
  { num: 2, name: "Akhir Tunggu Admisi" },
  { num: 3, name: "Tunggu Poli" },
  { num: 4, name: "Dipanggil Poli" },
  { num: 5, name: "Selesai Periksa" },
  { num: 6, name: "Tunggu Farmasi" },
  { num: 7, name: "Serah Obat" },
];

export default function BPJSQueueMonitoringPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [queues, setQueues] = useState<QueueWithTaskLogs[]>([]);

  // Per-task send drawer state
  const [sendTaskDrawer, setSendTaskDrawer] = useState<{
    queue: QueueWithTaskLogs;
    taskNum: number;
    taskName: string;
  } | null>(null);
  const [sendTaskWaktu, setSendTaskWaktu] = useState("");
  const [sendingTask, setSendingTask] = useState<number | null>(null);
  const [lastSendResult, setLastSendResult] = useState<{
    taskId: number;
    success: boolean;
    responseCode: number;
    responseMsg: string;
  } | null>(null);

  // Filters
  const [dateFilter, setDateFilter] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [jenisPasienFilter, setJenisPasienFilter] = useState<string>("all");

  // Active main tab
  const [mainTab, setMainTab] = useState<"lokal" | "antrian-online">("lokal");

  // Antrian Online state
  const [antreanTanggal, setAntreanTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [antreanLoading, setAntreanLoading] = useState(false);
  const [antreanData, setAntreanData] = useState<BPJSPendaftaranAntreanItem[]>([]);
  const [antreanCancelling, setAntreanCancelling] = useState<string | null>(null);
  const [antreanCancelConfirm, setAntreanCancelConfirm] =
    useState<BPJSPendaftaranAntreanItem | null>(null);
  const [antreanCancelKeterangan, setAntreanCancelKeterangan] = useState("");
  const [antreanExpandedItem, setAntreanExpandedItem] = useState<string | null>(null);
  const [antreanDetailTab, setAntreanDetailTab] = useState<"tasks" | "detail">("tasks");
  const [antreanTasks, setAntreanTasks] = useState<Record<string, BPJSListTaskItem[]>>({});
  const [antreanTasksLoading, setAntreanTasksLoading] = useState<string | null>(null);
  const [antreanBookingDetail, setAntreanBookingDetail] = useState<
    Record<string, BPJSPendaftaranAntreanItem[]>
  >({});
  const [antreanDetailLoading, setAntreanDetailLoading] = useState<string | null>(null);

  const [selectedQueueDetail, setSelectedQueueDetail] = useState<QueueWithTaskLogs | null>(null);

  useEffect(() => {
    setPageTitle("Monitoring Antrian BPJS");
  }, []);

  const loadQueues = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (dateFilter) params.date = dateFilter;
      if (statusFilter !== "all") params.status = statusFilter;
      if (jenisPasienFilter !== "all") params.jenis_pasien = jenisPasienFilter;

      const response = await bpjsApi.getQueues(params);
      setQueues(response.data.data || []);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal memuat data antrian BPJS.",
      });
    } finally {
      setLoading(false);
    }
  }, [dateFilter, statusFilter, jenisPasienFilter, toast]);

  useEffect(() => {
    loadQueues();
  }, [loadQueues]);

  const openTaskDrawer = useCallback((queue: QueueWithTaskLogs, taskNum: number, taskName: string) => {
    const taskTime = queue[`task${taskNum}_at` as keyof BPJSQueue] as string | undefined;
    setSendTaskDrawer({ queue, taskNum, taskName });
    setSendTaskWaktu(
      taskTime
        ? format(new Date(taskTime), "yyyy-MM-dd'T'HH:mm:ss")
        : format(new Date(), "yyyy-MM-dd'T'HH:mm:ss")
    );
    setLastSendResult(null);
  }, []);

  const handleSendTask = async (queueId: number, taskId: number) => {
    if (!sendTaskWaktu) {
      toast({
        variant: "destructive",
        title: "Waktu kosong",
        description: `Waktu untuk Task ${taskId} belum diisi.`,
      });
      return;
    }

    const waktuDate = new Date(sendTaskWaktu);
    if (isNaN(waktuDate.getTime())) {
      toast({
        variant: "destructive",
        title: "Format tidak valid",
        description: "Format waktu tidak valid.",
      });
      return;
    }

    setSendingTask(taskId);
    setLastSendResult(null);

    try {
      const response = await bpjsApi.sendTaskManual(queueId, taskId, waktuDate.getTime());
      const result = {
        taskId,
        success: response.data.success,
        responseCode: response.data.response_code,
        responseMsg: response.data.response_msg,
      };
      setLastSendResult(result);

      if (result.success) {
        const taskField = `task${taskId}_at` as keyof BPJSQueue;
        const waktuISO = waktuDate.toISOString();
        const nowISO = new Date().toISOString();

        setQueues((prev) =>
          prev.map((q) =>
            q.id === queueId
              ? { ...q, [taskField]: waktuISO, sync_status: "synced", last_sync_at: nowISO }
              : q
          )
        );
        setSelectedQueueDetail((prev) =>
          prev && prev.id === queueId
            ? { ...prev, [taskField]: waktuISO, sync_status: "synced", last_sync_at: nowISO }
            : prev
        );
        setSendTaskDrawer(null);
      } else {
        loadQueues();
      }

      toast({
        variant: result.success ? "success" : "destructive",
        title: result.success ? "Task terkirim" : "Gagal mengirim task",
        description: `Task ${taskId}: ${result.responseMsg} (code: ${result.responseCode})`,
      });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } }; message?: string };
      const errorMsg = err.response?.data?.error || err.message || "Gagal mengirim task";
      setLastSendResult({
        taskId,
        success: false,
        responseCode: 0,
        responseMsg: errorMsg,
      });
      toast({
        variant: "destructive",
        title: "Error",
        description: errorMsg,
      });
      loadQueues();
    } finally {
      setSendingTask(null);
    }
  };

  // Antrian Online handlers
  const handleSearchAntrean = async () => {
    if (!antreanTanggal) {
      toast({ variant: "destructive", title: "Tanggal wajib diisi" });
      return;
    }
    setAntreanLoading(true);
    setAntreanData([]);
    try {
      const res = await bpjsApi.getPendaftaranAntrean(antreanTanggal);
      setAntreanData(res.data.data || []);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengambil data antrean",
      });
    } finally {
      setAntreanLoading(false);
    }
  };

  const handleBatalAntrean = async (item: BPJSPendaftaranAntreanItem) => {
    if (!antreanCancelKeterangan.trim()) {
      toast({ variant: "destructive", title: "Keterangan wajib diisi" });
      return;
    }
    setAntreanCancelling(item.kodebooking);
    try {
      await bpjsApi.batalAntrean(item.kodebooking, antreanCancelKeterangan);
      toast({
        variant: "success",
        title: "Berhasil",
        description: `Antrean ${item.kodebooking} berhasil dibatalkan`,
      });
      await handleSearchAntrean();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal membatalkan antrean",
      });
    } finally {
      setAntreanCancelling(null);
      setAntreanCancelConfirm(null);
      setAntreanCancelKeterangan("");
    }
  };

  const handleOpenAntreanDrawer = useCallback(
    async (kodebooking: string, tab: "tasks" | "detail") => {
      setAntreanExpandedItem(kodebooking);
      setAntreanDetailTab(tab);

      if (tab === "tasks" && !antreanTasks[kodebooking]) {
        setAntreanTasksLoading(kodebooking);
        try {
          const res = await bpjsApi.getListTask(kodebooking);
          setAntreanTasks((prev) => ({ ...prev, [kodebooking]: res.data.data || [] }));
        } catch (error: unknown) {
          const err = error as { response?: { data?: { error?: string } } };
          toast({
            variant: "destructive",
            title: "Gagal",
            description: err.response?.data?.error || "Gagal mengambil list task",
          });
        } finally {
          setAntreanTasksLoading(null);
        }
      }

      if (tab === "detail" && !antreanBookingDetail[kodebooking]) {
        setAntreanDetailLoading(kodebooking);
        try {
          const res = await bpjsApi.getPendaftaranByKodeBooking(kodebooking);
          setAntreanBookingDetail((prev) => ({ ...prev, [kodebooking]: res.data.data || [] }));
        } catch (error: unknown) {
          const err = error as { response?: { data?: { error?: string } } };
          toast({
            variant: "destructive",
            title: "Gagal",
            description: err.response?.data?.error || "Gagal mengambil detail pendaftaran",
          });
        } finally {
          setAntreanDetailLoading(null);
        }
      }
    },
    [antreanBookingDetail, antreanTasks, toast]
  );

  const formatTime = (dateStr?: string) => {
    if (!dateStr) return "—";
    try {
      return format(new Date(dateStr), "HH:mm:ss", { locale: idLocale });
    } catch {
      return "—";
    }
  };

  const getTaskStatus = (queue: QueueWithTaskLogs, taskNum: number) => {
    const taskField = `task${taskNum}_at` as keyof BPJSQueue;
    const taskTime = queue[taskField];

    let taskError: string | null = null;
    if (
      queue.sync_status === "failed" &&
      queue.sync_error &&
      queue.sync_error.includes(`[Task ${taskNum}]`)
    ) {
      taskError = queue.sync_error.replace(`[Task ${taskNum}] `, "");
    }

    if (taskTime) {
      return { sent: true, failed: false, time: taskTime as string, error: null };
    }
    if (taskError) {
      return { sent: false, failed: true, time: null, error: taskError };
    }
    return { sent: false, failed: false, time: null, error: null };
  };

  const hasCompleteIdentity = (queue: BPJSQueue): boolean => {
    if (queue.patient) return Boolean(queue.patient.is_final);
    return Boolean(queue.registration_id);
  };

  const lokalColumns = useMemo<ColumnDef<QueueWithTaskLogs>[]>(() => [
      {
        header: "Booking & Antrean",
        accessorKey: "kode_booking",
        cell: ({ row }) => {
          const queue = row.original;
          const isNonBPJS = (queue.jenis_pasien || "JKN").toUpperCase() !== "JKN";
          const src =
            queue.source ||
            (queue.queue_id
              ? queue.kode_booking?.startsWith("LOC")
                ? "kiosk"
                : "mjkn"
              : queue.registration_id
                ? "manual"
                : "kiosk");
          const srcLabel = src === "mjkn" ? "MJKN" : src === "kiosk" ? "KIOSK" : "LOKET";
          return (
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-foreground flex items-center gap-1.5">
                <span>{queue.kode_booking}</span>
                {queue.nomor_antrean && (
                  <span className="text-muted-foreground font-normal">· {queue.nomor_antrean}</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <span
                  className={cn(
                    "font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 border",
                    isNonBPJS
                      ? "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                      : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  )}
                >
                  {isNonBPJS ? "Non-BPJS" : "JKN"}
                </span>
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 border border-neutral-200 dark:border-neutral-700 text-muted-foreground">
                  {srcLabel}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        header: "Identitas Pasien",
        accessorKey: "nama_pasien",
        cell: ({ row }) => {
          const queue = row.original;
          const isNonBPJS = (queue.jenis_pasien || "JKN").toUpperCase() !== "JKN";
          if (!hasCompleteIdentity(queue)) {
            return (
              <span className="text-xs italic text-muted-foreground">
                Pasien Baru (Belum Dilengkapi)
              </span>
            );
          }
          const nama = queue.patient?.nama_lengkap || queue.nama_pasien || "—";
          const noRm = queue.patient?.no_rm || queue.no_rm || "";
          const nik = queue.patient?.nik || queue.nik || "";
          const noKartu = !isNonBPJS ? queue.no_kartu || queue.patient?.no_bpjs || "" : "";
          return (
            <div className="max-w-[300px]">
              <div className="font-semibold text-xs text-foreground truncate" title={nama}>
                {nama}
              </div>
              <div className="font-mono text-[10px] text-muted-foreground truncate mt-0.5">
                {[noRm && `RM ${noRm}`, noKartu && `BPJS ${noKartu}`, !noKartu && nik && `NIK ${nik}`]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </div>
            </div>
          );
        },
      },
      {
        header: "Task ID",
        id: "task_timeline",
        cell: ({ row }) => {
          const queue = row.original;
          const isNonBPJS = (queue.jenis_pasien || "JKN").toUpperCase() !== "JKN";
          if (isNonBPJS) {
            return <span className="font-mono text-[11px] text-muted-foreground">Non-BPJS</span>;
          }
          const visibleTasks = TASK_STEPS.filter(
            (t) =>
              t.num >= 3 ||
              Boolean(queue[`task${t.num}_at` as keyof BPJSQueue])
          );
          return (
            <div className="flex items-center gap-1 flex-wrap">
              {visibleTasks.map((t) => {
                const st = getTaskStatus(queue, t.num);
                const shortTime = st.sent && st.time ? format(new Date(st.time), "HH:mm") : null;
                return (
                  <TooltipProvider key={t.num}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => openTaskDrawer(queue, t.num, t.name)}
                          className={cn(
                            "inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[11px] font-semibold border transition-colors",
                            st.sent
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                              : st.failed
                                ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                                : "border-neutral-300 bg-neutral-50 text-neutral-500 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400"
                          )}
                        >
                          {st.sent ? (
                            <CheckCircle className="h-3 w-3 shrink-0" />
                          ) : st.failed ? (
                            <XCircle className="h-3 w-3 shrink-0" />
                          ) : (
                            <Clock className="h-3 w-3 shrink-0" />
                          )}
                          <span>T{t.num}</span>
                          {shortTime && (
                            <span className="text-[10px] font-normal opacity-80">{shortTime}</span>
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="rounded-none text-xs">
                        <p className="font-semibold">
                          Task {t.num}: {t.name}
                        </p>
                        {st.sent ? (
                          <p className="text-emerald-600 font-mono">Terkirim {formatTime(st.time!)}</p>
                        ) : st.failed ? (
                          <p className="text-red-600 max-w-[220px] break-words">Gagal: {st.error}</p>
                        ) : (
                          <p className="text-muted-foreground">Belum terkirim · Klik untuk kirim</p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                );
              })}
              {queue.farmasi_ready_at && !queue.task6_at && (
                <span
                  className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-300 bg-amber-50 text-amber-700"
                  title="Resep dibuat, menunggu T5"
                >
                  Tunggu T5
                </span>
              )}
              {queue.farmasi_selesai_at && !queue.task7_at && (
                <span
                  className="font-mono text-[10px] px-1.5 py-0.5 border border-orange-300 bg-orange-50 text-orange-700"
                  title="Obat diserahkan, menunggu T6"
                >
                  Tunggu T6
                </span>
              )}
            </div>
          );
        },
      },
      {
        header: "Sync",
        accessorKey: "last_sync_at",
        cell: ({ row }) => {
          const queue = row.original;
          return (
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {queue.last_sync_at ? format(new Date(queue.last_sync_at), "HH:mm") : "—"}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => (
          <div className="text-right">
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-none px-2.5 text-[11px] font-semibold"
              onClick={() => setSelectedQueueDetail(row.original)}
            >
              Detail
              <ArrowUpRight className="h-3 w-3 ml-1" />
            </Button>
          </div>
        ),
      },
    ],
    [openTaskDrawer]
  );

  const antreanOnlineColumns = useMemo<ColumnDef<BPJSPendaftaranAntreanItem>[]>(
    () => [
      {
        header: "Booking & Antrean",
        accessorKey: "kodebooking",
        cell: ({ row }) => (
          <div className="font-mono text-xs font-semibold text-foreground">
            {row.original.kodebooking}
            <span className="text-muted-foreground font-normal ml-1.5">
              · {row.original.noantrean}
            </span>
          </div>
        ),
      },
      {
        header: "RM / BPJS",
        accessorKey: "norekammedis",
        cell: ({ row }) => (
          <div className="font-mono text-[11px] whitespace-nowrap">
            <span className="font-semibold text-foreground mr-2">
              RM {row.original.norekammedis}
            </span>
            <span className="text-muted-foreground">BPJS {row.original.nokapst}</span>
          </div>
        ),
      },
      {
        header: "Poli & Dokter",
        accessorKey: "kodepoli",
        cell: ({ row }) => (
          <div className="text-xs whitespace-nowrap truncate max-w-[240px]">
            <span className="font-semibold text-foreground mr-2">
              {row.original.kodepoli} / {row.original.kodedokter}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {row.original.jampraktek}
            </span>
          </div>
        ),
      },
      {
        header: "Task ID",
        id: "online_tasks",
        cell: ({ row }) => {
          const item = row.original;
          const loaded = antreanTasks[item.kodebooking];
          const isLoading = antreanTasksLoading === item.kodebooking;
          if (isLoading) {
            return (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Memuat...
              </span>
            );
          }
          if (loaded) {
            if (loaded.length === 0) {
              return <span className="font-mono text-[11px] text-muted-foreground">Belum ada task</span>;
            }
            return (
              <div className="flex items-center gap-1 flex-wrap">
                {loaded.map((t) => (
                  <button
                    key={t.taskid}
                    type="button"
                    onClick={() => handleOpenAntreanDrawer(item.kodebooking, "tasks")}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[11px] font-semibold border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    title={`${t.taskname} · ${t.wakturs || t.waktu || ""}`}
                  >
                    <CheckCircle className="h-3 w-3" />
                    <span>T{t.taskid}</span>
                  </button>
                ))}
              </div>
            );
          }
          return (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-6 rounded-none px-2 font-mono text-[10px]"
              onClick={() => handleOpenAntreanDrawer(item.kodebooking, "tasks")}
            >
              <ClipboardList className="h-3 w-3 mr-1" />
              Cek Task
            </Button>
          );
        },
      },
      {
        header: "Status",
        accessorKey: "status",
        cell: ({ row }) => {
          const st = row.original.status;
          return (
            <span
              className={cn(
                "inline-block font-mono text-[10px] font-semibold uppercase px-2 py-0.5 border",
                st === "Belum" || st === "Belum dilayani"
                  ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                  : st === "Hadir"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : st === "Selesai dilayani"
                      ? "border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                      : "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
              )}
            >
              {st}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center gap-1.5 justify-end">
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-none px-2 text-[11px] font-semibold"
                onClick={() => handleOpenAntreanDrawer(item.kodebooking, "tasks")}
              >
                <ClipboardList className="h-3 w-3 mr-1" />
                Task
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-none px-2 text-[11px] font-semibold"
                onClick={() => handleOpenAntreanDrawer(item.kodebooking, "detail")}
              >
                Detail
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-none px-2 text-[11px] text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 dark:border-red-900"
                disabled={antreanCancelling === item.kodebooking}
                onClick={() => setAntreanCancelConfirm(item)}
                title="Batalkan Antrean"
              >
                {antreanCancelling === item.kodebooking ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <X className="h-3 w-3" />
                )}
              </Button>
            </div>
          );
        },
      },
    ],
    [antreanCancelling, antreanTasks, antreanTasksLoading, handleOpenAntreanDrawer]
  );

  return (
    <BPJSPageFrame
      icon={Activity}
      title="Monitoring Antrian BPJS"
      description="Pantau sinkronisasi task antrean lokal serta daftar antrean online di server BPJS"
      noPadding
      className="space-y-0"
      actions={
        <Button
          variant="outline"
          size="sm"
          className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
          onClick={mainTab === "lokal" ? loadQueues : handleSearchAntrean}
          disabled={mainTab === "lokal" ? loading : antreanLoading}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 mr-1.5 ${
              (mainTab === "lokal" ? loading : antreanLoading) ? "animate-spin" : ""
            }`}
          />
          Refresh
        </Button>
      }
    >
      {/* Mode Switcher Bar */}
      <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMainTab("lokal")}
            className={cn(
              "h-8 px-3 text-xs font-semibold transition-colors flex items-center gap-1.5 border",
              mainTab === "lokal"
                ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
            )}
          >
            <Activity className="h-3.5 w-3.5" />
            Monitoring Lokal
          </button>
          <button
            type="button"
            onClick={() => setMainTab("antrian-online")}
            className={cn(
              "h-8 px-3 text-xs font-semibold transition-colors flex items-center gap-1.5 border",
              mainTab === "antrian-online"
                ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
            )}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Antrian Online BPJS
          </button>
        </div>
      </div>

      {/* TAB 1: MONITORING LOKAL */}
      {mainTab === "lokal" && (
        <DataTable
          columns={lokalColumns}
          data={queues}
          loading={loading}
          showSearch={true}
          searchPlaceholder="Cari pasien, kode booking, atau no. kartu..."
          showPagination={true}
          pageSize={50}
          hideRowCount
          toolbarRight={
            <div className="flex items-center gap-2 flex-wrap">
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-8 w-[145px] rounded-none text-xs bg-background"
              />
              <Select value={jenisPasienFilter} onValueChange={setJenisPasienFilter}>
                <SelectTrigger className="h-8 w-[135px] rounded-none text-xs bg-background">
                  <SelectValue placeholder="Penjamin" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="all">Semua Penjamin</SelectItem>
                  <SelectItem value="JKN">BPJS (JKN)</SelectItem>
                  <SelectItem value="NON-JKN">Non-BPJS</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-[125px] rounded-none text-xs bg-background">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="booking">Booking</SelectItem>
                  <SelectItem value="checkin">Check-in</SelectItem>
                  <SelectItem value="dipanggil">Dipanggil</SelectItem>
                  <SelectItem value="dilayani">Dilayani</SelectItem>
                  <SelectItem value="selesai">Selesai</SelectItem>
                  <SelectItem value="batal">Batal</SelectItem>
                </SelectContent>
              </Select>
            </div>
          }
        />
      )}

      {/* TAB 2: ANTRIAN ONLINE BPJS */}
      {mainTab === "antrian-online" && (
        <DataTable
          columns={antreanOnlineColumns}
          data={antreanData}
          loading={antreanLoading}
          showSearch={true}
          searchPlaceholder="Cari kode booking, nama, RM..."
          showPagination={true}
          pageSize={50}
          hideRowCount
          toolbarRight={
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={antreanTanggal}
                onChange={(e) => setAntreanTanggal(e.target.value)}
                className="h-8 w-[145px] rounded-none text-xs bg-background"
              />
              <Button
                onClick={handleSearchAntrean}
                disabled={antreanLoading}
                size="sm"
                className="h-8 rounded-none text-xs px-3 font-semibold"
              >
                {antreanLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : (
                  <Search className="h-3.5 w-3.5 mr-1.5" />
                )}
                Ambil Data
              </Button>
            </div>
          }
        />
      )}

      {/* Batal Antrean Confirmation */}
      <AlertDialog
        open={!!antreanCancelConfirm}
        onOpenChange={(open) => {
          if (!open) {
            setAntreanCancelConfirm(null);
            setAntreanCancelKeterangan("");
          }
        }}
      >
        <AlertDialogContent className="max-w-sm rounded-none">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm font-bold">Batalkan Antrean?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-xs">
                <p>Antrean ini akan dibatalkan di BPJS Antrian Online.</p>
                {antreanCancelConfirm && (
                  <dl className="border border-neutral-200 dark:border-neutral-800 px-3 py-2 space-y-1 bg-neutral-50 dark:bg-neutral-900 font-mono text-xs">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Kode Booking</dt>
                      <dd>{antreanCancelConfirm.kodebooking}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Poli</dt>
                      <dd>{antreanCancelConfirm.kodepoli}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">No. Antrean</dt>
                      <dd>{antreanCancelConfirm.noantrean}</dd>
                    </div>
                  </dl>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="batal-keterangan-monitor" className="text-xs font-semibold">
                    Keterangan <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="batal-keterangan-monitor"
                    placeholder="Alasan pembatalan antrean..."
                    value={antreanCancelKeterangan}
                    onChange={(e) => setAntreanCancelKeterangan(e.target.value)}
                    rows={2}
                    className="text-xs rounded-none"
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 rounded-none text-xs">Batal</AlertDialogCancel>
            <Button
              size="sm"
              variant="destructive"
              className="h-8 rounded-none text-xs font-semibold"
              disabled={!antreanCancelKeterangan.trim() || antreanCancelling !== null}
              onClick={() => antreanCancelConfirm && handleBatalAntrean(antreanCancelConfirm)}
            >
              {antreanCancelling ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : (
                <X className="h-3 w-3 mr-1" />
              )}
              Batalkan Antrean
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Detail Antrean Lokal Drawer */}
      <Sheet
        open={!!selectedQueueDetail}
        onOpenChange={(open) => !open && setSelectedQueueDetail(null)}
      >
        <SheetContent
          side="right"
          className="w-full sm:w-[600px] sm:max-w-[600px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1 text-left shrink-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              ANTREAN LOKAL · DETAIL PENDAFTARAN
            </p>
            <SheetTitle className="text-base font-bold font-mono tracking-tight text-foreground">
              {selectedQueueDetail?.kode_booking}
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              {selectedQueueDetail?.nama_poli} · {selectedQueueDetail?.nama_dokter}
            </SheetDescription>
          </SheetHeader>

          {selectedQueueDetail && (
            <ScrollArea className="flex-1">
              <div className="px-6 py-5 space-y-6">
                {/* Metadata Matrix */}
                <div className="border border-neutral-200 dark:border-neutral-800 grid grid-cols-2 divide-x divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      No. Antrean
                    </p>
                    <p className="font-mono font-semibold text-foreground mt-0.5">
                      {selectedQueueDetail.nomor_antrean || "—"}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      Status · Penjamin
                    </p>
                    <p className="font-medium text-foreground mt-0.5 capitalize">
                      {selectedQueueDetail.status} · {selectedQueueDetail.jenis_pasien}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      Nama Pasien
                    </p>
                    <p className="font-semibold text-foreground mt-0.5">
                      {hasCompleteIdentity(selectedQueueDetail)
                        ? selectedQueueDetail.patient?.nama_lengkap ||
                          selectedQueueDetail.nama_pasien ||
                          "—"
                        : "Pasien Baru (Belum Dilengkapi)"}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      No. RM
                    </p>
                    <p className="font-mono text-foreground mt-0.5">
                      {hasCompleteIdentity(selectedQueueDetail)
                        ? selectedQueueDetail.patient?.no_rm || selectedQueueDetail.no_rm || "—"
                        : "—"}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      No. Kartu BPJS
                    </p>
                    <p className="font-mono text-foreground mt-0.5">
                      {hasCompleteIdentity(selectedQueueDetail) &&
                      (selectedQueueDetail.jenis_pasien || "JKN").toUpperCase() === "JKN"
                        ? selectedQueueDetail.no_kartu || selectedQueueDetail.patient?.no_bpjs || "—"
                        : "—"}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      NIK
                    </p>
                    <p className="font-mono text-foreground mt-0.5">
                      {hasCompleteIdentity(selectedQueueDetail)
                        ? selectedQueueDetail.patient?.nik || selectedQueueDetail.nik || "—"
                        : "—"}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      Tanggal Periksa
                    </p>
                    <p className="font-medium text-foreground mt-0.5">
                      {format(new Date(selectedQueueDetail.tanggal_periksa), "dd MMM yyyy", {
                        locale: idLocale,
                      })}
                    </p>
                  </div>
                  <div className="p-3">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      No. Rujukan
                    </p>
                    <p className="font-mono text-foreground mt-0.5 break-all">
                      {selectedQueueDetail.nomor_referensi || "—"}
                    </p>
                  </div>
                </div>

                {/* Interactive Task Timeline */}
                {(selectedQueueDetail.jenis_pasien || "JKN").toUpperCase() === "JKN" && (
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                      Status Task ID (T1–T7)
                    </p>
                    <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                      {TASK_STEPS.map((t) => {
                        const st = getTaskStatus(selectedQueueDetail, t.num);
                        return (
                          <div
                            key={t.num}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono text-[11px] font-bold w-6 text-neutral-500">
                                T{t.num}
                              </span>
                              <div className="min-w-0">
                                <p className="font-medium text-foreground">{t.name}</p>
                                {st.sent && (
                                  <p className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                    Terkirim {formatTime(st.time!)}
                                  </p>
                                )}
                                {st.failed && (
                                  <p className="text-[11px] text-red-600 break-words">
                                    {st.error}
                                  </p>
                                )}
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant={st.sent ? "outline" : "default"}
                              size="sm"
                              className="h-7 rounded-none px-2.5 text-[11px] font-semibold shrink-0"
                              onClick={() => openTaskDrawer(selectedQueueDetail, t.num, t.name)}
                            >
                              <Send className="h-3 w-3 mr-1" />
                              {st.sent ? "Kirim Ulang" : "Kirim"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Task Logs Table */}
                {(selectedQueueDetail.jenis_pasien || "JKN").toUpperCase() === "JKN" &&
                  selectedQueueDetail.task_logs &&
                  selectedQueueDetail.task_logs.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                        Riwayat Pengiriman Task
                      </p>
                      <div className="border border-neutral-200 dark:border-neutral-800">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 font-mono text-[10px] uppercase text-neutral-500">
                              <th className="text-left px-3 py-2 w-16">Task</th>
                              <th className="text-left px-3 py-2">Waktu</th>
                              <th className="text-left px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                            {selectedQueueDetail.task_logs.map((log, idx) => (
                              <tr key={idx}>
                                <td className="px-3 py-2 font-mono font-semibold">
                                  T{log.task_id}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] tabular-nums">
                                  {log.sent_at
                                    ? format(new Date(log.sent_at), "dd/MM/yyyy HH:mm:ss")
                                    : "—"}
                                </td>
                                <td className="px-3 py-2">
                                  {log.is_success ? (
                                    <span className="text-emerald-700 dark:text-emerald-400 font-mono text-[11px] font-semibold">
                                      SUKSES
                                    </span>
                                  ) : (
                                    <span
                                      className="text-red-600 font-mono text-[11px] font-semibold"
                                      title={log.response_message}
                                    >
                                      GAGAL
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
              </div>
            </ScrollArea>
          )}

          <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setSelectedQueueDetail(null)}
            >
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Detail Antrean Online BPJS Drawer */}
      <Sheet
        open={!!antreanExpandedItem}
        onOpenChange={(open) => !open && setAntreanExpandedItem(null)}
      >
        <SheetContent
          side="right"
          className="w-full sm:w-[640px] sm:max-w-[640px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1 text-left shrink-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              BPJS ANTRIAN ONLINE
            </p>
            <SheetTitle className="text-base font-bold font-mono tracking-tight text-foreground">
              {antreanExpandedItem}
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Riwayat task dan detail pendaftaran langsung dari server BPJS.
            </SheetDescription>
          </SheetHeader>

          {antreanExpandedItem && (
            <>
              <div className="px-6 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenAntreanDrawer(antreanExpandedItem, "tasks")}
                  className={cn(
                    "h-7 px-3 text-xs font-semibold border transition-colors",
                    antreanDetailTab === "tasks"
                      ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  List Task
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAntreanDrawer(antreanExpandedItem, "detail")}
                  className={cn(
                    "h-7 px-3 text-xs font-semibold border transition-colors",
                    antreanDetailTab === "detail"
                      ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Detail Pendaftaran
                </button>
              </div>

              <ScrollArea className="flex-1">
                <div className="px-6 py-5">
                  {antreanDetailTab === "tasks" && (
                    <>
                      {antreanTasksLoading === antreanExpandedItem ? (
                        <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          Memuat list task...
                        </div>
                      ) : antreanTasks[antreanExpandedItem]?.length ? (
                        <div className="border border-neutral-200 dark:border-neutral-800">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 font-mono text-[10px] uppercase text-neutral-500">
                                <th className="text-left px-3 py-2 w-14">Task</th>
                                <th className="text-left px-3 py-2">Nama Task</th>
                                <th className="text-left px-3 py-2">Waktu BPJS</th>
                                <th className="text-left px-3 py-2">Waktu RS</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                              {antreanTasks[antreanExpandedItem].map((task) => (
                                <tr key={task.taskid}>
                                  <td className="px-3 py-2 font-mono font-bold">{task.taskid}</td>
                                  <td className="px-3 py-2">{task.taskname}</td>
                                  <td className="px-3 py-2 font-mono text-[11px] tabular-nums">
                                    {task.waktu || "—"}
                                  </td>
                                  <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                                    {task.wakturs || "—"}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground text-center py-10">
                          Tidak ada data task.
                        </p>
                      )}
                    </>
                  )}

                  {antreanDetailTab === "detail" && (
                    <>
                      {antreanDetailLoading === antreanExpandedItem ? (
                        <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          Memuat detail pendaftaran...
                        </div>
                      ) : antreanBookingDetail[antreanExpandedItem]?.length ? (
                        <div className="space-y-4">
                          {antreanBookingDetail[antreanExpandedItem].map((d, idx) => (
                            <div
                              key={idx}
                              className="border border-neutral-200 dark:border-neutral-800 grid grid-cols-2 divide-x divide-y divide-neutral-200 dark:divide-neutral-800 text-xs"
                            >
                              {[
                                ["Kode Booking", d.kodebooking, true],
                                ["No. Antrean", d.noantrean, true],
                                ["Status", d.status, false],
                                ["Tanggal", d.tanggal, true],
                                ["Poli / Dokter", `${d.kodepoli} / ${d.kodedokter}`, false],
                                ["NIK", d.nik, true],
                                ["No. Kartu BPJS", d.nokapst, true],
                                ["No. HP", d.nohp, true],
                                ["No. RM", d.norekammedis, true],
                                [
                                  "Jenis Kunjungan",
                                  d.jeniskunjungan === 1
                                    ? "Rujukan FKTP"
                                    : d.jeniskunjungan === 2
                                      ? "Rujukan Internal"
                                      : d.jeniskunjungan === 3
                                        ? "Kontrol"
                                        : d.jeniskunjungan === 4
                                          ? "Rujukan Antar RS"
                                          : String(d.jeniskunjungan),
                                  false,
                                ],
                                ["No. Referensi", d.nomorreferensi || "—", true],
                                ["Sumber Data", d.sumberdata, false],
                              ].map(([label, val, mono]) => (
                                <div key={String(label)} className="p-3">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                                    {String(label)}
                                  </p>
                                  <p
                                    className={cn(
                                      "mt-0.5 text-foreground break-all",
                                      mono ? "font-mono" : "font-medium"
                                    )}
                                  >
                                    {String(val || "—")}
                                  </p>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground text-center py-10">
                          Tidak ada data detail pendaftaran.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </ScrollArea>
            </>
          )}

          <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setAntreanExpandedItem(null)}
            >
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Kirim Task Manual Drawer */}
      <Sheet open={!!sendTaskDrawer} onOpenChange={(open) => !open && setSendTaskDrawer(null)}>
        <SheetContent
          side="right"
          className="w-full sm:w-[440px] sm:max-w-[440px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1 text-left shrink-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              BPJS · KIRIM TASK MANUAL
            </p>
            <SheetTitle className="text-base font-bold tracking-tight text-foreground">
              Task {sendTaskDrawer?.taskNum} · {sendTaskDrawer?.taskName}
            </SheetTitle>
            <SheetDescription className="font-mono text-xs text-muted-foreground">
              {sendTaskDrawer?.queue.kode_booking}
            </SheetDescription>
          </SheetHeader>

          {sendTaskDrawer && (
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-muted-foreground">Kode Booking</span>
                  <span className="font-mono font-semibold text-foreground">
                    {sendTaskDrawer.queue.kode_booking}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between">
                  <span className="text-muted-foreground">Pasien</span>
                  <span className="font-medium text-foreground">
                    {sendTaskDrawer.queue.patient?.nama_lengkap ||
                      sendTaskDrawer.queue.nama_pasien ||
                      "—"}
                  </span>
                </div>
              </div>

              {lastSendResult && lastSendResult.taskId === sendTaskDrawer.taskNum && (
                <div
                  className={cn(
                    "px-4 py-3 border border-l-2 text-xs",
                    lastSendResult.success
                      ? "border-emerald-200 border-l-emerald-600 bg-emerald-50/50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-300"
                      : "border-red-200 border-l-red-600 bg-red-50/50 text-red-800 dark:border-red-900 dark:bg-red-950/20 dark:text-red-300"
                  )}
                >
                  <p className="font-semibold">
                    {lastSendResult.success ? "Berhasil" : "Gagal"}: {lastSendResult.responseMsg}
                  </p>
                  <p className="font-mono text-[10px] mt-1">
                    Response Code: {lastSendResult.responseCode}
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Waktu Task (WIB)</Label>
                <Input
                  type="datetime-local"
                  step="1"
                  value={sendTaskWaktu}
                  onChange={(e) => setSendTaskWaktu(e.target.value)}
                  className="h-9 rounded-none font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setSendTaskDrawer(null)}
            >
              Batal
            </Button>
            <Button
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() =>
                sendTaskDrawer && handleSendTask(sendTaskDrawer.queue.id, sendTaskDrawer.taskNum)
              }
              disabled={sendingTask !== null || !sendTaskWaktu}
            >
              {sendingTask === sendTaskDrawer?.taskNum ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Send className="h-3.5 w-3.5 mr-1.5" />
              )}
              Kirim ke BPJS
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </BPJSPageFrame>
  );
}
