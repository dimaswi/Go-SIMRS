import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Eye,
  XCircle,
  Loader2,
  Ticket,
  User,
  CheckCircle,
  BedDouble,
  Pencil,
  GitBranch,
  MoreHorizontal,
  Shield,
} from "lucide-react";
import type { Registration } from "@/lib/api/queue";
import type { BPJSQueue } from "@/lib/api/bpjs";
import {
  registrationStatusLabels,
  paymentMethodLabels,
  registrationSourceLabels,
} from "@/lib/api/queue";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { formatPatientName } from "@/lib/print-utils";
import { cn } from "@/lib/utils";

interface ColumnOptions {
  onView: (id: number) => void;
  onViewJourney: (registration: Registration) => void;
  onPrintQueueTicket: (registration: Registration) => void;
  onPrintPatientLabel: (registration: Registration) => void;
  onCancel: (id: number) => void;
  onCancelMjkn: (queueId: number) => void;
  onActivateMjkn: (reg: Registration, queueId: number) => void;
  onEditPayment: (registration: Registration) => void;
  onOpenBPJSDocs: (registration: Registration) => void;
  onCheckInScheduled: (registration: Registration) => void;
  hasViewPermission: boolean;
  hasDeletePermission: boolean;
  printingType?: { regId: number; type: "queue" | "label" } | null;
  mjknQueueMap: Map<number, BPJSQueue>;
  activatingCheckin: number | null;
  spriMap: Map<number, { no_spri: string; is_bpjs: boolean }>;
  sepRanapMap: Map<number, string>;
}

const getRegistrationId = (reg: Registration): number => {
  return reg.ID || reg.id || 0;
};

const statusColors: Record<string, string> = {
  registered: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
  scheduled: "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800",
  in_queue: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  in_progress: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
  completed: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  discharged: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800",
  cancelled: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
  no_show: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
};

const paymentColors: Record<string, string> = {
  cash: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  bpjs: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
  insurance: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
};

const columnHeader = (label: string, className = "") => (
  <div className={className}>{label}</div>
);

