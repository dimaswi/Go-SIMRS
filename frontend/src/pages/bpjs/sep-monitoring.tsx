import { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  RefreshCw,
  Search,
  Printer,
  Pencil,
  Trash2,
  Eye,
  X,
  FileText,
} from "lucide-react";
import { api } from "@/lib/api";
import { vclaimApi, type SEPLocal } from "@/lib/api/vclaim";
import { printApi } from "@/lib/api/print";
import { SEPDetailSheet } from "@/components/sep/sep-detail-sheet";
import { BPJSPageFrame } from "./shared-page-chrome";
import { PageToolbar } from "@/components/layout/page-shell";
import { cn } from "@/lib/utils";

type SEPRow = SEPLocal & {
  patient?: {
    id?: number;
    no_rm?: string;
    nama_lengkap?: string;
  };
  registration?: {
    id?: number;
    registration_number?: string;
    status?: string;
  };
  visit?: {
    id?: number;
    visit_number?: string;
    status?: string;
    room?: {
      id?: number;
      name?: string;
    };
  };
};

const statusBadgeMap: Record<string, { label: string; className: string }> = {
  active: {
    label: "Aktif",
    className:
      "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700",
  },
  aktif: {
    label: "Aktif",
    className:
      "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700",
  },
  deleted: {
    label: "Dihapus",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
  },
  cancelled: {
    label: "Dibatalkan",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
  },
  batal: {
    label: "Dibatalkan",
    className: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300",
  },
};

function isInapPelayanan(jns?: string): boolean {
  const val = (jns || "").toLowerCase();
  return val === "1" || val.includes("inap");
}

