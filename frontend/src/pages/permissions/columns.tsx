import type { ColumnDef } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { SimpleTooltip } from "@/components/ui/tooltip"
import { Eye, Edit, Trash2, ArrowUpDown } from "lucide-react"
import { createSelectColumn } from "@/components/ui/data-table-utils"

interface Permission {
  id: number;
  name: string;
  description: string;
}

interface PermissionColumnsProps {
  onView: (id: number) => void
  onEdit: (id: number) => void
  onDelete: (id: number) => void
  hasViewPermission: boolean
  hasEditPermission: boolean
  hasDeletePermission: boolean
}

export function createPermissionColumns({
  onView,
  onEdit,
  onDelete,
  hasViewPermission,
  hasEditPermission,
  hasDeletePermission,
}: PermissionColumnsProps): ColumnDef<Permission>[] {
  return [
    createSelectColumn<Permission>(),
    {
      accessorKey: "name",
      sortDescFirst: false,
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Name
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const permission = row.original
        return (
          <div className="flex flex-col">
            <button
              onClick={() => onView(permission.id)}
              className="font-medium font-mono text-sm text-primary hover:underline text-left"
            >
              {permission.name}
            </button>
          </div>
        )
      },
    },
    {
      accessorKey: "description",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="h-8 p-0 hover:bg-transparent"
          >
            Description
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => {
        const description = row.getValue("description") as string
        return (
          <div className="text-muted-foreground">
            {description || "No description"}
          </div>
        )
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const permission = row.original
        
        return (
          <div className="flex items-center justify-end gap-1.5">
            {hasViewPermission && (
              <SimpleTooltip content="Lihat Detail">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-blue-200 text-blue-500 bg-blue-50/20 hover:bg-blue-100/50 hover:text-blue-600 p-0 shadow-none"
                  onClick={() => onView(permission.id)}
                >
                  <Eye className="size-3.5" />
                  <span className="sr-only">View permission</span>
                </Button>
              </SimpleTooltip>
            )}
            {hasEditPermission && (
              <SimpleTooltip content="Edit">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-amber-200 text-amber-600 bg-amber-50/20 hover:bg-amber-100/50 hover:text-amber-700 p-0 shadow-none"
                  onClick={() => onEdit(permission.id)}
                >
                  <Edit className="size-3.5" />
                  <span className="sr-only">Edit permission</span>
                </Button>
              </SimpleTooltip>
            )}
            {hasDeletePermission && (
              <SimpleTooltip content="Hapus">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7 rounded-[5px] border border-rose-200 text-rose-500 bg-rose-50/20 hover:bg-rose-100/50 hover:text-rose-600 p-0 shadow-none"
                  onClick={() => onDelete(permission.id)}
                >
                  <Trash2 className="size-3.5" />
                  <span className="sr-only">Delete permission</span>
                </Button>
              </SimpleTooltip>
            )}
          </div>
        )
      },
    },
  ]
}
