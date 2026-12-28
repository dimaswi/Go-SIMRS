import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import { Combobox } from "@/components/ui/combobox";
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
  Send,
  Loader2,
  RefreshCw,
  Search,
  Printer,
  Pencil,
  Trash2,
  Eye,
  Save,
  X,
} from "lucide-react";
import {
  vclaimApi,
  type VClaimReferralLocal,
  type VClaimRujukanKeluarListItem,
  type VClaimRujukanKeluarDetail,
  type VClaimRefFaskes,
  type VClaimRefPoli,
  type VClaimRefDiagnosa,
} from "@/lib/api/vclaim";
import { printApi } from "@/lib/api/print";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { BPJSPageFrame } from "./shared-page-chrome";
import { PageToolbar } from "@/components/layout/page-shell";

type SourceMode = "simrs" | "bpjs";

const statusConfig: Record<string, { label: string; className: string }> = {
  active: { label: "Aktif", className: "bg-green-50 text-green-700 border-green-200" },
  cancelled: { label: "Dibatalkan", className: "bg-red-50 text-red-700 border-red-200" },
};

const tipeRujukanLabels: Record<string, string> = {
  "0": "Penuh",
  "1": "Partial",
  "2": "Rujuk Balik",
};

export default function RujukanMonitoringPage() {
  const { toast } = useToast();

  const today = format(new Date(), "yyyy-MM-dd");
  const [sourceMode, setSourceMode] = useState<SourceMode>("simrs");
  const [loading, setLoading] = useState(false);

  // SIMRS & BPJS data
  const [simrsList, setSimrsList] = useState<VClaimReferralLocal[]>([]);
  const [bpjsList, setBpjsList] = useState<VClaimRujukanKeluarListItem[]>([]);

  // Shared filters
  const [dateType, setDateType] = useState<"rujukan" | "rencana">("rujukan");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedLocal, setSelectedLocal] = useState<VClaimReferralLocal | null>(null);
  const [selectedBPJSDetail, setSelectedBPJSDetail] = useState<VClaimRujukanKeluarDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Delete confirm
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingNoRujukan, setDeletingNoRujukan] = useState<string>("");
  const [deleting, setDeleting] = useState(false);
  const [printingVisitId, setPrintingVisitId] = useState<number | null>(null);

  // Edit sheet
  const [editOpen, setEditOpen] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editMeta, setEditMeta] = useState<{
    noRujukan: string;
    noSep: string;
    noKartu: string;
    nama: string;
  } | null>(null);
  const [editForm, setEditForm] = useState({
    version: "v2" as "v1" | "v2",
    tglRujukan: today,
    tglRencanaKunjungan: today,
    faskesLevel: "2" as "1" | "2",
    ppkDirujuk: "",
    namaPpkDirujuk: "",
    jnsPelayanan: "2",
    tipeRujukan: "0",
    poliRujukan: "",
    namaPoliRujukan: "",
    diagRujukan: "",
    namaDiagRujukan: "",
    catatan: "",
  });
  const [faskesOptions, setFaskesOptions] = useState<VClaimRefFaskes[]>([]);
  const [poliOptions, setPoliOptions] = useState<VClaimRefPoli[]>([]);
  const [diagOptions, setDiagOptions] = useState<VClaimRefDiagnosa[]>([]);
  const [searchingFaskes, setSearchingFaskes] = useState(false);
  const [searchingPoli, setSearchingPoli] = useState(false);
  const [searchingDiag, setSearchingDiag] = useState(false);
  const faskesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poliTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const diagTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setPageTitle("Rujukan");
  }, []);

  const handleSourceModeChange = (mode: SourceMode) => {
    setSourceMode(mode);
    if (mode === "bpjs") {
      setDateType("rujukan");
      setDateFrom((prev) => prev || today);
      setDateTo((prev) => prev || today);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (sourceMode === "simrs") {
        const params: Record<string, string | number> = { status: statusFilter, limit: 200 };
        if (dateType === "rencana") {
          if (dateFrom) params.tgl_rencana_from = dateFrom;
          if (dateTo) params.tgl_rencana_to = dateTo;
        } else {
          if (dateFrom) params.tgl_terbit_from = dateFrom;
          if (dateTo) params.tgl_terbit_to = dateTo;
        }
        if (search.trim()) params.search = search.trim();

        const resp = await vclaimApi.getRujukanList(params as any);
        setSimrsList(resp.data.data || []);
      } else {
        const start = dateFrom || today;
        const end = dateTo || start;
        const resp = await vclaimApi.getListRujukanKeluar(start, end);
        setBpjsList(resp.data.data || []);
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          err?.response?.data?.error ||
          (sourceMode === "bpjs"
            ? "Gagal mengambil daftar Rujukan Keluar dari BPJS VClaim"
            : "Gagal memuat data Rujukan SIMRS"),
      });
      if (sourceMode === "bpjs") setBpjsList([]);
      else setSimrsList([]);
    } finally {
      setLoading(false);
    }
  }, [sourceMode, dateType, dateFrom, dateTo, statusFilter, search, today, toast]);

  useEffect(() => {
    loadData();
  }, [sourceMode, dateType, dateFrom, dateTo, statusFilter]);

  const handleSearch = () => loadData();

  const handleReset = () => {
    setDateType("rujukan");
    setDateFrom(sourceMode === "bpjs" ? today : "");
    setDateTo(sourceMode === "bpjs" ? today : "");
    setStatusFilter("all");
    setSearch("");
  };

  const filteredBpjsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bpjsList;
    return bpjsList.filter(
      (item) =>
        item.noRujukan?.toLowerCase().includes(q) ||
        item.noSep?.toLowerCase().includes(q) ||
        item.noKartu?.toLowerCase().includes(q) ||
        item.nama?.toLowerCase().includes(q) ||
        item.ppkDirujuk?.toLowerCase().includes(q) ||
        item.namaPpkDirujuk?.toLowerCase().includes(q)
    );
  }, [bpjsList, search]);

  const handlePrintRujukan = async (visitId: number) => {
    setPrintingVisitId(visitId);
    try {
      await printApi.referralLetter(visitId);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mencetak",
        description: err?.response?.data?.error || "Gagal memuat cetakan Surat Rujukan.",
      });
    } finally {
      setPrintingVisitId(null);
    }
  };

  const handleOpenDetailLocal = (item: VClaimReferralLocal) => {
    setSelectedLocal(item);
    setSelectedBPJSDetail(null);
    setDetailOpen(true);
  };

  const handleOpenDetailBPJS = async (noRujukan: string) => {
    setSelectedLocal(null);
    setSelectedBPJSDetail(null);
    setDetailOpen(true);
    setLoadingDetail(true);
    try {
      const res = await vclaimApi.getRujukanKeluarByNomor(noRujukan);
      setSelectedBPJSDetail(res.data.data || null);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal mengambil detail BPJS",
        description: err?.response?.data?.error || "Detail rujukan keluar tidak ditemukan.",
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingNoRujukan) return;
    setDeleting(true);
    try {
      await vclaimApi.deleteRujukan(deletingNoRujukan);
      toast({ title: "Berhasil", description: `Rujukan ${deletingNoRujukan} berhasil dihapus dari BPJS.` });
      setDeleteOpen(false);
      setDeletingNoRujukan("");
      loadData();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: err?.response?.data?.error || "Gagal menghapus rujukan BPJS.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const applyEditForm = (params: {
    noRujukan: string;
    noSep?: string;
    noKartu?: string;
    nama?: string;
    version?: string;
    tglRujukan?: string;
    tglRencanaKunjungan?: string;
    ppkDirujuk?: string;
    namaPpkDirujuk?: string;
    jnsPelayanan?: string;
    tipeRujukan?: string;
    poliRujukan?: string;
    namaPoliRujukan?: string;
    diagRujukan?: string;
    namaDiagRujukan?: string;
    catatan?: string;
  }) => {
    setEditMeta({
      noRujukan: params.noRujukan,
      noSep: params.noSep || "",
      noKartu: params.noKartu || "",
      nama: params.nama || "",
    });
    const normalizedTipe = params.tipeRujukan === "1" || params.tipeRujukan === "2" ? params.tipeRujukan : "0";
    const normalizedJns = params.jnsPelayanan === "1" ? "1" : "2";
    const normalizedVersion = params.version === "v1" ? "v1" : "v2";
    setEditForm({
      version: normalizedVersion,
      tglRujukan: params.tglRujukan || today,
      tglRencanaKunjungan: params.tglRencanaKunjungan || params.tglRujukan || today,
      faskesLevel: "2",
      ppkDirujuk: params.ppkDirujuk || "",
      namaPpkDirujuk: params.namaPpkDirujuk || "",
      jnsPelayanan: normalizedJns,
      tipeRujukan: normalizedTipe,
      poliRujukan: normalizedTipe === "2" ? "" : params.poliRujukan || "",
      namaPoliRujukan: normalizedTipe === "2" ? "" : params.namaPoliRujukan || "",
      diagRujukan: params.diagRujukan || "",
      namaDiagRujukan: params.namaDiagRujukan || "",
      catatan: params.catatan || "",
    });
    setFaskesOptions(
      params.ppkDirujuk ? [{ kode: params.ppkDirujuk, nama: params.namaPpkDirujuk || params.ppkDirujuk }] : []
    );
    setPoliOptions(
      params.poliRujukan && normalizedTipe !== "2"
        ? [{ kode: params.poliRujukan, nama: params.namaPoliRujukan || params.poliRujukan }]
        : []
    );
    setDiagOptions(
      params.diagRujukan
        ? [{ kode: params.diagRujukan, nama: params.namaDiagRujukan || params.diagRujukan }]
        : []
    );
  };

  const handleOpenEditLocal = (item: VClaimReferralLocal) => {
    applyEditForm({
      noRujukan: item.no_rujukan,
      noSep: item.no_sep,
      noKartu: item.no_kartu,
      nama: item.nama_peserta,
      version: item.version,
      tglRujukan: item.tgl_rujukan,
      tglRencanaKunjungan: item.tgl_rencana_kunjungan,
      ppkDirujuk: item.ppk_dirujuk,
      namaPpkDirujuk: item.nama_ppk_dirujuk,
      jnsPelayanan: item.jns_pelayanan,
      tipeRujukan: item.tipe_rujukan,
      poliRujukan: item.poli_rujukan,
      namaPoliRujukan: item.poli_rujukan_nama,
      diagRujukan: item.diag_rujukan,
      namaDiagRujukan: item.diag_rujukan_nama,
      catatan: item.catatan,
    });
    setEditOpen(true);
  };

  const handleOpenEditBPJS = async (item: VClaimRujukanKeluarListItem) => {
    applyEditForm({
      noRujukan: item.noRujukan,
      noSep: item.noSep,
      noKartu: item.noKartu,
      nama: item.nama,
      version: "v2",
      tglRujukan: item.tglRujukan,
      tglRencanaKunjungan: item.tglRujukan,
      ppkDirujuk: item.ppkDirujuk,
      namaPpkDirujuk: item.namaPpkDirujuk,
      jnsPelayanan: item.jnsPelayanan,
    });
    setEditOpen(true);
    setLoadingEdit(true);
    try {
      const res = await vclaimApi.getRujukanKeluarByNomor(item.noRujukan);
      const d = res.data.data;
      if (d) {
        applyEditForm({
          noRujukan: d.noRujukan || item.noRujukan,
          noSep: d.noSep || item.noSep,
          noKartu: d.noKartu || item.noKartu,
          nama: d.nama || item.nama,
          version: "v2",
          tglRujukan: d.tglRujukan || item.tglRujukan,
          tglRencanaKunjungan: d.tglRencanaKunjungan || d.tglRujukan || item.tglRujukan,
          ppkDirujuk: d.ppkDirujuk || item.ppkDirujuk,
          namaPpkDirujuk: d.namaPpkDirujuk || item.namaPpkDirujuk,
          jnsPelayanan: d.jnsPelayanan || item.jnsPelayanan,
          tipeRujukan: d.tipeRujukan,
          poliRujukan: d.poliRujukan,
          namaPoliRujukan: d.namaPoliRujukan,
          diagRujukan: d.diagRujukan,
          namaDiagRujukan: d.namaDiagRujukan,
          catatan: d.catatan,
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Peringatan",
        description: err?.response?.data?.error || "Gagal mengambil detail lengkap rujukan dari BPJS. Lengkapi kolom secara manual.",
      });
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleFaskesSearch = (keyword: string) => {
    if (faskesTimer.current) clearTimeout(faskesTimer.current);
    const trimmed = keyword.trim();
    if (trimmed.length < 2) return;
    faskesTimer.current = setTimeout(async () => {
      setSearchingFaskes(true);
      try {
        const res = await vclaimApi.searchFaskes(trimmed, editForm.faskesLevel);
        setFaskesOptions(res.data.data || []);
      } catch {
        // ignore search error
      } finally {
        setSearchingFaskes(false);
      }
    }, 350);
  };

  const handlePoliSearch = (keyword: string) => {
    if (poliTimer.current) clearTimeout(poliTimer.current);
    const trimmed = keyword.trim();
    if (trimmed.length < 2) return;
    poliTimer.current = setTimeout(async () => {
      setSearchingPoli(true);
      try {
        const res = await vclaimApi.searchPoli(trimmed);
        setPoliOptions(res.data.data || []);
      } catch {
        // ignore search error
      } finally {
        setSearchingPoli(false);
      }
    }, 350);
  };

  const handleDiagSearch = (keyword: string) => {
    if (diagTimer.current) clearTimeout(diagTimer.current);
    const trimmed = keyword.trim();
    if (trimmed.length < 2) return;
    diagTimer.current = setTimeout(async () => {
      setSearchingDiag(true);
      try {
        const res = await vclaimApi.searchDiagnosa(trimmed);
        setDiagOptions(res.data.data || []);
      } catch {
        // ignore search error
      } finally {
        setSearchingDiag(false);
      }
    }, 350);
  };

  const handleSaveEdit = async () => {
    if (!editMeta) return;
    if (!editForm.ppkDirujuk.trim()) {
      toast({ variant: "destructive", title: "Error", description: "PPK Dirujuk wajib dipilih / diisi" });
      return;
    }
    if (!editForm.diagRujukan.trim()) {
      toast({ variant: "destructive", title: "Error", description: "Diagnosa rujukan wajib dipilih / diisi" });
      return;
    }
    if (editForm.version === "v2" && (!editForm.tglRujukan || !editForm.tglRencanaKunjungan)) {
      toast({ variant: "destructive", title: "Error", description: "Tanggal rujukan & rencana kunjungan wajib diisi" });
      return;
    }

    setSavingEdit(true);
    try {
      const commonPayload = {
        no_sep: editMeta.noSep || undefined,
        no_kartu: editMeta.noKartu || undefined,
        nama_peserta: editMeta.nama || undefined,
        ppk_dirujuk: editForm.ppkDirujuk.trim(),
        nama_ppk_dirujuk: editForm.namaPpkDirujuk || undefined,
        jns_pelayanan: editForm.jnsPelayanan,
        catatan: editForm.catatan,
        diag_rujukan: editForm.diagRujukan.trim(),
        diag_rujukan_nama: editForm.namaDiagRujukan || undefined,
        tipe_rujukan: editForm.tipeRujukan,
        poli_rujukan: editForm.tipeRujukan === "2" ? "" : editForm.poliRujukan.trim(),
        poli_rujukan_nama: editForm.tipeRujukan === "2" ? "" : editForm.namaPoliRujukan || undefined,
      };

      if (editForm.version === "v1") {
        await vclaimApi.updateRujukanV1(editMeta.noRujukan, {
          ...commonPayload,
          tgl_rujukan: editForm.tglRujukan,
        });
      } else {
        await vclaimApi.updateRujukanV2(editMeta.noRujukan, {
          ...commonPayload,
          tgl_rujukan: editForm.tglRujukan,
          tgl_rencana_kunjungan: editForm.tglRencanaKunjungan,
        });
      }

      toast({
        title: "Berhasil",
        description: `Rujukan ${editMeta.noRujukan} berhasil diperbarui (${editForm.version.toUpperCase()}).`,
      });
      setEditOpen(false);
      setEditMeta(null);
      loadData();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: err?.response?.data?.error || "Gagal memperbarui Rujukan BPJS.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const simrsColumns = useMemo<ColumnDef<VClaimReferralLocal>[]>(
    () => [
      {
        id: "no",
        header: () => <div className="text-center">#</div>,
        cell: ({ row }) => <div className="text-center text-muted-foreground text-sm">{row.index + 1}</div>,
      },
      {
        accessorKey: "no_rujukan",
        header: "No. Rujukan",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="space-y-0.5">
              <div className="font-mono text-xs font-semibold text-foreground">{r.no_rujukan}</div>
              <div className="flex items-center gap-1">
                <Badge variant="outline" className="text-[10px] rounded-none px-1.5">
                  {r.version ? r.version.toUpperCase() : "BPJS"}
                </Badge>
                {r.is_khusus && (
                  <Badge variant="secondary" className="text-[10px] rounded-none px-1.5">
                    Khusus
                  </Badge>
                )}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "no_sep",
        header: "No. SEP",
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.no_sep || "-"}</span>,
      },
      {
        id: "peserta",
        header: "Peserta",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.nama_peserta || "-"}</div>
            <div className="font-mono text-muted-foreground">{row.original.no_kartu || "-"}</div>
          </div>
        ),
      },
      {
        accessorKey: "tgl_rujukan",
        header: "Tgl Rujukan",
        cell: ({ row }) => <span className="text-xs">{row.original.tgl_rujukan || "-"}</span>,
      },
      {
        id: "ppk",
        header: "Faskes Tujuan",
        cell: ({ row }) => (
          <div className="text-xs max-w-[200px]">
            <div className="font-medium truncate">{row.original.nama_ppk_dirujuk || "-"}</div>
            <div className="font-mono text-[11px] text-muted-foreground">{row.original.ppk_dirujuk || "-"}</div>
          </div>
        ),
      },
      {
        id: "poli_diag",
        header: "Poli & Diagnosa",
        cell: ({ row }) => (
          <div className="text-xs max-w-[200px]">
            <div className="truncate">{row.original.poli_rujukan_nama || row.original.poli_rujukan || "-"}</div>
            <div className="text-[11px] text-muted-foreground truncate">
              {row.original.diag_rujukan || "-"} {row.original.diag_rujukan_nama ? `· ${row.original.diag_rujukan_nama}` : ""}
            </div>
          </div>
        ),
      },
      {
        id: "tipe",
        header: "Tipe",
        cell: ({ row }) => (
          <span className="text-xs">{tipeRujukanLabels[row.original.tipe_rujukan || ""] || row.original.tipe_rujukan || "-"}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const cfg = statusConfig[row.original.status || "active"] || {
            label: row.original.status || "-",
            className: "bg-gray-50 text-gray-600 border-gray-200",
          };
          return (
            <Badge variant="outline" className={cn("text-[10px] rounded-none", cfg.className)}>
              {cfg.label}
            </Badge>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 rounded-none" onClick={() => handleOpenDetailLocal(item)}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Detail Rujukan</TooltipContent>
                </Tooltip>
                {item.visit_id && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-none"
                        disabled={printingVisitId === item.visit_id}
                        onClick={() => handlePrintRujukan(item.visit_id!)}
                      >
                        {printingVisitId === item.visit_id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Cetak Surat Rujukan</TooltipContent>
                  </Tooltip>
                )}
                {item.status !== "cancelled" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-none text-amber-600 hover:text-amber-700"
                        onClick={() => handleOpenEditLocal(item)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Edit Rujukan BPJS</TooltipContent>
                  </Tooltip>
                )}
                {item.status !== "cancelled" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                        onClick={() => {
                          setDeletingNoRujukan(item.no_rujukan);
                          setDeleteOpen(true);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Hapus Rujukan BPJS</TooltipContent>
                  </Tooltip>
                )}
              </TooltipProvider>
            </div>
          );
        },
      },
    ],
    [printingVisitId]
  );

  const bpjsColumns = useMemo<ColumnDef<VClaimRujukanKeluarListItem>[]>(
    () => [
      {
        id: "no",
        header: () => <div className="text-center">#</div>,
        cell: ({ row }) => <div className="text-center text-muted-foreground text-sm">{row.index + 1}</div>,
      },
      {
        accessorKey: "noRujukan",
        header: "No. Rujukan",
        cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.noRujukan}</span>,
      },
      {
        accessorKey: "noSep",
        header: "No. SEP",
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.noSep || "-"}</span>,
      },
      {
        id: "peserta",
        header: "Peserta",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.nama || "-"}</div>
            <div className="font-mono text-muted-foreground">{row.original.noKartu || "-"}</div>
          </div>
        ),
      },
      {
        accessorKey: "tglRujukan",
        header: "Tgl Rujukan",
        cell: ({ row }) => <span className="text-xs">{row.original.tglRujukan || "-"}</span>,
      },
      {
        id: "ppk",
        header: "PPK Dirujuk",
        cell: ({ row }) => (
          <div className="text-xs">
            <div className="font-medium">{row.original.namaPpkDirujuk || "-"}</div>
            <div className="font-mono text-[11px] text-muted-foreground">{row.original.ppkDirujuk || "-"}</div>
          </div>
        ),
      },
      {
        accessorKey: "jnsPelayanan",
        header: "Jns Pelayanan",
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.jnsPelayanan === "1" ? "Rawat Inap" : row.original.jnsPelayanan === "2" ? "Rawat Jalan" : row.original.jnsPelayanan || "-"}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1">
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-7 w-7 rounded-none" onClick={() => handleOpenDetailBPJS(item.noRujukan)}>
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Detail Rujukan (VClaim)</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-none text-amber-600 hover:text-amber-700"
                      onClick={() => handleOpenEditBPJS(item)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Edit Rujukan BPJS</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                      onClick={() => {
                        setDeletingNoRujukan(item.noRujukan);
                        setDeleteOpen(true);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Hapus Rujukan BPJS</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          );
        },
      },
    ],
    []
  );

  const activeRowsCount = sourceMode === "simrs" ? simrsList.length : filteredBpjsList.length;

  return (
    <BPJSPageFrame
      icon={Send}
      title="Rujukan"
      description="Monitoring dan pengelolaan Rujukan Keluar (SIMRS & BPJS VClaim)"
      noPadding
      className="space-y-0"
      actions={
        <Button variant="outline" size="sm" className="rounded-none h-8 px-3 text-xs font-semibold shadow-none" onClick={loadData} disabled={loading}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          <span className="ml-1.5">Refresh</span>
        </Button>
      }
    >
      <PageToolbar className="justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <Select value={sourceMode} onValueChange={(v) => handleSourceModeChange(v as SourceMode)}>
            <SelectTrigger className="w-[145px] h-8 rounded-none text-xs font-medium bg-white dark:bg-neutral-950">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-none">
              <SelectItem value="simrs">Sumber: SIMRS</SelectItem>
              <SelectItem value="bpjs">Sumber: BPJS</SelectItem>
            </SelectContent>
          </Select>

          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Cari no. rujukan, SEP, kartu, atau nama..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="h-8 pl-8 rounded-none text-xs bg-white dark:bg-neutral-950"
            />
          </div>

          {sourceMode === "simrs" && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[135px] h-8 rounded-none text-xs bg-white dark:bg-neutral-950">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="cancelled">Dibatalkan</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sourceMode === "simrs" && (
            <Select value={dateType} onValueChange={(v) => setDateType(v as "rujukan" | "rencana")}>
              <SelectTrigger className="w-[175px] h-8 rounded-none text-xs bg-white dark:bg-neutral-950">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                <SelectItem value="rujukan">Tgl Rujukan</SelectItem>
                <SelectItem value="rencana">Tgl Rencana Kunjungan</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-8 w-[140px] rounded-none text-xs bg-white dark:bg-neutral-950"
            title="Dari Tanggal"
          />
          <span className="text-xs text-muted-foreground">s/d</span>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-8 w-[140px] rounded-none text-xs bg-white dark:bg-neutral-950"
            title="Sampai Tanggal"
          />

          <Button onClick={handleSearch} disabled={loading} size="sm" className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 h-8 rounded-none text-xs px-3 shadow-none">
            {loading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
            Cari
          </Button>
          <Button variant="outline" size="sm" className="h-8 rounded-none text-xs px-2.5 bg-white dark:bg-neutral-950 shadow-none" onClick={handleReset} title="Reset Filter">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </PageToolbar>

      {loading ? (
        <div className="flex min-h-[220px] items-center justify-center bg-white dark:bg-neutral-950">
          <div className="text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
            <p className="mt-2 text-xs text-muted-foreground">Memuat data Rujukan ({sourceMode === "bpjs" ? "BPJS VClaim" : "SIMRS"})...</p>
          </div>
        </div>
      ) : activeRowsCount === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center bg-white dark:bg-neutral-950 text-center">
          <Send className="mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-muted-foreground">Tidak ada data Rujukan</p>
          <p className="text-xs text-muted-foreground">Coba ubah filter tanggal atau sumber pencarian</p>
        </div>
      ) : sourceMode === "simrs" ? (
        <DataTable columns={simrsColumns} data={simrsList} showSearch={false} pageSize={10} />
      ) : (
        <DataTable columns={bpjsColumns} data={filteredBpjsList} showSearch={false} pageSize={10} />
      )}

      {/* Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
          <div className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] pr-12">
            <DialogTitle className="text-[13.5px] font-bold tracking-[-0.015em] text-[var(--ink)]">
              Detail Rujukan {selectedBPJSDetail ? "(BPJS VClaim)" : "(SIMRS)"}
            </DialogTitle>
            <p className="text-[11px] font-mono text-[var(--ink-3)] mt-0.5">
              {selectedBPJSDetail
                ? `No. Rujukan: ${selectedBPJSDetail.noRujukan || "-"} • Sumber: BPJS VClaim`
                : "Informasi surat rujukan keluar pasien"}
            </p>
          </div>
          <div className="p-5 bg-[var(--subtle)]">
          {loadingDetail ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : selectedLocal ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 border p-3">
                <div><span className="text-muted-foreground">No. Rujukan</span><p className="font-mono font-semibold">{selectedLocal.no_rujukan}</p></div>
                <div><span className="text-muted-foreground">No. SEP</span><p className="font-mono">{selectedLocal.no_sep || "-"}</p></div>
                <div><span className="text-muted-foreground">Nama Peserta</span><p className="font-medium">{selectedLocal.nama_peserta || "-"}</p></div>
                <div><span className="text-muted-foreground">No. Kartu</span><p className="font-mono">{selectedLocal.no_kartu || "-"}</p></div>
                <div><span className="text-muted-foreground">Tgl Rujukan</span><p>{selectedLocal.tgl_rujukan || "-"}</p></div>
                <div><span className="text-muted-foreground">PPK Dirujuk</span><p>{selectedLocal.nama_ppk_dirujuk || selectedLocal.ppk_dirujuk || "-"}</p></div>
                <div><span className="text-muted-foreground">Poli Tujuan</span><p>{selectedLocal.poli_rujukan_nama || selectedLocal.poli_rujukan || "-"}</p></div>
                <div><span className="text-muted-foreground">Diagnosa</span><p>{selectedLocal.diag_rujukan || "-"} {selectedLocal.diag_rujukan_nama || ""}</p></div>
                <div className="col-span-2"><span className="text-muted-foreground">Catatan</span><p>{selectedLocal.catatan || "-"}</p></div>
              </div>
            </div>
          ) : selectedBPJSDetail ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 border p-3">
                <div><span className="text-muted-foreground">No. Rujukan</span><p className="font-mono font-semibold">{selectedBPJSDetail.noRujukan}</p></div>
                <div><span className="text-muted-foreground">No. SEP</span><p className="font-mono">{selectedBPJSDetail.noSep || "-"}</p></div>
                <div><span className="text-muted-foreground">Nama Peserta</span><p className="font-medium">{selectedBPJSDetail.nama || "-"}</p></div>
                <div><span className="text-muted-foreground">No. Kartu</span><p className="font-mono">{selectedBPJSDetail.noKartu || "-"}</p></div>
                <div><span className="text-muted-foreground">Tgl Rujukan</span><p>{selectedBPJSDetail.tglRujukan || "-"}</p></div>
                <div><span className="text-muted-foreground">Tgl Rencana Kunjungan</span><p>{selectedBPJSDetail.tglRencanaKunjungan || "-"}</p></div>
                <div><span className="text-muted-foreground">PPK Dirujuk</span><p>{selectedBPJSDetail.namaPpkDirujuk || selectedBPJSDetail.ppkDirujuk || "-"}</p></div>
                <div><span className="text-muted-foreground">Poli Tujuan</span><p>{selectedBPJSDetail.namaPoliRujukan || selectedBPJSDetail.poliRujukan || "-"}</p></div>
                <div><span className="text-muted-foreground">Diagnosa</span><p>{selectedBPJSDetail.diagRujukan || "-"} · {selectedBPJSDetail.namaDiagRujukan || "-"}</p></div>
                <div><span className="text-muted-foreground">Tipe Rujukan</span><p>{selectedBPJSDetail.namaTipeRujukan || selectedBPJSDetail.tipeRujukan || "-"}</p></div>
                <div className="col-span-2"><span className="text-muted-foreground">Catatan</span><p>{selectedBPJSDetail.catatan || "-"}</p></div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-3)] py-4 text-center">Detail tidak tersedia.</p>
          )}
          </div>
          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setDetailOpen(false)}>Tutup</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="rounded-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Rujukan BPJS?</AlertDialogTitle>
            <AlertDialogDescription>
              Rujukan <strong>{deletingNoRujukan}</strong> akan dihapus dari BPJS VClaim dan ditandai dibatalkan di SIMRS.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-none" disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction className="rounded-none bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={handleDelete} disabled={deleting}>
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Edit Rujukan Sheet */}
      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-2xl bg-[var(--subtle)] border-l border-[var(--line)]">
          <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 shrink-0">
            <SheetHeader className="flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                  <Pencil className="h-4 w-4" />
                </div>
                <div className="min-w-0 space-y-0.5 text-left">
                  <div className="flex items-center gap-1.5">
                    <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight">
                      Edit Rujukan BPJS
                    </SheetTitle>
                    <Badge variant="outline" className="h-4 rounded-[4px] px-1.5 font-mono text-[10px]">
                      {editForm.version.toUpperCase()}
                    </Badge>
                  </div>
                  {editMeta && (
                    <p className="font-mono text-[11px] text-[var(--ink-3)] truncate">
                      {editMeta.nama || "-"} • {editMeta.noKartu || "-"} • {editMeta.noRujukan}
                    </p>
                  )}
                </div>
              </div>
            </SheetHeader>
          </div>

          {loadingEdit ? (
            <div className="flex flex-1 items-center justify-center bg-[var(--subtle)]">
              <div className="text-center">
                <Loader2 className="mx-auto h-5 w-5 animate-spin text-[var(--wa)]" />
                <p className="mt-2 text-xs text-[var(--ink-3)]">Mengambil detail rujukan dari BPJS VClaim...</p>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto px-5 py-4 bg-[var(--subtle)] space-y-4 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                01 · Informasi Rujukan BPJS
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Endpoint Update</Label>
                  <Select
                    value={editForm.version}
                    onValueChange={(v) => setEditForm((prev) => ({ ...prev, version: v as "v1" | "v2" }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="v2">V2 (/Rujukan/2.0/Update)</SelectItem>
                      <SelectItem value="v1">V1 (/Rujukan/update)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {editForm.version === "v2" && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">
                        Tanggal Rujukan <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="date"
                        value={editForm.tglRujukan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, tglRujukan: e.target.value }))}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">
                        Tgl Rencana Kunjungan <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="date"
                        value={editForm.tglRencanaKunjungan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, tglRencanaKunjungan: e.target.value }))}
                        className="h-8 text-xs"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    Jenis Pelayanan <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={editForm.jnsPelayanan}
                    onValueChange={(v) => setEditForm((prev) => ({ ...prev, jnsPelayanan: v }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - Rawat Inap</SelectItem>
                      <SelectItem value="2">2 - Rawat Jalan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    Tipe Rujukan <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={editForm.tipeRujukan}
                    onValueChange={(v) =>
                      setEditForm((prev) => ({
                        ...prev,
                        tipeRujukan: v,
                        poliRujukan: v === "2" ? "" : prev.poliRujukan,
                        namaPoliRujukan: v === "2" ? "" : prev.namaPoliRujukan,
                      }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">0 - Penuh</SelectItem>
                      <SelectItem value="1">1 - Partial</SelectItem>
                      <SelectItem value="2">2 - Balik PRB</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Level Faskes</Label>
                  <Select
                    value={editForm.faskesLevel}
                    onValueChange={(v) => setEditForm((prev) => ({ ...prev, faskesLevel: v as "1" | "2" }))}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2">Faskes 2 (RS)</SelectItem>
                      <SelectItem value="1">Faskes 1 (FKTP)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label className="text-xs font-medium">
                    PPK Dirujuk <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    options={faskesOptions.map((f) => ({ value: f.kode, label: `${f.kode} - ${f.nama}` }))}
                    value={editForm.ppkDirujuk}
                    onValueChange={(val) => {
                      const found = faskesOptions.find((f) => f.kode === val);
                      setEditForm((prev) => ({
                        ...prev,
                        ppkDirujuk: val,
                        namaPpkDirujuk: found?.nama || prev.namaPpkDirujuk || val,
                      }));
                    }}
                    onSearchChange={handleFaskesSearch}
                    placeholder={searchingFaskes ? "Mencari faskes..." : "Ketik nama/kode faskes (min. 2 huruf)..."}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    Poli Rujukan <span className="text-muted-foreground font-normal">(Opsional)</span>
                  </Label>
                  <Combobox
                    options={poliOptions.map((p) => ({ value: p.kode, label: `${p.kode} - ${p.nama}` }))}
                    value={editForm.poliRujukan}
                    onValueChange={(val) => {
                      const found = poliOptions.find((p) => p.kode === val);
                      setEditForm((prev) => ({
                        ...prev,
                        poliRujukan: val,
                        namaPoliRujukan: found?.nama || prev.namaPoliRujukan || val,
                      }));
                    }}
                    onSearchChange={handlePoliSearch}
                    disabled={editForm.tipeRujukan === "2"}
                    placeholder={
                      editForm.tipeRujukan === "2"
                        ? "Kosong untuk Tipe 2 (Balik PRB)"
                        : searchingPoli
                          ? "Mencari poli..."
                          : "Ketik nama poli (min. 2 huruf)..."
                    }
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    Diagnosa Rujukan (ICD-10) <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    options={diagOptions.map((d) => ({ value: d.kode, label: `${d.kode} - ${d.nama}` }))}
                    value={editForm.diagRujukan}
                    onValueChange={(val) => {
                      const found = diagOptions.find((d) => d.kode === val);
                      setEditForm((prev) => ({
                        ...prev,
                        diagRujukan: val,
                        namaDiagRujukan: found?.nama || prev.namaDiagRujukan || val,
                      }));
                    }}
                    onSearchChange={handleDiagSearch}
                    placeholder={searchingDiag ? "Mencari diagnosa..." : "Ketik kode/nama diagnosa..."}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Catatan Rujukan</Label>
                <Textarea
                  value={editForm.catatan}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, catatan: e.target.value }))}
                  placeholder="Catatan tambahan rujukan..."
                  rows={3}
                  className="text-xs"
                />
              </div>
            </div>
          )}

          <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2 shrink-0">
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setEditOpen(false)} disabled={savingEdit}>
              Batal
            </Button>
            <Button variant="brand" size="sm" className="h-8 rounded-[5px] px-3.5 text-xs" onClick={handleSaveEdit} disabled={savingEdit || loadingEdit}>
              {savingEdit ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
              Simpan ke BPJS
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </BPJSPageFrame>
  );
}
