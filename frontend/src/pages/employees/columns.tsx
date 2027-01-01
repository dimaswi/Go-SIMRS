import type { ColumnDef } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Eye, Edit, Trash2, ArrowUpDown, Lock } from "lucide-react"
import { createSelectColumn } from "@/components/ui/data-table-utils"
import type { Employee, MasterData } from "@/lib/api"

interface EmployeeColumnsProps {
  onView: (id: number) => void
  onEdit: (id: number) => void
  onDelete: (id: number) => void
  hasViewPermission: boolean
  hasEditPermission: boolean
  hasDeletePermission: boolean
  hasCreateUserPermission: boolean
  onCreateUser: (employee: Employee) => void
  masterData: Record<string, MasterData[]>
}

// Helper function to get name from code
const getMasterDataName = (masterData: Record<string, MasterData[]>, category: string, code?: string): string => {
  if (!code) return '-';
  const items = masterData[category];
  if (!items) return code;
  const item = items.find(i => i.code === code);
  return item?.name || code;
};

export function createEmployeeColumns({
  onView,
  onEdit,
  onDelete,
  hasViewPermission,
  hasEditPermission,
  hasDeletePermission,
  hasCreateUserPermission,
  onCreateUser,
  masterData,
}: EmployeeColumnsProps): ColumnDef<Employee>[] {
  return [
    createSelectColumn<Employee>(),
    {
      accessorKey: "nama_lengkap",
      sortDescFirst: false,
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Pegawai
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const employee = row.original
        const idNum = employee.nip || employee.nik || ""
        return (
          <div className="flex items-center gap-2 min-w-0 max-w-[260px]">
            <Avatar className="size-6 shrink-0">
              <AvatarFallback className="text-[10px] font-semibold bg-[var(--rail)] text-[var(--ink-2)]">
                {employee.nama_lengkap.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              onClick={() => onView(employee.id)}
              title={idNum ? `${employee.nama_lengkap} (${idNum})` : employee.nama_lengkap}
              className="text-xs font-medium text-[var(--ink)] hover:text-[var(--wa)] hover:underline text-left truncate cursor-pointer"
            >
              {employee.nama_lengkap}
            </button>
            {idNum && (
              <span className="font-mono text-[10px] text-[var(--ink-3)] whitespace-nowrap shrink-0">
                {idNum}
              </span>
            )}
          </div>
        )
      },
    },
    {
      accessorKey: "tipe_karyawan",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Tipe
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        return (
          <Badge variant="outline" className="font-normal">
            {getMasterDataName(masterData, 'employee_type', row.getValue("tipe_karyawan"))}
          </Badge>
        )
      },
    },
    {
      accessorKey: "jabatan",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Jabatan
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        return <div className="text-muted-foreground">{row.getValue("jabatan") || '-'}</div>
      },
    },
    {
      accessorKey: "departemen",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Departemen
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        return <div className="text-muted-foreground">{row.getValue("departemen") || '-'}</div>
      },
    },
    {
      accessorKey: "status_kepegawaian",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Status
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const status = row.getValue("status_kepegawaian") as string
        const statusName = getMasterDataName(masterData, 'employment_status', status)
        return (
          <Badge 
            variant={status === "pns" || status === "pppk" ? "default" : "secondary"}
            className="font-normal"
          >
            {statusName}
          </Badge>
        )
      },
    },
    {
      accessorKey: "is_active",
      header: "Status Aktif",
      cell: ({ row }) => {
        const isActive = row.getValue("is_active") as boolean
        return (
          <Badge 
            variant={isActive ? "default" : "secondary"}
            className="text-xs"
          >
            {isActive ? 'AKTIF' : 'TIDAK AKTIF'}
          </Badge>
        )
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const employee = row.original
        return (
          <div className="flex items-center justify-end gap-1">
            {hasCreateUserPermission && !employee.user && (
              <SimpleTooltip content="Buat Akun Pegawai">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => onCreateUser(employee)}
                  className="size-7 rounded-[5px] border border-indigo-200 text-indigo-600 bg-indigo-50/30 hover:bg-indigo-100/60 p-0 shadow-none"
                >
                  <Lock className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasViewPermission && (
              <SimpleTooltip content="Lihat Detail Pegawai">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => onView(employee.id)}
                  className="size-7 rounded-[5px] border border-blue-200 text-blue-600 bg-blue-50/30 hover:bg-blue-100/60 p-0 shadow-none"
                >
                  <Eye className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasEditPermission && (
              <SimpleTooltip content="Edit Pegawai">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => onEdit(employee.id)}
                  className="size-7 rounded-[5px] border border-amber-200 text-amber-600 bg-amber-50/30 hover:bg-amber-100/60 p-0 shadow-none"
                >
                  <Edit className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {hasDeletePermission && (
              <SimpleTooltip content="Hapus Pegawai">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => onDelete(employee.id)}
                  className="size-7 rounded-[5px] border border-rose-200 text-rose-600 bg-rose-50/30 hover:bg-rose-100/60 p-0 shadow-none"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </SimpleTooltip>
            )}
          </div>
        )
      },
    },
  ]
}
