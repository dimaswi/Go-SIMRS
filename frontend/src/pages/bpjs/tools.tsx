import { useState, useCallback } from "react";
import { DataTable } from "@/components/ui/data-table";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Loader2,
  Search,
  Save,
  FileText,
  FileCheck,
  Trash2,
  Check,
  Minus,
  ShieldCheck,
  ListOrdered,
  PackageSearch,
  Building2,
  Stethoscope,
  Pill,
  Hospital,
  Activity,
  Syringe,
  Filter,
  Fingerprint,
  X,
  Eye,
  ClipboardList,
  ChevronUp,
  ExternalLink,
  Clock,
  Calendar,
  Plus,
  Send,
  BarChart3,
  UserCheck,
  ArrowRightLeft,
  Database,
} from "lucide-react";
import { vclaimApi, type VClaimListRencanaKontrolItem, type VClaimPersetujuanSEPItem } from "@/lib/api/vclaim";
import { bpjsApi, type BPJSPendaftaranAntreanItem, type BPJSListTaskItem } from "@/lib/api/bpjs";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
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
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  BPJSPageFrame,
  EmptyResult,
  FriendlyResult,
  ResultCards,
  ToolWorkspace,
} from "./shared-page-chrome";
import { AntrolToolsPanels } from "./antrol-tools";
import { VClaimReferensiToolsPanels } from "./vclaim-referensi-tools";
import { VClaimExtraToolsPanels } from "./vclaim-extra-tools";
import {
  FingerprintBridgeDialog,
  launchBPJSFingerprintWithBridge,
  type FingerprintBridgePayload,
} from "@/components/bpjs/fingerprint-bridge";

const DEFAULT_BPJS_FINGERPRINT_EXECUTABLE = String.raw`C:\Program Files (x86)\BPJS Kesehatan\Aplikasi Sidik Jari BPJS Kesehatan\After.exe`;

// Form schema for Get SEP
const getSEPSchema = z.object({
  noSEP: z.string().min(1, "Nomor SEP wajib diisi"),
});

type GetSEPForm = z.infer<typeof getSEPSchema>;

