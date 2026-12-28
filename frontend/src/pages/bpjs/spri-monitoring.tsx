import { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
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
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  RefreshCw,
  Search,
  Printer,
  Pencil,
  Trash2,
  FileText,
  X,
  Eye,
  Save,
  Send,
  UserCheck,
  ShieldCheck,
  PenTool,
} from "lucide-react";
import { vclaimApi, type SPRILocal, type VClaimListRencanaKontrolItem, type VClaimSuratKontrolDetail } from "@/lib/api/vclaim";
import { signatureApi } from "@/lib/api/signature";
import { SignOnBehalfDialog } from "@/components/signature/sign-on-behalf-dialog";
import { printApi } from "@/lib/api/print";
import { PoliDokterSelector } from "@/components/sep/poli-dokter-selector";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { BPJSPageFrame } from "./shared-page-chrome";
import { PageToolbar } from "@/components/layout/page-shell";

const statusConfig: Record<string, { label: string; variant: string; className: string }> = {
  active: { label: "Aktif", variant: "outline", className: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700 font-semibold" },
  draft: { label: "Draft", variant: "outline", className: "bg-amber-50 text-amber-700 border-amber-300" },
  terdaftar: { label: "Terdaftar", variant: "outline", className: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700" },
  sep_created: { label: "Terbit", variant: "outline", className: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700 font-semibold" },
  used: { label: "Digunakan", variant: "outline", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  cancelled: { label: "Batal", variant: "outline", className: "bg-red-50 text-red-700 border-red-200" },
};

export default function SPRIMonitoringPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [sourceMode, setSourceMode] = useState<"simrs" | "bpjs">("simrs");
  const [spriList, setSpriList] = useState<SPRILocal[]>([]);
  const [bpjsList, setBpjsList] = useState<VClaimListRencanaKontrolItem[]>([]);
  const [bpjsDetail, setBpjsDetail] = useState<VClaimSuratKontrolDetail | null>(null);
  const [bpjsDetailOpen, setBpjsDetailOpen] = useState(false);
  const [loadingBpjsDetail, setLoadingBpjsDetail] = useState(false);
  const [bpjsDeletingNo, setBpjsDeletingNo] = useState<string>("");

  // Filters
  const today = format(new Date(), "yyyy-MM-dd");
  const [dateType, setDateType] = useState<"kontrol" | "terbit">("kontrol");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Detail dialog
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedSPRI, setSelectedSPRI] = useState<SPRILocal | null>(null);

  // Delete confirm
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingSPRI, setDeletingSPRI] = useState<SPRILocal | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Edit sheet
  const [editOpen, setEditOpen] = useState(false);
  const [editingSPRI, setEditingSPRI] = useState<SPRILocal | null>(null);
  const [editForm, setEditForm] = useState({ tgl_rencana_kontrol: "", kode_poli: "", nama_poli: "", kode_dokter: "", nama_dokter: "" });
  const [saving, setSaving] = useState(false);
  const [printingId, setPrintingId] = useState<number | null>(null);

  // Sign on behalf
  const [showSignDialog, setShowSignDialog] = useState(false);
  const [signDoc, setSignDoc] = useState<{ id: number; type: string; title: string } | null>(null);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<string, { is_signed: boolean; signer_name?: string }>>({});

  useEffect(() => {
    setPageTitle("SPRI");
  }, []);

  const handleSourceModeChange = (mode: "simrs" | "bpjs") => {
    setSourceMode(mode);
    if (mode === "bpjs") {
      setDateFrom((prev) => prev || today);
      setDateTo((prev) => prev || today);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (sourceMode === "simrs") {
        const params: Record<string, string | number> = {
          status: statusFilter,
          limit: 200,
        };
        if (dateType === "kontrol") {
          if (dateFrom) params.tgl_kontrol_from = dateFrom;
          if (dateTo) params.tgl_kontrol_to = dateTo;
        } else {
          if (dateFrom) params.tgl_terbit_from = dateFrom;
          if (dateTo) params.tgl_terbit_to = dateTo;
        }
        if (search.trim()) params.search = search.trim();

        const resp = await vclaimApi.getSPRIList(params as any);
        const items = resp.data.data || [];
        setSpriList(items);

        // Fetch signature statuses
        if (items.length > 0) {
          const batchDocs = items.map((i) => ({ document_type: "spri", document_id: i.id }));
          try {
            const sigRes = await signatureApi.batchSignatureStatus(batchDocs);
            setSignatureStatuses(sigRes.data?.statuses || {});
          } catch (e) {
            console.error("Gagal load signature statuses SPRI", e);
          }
        }
      } else {
        const trimmedSearch = search.trim();
        const isNoKartu = /^\d{13}$/.test(trimmedSearch);
        const bpjsFilterParam = dateType === "kontrol" ? "2" : "1";
        const refDate = dateFrom || today;
        let items: VClaimListRencanaKontrolItem[] = [];
        if (isNoKartu) {
          const [tahun, bulan] = refDate.split("-");
          const resp = await vclaimApi.getListRencanaKontrol(trimmedSearch, {
            bulan: bulan || format(new Date(), "MM"),
            tahun: tahun || format(new Date(), "yyyy"),
            filter: bpjsFilterParam,
          });
          items = resp.data.data || [];
        } else {
          const tglAwal = dateFrom || today;
          const tglAkhir = dateTo || tglAwal;
          const resp = await vclaimApi.getListRencanaKontrolByTanggal(tglAwal, tglAkhir, bpjsFilterParam);
          items = resp.data.data || [];
        }
        setBpjsList(items.filter((i) => String(i.jnsKontrol) === "1"));
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          err?.response?.data?.error ||
          (sourceMode === "bpjs" ? "Gagal mengambil data SPRI dari BPJS VClaim" : "Gagal memuat data SPRI"),
      });
      if (sourceMode === "bpjs") setBpjsList([]);
    } finally {
      setLoading(false);
    }
  }, [sourceMode, dateType, dateFrom, dateTo, statusFilter, search, today, toast]);

  useEffect(() => {
    loadData();
  }, [sourceMode, dateType, dateFrom, dateTo, statusFilter]);

  const handleSearch = () => loadData();
  const handleReset = () => {
    setDateType("kontrol");
    setDateFrom(sourceMode === "bpjs" ? today : "");
    setDateTo(sourceMode === "bpjs" ? today : "");
    setStatusFilter("all");
    setSearch("");
  };

  const handleOpenDetail = (spri: SPRILocal) => {
    setSelectedSPRI(spri);
    setDetailOpen(true);
  };

  const handlePrint = async (spri: SPRILocal) => {
    setPrintingId(spri.id);
    try {
      await printApi.spri(spri.id);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mencetak",
        description: err?.response?.data?.error || "Gagal memuat cetakan SPRI",
      });
    } finally {
      setPrintingId(null);
    }
  };

  const handleSign = (spri: SPRILocal) => {
    setSignDoc({
      id: spri.id,
      type: "spri",
      title: spri.no_spri || "SPRI",
    });
    setShowSignDialog(true);
  };

  const isSpriSigned = (spri: SPRILocal) => {
    const status = signatureStatuses[`spri:${spri.id}`];
    return status?.is_signed || false;
  };

  const handleConfirmDelete = (spri: SPRILocal) => {
    setBpjsDeletingNo("");
    setDeletingSPRI(spri);
    setDeleteOpen(true);
  };

  // === Edit Sheet handlers ===
  const handleOpenEdit = (spri: SPRILocal) => {
    setEditingSPRI(spri);
    setEditForm({
      tgl_rencana_kontrol: spri.tgl_rencana_kontrol || "",
      kode_poli: spri.kode_poli || "",
      nama_poli: spri.nama_poli || "",
      kode_dokter: spri.kode_dokter || "",
      nama_dokter: spri.nama_dokter || "",
    });
    setEditOpen(true);
  };

  const handleOpenEditBPJS = (item: VClaimListRencanaKontrolItem) => {
    setEditingSPRI({
      id: 0,
      no_spri: item.noSuratKontrol,
      no_kartu: item.noKartu,
      nama: item.nama || "",
      kelamin: "",
      tgl_lahir: "",
      tgl_rencana_kontrol: item.tglRencanaKontrol || "",
      kode_poli: item.poliTujuan || "",
      nama_poli: item.namaPoliTujuan || "",
      kode_dokter: item.kodeDokter || "",
      nama_dokter: item.namaDokter || "",
      nama_diagnosa: "",
      patient_id: 0,
      user_buat: "",
      status: "active",
      is_bpjs: true,
      created_at: item.tglTerbitKontrol || "",
      updated_at: item.tglTerbitKontrol || "",
    });
    setEditForm({
      tgl_rencana_kontrol: item.tglRencanaKontrol || "",
      kode_poli: item.poliTujuan || "",
      nama_poli: item.namaPoliTujuan || "",
      kode_dokter: item.kodeDokter || "",
      nama_dokter: item.namaDokter || "",
    });
    setEditOpen(true);
  };

  // BPJS API search handlers for PoliDokterSelector
  const handleSearchPoliBPJS = async (keyword: string) => {
    try {
      const res = await vclaimApi.searchPoliSPRI(keyword, {
        nomor: editingSPRI?.no_kartu || undefined,
        tgl_pelayanan: editForm.tgl_rencana_kontrol || undefined,
      });
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const handleSearchDokterBPJS = async (_keyword: string) => {
    if (!editForm.kode_poli || !editForm.tgl_rencana_kontrol) {
      toast({ variant: "destructive", title: "Error", description: "Pilih poli dan tanggal terlebih dahulu" });
      return [];
    }
    try {
      const res = await vclaimApi.searchDokterSPRI(editForm.kode_poli, editForm.tgl_rencana_kontrol);
      const doctors = res.data.data || [];
      if (_keyword) {
        return doctors.filter((d) => d.nama.toLowerCase().includes(_keyword.toLowerCase()));
      }
      return doctors;
    } catch {
      return [];
    }
  };

  const handleSaveEdit = async () => {
    if (!editingSPRI) return;
    if (!editForm.tgl_rencana_kontrol || !editForm.kode_poli || !editForm.kode_dokter) {
      toast({ variant: "destructive", title: "Error", description: "Tanggal, Poli, dan Dokter wajib diisi" });
      return;
    }
    setSaving(true);
    try {
      await vclaimApi.updateSPRI(editingSPRI.no_spri, {
        no_kartu: editingSPRI.no_kartu,
        kode_dokter: editForm.kode_dokter,
        nama_dokter: editForm.nama_dokter,
        poli_kontrol: editForm.kode_poli,
        nama_poli: editForm.nama_poli,
        tgl_rencana_kontrol: editForm.tgl_rencana_kontrol,
      });
      toast({ title: "Berhasil", description: "SPRI berhasil diupdate" });
      setEditOpen(false);
      setEditingSPRI(null);
      loadData();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal mengupdate SPRI" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingSPRI && !bpjsDeletingNo) return;
    setDeleting(true);
    try {
      if (bpjsDeletingNo) {
        await vclaimApi.deleteSuratKontrol(bpjsDeletingNo);
        toast({ title: "Berhasil", description: `SPRI ${bpjsDeletingNo} berhasil dihapus dari BPJS` });
        setBpjsDeletingNo("");
      } else if (deletingSPRI) {
        await vclaimApi.deleteSPRI(deletingSPRI.no_spri);
        toast({ title: "Berhasil", description: "SPRI berhasil dihapus dari BPJS dan database lokal" });
        setDeletingSPRI(null);
      }
      setDeleteOpen(false);
      loadData();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error?.response?.data?.error ||
          error?.response?.data?.message ||
          error?.message ||
          "Gagal menghapus SPRI",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenBPJSDetail = async (noSuratKontrol: string) => {
    setBpjsDetail(null);
    setBpjsDetailOpen(true);
    setLoadingBpjsDetail(true);
    try {
      const res = await vclaimApi.getSuratKontrolDetail(noSuratKontrol);
      setBpjsDetail(res.data.data || null);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: err?.response?.data?.error || "Gagal memuat detail SPRI dari BPJS",
      });
    } finally {
      setLoadingBpjsDetail(false);
    }
  };

  const filteredBpjsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bpjsList;
    return bpjsList.filter(
      (item) =>
        item.noSuratKontrol?.toLowerCase().includes(q) ||
        item.noKartu?.toLowerCase().includes(q) ||
        item.nama?.toLowerCase().includes(q) ||
        item.namaPoliTujuan?.toLowerCase().includes(q) ||
        item.namaDokter?.toLowerCase().includes(q)
    );
  }, [bpjsList, search]);

  const getStatusBadge = (spri: SPRILocal) => {
    // SPRI lokal yang masih aktif ditampilkan sebagai "Draft Lokal"
    const baseKey = (spri.status === "active" && spri.is_bpjs === false) ? "draft" : spri.status;

    // Tentukan status efektif berdasarkan enrichment data rawat inap
    let effectiveKey = baseKey;
    if (baseKey === "active" && spri.inpatient_sep_id) {
      effectiveKey = "sep_created";
    } else if (baseKey === "active" && spri.inpatient_registration_id) {
      effectiveKey = "terdaftar";
    }

    const cfg = statusConfig[effectiveKey] || { label: spri.status, className: "bg-gray-50 text-gray-600 border-gray-200" };
    return (
      <div className="flex flex-col items-center gap-0.5">
        <Badge variant="outline" className={cn("text-[10px] whitespace-nowrap", cfg.className)}>{cfg.label}</Badge>
        {/* Sub-badges: tampilkan info detail pendaftaran dan SEP */}
        {spri.inpatient_registration_id && !spri.inpatient_sep_id && effectiveKey !== "terdaftar" && (
          <Badge variant="outline" className="text-[9px] bg-purple-50 text-purple-600 border-purple-200 whitespace-nowrap">
            <UserCheck className="h-2.5 w-2.5 mr-0.5" />Terdaftar
          </Badge>
        )}
        {spri.inpatient_sep_id && effectiveKey !== "sep_created" && (
          <Badge variant="outline" className="text-[9px] bg-indigo-50 text-indigo-600 border-indigo-200 whitespace-nowrap">
            <ShieldCheck className="h-2.5 w-2.5 mr-0.5" />SEP
          </Badge>
        )}
      </div>
    );
  };

  const columns = useMemo<ColumnDef<SPRILocal>[]>(() => [
    {
      id: "no",
      header: () => <div className="text-center">#</div>,
      cell: ({ row }) => <div className="text-center text-muted-foreground text-sm">{row.index + 1}</div>,
    },
    {
      accessorKey: "no_spri",
      header: "No. SPRI",
      cell: ({ row }) => {
        const spri = row.original;
        return spri.is_bpjs ? (
          <span className="font-mono text-xs font-semibold text-green-700 dark:text-green-400">{spri.no_spri}</span>
        ) : (
          <span className="font-mono text-xs text-muted-foreground">-</span>
        );
      }
    },
    {
      accessorFn: (row) => `${row.nama} ${row.no_kartu}`,
      header: "Pasien",
      cell: ({ row }) => {
        const spri = row.original;
        return (
          <div className="max-w-[180px]">
            <p className="font-medium text-xs truncate uppercase" title={spri.no_kartu ? `${spri.nama || "-"} (${spri.no_kartu})` : (spri.nama || "")}>
              {spri.nama || "-"}
            </p>
          </div>
        );
      }
    },
    {
      accessorKey: "created_at",
      header: "Tgl Terbit",
      cell: ({ row }) => {
        const val = row.original.created_at;
        return <div className="text-sm">{val ? format(new Date(val), "dd/MM/yyyy", { locale: idLocale }) : "-"}</div>;
      }
    },
    {
      accessorKey: "tgl_rencana_kontrol",
      header: "Tgl Masuk",
      cell: ({ row }) => {
        const val = row.original.tgl_rencana_kontrol;
        return <div className="text-sm font-medium">{val ? format(new Date(val), "dd/MM/yyyy", { locale: idLocale }) : "-"}</div>;
      }
    },
    {
      accessorFn: (row) => row.nama_poli || row.kode_poli || "-",
      header: "Poli",
      cell: ({ row }) => <div className="text-sm max-w-[120px]"><p className="truncate">{row.original.nama_poli || row.original.kode_poli || "-"}</p></div>
    },
    {
      accessorFn: (row) => row.nama_dokter || row.kode_dokter || "-",
      header: "Dokter DPJP",
      cell: ({ row }) => <div className="text-sm max-w-[140px]"><p className="truncate">{row.original.nama_dokter || row.original.kode_dokter || "-"}</p></div>
    },
    {
      id: "status",
      header: () => <div className="text-center">Status</div>,
      cell: ({ row }) => <div className="flex justify-center">{getStatusBadge(row.original)}</div>
    },
    {
      id: "aksi",
      header: () => <div className="text-center">Aksi</div>,
      cell: ({ row }) => {
        const spri = row.original;
        return (
          <div className="flex items-center justify-center gap-1 flex-nowrap whitespace-nowrap">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => handleOpenDetail(spri)}>
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Detail SPRI</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {spri.status === "active" && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" className={cn("h-7 w-7", spri.is_bpjs ? "text-amber-600 hover:text-amber-700 hover:bg-amber-50" : "text-orange-600 hover:text-orange-700 hover:bg-orange-50")} onClick={() => handleOpenEdit(spri)}>
                      {spri.is_bpjs ? <Pencil className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{spri.is_bpjs ? "Edit SPRI" : "Edit & Kirim ke BPJS"}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className={cn("h-7 w-7", isSpriSigned(spri) ? "text-green-600 hover:text-green-700 hover:bg-green-50" : "text-purple-600 hover:text-purple-700 hover:bg-purple-50")}
                    onClick={() => handleSign(spri)}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{isSpriSigned(spri) ? "Sudah Ditandatangani" : "Tanda Tangan SPRI"}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="icon" className="h-7 w-7 text-blue-600 hover:text-blue-700 hover:bg-blue-50" onClick={() => handlePrint(spri)} disabled={printingId === spri.id}>
                    {printingId === spri.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Cetak SPRI</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {spri.status === "active" && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" className="h-7 w-7 text-destructive hover:text-destructive hover:bg-red-50" onClick={() => handleConfirmDelete(spri)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{spri.is_bpjs ? "Hapus SPRI dari BPJS" : "Hapus SPRI Lokal"}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        );
      }
    }
  ], [printingId, signatureStatuses]);

  const bpjsColumns = useMemo<ColumnDef<VClaimListRencanaKontrolItem>[]>(() => [
    {
      id: "no",
      header: () => <div className="text-center">#</div>,
      cell: ({ row }) => <div className="text-center text-muted-foreground text-sm">{row.index + 1}</div>,
    },
    {
      accessorKey: "noSuratKontrol",
      header: "No. SPRI (BPJS)",
      cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.noSuratKontrol}</span>,
    },
    {
      accessorKey: "tglTerbitKontrol",
      header: "Tgl Terbit",
      cell: ({ row }) => <span className="text-xs">{row.original.tglTerbitKontrol || "-"}</span>,
    },
    {
      accessorKey: "tglRencanaKontrol",
      header: "Tgl Rencana",
      cell: ({ row }) => <span className="text-xs font-medium">{row.original.tglRencanaKontrol || "-"}</span>,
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
      id: "poli",
      header: "Poli Tujuan",
      cell: ({ row }) => <span className="text-xs">{row.original.namaPoliTujuan || row.original.poliTujuan || "-"}</span>,
    },
    {
      accessorKey: "namaDokter",
      header: "Dokter DPJP",
      cell: ({ row }) => <span className="text-xs">{row.original.namaDokter || "-"}</span>,
    },
    {
      accessorKey: "terbitSEP",
      header: "Terbit SEP",
      cell: ({ row }) => {
        const val = (row.original.terbitSEP || "").trim();
        const isSudah = val.toLowerCase() === "sudah";
        return (
          <Badge
            variant="outline"
            className={cn(
              "text-[10px] rounded-none font-semibold",
              isSudah
                ? "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700"
                : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700"
            )}
          >
            {val || "Belum"}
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
            <Button variant="ghost" size="icon" className="h-7 w-7 rounded-none" onClick={() => handleOpenBPJSDetail(item.noSuratKontrol)} title="Detail BPJS">
              <Eye className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-none text-amber-600 hover:text-amber-700"
              onClick={() => handleOpenEditBPJS(item)}
              title="Edit SPRI di BPJS"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
              onClick={() => {
                setDeletingSPRI(null);
                setBpjsDeletingNo(item.noSuratKontrol);
                setDeleteOpen(true);
              }}
              title="Hapus SPRI dari BPJS"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      },
    },
  ], []);

  return (
    <BPJSPageFrame
      icon={FileText}
      title="SPRI"
      description="Monitoring dan pengelolaan Surat Perintah Rawat Inap (SPRI) BPJS"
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
          <Select value={sourceMode} onValueChange={(v) => handleSourceModeChange(v as "simrs" | "bpjs")}>
            <SelectTrigger className="w-[140px] h-8 rounded-none text-xs font-medium bg-white dark:bg-neutral-950">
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
              placeholder={sourceMode === "bpjs" ? "Cari No. Kartu (13 digit) / nama / SPRI..." : "Cari no. kartu atau nama..."}
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleSearch()}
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
                <SelectItem value="draft">Draft Lokal</SelectItem>
                <SelectItem value="terdaftar">Terdaftar</SelectItem>
                <SelectItem value="sep_created">SEP Dibuat</SelectItem>
                <SelectItem value="used">Digunakan</SelectItem>
                <SelectItem value="cancelled">Dibatalkan</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={dateType} onValueChange={(v) => setDateType(v as "kontrol" | "terbit")}>
            <SelectTrigger className="w-[155px] h-8 rounded-none text-xs bg-white dark:bg-neutral-950">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-none">
              <SelectItem value="kontrol">Tgl Rencana / SPRI</SelectItem>
              <SelectItem value="terbit">Tgl Terbit / Entri</SelectItem>
            </SelectContent>
          </Select>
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
            <p className="mt-2 text-xs text-muted-foreground">Memuat data SPRI ({sourceMode === "bpjs" ? "BPJS VClaim" : "SIMRS"})...</p>
          </div>
        </div>
      ) : (sourceMode === "simrs" ? spriList.length : filteredBpjsList.length) === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center bg-white dark:bg-neutral-950 text-center">
          <FileText className="mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-muted-foreground">Tidak ada data SPRI</p>
          <p className="text-xs text-muted-foreground">Coba ubah filter pencarian</p>
        </div>
      ) : sourceMode === "simrs" ? (
        <DataTable
          columns={columns}
          data={spriList}
          showSearch={false}
          pageSize={10}
          meta={{
            getRowClassName: (spri: SPRILocal) =>
              spri.status === "active" && !spri.inpatient_sep_id
                ? "bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/20 dark:hover:bg-amber-950/35"
                : "",
          }}
        />
      ) : (
        <DataTable
          columns={bpjsColumns}
          data={filteredBpjsList}
          showSearch={false}
          pageSize={10}
          meta={{
            getRowClassName: (item: VClaimListRencanaKontrolItem) =>
              (item.terbitSEP || "").trim().toLowerCase() !== "sudah"
                ? "bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/20 dark:hover:bg-amber-950/35"
                : "",
          }}
        />
      )}

      {/* BPJS VClaim Detail Dialog */}
      <Dialog open={bpjsDetailOpen} onOpenChange={setBpjsDetailOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
          <div className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] pr-12">
            <DialogTitle className="text-[13.5px] font-bold tracking-[-0.015em] text-[var(--ink)]">
              Detail SPRI (BPJS VClaim)
            </DialogTitle>
            <p className="text-[11px] font-mono text-[var(--ink-3)] mt-0.5">
              {bpjsDetail ? `No. SPRI: ${bpjsDetail.noSuratKontrol} • Sumber: BPJS VClaim` : "Informasi Surat Perintah Rawat Inap dari BPJS VClaim"}
            </p>
          </div>
          <div className="p-5 bg-[var(--subtle)]">
            {loadingBpjsDetail ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--ink-3)]" />
              </div>
            ) : bpjsDetail ? (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">No. SPRI</span><p className="font-mono font-semibold text-[var(--ink)] mt-0.5">{bpjsDetail.noSuratKontrol}</p></div>
                <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Tgl Rencana</span><p className="font-medium text-[var(--ink)] mt-0.5">{bpjsDetail.tglRencanaKontrol || "-"}</p></div>
                <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Tgl Terbit</span><p className="text-[var(--ink)] mt-0.5">{bpjsDetail.tglTerbitKontrol || "-"}</p></div>
                <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Jenis Kontrol</span><p className="text-[var(--ink)] mt-0.5">{bpjsDetail.namaJnsKontrol || bpjsDetail.jnsKontrol || "-"}</p></div>
                <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Poli Tujuan</span><p className="text-[var(--ink)] mt-0.5">{bpjsDetail.namaPoliTujuan || bpjsDetail.poliTujuan || "-"}</p></div>
                <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Dokter</span><p className="text-[var(--ink)] mt-0.5">{bpjsDetail.namaDokter || bpjsDetail.kodeDokter || "-"}</p></div>
                {(bpjsDetail.nama || bpjsDetail.noKartu) && (
                  <>
                    <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Nama Peserta</span><p className="font-medium text-[var(--ink)] mt-0.5">{bpjsDetail.nama || "-"}</p></div>
                    <div><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">No. Kartu</span><p className="font-mono text-[var(--ink)] mt-0.5">{bpjsDetail.noKartu || "-"}</p></div>
                  </>
                )}
                {bpjsDetail.namaDiagnosa && (
                  <div className="col-span-2"><span className="text-[10.5px] uppercase tracking-wider text-[var(--ink-3)]">Diagnosa</span><p className="text-[var(--ink)] mt-0.5">{bpjsDetail.namaDiagnosa}</p></div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-3)] py-4 text-center">Detail tidak ditemukan.</p>
            )}
          </div>
          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setBpjsDetailOpen(false)}>Tutup</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
          <div className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] pr-12 flex items-start justify-between gap-2">
            <div>
              <DialogTitle className="text-[13.5px] font-bold tracking-[-0.015em] text-[var(--ink)]">
                Detail SPRI
              </DialogTitle>
              <p className="text-[11px] font-mono text-[var(--ink-3)] mt-0.5">
                {selectedSPRI
                  ? `${selectedSPRI.is_bpjs ? selectedSPRI.no_spri : "Draft Lokal"} • ${selectedSPRI.nama || "-"}`
                  : "Surat Perintah Rawat Inap (SPRI)"}
              </p>
            </div>
            {selectedSPRI && getStatusBadge(selectedSPRI)}
          </div>

          {selectedSPRI && (
            <>
              <div className="divide-y divide-[var(--line)] bg-[var(--subtle)] text-xs">
                <div className="px-5 py-3.5 space-y-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Data Peserta</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <div><span className="text-[11px] text-[var(--ink-3)]">Nama</span><p className="font-medium text-[var(--ink)] mt-0.5">{selectedSPRI.nama || "-"}</p></div>
                    <div><span className="text-[11px] text-[var(--ink-3)]">No. Kartu</span><p className="font-mono text-[var(--ink)] mt-0.5">{selectedSPRI.no_kartu || "-"}</p></div>
                    <div><span className="text-[11px] text-[var(--ink-3)]">Kelamin</span><p className="text-[var(--ink)] mt-0.5">{selectedSPRI.kelamin === "L" || selectedSPRI.kelamin === "1" ? "Laki-laki" : "Perempuan"}</p></div>
                    <div><span className="text-[11px] text-[var(--ink-3)]">Tgl Lahir</span><p className="font-mono text-[var(--ink)] mt-0.5">{selectedSPRI.tgl_lahir || "-"}</p></div>
                  </div>
                </div>

                <div className="px-5 py-3.5 space-y-2">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Rencana Rawat Inap</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <div><span className="text-[11px] text-[var(--ink-3)]">Tgl Terbit</span><p className="font-mono text-[var(--ink)] mt-0.5">{format(new Date(selectedSPRI.created_at), "dd/MM/yyyy", { locale: idLocale })}</p></div>
                    <div><span className="text-[11px] text-[var(--ink-3)]">Tgl Rencana Masuk</span><p className="font-mono font-medium text-[var(--ink)] mt-0.5">{selectedSPRI.tgl_rencana_kontrol ? format(new Date(selectedSPRI.tgl_rencana_kontrol), "dd/MM/yyyy", { locale: idLocale }) : "-"}</p></div>
                    <div><span className="text-[11px] text-[var(--ink-3)]">Poli</span><p className="text-[var(--ink)] mt-0.5">{selectedSPRI.nama_poli || selectedSPRI.kode_poli || "-"}</p></div>
                    <div><span className="text-[11px] text-[var(--ink-3)]">Dokter DPJP</span><p className="text-[var(--ink)] mt-0.5">{selectedSPRI.nama_dokter || selectedSPRI.kode_dokter || "-"}</p></div>
                    <div className="col-span-2"><span className="text-[11px] text-[var(--ink-3)]">Diagnosa</span><p className="text-[var(--ink)] mt-0.5">{selectedSPRI.nama_diagnosa || "-"}</p></div>
                  </div>
                </div>

                {(selectedSPRI.inpatient_registration_id || selectedSPRI.inpatient_sep_id) && (
                  <div className="px-5 py-3.5 space-y-2">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--wa)] flex items-center gap-1">
                      <UserCheck className="h-3 w-3" />
                      Status Pendaftaran Rawat Inap
                    </p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                      {selectedSPRI.inpatient_registration_id && (
                        <div>
                          <span className="text-[11px] text-[var(--ink-3)]">No. Pendaftaran</span>
                          <p className="font-mono font-medium text-[var(--ink)] mt-0.5">{selectedSPRI.inpatient_registration_number || "-"}</p>
                        </div>
                      )}
                      {selectedSPRI.inpatient_sep_id && (
                        <div>
                          <span className="text-[11px] text-[var(--ink-3)]">No. SEP Rawat Inap</span>
                          <p className="font-mono font-medium text-[var(--wa)] mt-0.5">{selectedSPRI.inpatient_sep_number || "-"}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setDetailOpen(false)}>
                  Tutup
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={printingId === selectedSPRI.id}
                  onClick={async () => {
                    await handlePrint(selectedSPRI);
                    setDetailOpen(false);
                  }}
                >
                  {printingId === selectedSPRI.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                  Cetak SPRI
                </Button>
                {selectedSPRI.status === "active" && (
                  <Button variant="destructive" size="sm" onClick={() => { setDetailOpen(false); handleConfirmDelete(selectedSPRI); }}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              {bpjsDeletingNo || deletingSPRI?.is_bpjs ? "Hapus SPRI dari BPJS?" : "Hapus SPRI Lokal?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {bpjsDeletingNo || deletingSPRI?.is_bpjs ? (
                <>
                  SPRI <strong className="font-mono">{bpjsDeletingNo || deletingSPRI?.no_spri}</strong> akan dihapus dari sistem BPJS VClaim.
                  <br /><br />
                  <span className="text-destructive font-medium">⚠️ Tindakan ini tidak dapat dibatalkan.</span>
                  <br />
                  <span className="text-muted-foreground text-sm">Jika BPJS mengembalikan kode 200, data lokal akan ikut dihapus sekaligus.</span>
                </>
              ) : (
                <>
                  SPRI Draft Lokal untuk <strong>{deletingSPRI?.nama || deletingSPRI?.no_kartu}</strong> akan dihapus.
                  <br /><br />
                  <span className="text-muted-foreground text-sm">SPRI ini belum dikirim ke BPJS, sehingga hanya data lokal yang dihapus.</span>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Kembali</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {bpjsDeletingNo || deletingSPRI?.is_bpjs ? "Hapus dari BPJS" : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Sheet */}
      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:w-[640px] sm:max-w-[640px] bg-[var(--subtle)] border-l border-[var(--line)]">
          <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 shrink-0">
            <SheetHeader className="flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                  {editingSPRI?.is_bpjs ? <Pencil className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                </div>
                <div className="min-w-0 space-y-0.5 text-left">
                  <div className="flex items-center gap-1.5">
                    <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight">
                      {editingSPRI?.is_bpjs ? "Edit SPRI" : "Edit & Kirim SPRI ke BPJS"}
                    </SheetTitle>
                    <Badge variant="outline" className="h-4 rounded-[4px] px-1.5 font-mono text-[10px]">
                      {editingSPRI?.is_bpjs ? "BPJS" : "Draft Lokal"}
                    </Badge>
                  </div>
                  {editingSPRI && (
                    <p className="font-mono text-[11px] text-[var(--ink-3)] truncate">
                      {editingSPRI.nama || "-"} • {editingSPRI.no_kartu}
                    </p>
                  )}
                </div>
              </div>
            </SheetHeader>
          </div>

          {editingSPRI && (
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
              {/* 01 · Info peserta */}
              <div className="px-5 py-4 bg-[var(--subtle)] space-y-3">
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  01 · Data Peserta
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">No. SPRI</span>
                    {editingSPRI.is_bpjs ? (
                      <p className="mt-0.5 font-mono font-semibold text-[var(--wa)]">{editingSPRI.no_spri}</p>
                    ) : (
                      <p className="mt-0.5 font-medium text-amber-600">Draft Lokal (belum dikirim)</p>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">No. Kartu</span>
                    <p className="mt-0.5 font-mono font-medium text-[var(--ink)]">{editingSPRI.no_kartu}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Nama Peserta</span>
                    <p className="mt-0.5 font-medium text-[var(--ink)]">{editingSPRI.nama || "-"}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Diagnosa</span>
                    <p className="mt-0.5 font-medium text-[var(--ink)]">{editingSPRI.nama_diagnosa || "-"}</p>
                  </div>
                </div>
              </div>

              {/* 02 · Editable fields */}
              <div className="px-5 py-4 bg-[var(--canvas)] space-y-3">
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  02 · Informasi SPRI
                </div>
                <div className="space-y-1 max-w-xs">
                  <Label>
                    Tanggal Rencana Masuk <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="date"
                    value={editForm.tgl_rencana_kontrol}
                    onChange={(e) => {
                      setEditForm(prev => ({ ...prev, tgl_rencana_kontrol: e.target.value, kode_dokter: "", nama_dokter: "" }));
                    }}
                    className="h-8 w-full rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>

                {/* Poli & Dokter via PoliDokterSelector (BPJS API + Mapping Lokal) */}
                <PoliDokterSelector
                  kodePoli={editForm.kode_poli}
                  namaPoli={editForm.nama_poli}
                  kodeDokter={editForm.kode_dokter}
                  namaDokter={editForm.nama_dokter}
                  tglRencanaKontrol={editForm.tgl_rencana_kontrol}
                  onPoliChange={(kode, nama) => {
                    setEditForm(prev => ({ ...prev, kode_poli: kode, nama_poli: nama, kode_dokter: "", nama_dokter: "" }));
                  }}
                  onDokterChange={(kode, nama) => {
                    setEditForm(prev => ({ ...prev, kode_dokter: kode, nama_dokter: nama }));
                  }}
                  searchPoliBPJS={handleSearchPoliBPJS}
                  searchDokterBPJS={handleSearchDokterBPJS}
                  poliFieldLabel="Poli Rawat Inap"
                  dokterFieldLabel="Dokter DPJP"
                  poliModalTitle="Cari Poli SPRI BPJS"
                  dokterModalTitle="Cari Dokter SPRI BPJS"
                  poliBPJSMinSearch={0}
                  dokterBPJSMinSearch={0}
                  compact
                />
              </div>
            </div>
          )}

          <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2 shrink-0">
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setEditOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button variant="brand" size="sm" className="h-8 rounded-[5px] px-3.5 text-xs" onClick={handleSaveEdit} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : editingSPRI?.is_bpjs ? <Save className="mr-1.5 h-3.5 w-3.5" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
              {editingSPRI?.is_bpjs ? "Simpan ke BPJS" : "Kirim ke BPJS"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Tanda Tangan Modal */}
      {signDoc && (
        <SignOnBehalfDialog
          open={showSignDialog}
          onOpenChange={(isOpen) => {
            setShowSignDialog(isOpen);
            if (!isOpen) {
              loadData();
            }
          }}
          documentType={signDoc.type}
          documentId={signDoc.id}
          documentTitle={signDoc.title}
          signerHint="Tanda Tangan SPRI"
          requiredSignatures={1}
          slotLabels={{ right: "Mengetahui DPJP" }}
          fixedRoles={{ right: "dpjp" }}
          onSuccess={() => { }}
        />
      )}

    </BPJSPageFrame>
  );
}
