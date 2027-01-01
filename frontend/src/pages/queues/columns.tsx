import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Phone, SkipForward, XCircle, UserPlus, Volume2 } from "lucide-react";
import type { Queue } from "@/lib/api/queue";
import { queueStatusLabels, queueTypeLabels, parseKioskNotes } from "@/lib/api/queue";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";

interface ColumnOptions {
  onCall: (id: number) => void;
  onRecall: (id: number) => void;
  onSkip: (id: number) => void;
  onCancel: (id: number) => void;
  onRegister: (queue: Queue) => void;
  hasCallPermission: boolean;
  hasDeletePermission: boolean;
  hasRegisterPermission: boolean;
}

const statusColors: Record<string, string> = {
  waiting: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  called: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  serving: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  completed: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  cancelled: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
  skipped: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
};

const typeColors: Record<string, string> = {
  general: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
  bpjs: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  emergency: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
};

export function createQueueColumns(options: ColumnOptions): ColumnDef<Queue>[] {
  return [
    {
      accessorKey: "queue_number",
      header: "No. Antrean",
      cell: ({ row }) => (
        <span className="font-bold text-lg">{row.original.queue_number}</span>
      ),
    },
    {
      id: "patient_or_nik",
      header: "Pasien / NIK",
      accessorFn: (row) => {
        const parsed = parseKioskNotes(row.notes);
        return [parsed.pasien, parsed.nik].filter(Boolean).join(" ");
      },
      cell: ({ row }) => {
        const parsed = parseKioskNotes(row.original.notes);
        if (parsed.pasien) {
          return (
            <div className="flex flex-col">
              <span className="font-medium">{parsed.pasien}</span>
              {parsed.nik && (
                <span className="font-mono text-xs text-muted-foreground">
                  NIK: {parsed.nik}
                </span>
              )}
            </div>
          );
        }
        if (parsed.nik) {
          return (
            <div className="flex flex-col">
              <span className="font-mono font-medium">{parsed.nik}</span>
              <span className="text-xs text-muted-foreground">
                Pasien Baru / Belum Terdaftar
              </span>
            </div>
          );
        }
        return <span className="text-muted-foreground">-</span>;
      },
    },
    {
      accessorKey: "queue_type",
      header: "Jenis",
      cell: ({ row }) => (
        <Badge className={`rounded-none ${typeColors[row.original.queue_type]}`}>
          {queueTypeLabels[row.original.queue_type]}
        </Badge>
      ),
    },
    {
      accessorKey: "counter_id",
      header: "Loket",
      cell: ({ row }) => {
        const counter = row.original.counter;
        return counter ? (
          <span className="font-medium">{counter.name}</span>
        ) : (
          <span className="text-muted-foreground">-</span>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge className={`rounded-none ${statusColors[row.original.status]}`}>
          {queueStatusLabels[row.original.status]}
        </Badge>
      ),
    },
    {
      accessorKey: "called_at",
      header: "Waktu Panggil",
      cell: ({ row }) => {
        const calledAt = row.original.called_at;
        return calledAt
          ? format(new Date(calledAt), "HH:mm", { locale: localeId })
          : "-";
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const queue = row.original;
        return (
          <div className="flex items-center justify-end gap-1">
            {queue.status === "waiting" && options.hasCallPermission && (
              <SimpleTooltip content="Panggil Antrean">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                  onClick={() => options.onCall(queue.id)}
                >
                  <Phone className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {queue.status === "called" && (
              <>
                {options.hasCallPermission && (
                  <SimpleTooltip content="Panggil Ulang Antrean">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 rounded-[5px] border-amber-200 text-amber-600 hover:bg-amber-50 hover:text-amber-700"
                      onClick={() => options.onRecall(queue.id)}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </Button>
                  </SimpleTooltip>
                )}
                {options.hasRegisterPermission && (
                  <SimpleTooltip content="Daftarkan Pasien">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 rounded-[5px] border-[var(--wa)]/35 text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                      onClick={() => options.onRegister(queue)}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                    </Button>
                  </SimpleTooltip>
                )}
                {options.hasCallPermission && (
                  <SimpleTooltip content="Lewati Antrean">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 rounded-[5px]"
                      onClick={() => options.onSkip(queue.id)}
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </Button>
                  </SimpleTooltip>
                )}
              </>
            )}
            {(queue.status === "waiting" || queue.status === "skipped") &&
              options.hasDeletePermission && (
                <SimpleTooltip content="Batalkan Antrean">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-[5px] border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    onClick={() => options.onCancel(queue.id)}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                  </Button>
                </SimpleTooltip>
              )}
          </div>
        );
      },
    },
  ];
}