export function createRegistrationColumns(
  options: ColumnOptions
): ColumnDef<Registration>[] {
  return [
    {
      accessorKey: "registration_number",
      header: () => columnHeader("No. Registrasi", "whitespace-nowrap"),
      cell: ({ row }) => {
        const reg = row.original;
        const regId = getRegistrationId(reg);
        const mjknQueue = options.mjknQueueMap.get(regId);
        const queueNumber = reg.visit?.room_queue?.queue_number;
        const regSource =
          reg.registration_source ||
          (mjknQueue || reg.notes?.includes("Booking MJKN:")
            ? "mjkn"
            : reg.queue_id
              ? "kiosk"
              : "manual");
        const sourceShort =
          regSource === "mjkn"
            ? "MJKN"
            : regSource === "kiosk"
              ? "Kiosk"
              : registrationSourceLabels[regSource] || "Loket";

        const metaTitle = [sourceShort, queueNumber].filter(Boolean).join(" • ");

        return (
          <span
            className="font-mono text-xs font-semibold text-[var(--ink)] whitespace-nowrap"
            title={metaTitle ? `${reg.registration_number} (${metaTitle})` : reg.registration_number}
          >
            {reg.registration_number}
          </span>
        );
      },
    },
    {
      accessorKey: "registration_date",
      header: () => columnHeader("Tanggal", "whitespace-nowrap"),
      cell: ({ row }) => {
        const reg = row.original;
        const dateStr = format(new Date(reg.registration_date), "dd MMM yyyy", {
          locale: localeId,
        });
        return (
          <span className="text-xs text-[var(--ink-2)] whitespace-nowrap font-mono">
            {dateStr}
          </span>
        );
      },
    },
    {
      id: "no_rm",
      header: () => columnHeader("No. RM", "whitespace-nowrap"),
      cell: ({ row }) => {
        const mrn = row.original.patient?.no_rm || row.original.patient?.medical_record_number || "-";
        return (
          <span className="font-mono text-xs text-[var(--ink-2)] whitespace-nowrap">
            {mrn}
          </span>
        );
      },
    },
    {
      accessorKey: "patient",
      header: () => columnHeader("Pasien"),
      cell: ({ row }) => {
        const patient = row.original.patient;
        if (!patient) return <span className="text-xs text-[var(--ink-3)]">-</span>;

        const name =
          formatPatientName(
            patient.nama_lengkap || patient.name,
            patient.jenis_kelamin,
            undefined,
            patient.tanggal_lahir
          ) || "-";

        return (
          <span
            className="block font-medium text-xs text-[var(--ink)] truncate max-w-[200px]"
            title={name}
          >
            {name}
          </span>
        );
      },
    },
    {
      accessorKey: "payment_method",
      header: () => columnHeader("Penjamin", "whitespace-nowrap"),
      cell: ({ row }) => {
        const reg = row.original;
        const regId = getRegistrationId(reg);
        const activeSepNo = options.sepRanapMap.get(regId) || reg.sep_number || "";
        const spriData = options.spriMap.get(regId);
        const title =
          reg.payment_method === "bpjs"
            ? activeSepNo
              ? `BPJS • SEP: ${activeSepNo}`
              : spriData
                ? `BPJS • SPRI: ${spriData.no_spri}`
                : "BPJS"
            : paymentMethodLabels[reg.payment_method] || reg.payment_method;

        return (
          <Badge
            variant="outline"
            title={title}
            className={cn(
              paymentColors[reg.payment_method],
              "rounded-[4px] h-5 px-1.5 text-[10px] font-medium whitespace-nowrap"
            )}
          >
            {paymentMethodLabels[reg.payment_method] || reg.payment_method}
          </Badge>
        );
      },
    },
    {
      accessorKey: "destination_room",
      header: () => columnHeader("Ruangan"),
      cell: ({ row }) => {
        const room = row.original.destination_room;
        const inpatientVisit = row.original.visits?.find(
          (v) => v.visit_type === "inpatient" && v.status !== "cancelled"
        );
        const roomText = inpatientVisit
          ? `${room?.name || "-"} → ${inpatientVisit.room?.name || "Rawat Inap"}`
          : room?.name || "-";

        return inpatientVisit ? (
          <span
            className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 dark:text-orange-400 max-w-[155px]"
            title={roomText}
          >
            <BedDouble className="h-3 w-3 shrink-0" />
            <span className="truncate">{roomText}</span>
          </span>
        ) : (
          <span
            className="block text-xs font-medium text-[var(--ink)] truncate max-w-[155px]"
            title={roomText}
          >
            {roomText}
          </span>
        );
      },
    },
    {
      id: "doctor",
      header: () => columnHeader("Dokter"),
      cell: ({ row }) => {
        const doctor = row.original.doctor;
        const doctorName = doctor?.nama_lengkap || doctor?.nama || doctor?.name || "-";
        return (
          <span
            className="block text-xs text-[var(--ink-2)] truncate max-w-[165px]"
            title={doctorName !== "-" ? doctorName : undefined}
          >
            {doctorName}
          </span>
        );
      },
    },
    {
      accessorKey: "status",
      header: () => columnHeader("Status", "whitespace-nowrap"),
      cell: ({ row }) => {
        const status = row.original.status;
        const statusColorClass =
          statusColors[status] ||
          "bg-neutral-100 text-neutral-700 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-300";
        const statusLabel = registrationStatusLabels[status] || status || "-";

        return (
          <Badge
            variant="outline"
            className={cn(
              statusColorClass,
              "rounded-[4px] h-5 px-2 text-[10px] font-medium whitespace-nowrap"
            )}
          >
            {statusLabel}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const reg = row.original;
        const hasRoomQueue = Boolean(reg.visit?.room_queue);
        const hasPatient = Boolean(reg.patient);
        const regId = getRegistrationId(reg);
        const mjknQueue = options.mjknQueueMap.get(regId);
        const isMjknPending = Boolean(
          mjknQueue && mjknQueue.status === "booking" && reg.status !== "cancelled"
        );
        const canEditPayment = reg.status !== "cancelled" && reg.status !== "completed";
        const canCancel =
          reg.status !== "cancelled" &&
          reg.status !== "completed" &&
          options.hasDeletePermission;
        const isBPJS = reg.payment_method === "bpjs";

        const isPrintingQueue =
          options.printingType?.regId === regId && options.printingType?.type === "queue";
        const isPrintingLabel =
          options.printingType?.regId === regId && options.printingType?.type === "label";
        const isPrinting = isPrintingQueue || isPrintingLabel;

        return (
          <TooltipProvider delayDuration={300}>
            <div className="flex items-center justify-end gap-1">
              {isMjknPending && mjknQueue && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon"
                      onClick={() => options.onActivateMjkn(reg, mjknQueue.id)}
                      disabled={options.activatingCheckin === mjknQueue.id}
                      className="bg-blue-600 hover:bg-blue-700 h-7 w-7 rounded-[5px]"
                    >
                      {options.activatingCheckin === mjknQueue.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Aktivasi MJKN</TooltipContent>
                </Tooltip>
              )}

              {reg.status === "scheduled" && !isMjknPending && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="brand"
                      size="icon"
                      onClick={() => options.onCheckInScheduled(reg)}
                      disabled={options.activatingCheckin === regId}
                      className="h-7 w-7 rounded-[5px]"
                    >
                      {options.activatingCheckin === regId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Check-in Kunjungan</TooltipContent>
                </Tooltip>
              )}

              {options.hasViewPermission && reg.status !== "scheduled" && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => options.onView(regId)}
                      className="h-7 w-7 rounded-[5px]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Lihat Detail</TooltipContent>
                </Tooltip>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={isPrinting}
                    className="h-7 w-7 rounded-[5px]"
                  >
                    {isPrinting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 rounded-[6px]">
                  {isBPJS && (
                    <DropdownMenuItem onClick={() => options.onOpenBPJSDocs(reg)}>
                      <Shield className="h-3.5 w-3.5 mr-2 text-blue-600" />
                      BPJS
                    </DropdownMenuItem>
                  )}
                  {canEditPayment && (
                    <DropdownMenuItem onClick={() => options.onEditPayment(reg)}>
                      <Pencil className="h-3.5 w-3.5 mr-2" />
                      Ubah Penjamin
                    </DropdownMenuItem>
                  )}
                  {options.hasViewPermission && reg.status !== "scheduled" && (
                    <DropdownMenuItem onClick={() => options.onViewJourney(reg)}>
                      <GitBranch className="h-3.5 w-3.5 mr-2" />
                      Perjalanan Pasien
                    </DropdownMenuItem>
                  )}

                  {(hasRoomQueue || hasPatient) && reg.status !== "scheduled" && (
                    <>
                      <DropdownMenuSeparator />
                      {hasRoomQueue && (
                        <DropdownMenuItem
                          onClick={() => options.onPrintQueueTicket(reg)}
                          disabled={isPrintingQueue}
                        >
                          <Ticket className="h-3.5 w-3.5 mr-2" />
                          Cetak Tiket Antrian
                        </DropdownMenuItem>
                      )}
                      {hasPatient && (
                        <DropdownMenuItem
                          onClick={() => options.onPrintPatientLabel(reg)}
                          disabled={isPrintingLabel}
                        >
                          <User className="h-3.5 w-3.5 mr-2" />
                          Cetak Label Pasien
                        </DropdownMenuItem>
                      )}
                    </>
                  )}

                  {canCancel && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => {
                          if (isMjknPending && mjknQueue) {
                            options.onCancelMjkn(mjknQueue.id);
                          } else {
                            options.onCancel(regId);
                          }
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5 mr-2" />
                        {isMjknPending ? "Batalkan Antrian MJKN" : "Batalkan Pendaftaran"}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </TooltipProvider>
        );
      },
    },
  ];
}