export default function BPJSToolsPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("get-sep");
  const [toolSearch, setToolSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sepData, setSepData] = useState<any>(null);

  // Surat Kontrol state
  const [skNoKartu, setSkNoKartu] = useState("");
  const [skBulan, setSkBulan] = useState(() => String(new Date().getMonth() + 1));
  const [skTahun, setSkTahun] = useState(() => String(new Date().getFullYear()));
  const [skFilter, setSkFilter] = useState("2");
  const [skLoading, setSkLoading] = useState(false);
  const [skData, setSkData] = useState<VClaimListRencanaKontrolItem[]>([]);
  const [skSearched, setSkSearched] = useState(false);
  const [skDeleting, setSkDeleting] = useState<string | null>(null);
  const [skDeleteConfirm, setSkDeleteConfirm] = useState<VClaimListRencanaKontrolItem | null>(null);

  // Approval SEP state
  const [approvalBulan, setApprovalBulan] = useState(() => String(new Date().getMonth() + 1));
  const [approvalTahun, setApprovalTahun] = useState(() => String(new Date().getFullYear()));
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalData, setApprovalData] = useState<VClaimPersetujuanSEPItem[]>([]);
  const [approvalSearched, setApprovalSearched] = useState(false);
  const [approvalSubmitting, setApprovalSubmitting] = useState<string | null>(null);
  const [approvalDialog, setApprovalDialog] = useState<VClaimPersetujuanSEPItem | null>(null);
  const [approvalKeterangan, setApprovalKeterangan] = useState("");

  // Manual Approval SEP input state
  const [manualNoKartu, setManualNoKartu] = useState("");
  const [manualTglSep, setManualTglSep] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualJnsPelayanan, setManualJnsPelayanan] = useState("2"); // 1=RI, 2=RJ
  const [manualJnsPengajuan, setManualJnsPengajuan] = useState("1"); // 1=Backdate, 2=Finger Print
  const [manualKeterangan, setManualKeterangan] = useState("");
  const [manualApprovalSubmitting, setManualApprovalSubmitting] = useState(false);

  // Pengajuan & Approval mode tab
  const [pengajuanMode, setPengajuanMode] = useState<"daftar" | "pengajuan" | "approval">("daftar");

  // Pengajuan SEP state
  const [pengajuanNoKartu, setPengajuanNoKartu] = useState("");
  const [pengajuanTglSep, setPengajuanTglSep] = useState(() => new Date().toISOString().slice(0, 10));
  const [pengajuanJnsPelayanan, setPengajuanJnsPelayanan] = useState("2"); // 1=RI, 2=RJ
  const [pengajuanJnsPengajuan, setPengajuanJnsPengajuan] = useState("1"); // 1=Backdate, 2=Finger Print
  const [pengajuanKeterangan, setPengajuanKeterangan] = useState("");
  const [pengajuanSubmitting, setPengajuanSubmitting] = useState(false);

  // Antrian Online state
  const [antreanTanggal, setAntreanTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [antreanLoading, setAntreanLoading] = useState(false);
  const [antreanData, setAntreanData] = useState<BPJSPendaftaranAntreanItem[]>([]);
  const [antreanSearched, setAntreanSearched] = useState(false);
  const [antreanCancelling, setAntreanCancelling] = useState<string | null>(null);
  const [antreanCancelConfirm, setAntreanCancelConfirm] = useState<BPJSPendaftaranAntreanItem | null>(null);
  const [antreanCancelKeterangan, setAntreanCancelKeterangan] = useState("");
  const [antreanExpandedItem, setAntreanExpandedItem] = useState<string | null>(null);
  const [antreanDetailTab, setAntreanDetailTab] = useState<"tasks" | "detail">("tasks");
  const [antreanTasks, setAntreanTasks] = useState<Record<string, BPJSListTaskItem[]>>({});
  const [antreanTasksLoading, setAntreanTasksLoading] = useState<string | null>(null);
  const [antreanBookingDetail, setAntreanBookingDetail] = useState<Record<string, BPJSPendaftaranAntreanItem[]>>({});
  const [antreanDetailLoading, setAntreanDetailLoading] = useState<string | null>(null);

  // I-Care state
  const [icareNoKartu, setIcareNoKartu] = useState("");
  const [icareKodeDokter, setIcareKodeDokter] = useState("");
  const [icareLoading, setIcareLoading] = useState(false);
  const [icareUrl, setIcareUrl] = useState<string | null>(null);
  const [icareOpen, setIcareOpen] = useState(false);

  const [fingerprintExecutablePath, setFingerprintExecutablePath] = useState(DEFAULT_BPJS_FINGERPRINT_EXECUTABLE);
  const [fingerprintUsername, setFingerprintUsername] = useState("");
  const [fingerprintPassword, setFingerprintPassword] = useState("");
  const [fingerprintAutoSubmit, setFingerprintAutoSubmit] = useState(false);
  const [fingerprintLoading, setFingerprintLoading] = useState(false);
  const [fingerprintResult, setFingerprintResult] = useState<any>(null);
  const [fpBridgeOpen, setFpBridgeOpen] = useState(false);
  const [fpBridgePayload, setFpBridgePayload] = useState<FingerprintBridgePayload | null>(null);

  // Apotek Online referensi state
  const [apotekLoading, setApotekLoading] = useState<string | null>(null);
  const [apotekKodeApotek, setApotekKodeApotek] = useState("");
  const [apotekJenisFaskes, setApotekJenisFaskes] = useState("2");
  const [apotekNamaFaskes, setApotekNamaFaskes] = useState("");
  const [apotekKodeJenisObat, setApotekKodeJenisObat] = useState("");
  const [apotekTglResep, setApotekTglResep] = useState(() => new Date().toISOString().slice(0, 10));
  const [apotekFilterObat, setApotekFilterObat] = useState("");
  const [apotekCariPoli, setApotekCariPoli] = useState("");
  const [apotekNoSEP, setApotekNoSEP] = useState("");

  const [apotekDPHOResult, setApotekDPHOResult] = useState<any>(null);
  const [apotekSettingResult, setApotekSettingResult] = useState<any>(null);
  const [apotekPPKResult, setApotekPPKResult] = useState<any>(null);
  const [apotekObatResult, setApotekObatResult] = useState<any>(null);
  const [apotekPoliResult, setApotekPoliResult] = useState<any>(null);
  const [apotekSEPResult, setApotekSEPResult] = useState<any>(null);
  const [apotekSpesialistikResult, setApotekSpesialistikResult] = useState<any>(null);

  const [apotekKlaimBulan, setApotekKlaimBulan] = useState(() => String(new Date().getMonth() + 1));
  const [apotekKlaimTahun, setApotekKlaimTahun] = useState(() => String(new Date().getFullYear()));
  const [apotekKlaimJenisObat, setApotekKlaimJenisObat] = useState("0");
  const [apotekKlaimStatus, setApotekKlaimStatus] = useState("1");
  const [apotekKlaimResult, setApotekKlaimResult] = useState<any>(null);

  const [apotekPrbTahun, setApotekPrbTahun] = useState(() => String(new Date().getFullYear()));
  const [apotekPrbBulan, setApotekPrbBulan] = useState(() => String(new Date().getMonth() + 1));
  const [apotekPrbResult, setApotekPrbResult] = useState<any>(null);

  const form = useForm<GetSEPForm>({
    resolver: zodResolver(getSEPSchema),
    defaultValues: { noSEP: "" },
  });

  const handleGetSEP = async (data: GetSEPForm) => {
    setLoading(true);
    setSepData(null);
    try {
      const res = await vclaimApi.getSEP(data.noSEP);
      const sep = res.data.data as any;
      if (sep?.noSep) {
        setSepData(sep);
      } else {
        toast({ variant: "destructive", title: "Tidak ditemukan", description: "Data SEP tidak ditemukan" });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengambil data SEP" });
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSuratKontrol = useCallback(async () => {
    if (!skNoKartu.trim()) {
      toast({ variant: "destructive", title: "No. Kartu wajib diisi" });
      return;
    }
    setSkLoading(true);
    setSkData([]);
    setSkSearched(true);
    try {
      const res = await vclaimApi.getListRencanaKontrol(skNoKartu.trim(), {
        bulan: skBulan.padStart(2, "0"),
        tahun: skTahun,
        filter: skFilter,
      });
      setSkData(res.data.data || []);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengambil data" });
    } finally {
      setSkLoading(false);
    }
  }, [skNoKartu, skBulan, skTahun, skFilter, toast]);

  const handleDeleteSuratKontrol = async (item: VClaimListRencanaKontrolItem) => {
    setSkDeleting(item.noSuratKontrol);
    try {
      await vclaimApi.deleteSuratKontrol(item.noSuratKontrol);
      toast({ title: "Berhasil dibatalkan", description: item.noSuratKontrol });
      setSkData(prev => prev.filter(sk => sk.noSuratKontrol !== item.noSuratKontrol));
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal membatalkan" });
    } finally {
      setSkDeleting(null);
      setSkDeleteConfirm(null);
    }
  };

  // Approval SEP handlers
  const handleSearchApprovalSEP = async () => {
    setApprovalLoading(true);
    setApprovalData([]);
    setApprovalSearched(true);
    try {
      const res = await vclaimApi.getListPersetujuanSEP(
        approvalBulan.padStart(2, "0"),
        approvalTahun
      );
      setApprovalData(res.data.data || []);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengambil data persetujuan SEP" });
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleApprovalSEP = async (item: VClaimPersetujuanSEPItem, jnsPengajuan: string) => {
    if (!approvalKeterangan.trim()) {
      toast({ variant: "destructive", title: "Keterangan wajib diisi" });
      return;
    }
    setApprovalSubmitting(item.noKartu);
    try {
      await vclaimApi.approvalSEP({
        no_kartu: item.noKartu,
        tgl_sep: item.tglsep,
        jns_pelayanan: item.jnspelayanan === "RI" ? "1" : "2",
        jns_pengajuan: jnsPengajuan, // "1" = backdate, "2" = fingerprint
        keterangan: approvalKeterangan,
      });
      toast({ title: "Berhasil", description: "Pengajuan approval SEP berhasil dikirim" });
      setApprovalDialog(null);
      setApprovalKeterangan("");
      // Refresh list
      handleSearchApprovalSEP();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengajukan approval" });
    } finally {
      setApprovalSubmitting(null);
    }
  };

  // Manual Approval SEP handler
  const handleManualApprovalSEP = async () => {
    if (!manualNoKartu.trim()) {
      toast({ variant: "destructive", title: "No. Kartu wajib diisi" });
      return;
    }
    if (!manualKeterangan.trim()) {
      toast({ variant: "destructive", title: "Keterangan wajib diisi" });
      return;
    }
    setManualApprovalSubmitting(true);
    try {
      await vclaimApi.approvalSEP({
        no_kartu: manualNoKartu,
        tgl_sep: manualTglSep,
        jns_pelayanan: manualJnsPelayanan,
        jns_pengajuan: manualJnsPengajuan,
        keterangan: manualKeterangan,
      });
      toast({ title: "Berhasil", description: "Pengajuan approval SEP berhasil dikirim" });
      // Reset form
      setManualNoKartu("");
      setManualKeterangan("");
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengajukan approval" });
    } finally {
      setManualApprovalSubmitting(false);
    }
  };

  // Pengajuan SEP handler
  const handlePengajuanSEP = async () => {
    if (!pengajuanNoKartu.trim()) {
      toast({ variant: "destructive", title: "No. Kartu wajib diisi" });
      return;
    }
    if (!pengajuanKeterangan.trim()) {
      toast({ variant: "destructive", title: "Keterangan wajib diisi" });
      return;
    }
    setPengajuanSubmitting(true);
    try {
      await vclaimApi.pengajuanSEP({
        no_kartu: pengajuanNoKartu,
        tgl_sep: pengajuanTglSep,
        jns_pelayanan: pengajuanJnsPelayanan,
        jns_pengajuan: pengajuanJnsPengajuan,
        keterangan: pengajuanKeterangan,
      });
      toast({ title: "Berhasil", description: "Pengajuan SEP berhasil dikirim" });
      // Reset form
      setPengajuanNoKartu("");
      setPengajuanKeterangan("");
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengajukan SEP" });
    } finally {
      setPengajuanSubmitting(false);
    }
  };

  // Antrian Online handlers
  const handleSearchAntrean = async () => {
    if (!antreanTanggal) {
      toast({ variant: "destructive", title: "Tanggal wajib diisi" });
      return;
    }
    setAntreanLoading(true);
    setAntreanData([]);
    setAntreanSearched(true);
    try {
      const res = await bpjsApi.getPendaftaranAntrean(antreanTanggal);
      setAntreanData(res.data.data || []);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengambil data antrean" });
    } finally {
      setAntreanLoading(false);
    }
  };

  const handleBatalAntrean = async (item: BPJSPendaftaranAntreanItem) => {
    if (!antreanCancelKeterangan.trim()) {
      toast({ variant: "destructive", title: "Keterangan wajib diisi" });
      return;
    }
    setAntreanCancelling(item.kodebooking);
    try {
      await bpjsApi.batalAntrean(item.kodebooking, antreanCancelKeterangan);
      toast({ title: "Berhasil", description: `Antrean ${item.kodebooking} berhasil dibatalkan` });
      setAntreanData(prev => prev.filter(a => a.kodebooking !== item.kodebooking));
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal membatalkan antrean" });
    } finally {
      setAntreanCancelling(null);
      setAntreanCancelConfirm(null);
      setAntreanCancelKeterangan("");
    }
  };

  const handleToggleAntreanDetail = async (kodebooking: string, tab: "tasks" | "detail") => {
    if (antreanExpandedItem === kodebooking && antreanDetailTab === tab) {
      setAntreanExpandedItem(null);
      return;
    }
    setAntreanExpandedItem(kodebooking);
    setAntreanDetailTab(tab);

    if (tab === "tasks" && !antreanTasks[kodebooking]) {
      setAntreanTasksLoading(kodebooking);
      try {
        const res = await bpjsApi.getListTask(kodebooking);
        setAntreanTasks(prev => ({ ...prev, [kodebooking]: res.data.data || [] }));
      } catch (error: any) {
        toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengambil list task" });
      } finally {
        setAntreanTasksLoading(null);
      }
    }

    if (tab === "detail" && !antreanBookingDetail[kodebooking]) {
      setAntreanDetailLoading(kodebooking);
      try {
        const res = await bpjsApi.getPendaftaranByKodeBooking(kodebooking);
        setAntreanBookingDetail(prev => ({ ...prev, [kodebooking]: res.data.data || [] }));
      } catch (error: any) {
        toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengambil detail pendaftaran" });
      } finally {
        setAntreanDetailLoading(null);
      }
    }
  };

  // I-Care handler
  const handleICareValidate = async () => {
    if (!icareNoKartu.trim()) {
      toast({ variant: "destructive", title: "Gagal", description: "No. Kartu BPJS wajib diisi" });
      return;
    }
    if (!icareKodeDokter.trim()) {
      toast({ variant: "destructive", title: "Gagal", description: "Kode Dokter wajib diisi" });
      return;
    }
    const kodeDokter = parseInt(icareKodeDokter, 10);
    if (isNaN(kodeDokter)) {
      toast({ variant: "destructive", title: "Gagal", description: "Kode Dokter harus berupa angka" });
      return;
    }
    setIcareLoading(true);
    try {
      const res = await bpjsApi.icareValidateManual(icareNoKartu.trim(), kodeDokter);
      const url = res.data.url;
      if (url) {
        setIcareUrl(url);
        setIcareOpen(true);
      } else {
        toast({ variant: "destructive", title: "Gagal", description: "URL I-Care tidak ditemukan dalam response BPJS" });
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal memanggil I-Care" });
    } finally {
      setIcareLoading(false);
    }
  };

  const handleLaunchFingerprintApp = async () => {
    if (!fingerprintUsername.trim()) {
      toast({ variant: "destructive", title: "Username wajib diisi" });
      return;
    }
    if (!fingerprintPassword.trim()) {
      toast({ variant: "destructive", title: "Password wajib diisi" });
      return;
    }

    setFingerprintLoading(true);
    setFingerprintResult(null);
    try {
      const result = await launchBPJSFingerprintWithBridge({
        executable_path: fingerprintExecutablePath.trim() || DEFAULT_BPJS_FINGERPRINT_EXECUTABLE,
        username: fingerprintUsername.trim(),
        password: fingerprintPassword,
        auto_submit: fingerprintAutoSubmit,
      });
      if (result.launched) {
        setFingerprintResult({
          message: result.message,
          executable_path: result.payload?.executable_path,
          auto_submit: result.payload?.auto_submit,
          mode: result.source === "client_bridge" ? "Windows Client Bridge (127.0.0.1:47291)" : "Server Windows",
        });
        toast({ title: "Berhasil", description: result.message });
      } else if (result.payload) {
        setFpBridgePayload(result.payload);
        setFpBridgeOpen(true);
        setFingerprintResult({
          status: "setup_required",
          message: "Backend Linux memerlukan Windows Client Bridge terpasang di PC loket Anda.",
        });
      }
    } catch (error: any) {
      const detail = error.response?.data?.detail;
      const message = error.response?.data?.error || "Gagal membuka aplikasi sidik jari BPJS";
      setFingerprintResult({
        status: "error",
        message,
        detail,
      });
      toast({
        variant: "destructive",
        title: "Gagal",
        description: detail ? `${message}: ${detail}` : message,
      });
    } finally {
      setFingerprintLoading(false);
    }
  };

  const runApotekQuery = async (key: string, fn: () => Promise<any>) => {
    setApotekLoading(key);
    try {
      const res = await fn();
      return res.data?.data;
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal memanggil referensi apotek",
      });
      return null;
    } finally {
      setApotekLoading(null);
    }
  };

  const handleApotekReferensiDPHO = async () => {
    const data = await runApotekQuery("apotek-dpho", () => bpjsApi.apotekGetReferensiDPHO());
    if (data !== null) setApotekDPHOResult(data);
  };

  const handleApotekReferensiSetting = async () => {
    if (!apotekKodeApotek.trim()) {
      toast({ variant: "destructive", title: "Kode apotek wajib diisi" });
      return;
    }
    const data = await runApotekQuery("apotek-setting", () => bpjsApi.apotekGetSettingApotek(apotekKodeApotek.trim()));
    if (data !== null) setApotekSettingResult(data);
  };

  const handleApotekReferensiPPK = async () => {
    if (!apotekNamaFaskes.trim()) {
      toast({ variant: "destructive", title: "Nama faskes wajib diisi" });
      return;
    }
    const data = await runApotekQuery("apotek-ppk", () => bpjsApi.apotekGetFasilitasKesehatan(apotekJenisFaskes, apotekNamaFaskes.trim()));
    if (data !== null) setApotekPPKResult(data);
  };

  const handleApotekReferensiObat = async () => {
    const data = await runApotekQuery("apotek-obat", () => bpjsApi.apotekGetReferensiObat(apotekKodeJenisObat, apotekTglResep, apotekFilterObat.trim()));
    if (data !== null) setApotekObatResult(data);
  };

  const handleApotekReferensiPoli = async () => {
    if (!apotekCariPoli.trim()) {
      toast({ variant: "destructive", title: "Pencarian poli wajib diisi" });
      return;
    }
    const data = await runApotekQuery("apotek-poli", () => bpjsApi.apotekGetReferensiPoli(apotekCariPoli.trim()));
    if (data !== null) setApotekPoliResult(data);
  };

  const handleApotekCariSEP = async () => {
    if (!apotekNoSEP.trim()) {
      toast({ variant: "destructive", title: "No kunjungan / SEP wajib diisi" });
      return;
    }
    const data = await runApotekQuery("apotek-sep", () => bpjsApi.apotekCariKunjunganBySEP(apotekNoSEP.trim()));
    if (data !== null) setApotekSEPResult(data);
  };

  const handleApotekSpesialistik = async () => {
    const data = await runApotekQuery("apotek-spesialistik", () => bpjsApi.apotekGetSpesialistik());
    if (data !== null) setApotekSpesialistikResult(data);
  };

  const handleApotekKlaim = async () => {
    const data = await runApotekQuery("apotek-klaim", () => bpjsApi.apotekGetDataKlaim(apotekKlaimBulan, apotekKlaimTahun, apotekKlaimJenisObat, apotekKlaimStatus));
    if (data !== null) setApotekKlaimResult(data);
  };

  const handleApotekRekapPrb = async () => {
    const data = await runApotekQuery("apotek-rekap-prb", () => bpjsApi.apotekGetRekapPesertaPRB(apotekPrbTahun, apotekPrbBulan));
    if (data !== null) setApotekPrbResult(data);
  };

  const handleSaveSEP = async () => {
    if (!sepData) return;
    setSaving(true);
    try {
      const sep = sepData as any;
      await api.post("/bpjs/vclaim/sep/import", {
        no_sep: sep.noSep || "",
        no_kartu: sep.peserta?.noKartu || "",
        nama_pasien: sep.peserta?.nama || "",
        nik: sep.peserta?.nik || "",
        tgl_lahir: sep.peserta?.tglLahir || "",
        jenis_kelamin: sep.peserta?.kelamin || "",
        tgl_sep: sep.tglSep || "",
        jns_pelayanan: sep.jnsPelayanan || "",
        kls_rawat_hak: sep.klsRawat?.klsRawatHak || sep.kelasRawat || "",
        no_mr: sep.peserta?.noMr || "",
        asal_rujukan: "",
        no_rujukan: sep.noRujukan || "",
        tgl_rujukan: "",
        ppk_rujukan: "",
        nama_rujukan: "",
        kode_poli: "",
        nama_poli: sep.poli || "",
        kode_dpjp: sep.dpjp?.kdDPJP || "",
        nama_dpjp: sep.dpjp?.nmDPJP || "",
        ppk_pelayanan: "",
        diag_awal: sep.diagnosa || "",
        nama_diagnosa: sep.diagnosa || "",
        catatan: sep.catatan || "",
        patient_id: 0,
      });
      toast({ title: "Tersimpan", description: `SEP ${sep.noSep} disimpan ke database` });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal menyimpan" });
    } finally {
      setSaving(false);
    }
  };

  const moduleMenus = [
    {
      key: "vclaim",
      label: "VClaim",
      icon: FileCheck,
      items: [
        { key: "get-sep", label: "Get SEP", icon: FileText },
        { key: "vclaim-peserta", label: "Cek Peserta", icon: UserCheck },
        { key: "vclaim-rujukan", label: "Data Rujukan", icon: ArrowRightLeft },
        { key: "vclaim-fingerprint", label: "Finger Print", icon: Fingerprint },
        { key: "vclaim-sep-tools", label: "SEP Tools & JR", icon: ShieldCheck },
        { key: "surat-kontrol", label: "Surat Kontrol (Kartu)", icon: ClipboardList },
        { key: "vclaim-rencana-kontrol", label: "Rencana Kontrol Tools", icon: Calendar },
        { key: "pengajuan-approval", label: "Pengajuan & Approval", icon: ShieldCheck },
        { key: "vclaim-monitoring", label: "Monitoring VClaim", icon: BarChart3 },
        { key: "vclaim-prb-lpk", label: "PRB & LPK", icon: FileCheck },
        { key: "vclaim-ref-poli", label: "Referensi Poli", icon: Building2 },
        { key: "vclaim-ref-diagnosa", label: "Referensi Diagnosa", icon: Activity },
        { key: "vclaim-ref-faskes", label: "Referensi Faskes", icon: Hospital },
        { key: "vclaim-ref-dokter", label: "Referensi Dokter DPJP", icon: Stethoscope },
        { key: "vclaim-ref-spesialistik", label: "Spesialistik Faskes", icon: Filter },
        { key: "vclaim-ref-wilayah", label: "Referensi Wilayah", icon: ClipboardList },
        { key: "vclaim-ref-tambahan", label: "Referensi LPK & PRB", icon: Database },
      ],
    },
    {
      key: "antrol",
      label: "Antrol",
      icon: ListOrdered,
      items: [
        { key: "antrian-online", label: "Antrean Per Tanggal", icon: Activity },
        { key: "antrol-belum-dilayani", label: "Antrean Belum Dilayani", icon: ListOrdered },
        { key: "antrol-kodebooking", label: "Antrean Per Kode Booking", icon: Search },
        { key: "antrol-ref-poli", label: "Referensi Poli", icon: Building2 },
        { key: "antrol-ref-dokter", label: "Referensi Dokter", icon: Stethoscope },
        { key: "antrol-jadwal-dokter", label: "Referensi Jadwal Dokter", icon: Calendar },
        { key: "antrol-update-jadwal", label: "Update Jadwal Dokter", icon: Save },
        { key: "antrol-add", label: "Tambah Antrean", icon: Plus },
        { key: "antrol-farmasi-add", label: "Tambah Antrean Farmasi", icon: Pill },
        { key: "antrol-update-waktu", label: "Update Waktu / Task ID", icon: Clock },
        { key: "antrol-get-list-task", label: "List Waktu / Task ID", icon: ClipboardList },
        { key: "antrol-batal", label: "Batal Antrean", icon: X },
        { key: "antrol-dashboard-tanggal", label: "Dashboard Per Tanggal", icon: BarChart3 },
        { key: "antrol-dashboard-bulan", label: "Dashboard Per Bulan", icon: Send },
      ],
    },
    {
      key: "icare",
      label: "I-Care",
      icon: ExternalLink,
      items: [{ key: "icare", label: "Validasi I-Care", icon: Stethoscope }],
    },
    {
      key: "fingerprint",
      label: "Sidik Jari",
      icon: Fingerprint,
      items: [{ key: "fingerprint-launch", label: "Buka Aplikasi", icon: Fingerprint }],
    },
    {
      key: "apotek-online",
      label: "Apotek Online",
      icon: PackageSearch,
      items: [
        { key: "apotek-dpho", label: "Referensi DPHO", icon: Pill },
        { key: "apotek-setting", label: "Referensi Apotek", icon: Building2 },
        { key: "apotek-ppk", label: "Referensi PPK", icon: Hospital },
        { key: "apotek-obat", label: "Referensi Obat", icon: Syringe },
        { key: "apotek-poli", label: "Referensi Poli", icon: Filter },
        { key: "apotek-sep", label: "No Kunjungan / SEP", icon: Search },
        { key: "apotek-spesialistik", label: "Referensi Spesialis", icon: Stethoscope },
        { key: "apotek-klaim", label: "Data Klaim", icon: FileText },
        { key: "apotek-rekap-prb", label: "Rekap Peserta PRB", icon: ClipboardList },
      ],
    },
  ] as const;

  const activeModule =
    moduleMenus.find((module) => module.items.some((item) => item.key === activeTab)) ?? moduleMenus[0];

  const activeToolItem =
    activeModule.items.find((item) => item.key === activeTab) ?? activeModule.items[0];

  const normalizedToolSearch = toolSearch.trim().toLowerCase();
  const totalToolsCount = moduleMenus.reduce((sum, m) => sum + m.items.length, 0);

  const groupedSidebarModules = moduleMenus
    .filter((mod) => moduleFilter === "all" || mod.key === moduleFilter)
    .map((mod) => ({
      ...mod,
      items: normalizedToolSearch
        ? mod.items.filter(
            (item) =>
              item.label.toLowerCase().includes(normalizedToolSearch) ||
              mod.label.toLowerCase().includes(normalizedToolSearch)
          )
        : mod.items,
    }))
    .filter((mod) => mod.items.length > 0);

  return (
    <BPJSPageFrame
      icon={FileCheck}
      title="Tools BPJS"
      description="Utilitas VClaim, Antrean Online, I-Care, Sidik Jari, dan Apotek Online BPJS"
      noPadding
      className="space-y-0"
    >
      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-11.5rem)]">
        {/* LEFT RAIL: Grouped Tools */}
        <aside className="w-full lg:w-[256px] border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--rail)] shrink-0 flex flex-col">
          {/* Search + Module Quick Pills */}
          <div className="p-3 border-b border-[var(--line)] space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-3)]" />
              <Input
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
                placeholder="Cari tool BPJS..."
                className="h-8 pl-8 pr-7 rounded-[5px] text-xs bg-[var(--canvas)] border-[var(--line)]"
              />
              {toolSearch && (
                <button
                  type="button"
                  onClick={() => setToolSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {[
                { key: "all", label: "Semua" },
                ...moduleMenus.map((m) => ({ key: m.key, label: m.label })),
              ].map((pill) => {
                const active = moduleFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setModuleFilter(pill.key)}
                    className={cn(
                      "rounded-[4px] px-2 py-0.5 text-[11px] font-medium border transition-colors",
                      active
                        ? "border-[var(--wa)] bg-[var(--wa)] text-white"
                        : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Grouped Tool List */}
          <ScrollArea className="flex-1 max-h-[260px] lg:max-h-[calc(100vh-19.5rem)]">
            <div className="p-2.5 space-y-4">
              {groupedSidebarModules.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-[var(--ink-3)]">
                  Tool tidak ditemukan.
                </p>
              ) : (
                groupedSidebarModules.map((mod) => (
                  <div key={mod.key} className="space-y-0.5">
                    <div className="flex items-center justify-between px-2 pb-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">
                        {mod.label}
                      </p>
                      <span className="font-mono text-[10px] text-[var(--ink-3)]">
                        {mod.items.length}
                      </span>
                    </div>
                    {mod.items.map((item) => {
                      const isActive = activeTab === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setActiveTab(item.key)}
                          className={cn(
                            "w-full flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-left text-xs transition-colors border",
                            isActive
                              ? "border-[var(--wa)]/30 bg-[var(--canvas)] text-[var(--ink)] font-semibold shadow-[0_1px_2px_rgba(24,23,21,0.06)]"
                              : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--canvas)]/60"
                          )}
                        >
                          <item.icon
                            className={cn(
                              "h-3.5 w-3.5 shrink-0",
                              isActive ? "text-[var(--wa)]" : "text-[var(--ink-3)]"
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </ScrollArea>

          {/* Compact Footer */}
          <div className="border-t border-[var(--line)] px-3.5 py-2.5 bg-[var(--canvas)] flex items-center justify-between text-[11px]">
            <span className="text-[var(--ink-3)]">{activeModule.label}</span>
            <span className="font-mono font-medium text-[var(--ink-2)]">
              {totalToolsCount} tools
            </span>
          </div>
        </aside>

        {/* RIGHT WORKBENCH */}
        <div className="flex-1 min-w-0 flex flex-col bg-[var(--canvas)]">
          {/* Active Tool Header Strip */}
          <div className="px-5 py-3 border-b border-[var(--line)] bg-[var(--canvas)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-7 rounded-[5px] bg-[var(--wa-tint)] text-[var(--wa)] flex items-center justify-center shrink-0">
                <activeToolItem.icon className="h-3.5 w-3.5" />
              </div>
              <h2 className="text-sm font-bold tracking-tight text-[var(--ink)] truncate">
                {activeToolItem.label}
              </h2>
            </div>
            <span className="shrink-0 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-2 py-0.5 font-mono text-[10px] font-medium uppercase text-[var(--ink-3)]">
              {activeModule.label}
            </span>
          </div>

          <div className="flex-1 w-full max-w-full min-w-0">
              {activeTab === "get-sep" && (
                <ToolWorkspace
                  form={
                    <form onSubmit={form.handleSubmit(handleGetSEP)} className="flex flex-wrap items-end gap-2.5">
                      <div className="w-full sm:w-80">
                        <Label htmlFor="sep-search">Nomor SEP</Label>
                        <Input id="sep-search" placeholder="Masukkan nomor SEP" className="font-mono" {...form.register("noSEP")} />
                        {form.formState.errors.noSEP && (
                          <p className="mt-1 text-[11px] text-destructive">{form.formState.errors.noSEP.message}</p>
                        )}
                      </div>
                      <Button type="submit" variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={loading}>
                        {loading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari SEP
                      </Button>
                    </form>
                  }
                  resultMeta={
                    sepData ? (
                      <Button onClick={handleSaveSEP} size="sm" variant="outline" className="h-8 rounded-[5px] text-xs" disabled={saving}>
                        {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                        Simpan ke Database
                      </Button>
                    ) : null
                  }
                  result={
                    sepData ? (
                      <ResultCards
                        entries={[
                          ["Nama Peserta", sepData.peserta?.nama],
                          ["Nomor Kartu", sepData.peserta?.noKartu],
                          ["Nomor Rekam Medis", sepData.peserta?.noMr],
                          ["Tanggal Lahir", sepData.peserta?.tglLahir],
                          ["Jenis Kelamin", sepData.peserta?.kelamin === "L" ? "Laki-laki" : sepData.peserta?.kelamin === "P" ? "Perempuan" : "-"],
                          ["Hak Kelas", sepData.peserta?.hakKelas || sepData.klsRawat?.klsRawatHak],
                          ["Nomor SEP", sepData.noSep],
                          ["Tanggal SEP", sepData.tglSep],
                          ["Jenis Pelayanan", sepData.jnsPelayanan],
                          ["Kelas Rawat", sepData.kelasRawat],
                          ["Poli", sepData.poli],
                          ["Tujuan Kunjungan", sepData.tujuanKunj?.nama],
                          ["Status Kecelakaan", sepData.nmstatusKecelakaan],
                          ["Nomor Rujukan", sepData.noRujukan],
                          ["Diagnosa", sepData.diagnosa],
                          ["DPJP", sepData.dpjp?.nmDPJP ? `${sepData.dpjp.nmDPJP}${sepData.dpjp.kdDPJP ? ` (${sepData.dpjp.kdDPJP})` : ""}` : "-"],
                          ["Catatan", sepData.catatan],
                        ]}
                      />
                    ) : (
                      <EmptyResult title="Belum ada data SEP" message="Masukkan nomor SEP lalu tekan Cari SEP." />
                    )
                  }
                />
              )}

              {activeTab === "surat-kontrol" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-full sm:w-48">
                        <Label htmlFor="sk-no-kartu">No. Kartu BPJS</Label>
                        <Input
                          id="sk-no-kartu"
                          placeholder="Nomor kartu BPJS"
                          value={skNoKartu}
                          onChange={(e) => setSkNoKartu(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSearchSuratKontrol()}
                        />
                      </div>
                      <div className="w-32">
                        <Label>Bulan</Label>
                        <Select value={skBulan} onValueChange={setSkBulan}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"].map((n, i) => (
                              <SelectItem key={i + 1} value={String(i + 1)}>{n}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-24">
                        <Label>Tahun</Label>
                        <Select value={skTahun} onValueChange={setSkTahun}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map((year) => (
                              <SelectItem key={year} value={String(year)}>{year}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Jenis Filter</Label>
                        <div className="inline-flex h-8 items-center rounded-[5px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
                          <button
                            type="button"
                            onClick={() => setSkFilter("1")}
                            className={cn(
                              "h-full rounded-[4px] px-2.5 text-xs font-medium transition-colors",
                              skFilter === "1"
                                ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.08)]"
                                : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                            )}
                          >
                            Terbit
                          </button>
                          <button
                            type="button"
                            onClick={() => setSkFilter("2")}
                            className={cn(
                              "h-full rounded-[4px] px-2.5 text-xs font-medium transition-colors",
                              skFilter === "2"
                                ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.08)]"
                                : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                            )}
                          >
                            Kontrol
                          </button>
                        </div>
                      </div>
                      <Button onClick={handleSearchSuratKontrol} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={skLoading}>
                        {skLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari Surat Kontrol
                      </Button>
                    </div>
                  }
                  resultMeta={skData.length > 0 ? <Badge variant="secondary">{skData.length} data</Badge> : null}
                  result={
                    skSearched ? (
                      skData.length > 0 ? (
                        <DataTable
                          columns={[
                            {
                              header: "No. Surat Kontrol",
                              accessorKey: "noSuratKontrol",
                              cell: ({ row }) => <span className="font-mono text-xs">{row.original.noSuratKontrol}</span>,
                            },
                            { header: "Peserta", accessorKey: "nama" },
                            { header: "Tgl Kontrol", accessorKey: "tglRencanaKontrol" },
                            { header: "Terbit", accessorKey: "tglTerbitKontrol" },
                            { header: "Poli", accessorKey: "namaPoliTujuan" },
                            { header: "Dokter", accessorKey: "namaDokter" },
                            {
                              header: "SEP",
                              id: "terbitSEP",
                              cell: ({ row }) => (
                                <div className="text-center">
                                  {row.original.terbitSEP === "Sudah" ? <Check className="mx-auto h-4 w-4 text-emerald-600" /> : <Minus className="mx-auto h-4 w-4 text-muted-foreground" />}
                                </div>
                              ),
                            },
                            {
                              header: "Aksi",
                              id: "actions",
                              cell: ({ row }) => (
                                <div className="text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setSkDeleteConfirm(row.original)}
                                    disabled={skDeleting === row.original.noSuratKontrol || row.original.terbitSEP === "Sudah"}
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                  >
                                    {skDeleting === row.original.noSuratKontrol ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                  </Button>
                                </div>
                              ),
                            },
                          ]}
                          data={skData}
                          showSearch={true}
                          showPagination={true}
                          pageSize={8}
                        />
                      ) : (
                        <EmptyResult title="Tidak ada surat kontrol" message="Data surat kontrol tidak ditemukan untuk parameter yang dipilih." />
                      )
                    ) : (
                      <EmptyResult title="Belum ada pencarian" message="Isi filter lalu tekan Cari Surat Kontrol." />
                    )
                  }
                />
              )}

              {activeTab === "pengajuan-approval" && (
                <div className="w-full max-w-full min-w-0 flex flex-col">
                  {/* Sub-mode bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-2.5">
                    <div className="inline-flex rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
                      {(
                        [
                          { key: "daftar", label: "Daftar Approval" },
                          { key: "pengajuan", label: "Ajukan SEP" },
                          { key: "approval", label: "Approval Manual" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setPengajuanMode(m.key)}
                          className={cn(
                            "rounded-[5px] px-3 py-1 text-xs font-medium transition-colors",
                            pengajuanMode === m.key
                              ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.08)]"
                              : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {pengajuanMode === "daftar" && (
                    <ToolWorkspace
                      form={
                        <div className="flex flex-wrap items-end gap-2.5">
                          <div className="w-36">
                            <Label>Bulan</Label>
                            <Select value={approvalBulan} onValueChange={setApprovalBulan}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"].map((n, i) => (
                                  <SelectItem key={i + 1} value={String(i + 1)}>{n}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="w-24">
                            <Label>Tahun</Label>
                            <Select value={approvalTahun} onValueChange={setApprovalTahun}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map((year) => (
                                  <SelectItem key={year} value={String(year)}>{year}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <Button variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" onClick={handleSearchApprovalSEP} disabled={approvalLoading}>
                            {approvalLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                            Cari Approval
                          </Button>
                        </div>
                      }
                      resultMeta={approvalData.length > 0 ? <Badge variant="secondary">{approvalData.length} data</Badge> : null}
                      result={
                        approvalSearched ? (
                          approvalData.length > 0 ? (
                            <DataTable
                              columns={[
                                {
                                  header: "No. Kartu",
                                  accessorKey: "noKartu",
                                  cell: ({ row }) => <span className="font-mono text-xs">{row.original.noKartu}</span>,
                                },
                                { header: "Nama", accessorKey: "nama" },
                                { header: "Tgl SEP", accessorKey: "tglsep", cell: ({ row }) => <span className="font-mono text-xs">{row.original.tglsep}</span> },
                                {
                                  header: "Pelayanan",
                                  accessorKey: "jnspelayanan",
                                  cell: ({ row }) => (row.original.jnspelayanan === "RI" ? "Rawat Inap" : "Rawat Jalan"),
                                },
                                {
                                  header: "Status",
                                  accessorKey: "status",
                                  cell: ({ row }) => (
                                    <Badge variant="outline" className="rounded-[4px] bg-amber-50 text-amber-700 border-amber-300 text-[10px]">
                                      {row.original.status}
                                    </Badge>
                                  ),
                                },
                                {
                                  header: "Aksi",
                                  id: "actions",
                                  cell: ({ row }) => (
                                    <div className="text-right">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="rounded-[5px] h-7 text-xs"
                                        onClick={() => {
                                          setApprovalDialog(row.original);
                                          setApprovalKeterangan("");
                                        }}
                                        disabled={approvalSubmitting === row.original.noKartu}
                                      >
                                        {approvalSubmitting === row.original.noKartu ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-[var(--wa)]" />}
                                        Approval
                                      </Button>
                                    </div>
                                  ),
                                },
                              ]}
                              data={approvalData}
                              showSearch={true}
                              showPagination={true}
                              pageSize={10}
                            />
                          ) : (
                            <EmptyResult title="Tidak ada SEP menunggu approval" message="Tidak ditemukan data approval untuk periode yang dipilih." />
                          )
                        ) : (
                          <EmptyResult title="Belum ada pencarian" message="Pilih bulan dan tahun lalu tekan Cari Approval." />
                        )
                      }
                    />
                  )}

                  {pengajuanMode === "pengajuan" && (
                    <ToolWorkspace
                      form={
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                          <div>
                            <Label>No. Kartu BPJS</Label>
                            <Input value={pengajuanNoKartu} onChange={(e) => setPengajuanNoKartu(e.target.value)} placeholder="0001234567890" className="font-mono" />
                          </div>
                          <div>
                            <Label>Tgl SEP</Label>
                            <Input type="date" value={pengajuanTglSep} onChange={(e) => setPengajuanTglSep(e.target.value)} />
                          </div>
                          <div>
                            <Label>Jenis Pelayanan</Label>
                            <Select value={pengajuanJnsPelayanan} onValueChange={setPengajuanJnsPelayanan}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="2">Rawat Jalan</SelectItem>
                                <SelectItem value="1">Rawat Inap</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Jenis Pengajuan</Label>
                            <Select value={pengajuanJnsPengajuan} onValueChange={setPengajuanJnsPengajuan}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">Backdate</SelectItem>
                                <SelectItem value="2">Finger Print</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Keterangan</Label>
                            <Input value={pengajuanKeterangan} onChange={(e) => setPengajuanKeterangan(e.target.value)} placeholder="Alasan pengajuan" />
                          </div>
                          <Button onClick={handlePengajuanSEP} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={pengajuanSubmitting}>
                            {pengajuanSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FileText className="mr-1.5 h-3.5 w-3.5" />}
                            Ajukan SEP
                          </Button>
                        </div>
                      }
                      result={<EmptyResult title="Pengajuan SEP" message="Isi data peserta dan alasan pengajuan lalu klik Ajukan SEP." />}
                    />
                  )}

                  {pengajuanMode === "approval" && (
                    <ToolWorkspace
                      form={
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                          <div>
                            <Label>No. Kartu BPJS</Label>
                            <Input value={manualNoKartu} onChange={(e) => setManualNoKartu(e.target.value)} placeholder="0001234567890" className="font-mono" />
                          </div>
                          <div>
                            <Label>Tgl SEP</Label>
                            <Input type="date" value={manualTglSep} onChange={(e) => setManualTglSep(e.target.value)} />
                          </div>
                          <div>
                            <Label>Jenis Pelayanan</Label>
                            <Select value={manualJnsPelayanan} onValueChange={setManualJnsPelayanan}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="2">Rawat Jalan</SelectItem>
                                <SelectItem value="1">Rawat Inap</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Jenis Pengajuan</Label>
                            <Select value={manualJnsPengajuan} onValueChange={setManualJnsPengajuan}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">Backdate</SelectItem>
                                <SelectItem value="2">Finger Print</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Keterangan</Label>
                            <Input value={manualKeterangan} onChange={(e) => setManualKeterangan(e.target.value)} placeholder="Alasan approval" />
                          </div>
                          <Button onClick={handleManualApprovalSEP} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={manualApprovalSubmitting}>
                            {manualApprovalSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />}
                            Approval Manual
                          </Button>
                        </div>
                      }
                      result={<EmptyResult title="Approval SEP Manual" message="Masukkan nomor kartu dan tanggal SEP yang sudah diajukan lalu klik Approval Manual." />}
                    />
                  )}
                </div>
              )}

              {activeTab === "icare" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-full sm:w-52">
                        <Label>No. Kartu BPJS</Label>
                        <Input value={icareNoKartu} onChange={(e) => setIcareNoKartu(e.target.value)} placeholder="0001234567890" className="font-mono" onKeyDown={(e) => e.key === "Enter" && handleICareValidate()} />
                      </div>
                      <div className="w-full sm:w-40">
                        <Label>Kode Dokter BPJS</Label>
                        <Input value={icareKodeDokter} onChange={(e) => setIcareKodeDokter(e.target.value)} placeholder="12345" className="font-mono" onKeyDown={(e) => e.key === "Enter" && handleICareValidate()} />
                      </div>
                      <Button onClick={handleICareValidate} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={icareLoading}>
                        {icareLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="mr-1.5 h-3.5 w-3.5" />}
                        Buka I-Care
                      </Button>
                    </div>
                  }
                  resultMeta={
                    icareUrl ? (
                      <Button size="sm" variant="outline" className="h-8 rounded-[5px] text-xs" onClick={() => setIcareOpen(true)}>
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                        Buka Lagi
                      </Button>
                    ) : null
                  }
                  result={
                    icareUrl ? (
                      <ResultCards
                        entries={[
                          ["Status", "Sesi I-Care siap digunakan"],
                          ["Nomor Kartu", icareNoKartu],
                          ["Kode Dokter", icareKodeDokter],
                        ]}
                      />
                    ) : (
                      <EmptyResult title="Belum ada sesi I-Care" message="Masukkan nomor kartu dan kode dokter lalu tekan Buka I-Care." />
                    )
                  }
                />
              )}

              {activeTab === "fingerprint-launch" && (
                <ToolWorkspace
                  form={
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                      <div className="md:col-span-5">
                        <Label htmlFor="fingerprint-executable">Path After.exe</Label>
                        <Input
                          id="fingerprint-executable"
                          value={fingerprintExecutablePath}
                          onChange={(event) => setFingerprintExecutablePath(event.target.value)}
                          placeholder={DEFAULT_BPJS_FINGERPRINT_EXECUTABLE}
                          className="font-mono"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label htmlFor="fingerprint-username">Username</Label>
                        <Input
                          id="fingerprint-username"
                          value={fingerprintUsername}
                          onChange={(event) => setFingerprintUsername(event.target.value)}
                          placeholder="Username"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label htmlFor="fingerprint-password">Password</Label>
                        <Input
                          id="fingerprint-password"
                          type="password"
                          value={fingerprintPassword}
                          onChange={(event) => setFingerprintPassword(event.target.value)}
                          placeholder="Password"
                        />
                      </div>
                      <div className="md:col-span-3 flex items-center justify-between gap-2">
                        <label htmlFor="fingerprint-auto-submit" className="!mb-0 !flex items-center gap-1.5 cursor-pointer select-none !text-xs !normal-case !tracking-normal !text-[var(--ink-2)]">
                          <Checkbox
                            id="fingerprint-auto-submit"
                            checked={fingerprintAutoSubmit}
                            onCheckedChange={(checked) => setFingerprintAutoSubmit(checked === true)}
                          />
                          Auto Login
                        </label>
                        <Button type="button" variant="brand" size="sm" className="h-8 rounded-[5px] text-xs shrink-0" disabled={fingerprintLoading} onClick={handleLaunchFingerprintApp}>
                          {fingerprintLoading ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Fingerprint className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Buka Aplikasi
                        </Button>
                      </div>
                    </div>
                  }
                  result={
                    fingerprintResult ? (
                      <FriendlyResult data={fingerprintResult} />
                    ) : (
                      <EmptyResult
                        title="Belum dijalankan"
                        message="Isi kredensial lalu klik Buka Aplikasi untuk menjalankan sidik jari BPJS."
                      />
                    )
                  }
                />
              )}

              {activeTab === "antrian-online" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-44">
                        <Label>Tanggal Layanan</Label>
                        <Input type="date" value={antreanTanggal} onChange={(e) => setAntreanTanggal(e.target.value)} />
                      </div>
                      <Button onClick={handleSearchAntrean} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={antreanLoading}>
                        {antreanLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari Antrean
                      </Button>
                    </div>
                  }
                  resultMeta={antreanData.length > 0 ? <Badge variant="secondary">{antreanData.length} antrean</Badge> : null}
                  result={
                    antreanSearched ? (
                      <div className="space-y-4">
                        {antreanData.length > 0 ? (
                          <DataTable
                            columns={[
                              {
                                header: "Kode Booking",
                                accessorKey: "kodebooking",
                                cell: ({ row }) => (
                                  <span className="font-mono text-xs font-semibold text-[var(--ink)] whitespace-nowrap">
                                    {row.original.kodebooking}
                                  </span>
                                ),
                              },
                              {
                                header: "Antrean",
                                accessorKey: "noantrean",
                                cell: ({ row }) => <span className="font-mono text-xs whitespace-nowrap">{row.original.noantrean || "-"}</span>,
                              },
                              {
                                header: "No. Kartu",
                                accessorKey: "nokapst",
                                cell: ({ row }) => (
                                  <span className="font-mono text-xs whitespace-nowrap" title={`NIK: ${row.original.nik || "-"} · RM: ${row.original.norekammedis || "-"}`}>
                                    {row.original.nokapst || "-"}
                                  </span>
                                ),
                              },
                              {
                                header: "Poli",
                                accessorKey: "kodepoli",
                                cell: ({ row }) => <span className="font-mono text-xs whitespace-nowrap">{row.original.kodepoli || "-"}</span>,
                              },
                              {
                                header: "Dokter",
                                accessorKey: "kodedokter",
                                cell: ({ row }) => <span className="font-mono text-xs whitespace-nowrap">{row.original.kodedokter || "-"}</span>,
                              },
                              {
                                header: "Jam Praktek",
                                accessorKey: "jampraktek",
                                cell: ({ row }) => <span className="font-mono text-xs whitespace-nowrap">{row.original.jampraktek || "-"}</span>,
                              },
                              {
                                header: "Status",
                                accessorKey: "status",
                                cell: ({ row }) => (
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "rounded-[4px] text-[10px] whitespace-nowrap",
                                      row.original.status === "Belum" && "bg-amber-50 text-amber-700 border-amber-200",
                                      row.original.status === "Hadir" && "bg-emerald-50 text-emerald-700 border-emerald-200",
                                      row.original.status === "Selesai dilayani" && "bg-sky-50 text-sky-700 border-sky-200",
                                    )}
                                  >
                                    {row.original.status}
                                  </Badge>
                                ),
                              },
                              {
                                header: "Aksi",
                                id: "actions",
                                cell: ({ row }) => (
                                  <div className="flex justify-end gap-1">
                                    <Button variant="outline" size="sm" className="rounded-[5px] h-7 px-2 text-xs" onClick={() => handleToggleAntreanDetail(row.original.kodebooking, "tasks")}>
                                      {antreanTasksLoading === row.original.kodebooking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ClipboardList className="mr-1 h-3.5 w-3.5" />}
                                      Task
                                    </Button>
                                    <Button variant="outline" size="sm" className="rounded-[5px] h-7 px-2 text-xs" onClick={() => handleToggleAntreanDetail(row.original.kodebooking, "detail")}>
                                      {antreanDetailLoading === row.original.kodebooking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1 h-3.5 w-3.5" />}
                                      Detail
                                    </Button>
                                    <Button variant="destructive" size="sm" className="rounded-[5px] h-7 px-2 text-xs" disabled={antreanCancelling === row.original.kodebooking} onClick={() => setAntreanCancelConfirm(row.original)}>
                                      {antreanCancelling === row.original.kodebooking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="mr-1 h-3.5 w-3.5" />}
                                      Batal
                                    </Button>
                                  </div>
                                ),
                              },
                            ]}
                            data={antreanData}
                            showSearch={true}
                            showPagination={true}
                            pageSize={10}
                          />
                        ) : (
                          <EmptyResult title="Tidak ada antrean" message="Tidak ditemukan antrean BPJS pada tanggal yang dipilih." />
                        )}

                        {antreanExpandedItem && (
                          <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
                            <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--subtle)] px-4 py-2.5">
                              <div className="flex items-center gap-3">
                                <span className="font-mono text-xs font-semibold text-[var(--ink)]">{antreanExpandedItem}</span>
                                <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAntreanDetail(antreanExpandedItem, "tasks")}
                                    className={cn(
                                      "rounded-[4px] px-2.5 py-0.5 text-xs font-medium transition-colors",
                                      antreanDetailTab === "tasks"
                                        ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-xs"
                                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                                    )}
                                  >
                                    List Task
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAntreanDetail(antreanExpandedItem, "detail")}
                                    className={cn(
                                      "rounded-[4px] px-2.5 py-0.5 text-xs font-medium transition-colors",
                                      antreanDetailTab === "detail"
                                        ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-xs"
                                        : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                                    )}
                                  >
                                    Detail Pendaftaran
                                  </button>
                                </div>
                              </div>
                              <Button type="button" variant="ghost" size="icon" className="h-7 w-7 rounded-[5px]" onClick={() => setAntreanExpandedItem(null)}>
                                <ChevronUp className="h-4 w-4" />
                              </Button>
                            </div>
                            <div className="p-4">

                            {antreanDetailTab === "tasks" && (
                              antreanTasksLoading === antreanExpandedItem ? (
                                <EmptyResult title="Memuat task" message="Daftar task sedang diambil dari BPJS." />
                              ) : antreanTasks[antreanExpandedItem]?.length ? (
                                <DataTable
                                  columns={[
                                    { header: "Task ID", accessorKey: "taskid" },
                                    { header: "Nama Task", accessorKey: "taskname" },
                                    { header: "Waktu", accessorKey: "waktu", cell: ({ row }) => row.original.waktu || "-" },
                                    { header: "Waktu RS", accessorKey: "wakturs", cell: ({ row }) => row.original.wakturs || "-" },
                                  ]}
                                  data={antreanTasks[antreanExpandedItem]}
                                  showSearch={false}
                                  showPagination={false}
                                  pageSize={20}
                                />
                              ) : (
                                <EmptyResult title="Tidak ada task" message="BPJS tidak mengirimkan daftar task untuk booking ini." />
                              )
                            )}

                            {antreanDetailTab === "detail" && (
                              antreanDetailLoading === antreanExpandedItem ? (
                                <EmptyResult title="Memuat detail" message="Detail pendaftaran sedang diambil dari BPJS." />
                              ) : antreanBookingDetail[antreanExpandedItem]?.length ? (
                                <div className="space-y-4">
                                  {antreanBookingDetail[antreanExpandedItem].map((detail, index) => (
                                    <div key={`${detail.kodebooking}-${index}`} className="space-y-2">
                                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Detail pendaftaran {index + 1}</p>
                                      <ResultCards
                                        entries={[
                                          ["Kode Booking", detail.kodebooking],
                                          ["Tanggal", detail.tanggal],
                                          ["Kode Poli", detail.kodepoli],
                                          ["Kode Dokter", detail.kodedokter],
                                          ["Jam Praktek", detail.jampraktek],
                                          ["NIK", detail.nik],
                                          ["No. Kartu BPJS", detail.nokapst],
                                          ["No. HP", detail.nohp],
                                          ["No. Rekam Medis", detail.norekammedis],
                                          ["No. Antrean", detail.noantrean],
                                          ["Jenis Kunjungan", detail.jeniskunjungan === 1 ? "Rujukan FKTP" : detail.jeniskunjungan === 2 ? "Rujukan Internal" : detail.jeniskunjungan === 3 ? "Kontrol" : detail.jeniskunjungan === 4 ? "Rujukan Antar RS" : detail.jeniskunjungan],
                                          ["No. Referensi", detail.nomorreferensi],
                                          ["Sumber Data", detail.sumberdata],
                                          ["Status", detail.status],
                                          ["Estimasi Dilayani", detail.estimasidilayani ? new Date(detail.estimasidilayani).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "medium" }) : "-"],
                                          ["Created", detail.createdtime ? new Date(detail.createdtime).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "medium" }) : "-"],
                                        ]}
                                      />
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <EmptyResult title="Tidak ada detail" message="BPJS tidak mengirimkan detail pendaftaran untuk booking ini." />
                              )
                            )}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <EmptyResult title="Belum ada pencarian" message="Pilih tanggal layanan lalu jalankan pencarian antrean." />
                    )
                  }
                />
              )}

              <VClaimExtraToolsPanels activeTab={activeTab} />

              <VClaimReferensiToolsPanels activeTab={activeTab} />

              <AntrolToolsPanels activeTab={activeTab} />

              {activeTab === "apotek-dpho" && (
                <ToolWorkspace
                  form={
                    <Button onClick={handleApotekReferensiDPHO} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-dpho"}>
                      {apotekLoading === "apotek-dpho" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                      Ambil Referensi DPHO
                    </Button>
                  }
                  result={<FriendlyResult data={apotekDPHOResult} />}
                />
              )}

              {activeTab === "apotek-setting" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-full sm:w-56">
                        <Label>Kode Apotek</Label>
                        <Input value={apotekKodeApotek} onChange={(e) => setApotekKodeApotek(e.target.value)} placeholder="Contoh: 0112A017" className="font-mono" />
                      </div>
                      <Button onClick={handleApotekReferensiSetting} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-setting"}>
                        {apotekLoading === "apotek-setting" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari Referensi Apotek
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekSettingResult} />}
                />
              )}

              {activeTab === "apotek-ppk" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-40">
                        <Label>Jenis Faskes</Label>
                        <Select value={apotekJenisFaskes} onValueChange={setApotekJenisFaskes}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Faskes 1</SelectItem>
                            <SelectItem value="2">Faskes 2 / RS</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-full sm:w-60">
                        <Label>Nama Faskes</Label>
                        <Input value={apotekNamaFaskes} onChange={(e) => setApotekNamaFaskes(e.target.value)} placeholder="Nama faskes" />
                      </div>
                      <Button onClick={handleApotekReferensiPPK} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-ppk"}>
                        {apotekLoading === "apotek-ppk" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari PPK
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekPPKResult} />}
                />
              )}

              {activeTab === "apotek-obat" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-40">
                        <Label>Kode Jenis Obat</Label>
                        <Input value={apotekKodeJenisObat} onChange={(e) => setApotekKodeJenisObat(e.target.value)} placeholder="Opsional" />
                      </div>
                      <div className="w-40">
                        <Label>Tanggal Resep</Label>
                        <Input type="date" value={apotekTglResep} onChange={(e) => setApotekTglResep(e.target.value)} />
                      </div>
                      <div className="w-full sm:w-48">
                        <Label>Filter Obat</Label>
                        <Input value={apotekFilterObat} onChange={(e) => setApotekFilterObat(e.target.value)} placeholder="Kata kunci (opsional)" />
                      </div>
                      <Button onClick={handleApotekReferensiObat} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-obat"}>
                        {apotekLoading === "apotek-obat" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari Obat
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekObatResult} />}
                />
              )}

              {activeTab === "apotek-poli" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-full sm:w-56">
                        <Label>Kode atau Nama Poli</Label>
                        <Input value={apotekCariPoli} onChange={(e) => setApotekCariPoli(e.target.value)} placeholder="Contoh: INT" />
                      </div>
                      <Button onClick={handleApotekReferensiPoli} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-poli"}>
                        {apotekLoading === "apotek-poli" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari Poli
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekPoliResult} />}
                />
              )}

              {activeTab === "apotek-sep" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-full sm:w-64">
                        <Label>Nomor Kunjungan / SEP</Label>
                        <Input value={apotekNoSEP} onChange={(e) => setApotekNoSEP(e.target.value)} placeholder="Contoh: 1202R0010318V000092" className="font-mono" />
                      </div>
                      <Button onClick={handleApotekCariSEP} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-sep"}>
                        {apotekLoading === "apotek-sep" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Cari Kunjungan / SEP
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekSEPResult} />}
                />
              )}

              {activeTab === "apotek-spesialistik" && (
                <ToolWorkspace
                  form={
                    <Button onClick={handleApotekSpesialistik} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-spesialistik"}>
                      {apotekLoading === "apotek-spesialistik" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                      Ambil Referensi Spesialis
                    </Button>
                  }
                  result={<FriendlyResult data={apotekSpesialistikResult} />}
                />
              )}

              {activeTab === "apotek-klaim" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-32">
                        <Label>Bulan</Label>
                        <Select value={apotekKlaimBulan} onValueChange={setApotekKlaimBulan}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 12 }).map((_, i) => (
                              <SelectItem key={i + 1} value={String(i + 1)}>Bulan {i + 1}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-24">
                        <Label>Tahun</Label>
                        <Select value={apotekKlaimTahun} onValueChange={setApotekKlaimTahun}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 5 }).map((_, i) => {
                              const year = new Date().getFullYear() - i;
                              return <SelectItem key={year} value={String(year)}>{year}</SelectItem>;
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-44">
                        <Label>Jenis Obat</Label>
                        <Select value={apotekKlaimJenisObat} onValueChange={setApotekKlaimJenisObat}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="0">Semua</SelectItem>
                            <SelectItem value="1">Obat PRB</SelectItem>
                            <SelectItem value="2">Obat Kronis Blm Stabil</SelectItem>
                            <SelectItem value="3">Obat Kemoterapi</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-40">
                        <Label>Status</Label>
                        <Select value={apotekKlaimStatus} onValueChange={setApotekKlaimStatus}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Belum diverifikasi</SelectItem>
                            <SelectItem value="2">Sudah Verifikasi</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button onClick={handleApotekKlaim} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-klaim"}>
                        {apotekLoading === "apotek-klaim" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Tampilkan Klaim
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekKlaimResult} />}
                />
              )}

              {activeTab === "apotek-rekap-prb" && (
                <ToolWorkspace
                  form={
                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="w-32">
                        <Label>Bulan</Label>
                        <Select value={apotekPrbBulan} onValueChange={setApotekPrbBulan}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 12 }).map((_, i) => (
                              <SelectItem key={i + 1} value={String(i + 1)}>Bulan {i + 1}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="w-24">
                        <Label>Tahun</Label>
                        <Select value={apotekPrbTahun} onValueChange={setApotekPrbTahun}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {Array.from({ length: 5 }).map((_, i) => {
                              const year = new Date().getFullYear() - i;
                              return <SelectItem key={year} value={String(year)}>{year}</SelectItem>;
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button onClick={handleApotekRekapPrb} variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" disabled={apotekLoading === "apotek-rekap-prb"}>
                        {apotekLoading === "apotek-rekap-prb" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                        Tampilkan Rekap PRB
                      </Button>
                    </div>
                  }
                  result={<FriendlyResult data={apotekPrbResult} />}
                />
              )}
          </div>
        </div>
      </div>

      {/* Batal Antrean Confirmation */}
      <AlertDialog open={!!antreanCancelConfirm} onOpenChange={(open) => { if (!open) { setAntreanCancelConfirm(null); setAntreanCancelKeterangan(""); } }}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan Antrean?</AlertDialogTitle>
            <AlertDialogDescription>
              Antrean ini akan dibatalkan di BPJS Antrian Online.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 bg-[var(--subtle)] px-5 py-4">
            {antreanCancelConfirm && (
              <dl className="rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 space-y-1 font-mono text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Kode Booking</dt>
                  <dd className="text-[var(--ink)]">{antreanCancelConfirm.kodebooking}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Poli</dt>
                  <dd className="text-[var(--ink)]">{antreanCancelConfirm.kodepoli}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">No. Antrean</dt>
                  <dd className="text-[var(--ink)]">{antreanCancelConfirm.noantrean}</dd>
                </div>
              </dl>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="batal-keterangan">Keterangan *</Label>
              <Textarea
                id="batal-keterangan"
                placeholder="Alasan pembatalan antrean..."
                value={antreanCancelKeterangan}
                onChange={(e) => setAntreanCancelKeterangan(e.target.value)}
                rows={2}
                className="rounded-[5px] bg-[var(--canvas)] text-xs"
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 rounded-[5px] text-xs">Batal</AlertDialogCancel>
            <Button
              size="sm"
              variant="destructive"
              className="h-8 rounded-[5px] text-xs"
              disabled={!antreanCancelKeterangan.trim() || antreanCancelling !== null}
              onClick={() => antreanCancelConfirm && handleBatalAntrean(antreanCancelConfirm)}
            >
              {antreanCancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <X className="h-3.5 w-3.5 mr-1.5" />}
              Batalkan Antrean
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!skDeleteConfirm} onOpenChange={(open) => !open && setSkDeleteConfirm(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Batalkan Surat Kontrol?</AlertDialogTitle>
            <AlertDialogDescription>
              Surat kontrol ini akan dihapus dari BPJS VClaim.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {skDeleteConfirm && (
            <div className="bg-[var(--subtle)] px-5 py-4">
              <dl className="rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">No. SK</dt>
                  <dd className="font-mono text-[var(--ink)]">{skDeleteConfirm.noSuratKontrol}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Peserta</dt>
                  <dd className="text-[var(--ink)]">{skDeleteConfirm.nama}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Poli</dt>
                  <dd className="text-[var(--ink)]">{skDeleteConfirm.namaPoliTujuan}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Tgl Kontrol</dt>
                  <dd className="font-mono text-[var(--ink)]">{skDeleteConfirm.tglRencanaKontrol}</dd>
                </div>
              </dl>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 rounded-[5px] text-xs" disabled={!!skDeleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 rounded-[5px] text-xs bg-[#B91C1C] text-white hover:bg-[#991B1B]"
              disabled={!!skDeleting}
              onClick={() => skDeleteConfirm && handleDeleteSuratKontrol(skDeleteConfirm)}
            >
              {skDeleting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Approval SEP Dialog */}
      <AlertDialog open={!!approvalDialog} onOpenChange={(open) => !open && setApprovalDialog(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Pengajuan Approval SEP</AlertDialogTitle>
            <AlertDialogDescription>
              Ajukan approval untuk SEP yang memerlukan verifikasi BPJS.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 bg-[var(--subtle)] px-5 py-4">
            {approvalDialog && (
              <dl className="rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">No. Kartu</dt>
                  <dd className="font-mono text-[var(--ink)]">{approvalDialog.noKartu}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Nama</dt>
                  <dd className="text-[var(--ink)]">{approvalDialog.nama}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Tgl SEP</dt>
                  <dd className="font-mono text-[var(--ink)]">{approvalDialog.tglsep}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-3)]">Status</dt>
                  <dd className="font-medium text-amber-700">{approvalDialog.status}</dd>
                </div>
              </dl>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="keterangan">Keterangan *</Label>
              <Textarea
                id="keterangan"
                placeholder="Masukkan alasan/keterangan untuk approval..."
                value={approvalKeterangan}
                onChange={(e) => setApprovalKeterangan(e.target.value)}
                rows={2}
                className="rounded-[5px] bg-[var(--canvas)] text-xs"
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 rounded-[5px] text-xs">Batal</AlertDialogCancel>
            <Button
              size="sm"
              variant="outline"
              className="h-8 rounded-[5px] text-xs"
              disabled={!approvalKeterangan.trim() || approvalSubmitting !== null}
              onClick={() => approvalDialog && handleApprovalSEP(approvalDialog, "2")}
            >
              {approvalSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
              Approval Fingerprint
            </Button>
            <Button
              size="sm"
              variant="brand"
              className="h-8 rounded-[5px] text-xs"
              disabled={!approvalKeterangan.trim() || approvalSubmitting !== null}
              onClick={() => approvalDialog && handleApprovalSEP(approvalDialog, "1")}
            >
              {approvalSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
              Approval Backdate
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* I-Care Iframe Drawer */}
      <Sheet open={icareOpen} onOpenChange={(open) => { setIcareOpen(open); if (!open) setIcareUrl(null); }}>
        <SheetContent
          side="right"
          className="w-full sm:w-[90vw] sm:max-w-[1140px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]"
        >
          <SheetHeader className="px-5 py-3.5 pr-12 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <ExternalLink className="h-4 w-4" />
              </div>
              <div>
                <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  BPJS I-Care
                </SheetTitle>
                <SheetDescription className="font-mono text-[11px] text-[var(--ink-3)]">
                  Riwayat pelayanan pasien dari portal BPJS I-Care
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <div className="flex-1 bg-background">
            {icareUrl && (
              <iframe
                src={icareUrl}
                className="w-full h-full border-0"
                title="BPJS I-Care"
              />
            )}
          </div>
        </SheetContent>
      </Sheet>

      <FingerprintBridgeDialog
        open={fpBridgeOpen}
        onOpenChange={setFpBridgeOpen}
        payload={fpBridgePayload}
        onLaunched={(message) =>
          setFingerprintResult({
            message,
            executable_path: fpBridgePayload?.executable_path,
            auto_submit: fpBridgePayload?.auto_submit,
            mode: "Windows Client Bridge (127.0.0.1:47291)",
          })
        }
      />
    </BPJSPageFrame>
  );
}