export default function SEPMonitoringPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [sepList, setSepList] = useState<SEPRow[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [pelayananFilter, setPelayananFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Drawer detail/edit SEP
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerEditMode, setDrawerEditMode] = useState(false);
  const [selectedSEP, setSelectedSEP] = useState<SEPRow | null>(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<SEPRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [printingId, setPrintingId] = useState<number | null>(null);

  useEffect(() => {
    setPageTitle("Monitoring SEP");
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await vclaimApi.getSEPList({ limit: 200 });
      const rows = (res.data?.data || []) as SEPRow[];
      setSepList(rows);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Memuat Data SEP",
        description: error?.response?.data?.error || "Terjadi kesalahan saat mengambil data SEP.",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sepList.filter((item) => {
      const normalizedStatus = (item.status || "active").toLowerCase();
      if (statusFilter === "active") {
        if (normalizedStatus !== "active" && normalizedStatus !== "aktif") {
          return false;
        }
      } else if (statusFilter !== "all" && normalizedStatus !== statusFilter) {
        return false;
      }
      if (pelayananFilter === "1" && !isInapPelayanan(item.jns_pelayanan)) {
        return false;
      }
      if (pelayananFilter === "2" && isInapPelayanan(item.jns_pelayanan)) {
        return false;
      }
      if (dateFrom && (item.tgl_sep || "") < dateFrom) {
        return false;
      }
      if (dateTo && (item.tgl_sep || "") > dateTo) {
        return false;
      }
      if (q) {
        const hay = [
          item.no_sep,
          item.no_kartu,
          item.nama_pasien,
          item.patient?.nama_lengkap,
          item.no_mr,
          item.patient?.no_rm,
          item.registration?.registration_number,
          item.visit?.visit_number,
          item.visit?.room?.name,
          item.nama_poli,
          item.nama_dpjp,
          item.diag_awal,
          item.nama_diagnosa,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sepList, statusFilter, pelayananFilter, dateFrom, dateTo, search]);

  const openDrawer = (sep: SEPRow, editMode: boolean) => {
    setSelectedSEP(sep);
    setDrawerEditMode(editMode);
    setDrawerOpen(true);
  };

  const handlePrint = async (sep: SEPRow) => {
    if (!sep.id) return;
    setPrintingId(sep.id);
    try {
      await printApi.sep(sep.id);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mencetak SEP",
        description: error?.response?.data?.error || "Terjadi kesalahan saat mencetak SEP.",
      });
    } finally {
      setPrintingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.no_sep) return;
    setDeleting(true);
    try {
      await api.delete(`/bpjs/vclaim/sep/${encodeURIComponent(deleteTarget.no_sep)}`);
      toast({
        title: "Berhasil",
        description: `SEP ${deleteTarget.no_sep} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      await loadData();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Menghapus SEP",
        description: error?.response?.data?.error || "Terjadi kesalahan saat menghapus SEP.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const columns: ColumnDef<SEPRow>[] = [
    {
      accessorKey: "no_sep",
      header: "No. SEP",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <button
            type="button"
            onClick={() => openDrawer(item, false)}
            className="font-mono text-xs font-semibold text-primary hover:underline text-left whitespace-nowrap"
          >
            {item.no_sep}
          </button>
        );
      },
    },
    {
      accessorKey: "tgl_sep",
      header: "Tgl SEP",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground whitespace-nowrap">
          {row.original.tgl_sep || "-"}
        </span>
      ),
    },
    {
      id: "pasien",
      header: "Pasien",
      cell: ({ row }) => {
        const item = row.original;
        const nama = item.patient?.nama_lengkap || item.nama_pasien || "-";
        return (
          <span className="text-xs font-medium truncate block max-w-[190px]" title={nama}>
            {nama}
          </span>
        );
      },
    },
    {
      id: "kunjungan",
      header: "Kunjungan",
      cell: ({ row }) => {
        const item = row.original;
        const visitLabel = item.visit?.visit_number
          ? item.visit.visit_number
          : item.visit_id
            ? `Visit #${item.visit_id}`
            : "-";
        return (
          <span
            className="font-mono text-xs text-foreground whitespace-nowrap"
            title={item.visit?.room?.name ? `${visitLabel} · ${item.visit.room.name}` : visitLabel}
          >
            {visitLabel}
          </span>
        );
      },
    },
    {
      id: "pelayanan",
      header: "Pelayanan & Kelas",
      cell: ({ row }) => {
        const item = row.original;
        const inap = isInapPelayanan(item.jns_pelayanan);
        return (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <Badge
              variant="outline"
              className={cn(
                "rounded-[4px] text-[10px] px-1.5 py-0",
                inap
                  ? "border-blue-300 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
              )}
            >
              {inap ? "Rawat Inap" : "Rawat Jalan"}
            </Badge>
            <span className="text-[11px] text-muted-foreground">
              Kls {item.kls_rawat_hak || "-"}
            </span>
          </div>
        );
      },
    },
    {
      id: "poli_dpjp",
      header: "Poli & DPJP",
      cell: ({ row }) => {
        const item = row.original;
        const poli = item.nama_poli || item.kode_poli || "-";
        const dpjp = item.nama_dpjp || "-";
        return (
          <span className="text-xs truncate block max-w-[200px]" title={`${poli} — ${dpjp}`}>
            <span className="font-medium">{poli}</span>
            {item.nama_dpjp ? <span className="text-muted-foreground"> · {dpjp}</span> : null}
          </span>
        );
      },
    },
    {
      id: "diagnosa",
      header: "Diagnosa",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <span
            className="font-mono text-xs font-medium whitespace-nowrap"
            title={item.nama_diagnosa || undefined}
          >
            {item.diag_awal || "-"}
          </span>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const st = row.original.status || "active";
        const cfg = statusBadgeMap[st] || {
          label: st,
          className: "bg-muted text-muted-foreground",
        };
        return (
          <Badge variant="outline" className={cn("rounded-none text-[10px]", cfg.className)}>
            {cfg.label}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => {
        const item = row.original;
        const isDeleted = item.status === "deleted" || item.status === "cancelled";
        return (
          <TooltipProvider>
            <div className="flex items-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-none"
                    onClick={() => openDrawer(item, false)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Detail SEP</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-none"
                    onClick={() => openDrawer(item, true)}
                    disabled={isDeleted}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit SEP (Drawer)</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-none"
                    onClick={() => handlePrint(item)}
                    disabled={printingId === item.id || isDeleted}
                  >
                    {printingId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Printer className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Cetak SEP</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                    onClick={() => setDeleteTarget(item)}
                    disabled={isDeleted}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Hapus SEP</TooltipContent>
              </Tooltip>
            </div>
          </TooltipProvider>
        );
      },
    },
  ];

  const hasActiveFilters =
    search !== "" ||
    pelayananFilter !== "all" ||
    statusFilter !== "active" ||
    dateFrom !== "" ||
    dateTo !== "";

  return (
    <BPJSPageFrame
      icon={FileText}
      title="SEP"
      description="Monitoring dan pengelolaan Surat Eligibilitas Peserta (SEP) dari semua kunjungan dan pendaftaran"
      noPadding
      className="space-y-0"
      actions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
          onClick={loadData}
          disabled={loading}
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          <span className="ml-1.5">Refresh</span>
        </Button>
      }
    >
      <PageToolbar className="justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari No. SEP, No. Kartu, Nama, RM, Reg, Poli, DPJP..."
              className="h-8 pl-8 rounded-none text-xs bg-white dark:bg-neutral-950"
            />
          </div>

          <Select value={pelayananFilter} onValueChange={setPelayananFilter}>
            <SelectTrigger className="w-[145px] h-8 rounded-none text-xs bg-white dark:bg-neutral-950">
              <SelectValue placeholder="Pelayanan" />
            </SelectTrigger>
            <SelectContent className="rounded-none">
              <SelectItem value="all">Semua Pelayanan</SelectItem>
              <SelectItem value="1">Rawat Inap</SelectItem>
              <SelectItem value="2">Rawat Jalan</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[130px] h-8 rounded-none text-xs bg-white dark:bg-neutral-950">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="rounded-none">
              <SelectItem value="active">Aktif</SelectItem>
              <SelectItem value="all">Semua Status</SelectItem>
              <SelectItem value="deleted">Dihapus</SelectItem>
              <SelectItem value="cancelled">Dibatalkan</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-8 w-[140px] rounded-none text-xs bg-white dark:bg-neutral-950"
            title="Dari Tanggal SEP"
          />
          <span className="text-xs text-muted-foreground">s/d</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-8 w-[140px] rounded-none text-xs bg-white dark:bg-neutral-950"
            title="Sampai Tanggal SEP"
          />

          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-none text-xs px-2.5 bg-white dark:bg-neutral-950 shadow-none"
              onClick={() => {
                setSearch("");
                setPelayananFilter("all");
                setStatusFilter("active");
                setDateFrom("");
                setDateTo("");
              }}
              title="Reset Filter"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </PageToolbar>

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center bg-white dark:bg-neutral-950">
          <div className="text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
            <p className="mt-2 text-xs text-muted-foreground">Memuat data SEP...</p>
          </div>
        </div>
      ) : filteredData.length === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center bg-white dark:bg-neutral-950 text-center">
          <FileText className="mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-muted-foreground">Tidak ada data SEP</p>
          <p className="text-xs text-muted-foreground">Coba ubah filter pencarian</p>
        </div>
      ) : (
        <DataTable columns={columns} data={filteredData} showSearch={false} pageSize={10} />
      )}

      {/* Drawer Detail & Edit SEP */}
      <SEPDetailSheet
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        sep={selectedSEP}
        initialEditMode={drawerEditMode}
        onUpdate={loadData}
        onDelete={loadData}
      />

      {/* Konfirmasi Hapus SEP */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus SEP?</AlertDialogTitle>
            <AlertDialogDescription>
              Anda akan menghapus SEP{" "}
              <span className="font-mono font-semibold">{deleteTarget?.no_sep}</span> dari BPJS
              VClaim dan SIMRS. Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menghapus...
                </>
              ) : (
                "Ya, Hapus SEP"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </BPJSPageFrame>
  );
}
