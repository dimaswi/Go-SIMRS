import type { ColumnDef } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Eye, Edit, Trash2, ArrowUpDown } from "lucide-react"
import { createSelectColumn } from "@/components/ui/data-table-utils"
import type { User } from "@/lib/api"

interface UserColumnsProps {
  onView: (id: number) => void
  onEdit: (id: number) => void
  onDelete: (id: number) => void
  hasViewPermission: boolean
  hasEditPermission: boolean
  hasDeletePermission: boolean
}

export function createUserColumns({
  onView,
  onEdit,
  onDelete,
  hasViewPermission,
  hasEditPermission,
  hasDeletePermission,
}: UserColumnsProps): ColumnDef<User>[] {
  return [
    createSelectColumn<User>(),
    {
      accessorKey: "full_name",
      sortDescFirst: false,
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            User
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const user = row.original
        return (
          <div className="inline-flex items-center gap-2 min-w-0 max-w-[280px]" title={`${user.full_name} (@${user.username})`}>
            <Avatar className="h-6 w-6 shrink-0">
              <AvatarFallback className="text-[10px] font-semibold bg-[var(--wa-tint)] text-[var(--wa)]">
                {user.full_name.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <button
              onClick={() => onView(user.id)}
              className="font-medium text-xs text-[var(--ink)] hover:underline text-left truncate"
            >
              {user.full_name}
            </button>
            <span className="text-[11px] font-mono text-[var(--ink-3)] shrink-0">@{user.username}</span>
          </div>
        )
      },
    },
    {
      accessorKey: "employee.nip",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            NIP Pegawai
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const user = row.original;
        return <div className="text-muted-foreground">{user.employee?.nip || "-"}</div>
      },
    },
    {
      accessorKey: "role.name",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Role
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const user = row.original
        return (
          <Badge variant="outline" className="font-normal">
            {user.role?.name || 'N/A'}
          </Badge>
        )
      },
    },
    {
      accessorKey: "is_active",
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
        const isActive = row.getValue("is_active") as boolean
        return (
          <Badge variant={isActive ? "default" : "secondary"}>
            {isActive ? 'Active' : 'Inactive'}
          </Badge>
        )
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const user = row.original
        
        return (
          <div className="flex items-center justify-end gap-1.5">
            {hasViewPermission && (
              <SimpleTooltip content="Lihat Detail">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-blue-200 text-blue-500 bg-blue-50/20 hover:bg-blue-100/50 hover:text-blue-600 p-0 shadow-none"
                  onClick={() => onView(user.id)}
                >
                  <Eye className="size-3.5" />
                  <span className="sr-only">View user</span>
                </Button>
              </SimpleTooltip>
            )}
            {hasEditPermission && (
              <SimpleTooltip content="Edit">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-amber-200 text-amber-600 bg-amber-50/20 hover:bg-amber-100/50 hover:text-amber-700 p-0 shadow-none"
                  onClick={() => onEdit(user.id)}
                >
                  <Edit className="size-3.5" />
                  <span className="sr-only">Edit user</span>
                </Button>
              </SimpleTooltip>
            )}
            {hasDeletePermission && (
              <SimpleTooltip content="Hapus">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-rose-200 text-rose-500 bg-rose-50/20 hover:bg-rose-100/50 hover:text-rose-600 p-0 shadow-none"
                  onClick={() => onDelete(user.id)}
                >
                  <Trash2 className="size-3.5" />
                  <span className="sr-only">Delete user</span>
                </Button>
              </SimpleTooltip>
            )}
          </div>
        )
      },
    },
  ]
}
