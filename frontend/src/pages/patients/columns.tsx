import type { ColumnDef } from "@tanstack/react-table";
import type { Patient } from "@/lib/api";
import { formatPatientName } from "@/lib/print-utils";
import { Button } from "@/components/ui/button";
import { Eye, Pencil, Trash2, ArrowUpDown, CheckCircle, XCircle, Smartphone, Mars, Venus } from "lucide-react";
import {
  SimpleTooltip,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { format, differenceInYears, parseISO } from "date-fns";
import { id } from "date-fns/locale";

interface PatientColumnsProps {
  onView: (patient: Patient) => void;
  onEdit: (patient: Patient) => void;
  onDelete: (patient: Patient) => void;
  canEdit: boolean;
  canDelete: boolean;
}

// Calculate age from date of birth
const calculateAge = (birthDate: string | undefined) => {
  if (!birthDate) return '-';
  try {
    const dob = parseISO(birthDate);
    const age = differenceInYears(new Date(), dob);
    return `${age} thn`;
  } catch {
    return '-';
  }
};

// Format date for display
const formatDate = (date: string | undefined) => {
  if (!date) return '-';
  try {
    return format(parseISO(date), 'dd MMM yyyy', { locale: id });
  } catch {
    return '-';
  }
};

export const createPatientColumns = ({
  onView,
  onEdit,
  onDelete,
  canEdit,
  canDelete,
}: PatientColumnsProps): ColumnDef<Patient>[] => [
  {
    accessorKey: "no_rm",
    sortDescFirst: false,
    header: ({ column }) => (
      <Button
        variant="ghost"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        className="h-8 p-0 hover:bg-transparent"
      >
        No. RM
        <ArrowUpDown className="ml-2 h-4 w-4" />
      </Button>
    ),
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-xs font-semibold text-[var(--ink)] whitespace-nowrap">
          {row.original.no_rm}
        </span>
        {row.original.registration_source === 'mjkn' && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center justify-center h-4 w-4 rounded-[4px] bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300 shrink-0">
                  <Smartphone className="h-3 w-3" />
                </span>
              </TooltipTrigger>
              <TooltipContent>
                <p>Pasien terdaftar dari Mobile JKN</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
    ),
  },
  {
    accessorKey: "nama_lengkap",
    sortDescFirst: false,
    header: ({ column }) => (
      <Button
        variant="ghost"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        className="h-8 p-0 hover:bg-transparent"
      >
        Nama Pasien
        <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
      </Button>
    ),
    cell: ({ row, table }) => {
      const meta = table.options.meta as { onView?: (patient: Patient) => void };
      const fullName = formatPatientName(
        row.original.nama_lengkap,
        row.original.jenis_kelamin,
        row.original.status_perkawinan,
        row.original.tanggal_lahir
      );
      return (
        <div className="flex items-center gap-2 min-w-0 max-w-[230px]">
          <span className="size-6 rounded-full bg-[var(--rail)] border border-[var(--line)] flex items-center justify-center shrink-0">
            {row.original.jenis_kelamin === 'L' ? (
              <Mars className="size-3 text-blue-500" />
            ) : (
              <Venus className="size-3 text-pink-500" />
            )}
          </span>
          <button
            type="button"
            onClick={() => meta?.onView?.(row.original)}
            title={row.original.nik ? `${fullName} • NIK ${row.original.nik}` : fullName}
            className="text-xs font-medium text-[var(--ink)] text-left truncate hover:text-[var(--wa)] hover:underline cursor-pointer"
          >
            {fullName}
          </button>
          {row.original.status === "Aktif" ? (
            <CheckCircle className="h-3 w-3 shrink-0 text-[var(--wa)]" />
          ) : (
            <XCircle className="h-3 w-3 shrink-0 text-[var(--danger)]" />
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "tanggal_lahir",
    sortDescFirst: false,
    header: ({ column }) => (
      <Button
        variant="ghost"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        className="h-8 p-0 hover:bg-transparent"
      >
        Umur
        <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
      </Button>
    ),
    cell: ({ row }) => {
      const dobTitle = [row.original.tempat_lahir, formatDate(row.original.tanggal_lahir)]
        .filter((v) => v && v !== '-')
        .join(', ');
      return (
        <span
          className="text-xs font-medium text-[var(--ink)] whitespace-nowrap"
          title={dobTitle || undefined}
        >
          {calculateAge(row.original.tanggal_lahir)}
        </span>
      );
    },
  },
  {
    accessorKey: "no_hp",
    sortDescFirst: false,
    header: ({ column }) => (
      <Button
        variant="ghost"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        className="h-8 p-0 hover:bg-transparent"
      >
        No. HP
        <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
      </Button>
    ),
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--ink-2)] whitespace-nowrap">
        {row.original.no_hp || '-'}
      </span>
    ),
  },
  {
    accessorKey: "alamat_domisili",
    sortDescFirst: false,
    header: ({ column }) => (
      <Button
        variant="ghost"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        className="h-8 p-0 hover:bg-transparent"
      >
        Alamat
        <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
      </Button>
    ),
    cell: ({ row }) => {
      const alamat = row.original.alamat_domisili || row.original.alamat_ktp || '-';
      const kelurahan = row.original.kelurahan_domisili || row.original.kelurahan_ktp || '';
      const kecamatan = row.original.kecamatan_domisili || row.original.kecamatan_ktp || '';
      const fullAddress = [alamat !== '-' ? alamat : '', kelurahan, kecamatan].filter(Boolean).join(', ');
      
      return (
        <span
          className="block text-xs text-[var(--ink-2)] truncate max-w-[190px]"
          title={fullAddress || alamat}
        >
          {fullAddress || alamat}
        </span>
      );
    },
  },
  {
    accessorKey: "tanggal_kunjungan_terakhir",
    sortDescFirst: false,
    header: ({ column }) => (
      <Button
        variant="ghost"
        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        className="h-8 p-0 hover:bg-transparent"
      >
        Kunjungan
        <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
      </Button>
    ),
    cell: ({ row }) => (
      <span className="font-mono text-xs text-[var(--ink-3)] whitespace-nowrap">
        {formatDate(row.original.tanggal_kunjungan_terakhir)}
      </span>
    ),
  },
  {
    id: "actions",
    header: () => <div className="text-right">Aksi</div>,
    cell: ({ row }) => (
      <div className="flex items-center justify-end gap-1">
        <SimpleTooltip content="Lihat Detail">
          <Button
            variant="outline"
            size="icon"
            className="size-7 rounded-[5px] border border-blue-200 text-blue-600 bg-blue-50/30 hover:bg-blue-100/60 p-0 shadow-none"
            onClick={() => onView(row.original)}
          >
            <Eye className="size-3.5" />
          </Button>
        </SimpleTooltip>
        {canEdit && (
          <SimpleTooltip content="Edit Pasien">
            <Button
              variant="outline"
              size="icon"
              className="size-7 rounded-[5px] border border-amber-200 text-amber-600 bg-amber-50/30 hover:bg-amber-100/60 p-0 shadow-none"
              onClick={() => onEdit(row.original)}
            >
              <Pencil className="size-3.5" />
            </Button>
          </SimpleTooltip>
        )}
        {canDelete && (
          <SimpleTooltip content="Hapus Pasien">
            <Button
              variant="outline"
              size="icon"
              className="size-7 rounded-[5px] border border-rose-200 text-rose-600 bg-rose-50/30 hover:bg-rose-100/60 p-0 shadow-none"
              onClick={() => onDelete(row.original)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </SimpleTooltip>
        )}
      </div>
    ),
  },
];
