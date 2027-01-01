import type { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Eye, Pencil, Trash2, BedDouble, ArrowUpDown, ListOrdered, Monitor } from "lucide-react";
import type { Room } from "@/lib/api";

interface ColumnOptions {
  onView: (id: number) => void;
  onEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onViewQueue: (id: number) => void;
  onViewMonitoring: (id: number) => void;
  hasViewPermission: boolean;
  hasEditPermission: boolean;
  hasDeletePermission: boolean;
  getMasterDataName: (category: string, code: string) => string;
  isAplicareMapped: (room: Room) => boolean;
}

export function createRoomColumns(options: ColumnOptions): ColumnDef<Room>[] {
  const {
    onView,
    onEdit,
    onDelete,
    onViewQueue,
    onViewMonitoring,
    hasViewPermission,
    hasEditPermission,
    hasDeletePermission,
    getMasterDataName,
  } = options;

  return [
    {
      accessorKey: "code",
      sortDescFirst: false,
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 p-0 hover:bg-transparent"
        >
          Kode
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs text-[var(--ink-2)]">{row.getValue("code")}</span>
      ),
    },
    {
      accessorKey: "name",
      sortDescFirst: false,
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 p-0 hover:bg-transparent"
        >
          Nama Ruangan
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => {
        const roomTypeLabel = getMasterDataName('room_type', row.original.room_type);
        return (
          <button
            onClick={() => onView(row.original.id)}
            className="text-left hover:underline text-[var(--ink)] font-medium truncate max-w-[180px] block"
            title={`${row.getValue("name")} · ${roomTypeLabel}`}
          >
            {row.getValue("name")}
          </button>
        );
      },
    },
    {
      accessorKey: "service_type",
      sortDescFirst: false,
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 p-0 hover:bg-transparent"
        >
          Layanan
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => {
        const serviceType = row.original.service_type;
        return (
          <Badge variant="secondary">
            {getMasterDataName('service_type', serviceType)}
          </Badge>
        );
      },
    },
    {
      accessorKey: "room_class",
      sortDescFirst: false,
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 p-0 hover:bg-transparent"
        >
          Kelas / Bed
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => {
        const roomClass = row.original.room_class;
        const hasBed = row.original.has_bed;
        const totalBeds = row.original.total_beds || 0;
        const availableBeds = row.original.available_beds || 0;
        if (!roomClass && !hasBed) return <span className="text-[var(--ink-3)]">-</span>;
        return (
          <div className="inline-flex items-center gap-1.5">
            {roomClass && (
              <Badge variant="outline">
                {getMasterDataName('room_class', roomClass)}
              </Badge>
            )}
            {hasBed && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-2)]">
                <BedDouble className="h-3 w-3 text-[var(--ink-3)]" />
                {availableBeds}/{totalBeds}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "pic_employee",
      sortDescFirst: false,
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 p-0 hover:bg-transparent"
        >
          Penanggung Jawab
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => {
        const pic = row.original.pic_employee;
        if (!pic) return <span className="text-[var(--ink-3)]">-</span>;
        return (
          <span className="block max-w-[170px] truncate text-xs text-[var(--ink)]" title={pic.nama_lengkap}>
            {pic.nama_lengkap}
          </span>
        );
      },
    },
    {
      accessorKey: "is_active",
      sortDescFirst: false,
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 p-0 hover:bg-transparent"
        >
          Status
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => {
        const isActive = row.getValue("is_active");
        return (
          <Badge variant={isActive ? "default" : "secondary"}>
            {isActive ? "Aktif" : "Tidak Aktif"}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => {
        const room = row.original;

        return (
          <div className="flex items-center gap-1.5">
            {hasViewPermission && (
              <SimpleTooltip content="Lihat Detail">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-blue-200 text-blue-500 bg-blue-50/20 hover:bg-blue-100/50 hover:text-blue-600 p-0 shadow-none"
                  onClick={() => onView(room.id)}
                >
                  <Eye className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasViewPermission && (
              <SimpleTooltip content="Kelola Antrian">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-sky-200 text-sky-600 bg-sky-50/20 hover:bg-sky-100/50 hover:text-sky-700 p-0 shadow-none"
                  onClick={() => onViewQueue(room.id)}
                >
                  <ListOrdered className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasViewPermission && room.has_bed && (
              <SimpleTooltip content="Monitoring Bed">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-emerald-200 text-emerald-600 bg-emerald-50/20 hover:bg-emerald-100/50 hover:text-emerald-700 p-0 shadow-none"
                  onClick={() => onViewMonitoring(room.id)}
                >
                  <Monitor className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasEditPermission && (
              <SimpleTooltip content="Edit">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-amber-200 text-amber-600 bg-amber-50/20 hover:bg-amber-100/50 hover:text-amber-700 p-0 shadow-none"
                  onClick={() => onEdit(room.id)}
                >
                  <Pencil className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasDeletePermission && (
              <SimpleTooltip content="Hapus">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-rose-200 text-rose-500 bg-rose-50/20 hover:bg-rose-100/50 hover:text-rose-600 p-0 shadow-none"
                  onClick={() => onDelete(room.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
          </div>
        );
      },
    },
  ];
}
