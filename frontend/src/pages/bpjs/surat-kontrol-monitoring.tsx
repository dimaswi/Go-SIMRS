import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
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
import { Combobox } from "@/components/ui/combobox";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Calendar,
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
  PenTool,
} from "lucide-react";
import { vclaimApi, type SuratKontrolLocal, type VClaimRefPoli, type VClaimRefDokter, type VClaimListRencanaKontrolItem, type VClaimSuratKontrolDetail } from "@/lib/api/vclaim";
import { signatureApi } from "@/lib/api/signature";
import { SignOnBehalfDialog } from "@/components/signature/sign-on-behalf-dialog";
import { printApi } from "@/lib/api/print";
import { registrationApi } from "@/lib/api/queue";
import procedureOrdersApi from "@/lib/api/procedure-orders";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { BPJSPageFrame } from "./shared-page-chrome";
import { PageToolbar } from "@/components/layout/page-shell";

const statusConfig: Record<string, { label: string; className: string }> = {
  active: { label: "Aktif (Belum SEP)", className: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700 font-semibold" },
  used: { label: "Digunakan (Sudah SEP)", className: "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700 font-semibold" },
  cancelled: { label: "Dibatalkan", className: "bg-red-50 text-red-700 border-red-200" },
};

export default function SuratKontrolMonitoringPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [sourceMode, setSourceMode] = useState<"simrs" | "bpjs">("simrs");
  const [list, setList] = useState<SuratKontrolLocal[]>([]);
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
  const [selected, setSelected] = useState<SuratKontrolLocal | null>(null);

  // Delete confirm
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<SuratKontrolLocal | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Edit sheet
  const [editOpen, setEditOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SuratKontrolLocal | null>(null);
  const [editForm, setEditForm] = useState({
    version: "v1" as "v1" | "v2",
    tgl_rencana_kontrol: "",
    kode_poli: "",
    nama_poli: "",
    kode_dokter: "",
    nama_dokter: "",
  });
  const isEditingSIMRS = editingItem?.source_type === "simrs";
  const [saving, setSaving] = useState(false);
  const [printingKey, setPrintingKey] = useState<string>("");

  // TTD Dialog
  const [signDoc, setSignDoc] = useState<{ id: number; type: string; title: string } | null>(null);
  const [showSignDialog, setShowSignDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<string, { is_signed: boolean; signed_signatures?: number; required_signatures?: number }>>({});

  const [poliOptions, setPoliOptions] = useState<VClaimRefPoli[]>([]);
  const [dokterOptions, setDokterOptions] = useState<VClaimRefDokter[]>([]);
  const [_poliSearch, setPoliSearch] = useState("");
  const [loadingPoli, setLoadingPoli] = useState(false);
  const [loadingDokter, setLoadingDokter] = useState(false);
  const poliTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    setPageTitle("Kontrol");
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
          limit: 500,
        };
        if (dateType === "kontrol") {
          if (dateFrom) params.tgl_kontrol_from = dateFrom;
          if (dateTo) params.tgl_kontrol_to = dateTo;
        } else {
          if (dateFrom) params.tgl_terbit_from = dateFrom;
          if (dateTo) params.tgl_terbit_to = dateTo;
        }
        if (search.trim()) params.search = search.trim();

        const resp = await vclaimApi.getSuratKontrolList(params as any);
        const items = resp.data.data || [];
        setList(items);

        // Fetch signature statuses for all surat kontrol (BPJS & SIMRS)
        if (items.length > 0) {
          const batchDocs = items
            .map((i) => ({ document_type: "surat_kontrol", document_id: i.id }));

          if (batchDocs.length > 0) {
            try {
              const sigRes = await signatureApi.batchSignatureStatus(batchDocs);
              const statuses = sigRes.data?.statuses || {};
              setSignatureStatuses((prev) => ({ ...prev, ...statuses }));
            } catch (e) {
              console.error("Gagal load signature statuses", e);
            }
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
        setBpjsList(items.filter((i) => String(i.jnsKontrol) === "2"));
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          err?.response?.data?.error ||
          (sourceMode === "bpjs"
            ? "Gagal mengambil data Surat Kontrol dari BPJS VClaim"
            : "Gagal memuat data Surat Kontrol"),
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

  const handleOpenDetail = (item: SuratKontrolLocal) => {
    setSelected(item);
    setDetailOpen(true);
  };

  const getPrintKey = (item: SuratKontrolLocal) => `${item.source_type || "bpjs"}:${item.id}`;

  const handlePrint = async (item: SuratKontrolLocal) => {
    const key = getPrintKey(item);
    setPrintingKey(key);
    try {
      if (item.source_type === "simrs") {
        if (!item.registration_id) {
          toast({ variant: "destructive", title: "Error", description: "Data registrasi kontrol SIMRS tidak ditemukan" });
          return;
        }
        await printApi.suratKontrolSimrs(item.registration_id);
        return;
      }
      await printApi.suratKontrol(item.id);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mencetak",
        description: err?.response?.data?.error || "Gagal memuat cetakan Surat Kontrol",
      });
    } finally {
      setPrintingKey("");
    }
  };

  const handleSign = (item: SuratKontrolLocal) => {
    setSignDoc({
      id: item.id,
      type: "surat_kontrol",
      title: item.no_surat_kontrol || "Surat Kontrol",
    });
    setShowSignDialog(true);
  };

  const handleConfirmDelete = (item: SuratKontrolLocal) => {
    setBpjsDeletingNo("");
    setDeletingItem(item);
    setDeleteOpen(true);
  };

  // === Edit Sheet handlers ===
  const handleOpenEdit = (item: SuratKontrolLocal) => {
    setEditingItem(item);
    setEditForm({
      version: item.is_prb ? "v2" : "v1",
      tgl_rencana_kontrol: item.tgl_rencana_kontrol || "",
      kode_poli: item.kode_poli || "",
      nama_poli: item.nama_poli || "",
      kode_dokter: item.kode_dokter || "",
      nama_dokter: item.nama_dokter || "",
    });
    setPoliOptions(item.kode_poli ? [{ kode: item.kode_poli, nama: item.nama_poli || item.kode_poli }] : []);
    setDokterOptions(item.kode_dokter ? [{ kode: item.kode_dokter, nama: item.nama_dokter || item.kode_dokter }] : []);
    if (item.source_type !== "simrs") {
      searchPoli("", item.no_sep, item.tgl_rencana_kontrol);
      if (item.kode_poli) {
        searchDokter(item.kode_poli, item.tgl_rencana_kontrol);
      }
    }
    setEditOpen(true);
  };

  const handleOpenEditBPJS = (item: VClaimListRencanaKontrolItem) => {
    setEditingItem({
      id: 0,
      source_type: "bpjs",
      no_surat_kontrol: item.noSuratKontrol,
      no_sep: item.noSepAsalKontrol || "",
      patient_id: 0,
      no_kartu: item.noKartu || "",
      nama: item.nama || "",
      kelamin: "",
      tgl_lahir: "",
      tgl_rencana_kontrol: item.tglRencanaKontrol || "",
      kode_poli: item.poliTujuan || "",
      nama_poli: item.namaPoliTujuan || "",
      kode_dokter: item.kodeDokter || "",
      nama_dokter: item.namaDokter || "",
      nama_diagnosa: "",
      is_prb: false,
      kd_status_prb: "",
      nama_status_prb: "",
      data_prb: "{}",
      user_buat: "",
      status: "active",
      created_at: item.tglTerbitKontrol || "",
      updated_at: item.tglTerbitKontrol || "",
    });
    setEditForm({
      version: "v1",
      tgl_rencana_kontrol: item.tglRencanaKontrol || "",
      kode_poli: item.poliTujuan || "",
      nama_poli: item.namaPoliTujuan || "",
      kode_dokter: item.kodeDokter || "",
      nama_dokter: item.namaDokter || "",
    });
    setPoliOptions(item.poliTujuan ? [{ kode: item.poliTujuan, nama: item.namaPoliTujuan || item.poliTujuan }] : []);
    setDokterOptions(item.kodeDokter ? [{ kode: item.kodeDokter, nama: item.namaDokter || item.kodeDokter }] : []);
    searchPoli("", item.noSepAsalKontrol || "", item.tglRencanaKontrol);
    if (item.poliTujuan) {
      searchDokter(item.poliTujuan, item.tglRencanaKontrol);
    }
    setEditOpen(true);
  };

  const searchPoli = async (nama: string, overrideNoSep?: string, overrideTgl?: string) => {
    const nomorSep = overrideNoSep ?? editingItem?.no_sep ?? "";
    const tglKontrol = overrideTgl ?? editForm.tgl_rencana_kontrol ?? "";
    if (!nomorSep && nama.length < 2) return;
    setLoadingPoli(true);
    try {
      const res = await vclaimApi.searchPoliSuratKontrol(nama, {
        nomor: nomorSep || undefined,
        tgl_pelayanan: tglKontrol || undefined,
      });
      const fetched = res.data.data || [];
      setPoliOptions(fetched);
    } catch {
      setPoliOptions([]);
    } finally {
      setLoadingPoli(false);
    }
  };

  const handlePoliSearchChange = (val: string) => {
    setPoliSearch(val);
    clearTimeout(poliTimer.current);
    poliTimer.current = setTimeout(() => searchPoli(val), 400);
  };

  const searchDokter = async (kodePoli: string, tgl?: string) => {
    if (!kodePoli) return;
    setLoadingDokter(true);
    try {
      const res = await vclaimApi.searchDokterSuratKontrol(kodePoli, tgl || editForm.tgl_rencana_kontrol || undefined);
      setDokterOptions(res.data.data || []);
    } catch {
      setDokterOptions([]);
    } finally {
      setLoadingDokter(false);
    }
  };

  const handlePoliChange = (value: string) => {
    const poli = poliOptions.find(p => p.kode === value);
    setEditForm(prev => ({
      ...prev,
      kode_poli: value,
      nama_poli: poli?.nama || value,
      kode_dokter: "",
      nama_dokter: "",
    }));
    setDokterOptions([]);
    searchDokter(value);
  };

  const handleDokterChange = (value: string) => {
    const dokter = dokterOptions.find(d => d.kode === value);
    setEditForm(prev => ({
      ...prev,
      kode_dokter: value,
      nama_dokter: dokter?.nama || value,
    }));
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    if (!editForm.tgl_rencana_kontrol) {
      toast({ variant: "destructive", title: "Error", description: "Tanggal rencana kontrol wajib diisi" });
      return;
    }

    if (!isEditingSIMRS && (!editForm.kode_poli || !editForm.kode_dokter)) {
      toast({ variant: "destructive", title: "Error", description: "Tanggal, Poli, dan Dokter wajib diisi" });
      return;
    }

    if (isEditingSIMRS && !editingItem.registration_id) {
      toast({ variant: "destructive", title: "Error", description: "Data registrasi kontrol SIMRS tidak ditemukan" });
      return;
    }

    setSaving(true);
    try {
      if (isEditingSIMRS && editingItem.registration_id) {
        const regRes = await registrationApi.getById(editingItem.registration_id);
        const registration = regRes.data?.data;
        const roomId = registration?.destination_room_id;
        const doctorId = registration?.doctor_id || registration?.doctor?.id || registration?.doctor?.ID;

        if (roomId && doctorId) {
          const availRes = await procedureOrdersApi.getAvailableDoctors(roomId, editForm.tgl_rencana_kontrol);
          const availableDoctors = availRes.data?.data || [];
          if (availRes.data?.room_closed) {
            toast({
              variant: "destructive",
              title: "Jadwal Tidak Tersedia",
              description: "Poli tujuan sedang tutup pada tanggal reschedule yang dipilih",
            });
            return;
          }

          const doctorAvailable = availableDoctors.some((d) => d.employee_id === Number(doctorId));
          if (!doctorAvailable) {
            toast({
              variant: "destructive",
              title: "Dokter Tidak Tersedia",
              description: "Dokter DPJP tidak memiliki jadwal pada tanggal reschedule yang dipilih",
            });
            return;
          }
        }

        await registrationApi.reschedule(editingItem.registration_id, {
          new_date: editForm.tgl_rencana_kontrol,
          reason: "Reschedule dari Monitoring Surat Kontrol",
        });
        toast({ title: "Berhasil", description: "Jadwal kontrol SIMRS berhasil di-reschedule" });
      } else {
        const dokterHariItu = await vclaimApi.searchDokterSuratKontrol(editForm.kode_poli, editForm.tgl_rencana_kontrol);
        const listDokter = dokterHariItu.data?.data || [];
        const tersedia = listDokter.length === 0 || listDokter.some((d) => (d.kode || d.kodeDokter) === editForm.kode_dokter);
        if (!tersedia) {
          toast({
            variant: "destructive",
            title: "Dokter Tidak Tersedia",
            description: `Dokter DPJP (${editForm.kode_dokter}) tidak memiliki jadwal praktek BPJS pada tanggal kontrol yang dipilih`,
          });
          return;
        }

        let parsedDataPRB: any = undefined;
        if (editForm.version === "v2" && editingItem.is_prb && editingItem.data_prb) {
          try {
            parsedDataPRB = JSON.parse(editingItem.data_prb);
          } catch {
            parsedDataPRB = undefined;
          }
        }

        await vclaimApi.updateSuratKontrol(editingItem.no_surat_kontrol, {
          no_sep: editingItem.no_sep,
          kode_dokter: editForm.kode_dokter,
          nama_dokter: editForm.nama_dokter,
          poli_kontrol: editForm.kode_poli,
          nama_poli: editForm.nama_poli,
          tgl_rencana_kontrol: editForm.tgl_rencana_kontrol,
          version: editForm.version,
          is_prb: editForm.version === "v2" ? editingItem.is_prb : false,
          kd_status_prb: editForm.version === "v2" ? editingItem.kd_status_prb : "",
          data_prb: parsedDataPRB,
        });
        toast({ title: "Berhasil", description: `Surat Kontrol berhasil diupdate (${editForm.version.toUpperCase()})` });
      }
      setEditOpen(false);
      setEditingItem(null);
      loadData();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal mengupdate Surat Kontrol" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem && !bpjsDeletingNo) return;
    setDeleting(true);
    try {
      const targetNo = bpjsDeletingNo || deletingItem!.no_surat_kontrol;
      await vclaimApi.deleteSuratKontrol(targetNo);
      toast({ title: "Berhasil", description: `Surat Kontrol ${targetNo} berhasil dihapus` });
      setDeleteOpen(false);
      setDeletingItem(null);
      setBpjsDeletingNo("");
      loadData();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menghapus Surat Kontrol" });
    } finally {
      setDeleting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const cfg = statusConfig[status] || { label: status, className: "bg-gray-50 text-gray-600 border-gray-200" };
    return <Badge variant="outline" className={cn("text-[10px] whitespace-nowrap", cfg.className)}>{cfg.label}</Badge>;
  };

  const columns = useMemo<ColumnDef<SuratKontrolLocal>[]>(() => [
    {
      id: "no",
      header: () => <div className="text-center">#</div>,
      cell: ({ row }) => <div className="text-center text-muted-foreground text-sm">{row.index + 1}</div>,
    },
    {
      accessorKey: "no_surat_kontrol",
      header: "No. SKDP",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center gap-2 font-mono text-sm font-semibold text-purple-700">
            <span>{item.no_surat_kontrol}</span>
            {item.source_type === "simrs" && (
              <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-700 border-slate-300">
                SIMRS
              </Badge>
            )}
          </div>
        );
      }
    },
    {
      accessorFn: (row) => `${row.nama} ${row.no_kartu}`,
      header: "Pasien",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="max-w-[140px]">
            <p className="font-medium text-sm truncate" title={item.nama || ""}>{item.nama || "-"}</p>
            <p className="text-xs text-muted-foreground font-mono">{item.no_kartu}</p>
          </div>
        );
      }
    },
    {
      accessorKey: "no_sep",
      header: "No. SEP",
      cell: ({ row }) => <div className="font-mono text-xs text-muted-foreground">{row.original.no_sep}</div>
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
      header: "Tgl Kontrol",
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
      header: "DPJP",
      cell: ({ row }) => <div className="text-sm max-w-[120px]"><p className="truncate" title={row.original.nama_dokter || ""}>{row.original.nama_dokter || row.original.kode_dokter || "-"}</p></div>
    },

    {
      id: "status_ttd",
      header: () => <div className="text-center">TTD</div>,
      cell: ({ row }) => {
        const item = row.original;
        const sigStatus = signatureStatuses[`surat_kontrol:${item.id}`];
        const signed = sigStatus?.signed_signatures || (sigStatus?.is_signed ? 2 : 0);
        const required = sigStatus?.required_signatures || 2;
        return (
          <div className="flex justify-center">
            {signed === required ? (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 text-[10px] whitespace-nowrap">Lengkap</Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] whitespace-nowrap">{signed}/{required}</Badge>
            )}
          </div>
        );
      }
    },
    {
      id: "status",
      header: () => <div className="text-center">Status</div>,
      cell: ({ row }) => <div className="flex justify-center">{getStatusBadge(row.original.status)}</div>
    },
    {
      id: "aksi",
      header: () => <div className="text-center">Aksi</div>,
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center justify-center gap-1 flex-nowrap whitespace-nowrap">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => handleOpenDetail(item)}>
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Detail Surat Kontrol</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {item.status === "active" && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" className="h-7 w-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50" onClick={() => handleOpenEdit(item)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{item.source_type === "simrs" ? "Reschedule Kontrol SIMRS" : "Edit Surat Kontrol"}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {item.status === "active" && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" className="h-7 w-7 text-purple-600 hover:text-purple-700 hover:bg-purple-50" onClick={() => handleSign(item)}>
                      <PenTool className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Tandatangani Dokumen</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                    onClick={() => handlePrint(item)}
                    disabled={printingKey === getPrintKey(item)}
                  >
                    {printingKey === getPrintKey(item) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{item.source_type === "simrs" ? "Cetak Kontrol SIMRS" : "Cetak Surat Kontrol"}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {item.status === "active" && item.source_type !== "simrs" && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" className="h-7 w-7 text-destructive hover:text-destructive hover:bg-red-50" onClick={() => handleConfirmDelete(item)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Hapus Surat Kontrol</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        );
      }
    }
  ], [signatureStatuses, printingKey, handleOpenDetail, handleOpenEdit, handleSign, handlePrint, handleConfirmDelete]);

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
        description: err?.response?.data?.error || "Gagal memuat detail Surat Kontrol dari BPJS",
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
        item.noSepAsalKontrol?.toLowerCase().includes(q) ||
        item.noKartu?.toLowerCase().includes(q) ||
        item.nama?.toLowerCase().includes(q) ||
        item.namaPoliTujuan?.toLowerCase().includes(q) ||
        item.namaDokter?.toLowerCase().includes(q)
    );
  }, [bpjsList, search]);

  const bpjsColumns = useMemo<ColumnDef<VClaimListRencanaKontrolItem>[]>(() => [
    {
      id: "no",
      header: () => <div className="text-center">#</div>,
      cell: ({ row }) => <div className="text-center text-muted-foreground text-sm">{row.index + 1}</div>,
    },
    {
      accessorKey: "noSuratKontrol",
      header: "No. Kontrol (BPJS)",
      cell: ({ row }) => <span className="font-mono text-xs font-semibold">{row.original.noSuratKontrol}</span>,
    },
    {
      accessorKey: "noSepAsalKontrol",
      header: "No. SEP Asal",
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.noSepAsalKontrol || "-"}</span>,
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
              title="Edit Kontrol di BPJS"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
              onClick={() => {
                setDeletingItem(null);
                setBpjsDeletingNo(item.noSuratKontrol);
                setDeleteOpen(true);
              }}
              title="Hapus Kontrol dari BPJS"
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
      icon={Calendar}
      title="Kontrol"
      description="Monitoring dan pengelolaan Surat Kontrol (SIMRS & BPJS VClaim)"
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
              placeholder={sourceMode === "bpjs" ? "Cari No. Kartu (13 digit) / nama / Kontrol..." : "Cari no. kartu atau nama..."}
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
                <SelectItem value="used">Digunakan</SelectItem>
                <SelectItem value="cancelled">Dibatalkan</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={dateType} onValueChange={(v) => setDateType(v as "kontrol" | "terbit")}>
            <SelectTrigger className="w-[165px] h-8 rounded-none text-xs bg-white dark:bg-neutral-950">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-none">
              <SelectItem value="kontrol">Tgl Rencana Kontrol</SelectItem>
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
            <p className="mt-2 text-xs text-muted-foreground">Memuat data Kontrol ({sourceMode === "bpjs" ? "BPJS VClaim" : "SIMRS"})...</p>
          </div>
        </div>
      ) : (sourceMode === "simrs" ? list.length : filteredBpjsList.length) === 0 ? (
        <div className="flex min-h-[220px] flex-col items-center justify-center bg-white dark:bg-neutral-950 text-center">
          <FileText className="mb-2 h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm font-medium text-muted-foreground">Tidak ada data Surat Kontrol</p>
          <p className="text-xs text-muted-foreground">Coba ubah filter pencarian</p>
        </div>
      ) : sourceMode === "simrs" ? (
        <DataTable
          columns={columns}
          data={list}
          showSearch={false}
          pageSize={10}
          meta={{
            getRowClassName: (item: SuratKontrolLocal) =>
              item.status === "active"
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
        <DialogContent className="max-w-lg rounded-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
              <FileText className="h-4 w-4 text-primary" />
              Detail Surat Kontrol (BPJS VClaim)
            </DialogTitle>
          </DialogHeader>
          {loadingBpjsDetail ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : bpjsDetail ? (
            <div className="grid grid-cols-2 gap-3 border p-3 text-xs">
              <div><span className="text-muted-foreground">No. Surat Kontrol</span><p className="font-mono font-semibold">{bpjsDetail.noSuratKontrol}</p></div>
              <div><span className="text-muted-foreground">Tgl Rencana Kontrol</span><p className="font-medium">{bpjsDetail.tglRencanaKontrol || "-"}</p></div>
              <div><span className="text-muted-foreground">Tgl Terbit</span><p>{bpjsDetail.tglTerbitKontrol || "-"}</p></div>
              <div><span className="text-muted-foreground">Jenis Kontrol</span><p>{bpjsDetail.namaJnsKontrol || bpjsDetail.jnsKontrol || "-"}</p></div>
              <div><span className="text-muted-foreground">Poli Tujuan</span><p>{bpjsDetail.namaPoliTujuan || bpjsDetail.poliTujuan || "-"}</p></div>
              <div><span className="text-muted-foreground">Dokter</span><p>{bpjsDetail.namaDokter || bpjsDetail.kodeDokter || "-"}</p></div>
              {(bpjsDetail.nama || bpjsDetail.noKartu) && (
                <>
                  <div><span className="text-muted-foreground">Nama Peserta</span><p className="font-medium">{bpjsDetail.nama || "-"}</p></div>
                  <div><span className="text-muted-foreground">No. Kartu</span><p className="font-mono">{bpjsDetail.noKartu || "-"}</p></div>
                </>
              )}
              {bpjsDetail.namaDiagnosa && (
                <div className="col-span-2"><span className="text-muted-foreground">Diagnosa</span><p>{bpjsDetail.namaDiagnosa}</p></div>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground py-4 text-center">Detail tidak ditemukan.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-purple-600" />
              Detail Surat Kontrol
            </DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-purple-700 text-base">{selected.no_surat_kontrol}</span>
                <div className="flex items-center gap-2">
                  {selected.is_prb && (
                    <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">PRB</Badge>
                  )}
                  {getStatusBadge(selected.status)}
                </div>
              </div>

              <div className="rounded-lg border p-3 space-y-2 bg-muted/20">
                <p className="text-xs font-medium text-muted-foreground uppercase">Data Peserta</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <div><span className="text-muted-foreground text-xs">Nama</span><p className="font-medium">{selected.nama || "-"}</p></div>
                  <div><span className="text-muted-foreground text-xs">No. Kartu</span><p className="font-mono">{selected.no_kartu || "-"}</p></div>
                  <div><span className="text-muted-foreground text-xs">Kelamin</span><p>{selected.kelamin === "L" || selected.kelamin === "1" ? "Laki-laki" : "Perempuan"}</p></div>
                  <div><span className="text-muted-foreground text-xs">Tgl Lahir</span><p>{selected.tgl_lahir || "-"}</p></div>
                  <div className="col-span-2"><span className="text-muted-foreground text-xs">No. SEP</span><p className="font-mono">{selected.no_sep || "-"}</p></div>
                </div>
              </div>

              <div className="rounded-lg border p-3 space-y-2 bg-muted/20">
                <p className="text-xs font-medium text-muted-foreground uppercase">Rencana Kontrol</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <div><span className="text-muted-foreground text-xs">Tgl Terbit</span><p>{format(new Date(selected.created_at), "dd/MM/yyyy", { locale: idLocale })}</p></div>
                  <div><span className="text-muted-foreground text-xs">Tgl Rencana Kontrol</span><p className="font-medium">{selected.tgl_rencana_kontrol ? format(new Date(selected.tgl_rencana_kontrol), "dd/MM/yyyy", { locale: idLocale }) : "-"}</p></div>
                  <div><span className="text-muted-foreground text-xs">Poli</span><p>{selected.nama_poli || selected.kode_poli || "-"}</p></div>
                  <div><span className="text-muted-foreground text-xs">Dokter DPJP</span><p>{selected.nama_dokter || selected.kode_dokter || "-"}</p></div>
                  <div className="col-span-2"><span className="text-muted-foreground text-xs">Diagnosa</span><p>{selected.nama_diagnosa || "-"}</p></div>
                  {selected.is_prb && (
                    <div className="col-span-2"><span className="text-muted-foreground text-xs">Program PRB</span><p className="font-medium text-blue-700">{selected.nama_status_prb || selected.kd_status_prb || "-"}</p></div>
                  )}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  className="flex-1"
                  variant="outline"
                  disabled={printingKey === getPrintKey(selected)}
                  onClick={async () => {
                    await handlePrint(selected);
                    setDetailOpen(false);
                  }}
                >
                  {printingKey === getPrintKey(selected) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                  {selected.source_type === "simrs" ? "Cetak Kontrol SIMRS" : "Cetak Surat Kontrol"}
                </Button>
                {selected.status === "active" && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDetailOpen(false);
                      handleOpenEdit(selected);
                    }}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    {selected.source_type === "simrs" ? "Reschedule" : "Edit"}
                  </Button>
                )}
                {selected.status === "active" && selected.source_type !== "simrs" && (
                  <Button variant="destructive" onClick={() => { setDetailOpen(false); handleConfirmDelete(selected); }}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Hapus
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Surat Kontrol?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus surat kontrol {bpjsDeletingNo || deletingItem?.no_surat_kontrol}?
              Tindakan ini juga akan menghapus data di sistem BPJS.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {deleting ? "Menghapus..." : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Tanda Tangan Modal */}
      {signDoc && (
        <SignOnBehalfDialog
          open={showSignDialog}
          onOpenChange={(isOpen) => {
            setShowSignDialog(isOpen);
            if (!isOpen) {
              loadData(); // Refresh signature status
            }
          }}
          documentType={signDoc.type}
          documentId={signDoc.id}
          documentTitle={signDoc.title}
          signerHint="Tanda Tangan Surat Kontrol"
          requiredSignatures={2}
          slotLabels={{ left: "Pasien / Keluarga", right: "Mengetahui DPJP" }}
          fixedRoles={{ left: "pasien", right: "dpjp" }}
          onSuccess={() => {
            // will auto close
          }}
        />
      )}

      {/* Edit Sheet */}
      <Sheet open={editOpen} onOpenChange={setEditOpen}>
        <SheetContent className="flex h-full w-[80vw] max-w-[80vw] flex-col gap-0 p-0 sm:w-[80vw] sm:max-w-[80vw]">
          <div className="flex flex-col border-b px-6 py-2.5">
            <SheetHeader className="flex flex-row items-center justify-between pr-8 space-y-0">
              <div className="space-y-0.5 text-left">
                <div className="flex items-center gap-2">
                  <SheetTitle className="flex items-center gap-2 text-base font-bold leading-tight">
                    <Pencil className="h-4 w-4 text-purple-600" />
                    {isEditingSIMRS ? "Reschedule Kontrol SIMRS" : "Edit Surat Kontrol"}
                  </SheetTitle>
                  <Badge variant="outline" className="h-5 text-[10px]">
                    {isEditingSIMRS ? "SIMRS" : "BPJS"}
                  </Badge>
                </div>
                {editingItem && (
                  <p className="text-xs text-muted-foreground">
                    {editingItem.nama || "-"} • {editingItem.no_kartu}
                  </p>
                )}
              </div>
            </SheetHeader>
          </div>

          {editingItem && (
            <div className="flex-1 overflow-y-auto divide-y divide-border/70">
              {/* Info peserta (flat) */}
              <div className="px-6 py-3 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Data Peserta
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">No. Surat Kontrol</span>
                    <p className="mt-0.5 font-mono font-semibold text-purple-700">{editingItem.no_surat_kontrol}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Nama</span>
                    <p className="mt-0.5 font-medium text-foreground">{editingItem.nama || "-"}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">No. Kartu</span>
                    <p className="mt-0.5 font-mono font-medium text-foreground">{editingItem.no_kartu}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">No. SEP</span>
                    <p className="mt-0.5 font-mono font-medium text-foreground">{editingItem.no_sep}</p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Diagnosa</span>
                    <p className="mt-0.5 font-medium text-foreground">{editingItem.nama_diagnosa || "-"}</p>
                  </div>
                  {editingItem.is_prb && (
                    <div className="col-span-2">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Program PRB</span>
                      <p className="mt-0.5 font-medium text-blue-700">{editingItem.nama_status_prb || editingItem.kd_status_prb || "-"}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Editable fields */}
              <div className="px-6 py-3 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Informasi Surat Kontrol
                </div>
                <div className={cn("grid gap-3", !isEditingSIMRS ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1")}>
                  {!isEditingSIMRS && (
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Endpoint Update BPJS</Label>
                      <Select
                        value={editForm.version}
                        onValueChange={(v) => setEditForm((prev) => ({ ...prev, version: v as "v1" | "v2" }))}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="v1">V1 (/RencanaKontrol/Update)</SelectItem>
                          <SelectItem value="v2">V2 (/RencanaKontrol/v2/Update)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">
                      Tanggal Rencana Kontrol <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="date"
                      value={editForm.tgl_rencana_kontrol}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setEditForm(prev => ({ ...prev, tgl_rencana_kontrol: newDate }));
                        if (!isEditingSIMRS) {
                          searchPoli("", editingItem.no_sep, newDate);
                          if (editForm.kode_poli) searchDokter(editForm.kode_poli, newDate);
                        }
                      }}
                      className="h-8 w-full text-xs rounded-md"
                    />
                  </div>
                </div>

                {!isEditingSIMRS && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">
                        Poli Tujuan (BPJS) <span className="text-destructive">*</span>
                      </Label>
                      <Combobox
                        options={poliOptions.map(p => ({ value: p.kode, label: `${p.kode} - ${p.nama}` }))}
                        value={editForm.kode_poli}
                        onValueChange={handlePoliChange}
                        onSearchChange={handlePoliSearchChange}
                        placeholder={loadingPoli ? "Memuat poli BPJS..." : "Pilih atau cari poli BPJS..."}
                        className="h-8 text-xs"
                      />
                      {editForm.kode_poli && (
                        <p className="text-[11px] text-muted-foreground font-mono">
                          Terpilih: {editForm.kode_poli} — {editForm.nama_poli || editForm.kode_poli}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-medium">
                        Dokter DPJP (BPJS) <span className="text-destructive">*</span>
                      </Label>
                      <Combobox
                        options={dokterOptions.map(d => ({
                          value: d.kode,
                          label: `${d.kode} - ${d.nama}${d.jadwalPraktek ? ` (${d.jadwalPraktek})` : ""}`,
                        }))}
                        value={editForm.kode_dokter}
                        onValueChange={handleDokterChange}
                        placeholder={loadingDokter ? "Memuat dokter BPJS..." : editForm.kode_poli ? "Pilih dokter BPJS..." : "Pilih poli terlebih dahulu"}
                        className="h-8 text-xs"
                      />
                      {editForm.kode_dokter && (
                        <p className="text-[11px] text-muted-foreground font-mono">
                          Terpilih: {editForm.kode_dokter} — {editForm.nama_dokter || editForm.kode_dokter}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <SheetFooter className="border-t px-6 py-3 sm:justify-end gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setEditOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSaveEdit} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
              {isEditingSIMRS ? "Simpan Reschedule" : "Simpan ke BPJS"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </BPJSPageFrame >
  );
}
