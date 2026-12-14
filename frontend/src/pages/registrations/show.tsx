import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { registrationApi, type Registration } from "@/lib/api/queue";
import { bpjsApi, type BPJSQueue } from "@/lib/api/bpjs";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  User,
  CheckCircle,
  Clock,
  AlertCircle,
  Pencil,
  Trash2,
  ShieldCheck,
  Search,
  FileText,
} from "lucide-react";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import { formatPatientName } from "@/lib/print-utils";
import {
  registrationStatusLabels,
  paymentMethodLabels,
  registrationTypeLabels,
  registrationSourceLabels,
} from "@/lib/api/queue";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { vclaimApi, type VClaimSEP } from "@/lib/api/vclaim";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { RegistrationConsentManager } from "@/components/registration/registration-consent-manager";
import { SearchModal } from "@/components/sep/search-modal";

interface SEPLocal {
  id: number;
  no_sep: string;
  no_kartu: string;
  nama_pasien: string;
  tgl_sep: string;
  jns_pelayanan: string;
  kls_rawat_hak: string;
  kls_rawat_naik?: string;
  pembiayaan?: string;
  penanggung_jawab?: string;
  no_mr: string;
  asal_rujukan: string;
  no_rujukan: string;
  tgl_rujukan: string;
  ppk_rujukan: string;
  nama_rujukan: string;
  kode_poli: string;
  nama_poli: string;
  kode_dpjp: string;
  nama_dpjp: string;
  diag_awal: string;
  nama_diagnosa: string;
  poli_eks?: string;
  cob?: string;
  katarak?: string;
  laka_lantas?: string;
  no_telp?: string;
  catatan: string;
  status: string;
}

interface SPRILocal {
  id: number;
  no_spri: string;
  registration_id?: number;
  patient_id: number;
  visit_id?: number;
  no_kartu: string;
  nama: string;
  kelamin: string;
  tgl_lahir: string;
  tgl_rencana_kontrol: string;
  kode_poli: string;
  nama_poli: string;
  kode_dokter: string;
  nama_dokter: string;
  nama_diagnosa: string;
  user_buat: string;
  status: string; // active, used, cancelled
}

function FlatSection({
  title,
  eyebrow,
  actions,
  children,
}: {
  title: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <div className="border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            {eyebrow && (
              <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-muted-foreground">
                {eyebrow}
              </div>
            )}
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">{title}</h2>
          </div>
          {actions}
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function DetailItem({
  label,
  value,
  mono,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="space-y-1 border-l border-border/70 pl-3 first:border-l-0 first:pl-0">
      <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{label}</div>
      <div className={mono ? "font-mono text-sm font-medium text-foreground" : "text-sm font-medium text-foreground"}>
        {value}
      </div>
    </div>
  );
}

export default function RegistrationShow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [notFoundError, setNotFoundError] = useState<string | null>(null);
  const [bpjsQueue, setBpjsQueue] = useState<BPJSQueue | null>(null);
  const [sepData, setSepData] = useState<SEPLocal | null>(null);
  const [spriData, setSpriData] = useState<SPRILocal | null>(null);
  const [loading, setLoading] = useState(true);
  const [activatingCheckin, setActivatingCheckin] = useState(false);
  const [deletingSEP, setDeletingSEP] = useState(false);
  const [editSEPOpen, setEditSEPOpen] = useState(false);
  const [deleteSEPOpen, setDeleteSEPOpen] = useState(false);
  const [updatingSEP, setUpdatingSEP] = useState(false);
  const [deleteSPRIOpen, setDeleteSPRIOpen] = useState(false);
  const [deletingSPRI, setDeletingSPRI] = useState(false);
  const [informedConsentOpen, setInformedConsentOpen] = useState(false);

  const [editPaymentOpen, setEditPaymentOpen] = useState(false);
  const [updatingPayment, setUpdatingPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    payment_method: "cash" as string,
    bpjs_number: "",
    insurance_name: "",
    insurance_number: "",
  });
  // SEP lookup states
  const [sepInputNumber, setSepInputNumber] = useState("");
  const [searchingSEP, setSearchingSEP] = useState(false);
  const [foundSEP, setFoundSEP] = useState<VClaimSEP | null>(null);
  const [sepSearchError, setSepSearchError] = useState("");
  const [savingSEP, setSavingSEP] = useState(false);
  const [selectedVisitId, setSelectedVisitId] = useState<string>("");
  const [sepEditForm, setSepEditForm] = useState({
    catatan: "",
    diag_awal: "",
    nama_diagnosa: "",
    kls_rawat_naik: "none",
    pembiayaan: "none",
    penanggung_jawab: "",
    no_telp: "",
    poli_tujuan: "",
    nama_poli: "",
    dpjp_layan: "",
    nama_dpjp: "",
    poli_eksekutif: "0",
    cob: "0",
    katarak: "0",
    laka_lantas: "0",
  });
  const [sepPoliModalOpen, setSepPoliModalOpen] = useState(false);
  const [sepDokterModalOpen, setSepDokterModalOpen] = useState(false);
  const [sepDiagnosaModalOpen, setSepDiagnosaModalOpen] = useState(false);

  useEffect(() => {
    setPageTitle("Detail Pendaftaran");
    loadRegistration();
  }, [id]);

  const loadRegistration = async () => {
    if (!id) return;
    const parsedId = parseInt(id, 10);
    if (Number.isNaN(parsedId) || parsedId <= 0) {
      setNotFoundError("ID pendaftaran tidak valid.");
      setRegistration(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFoundError(null);
    try {
      const response = await registrationApi.getById(parsedId);
      const regData = response.data.data;
      setRegistration(regData);

      // Try to load BPJS Queue if payment method is BPJS
      if (regData.payment_method === 'bpjs') {
        try {
          const bpjsResponse = await bpjsApi.getQueueByRegistration(parsedId);
          setBpjsQueue(bpjsResponse.data.data);
        } catch {
          // No BPJS queue found, that's okay
          setBpjsQueue(null);
        }

        // Load SEP data - first try by registration, then by sep_number
        try {
          const sepResponse = await api.get(`/bpjs/vclaim/sep/registration/${parsedId}`);
          if (sepResponse.data.data) {
            setSepData(sepResponse.data.data);
          }
        } catch {
          setSepData(null);
        }

        // Load SPRI data
        try {
          const spriResponse = await api.get(`/bpjs/vclaim/spri/registration/${parsedId}`);
          if (spriResponse.data.data) {
            setSpriData(spriResponse.data.data);
          }
        } catch {
          setSpriData(null);
        }
      }
    } catch (error: any) {
      const msg = error.response?.data?.error || "Data pendaftaran tidak ditemukan";
      setRegistration(null);
      setNotFoundError(msg);
      toast({
        variant: "destructive",
        title: "Error",
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEditPayment = () => {
    if (registration) {
      setPaymentForm({
        payment_method: registration.payment_method || "cash",
        bpjs_number: registration.bpjs_number || registration.patient?.no_bpjs || "",
        insurance_name: registration.insurance_name || "",
        insurance_number: registration.insurance_number || "",
      });
      setSepInputNumber("");
      setFoundSEP(null);
      setSepSearchError("");
      setSelectedVisitId("");
      setEditPaymentOpen(true);
    }
  };

  const handleSearchSEP = async () => {
    if (!sepInputNumber.trim()) return;

    setSearchingSEP(true);
    setSepSearchError("");
    setFoundSEP(null);
    try {
      const response = await vclaimApi.getSEP(sepInputNumber.trim());
      if (response.data.data) {
        setFoundSEP(response.data.data);
      } else {
        setSepSearchError("SEP tidak ditemukan");
      }
    } catch (error: any) {
      setSepSearchError(error.response?.data?.error || "Gagal mencari SEP");
    } finally {
      setSearchingSEP(false);
    }
  };

  const handleSaveSEP = async () => {
    if (!foundSEP || !registration || !id) return;

    setSavingSEP(true);
    try {
      const patientId = registration.patient?.ID || registration.patient?.id || 0;
      const visitId = selectedVisitId && selectedVisitId !== "none" ? parseInt(selectedVisitId) : undefined;

      // Import SEP ke database lokal
      await api.post("/bpjs/vclaim/sep/import", {
        no_sep: foundSEP.noSep,
        no_kartu: foundSEP.peserta?.noKartu || "",
        nama_pasien: foundSEP.peserta?.nama || "",
        nik: foundSEP.peserta?.nik || "",
        tgl_lahir: foundSEP.peserta?.tglLahir || "",
        jenis_kelamin: foundSEP.peserta?.jnsKelamin || "",
        tgl_sep: foundSEP.tglSep || "",
        jns_pelayanan: foundSEP.jnsPelayanan || "",
        kls_rawat_hak: foundSEP.peserta?.klsRawat?.klsRawatHak || "",
        no_mr: foundSEP.peserta?.noMr || "",
        kode_poli: foundSEP.poli || "",
        nama_poli: foundSEP.poli || "",
        diag_awal: foundSEP.diagnosa || "",
        nama_diagnosa: foundSEP.diagnosa || "",
        catatan: foundSEP.catatan || "",
        patient_id: patientId,
        registration_id: parseInt(id),
        visit_id: visitId,
      });

      toast({
        title: "Berhasil",
        description: "SEP berhasil disimpan dan di-assign ke pendaftaran",
      });

      // Reset and close
      setFoundSEP(null);
      setSepInputNumber("");
      setSelectedVisitId("");
      setEditPaymentOpen(false);
      await loadRegistration();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menyimpan SEP",
      });
    } finally {
      setSavingSEP(false);
    }
  };

  const handleUpdatePayment = async () => {
    if (!id) return;

    setUpdatingPayment(true);
    try {
      await registrationApi.update(parseInt(id), {
        payment_method: paymentForm.payment_method,
        bpjs_number: paymentForm.payment_method === "bpjs" ? paymentForm.bpjs_number : undefined,
        insurance_name: paymentForm.payment_method === "insurance" ? paymentForm.insurance_name : undefined,
        insurance_number: paymentForm.payment_method === "insurance" ? paymentForm.insurance_number : undefined,
      });
      toast({
        title: "Berhasil",
        description: "Metode pembayaran berhasil diubah",
      });
      setEditPaymentOpen(false);
      await loadRegistration();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mengubah metode pembayaran",
      });
    } finally {
      setUpdatingPayment(false);
    }
  };

  const handleOpenEditSEP = () => {
    if (sepData) {
      const phone =
        sepData.no_telp ||
        registration?.patient?.telepon ||
        registration?.patient?.phone ||
        "";
      setSepEditForm({
        catatan: sepData.catatan || "",
        diag_awal: sepData.diag_awal || "",
        nama_diagnosa: sepData.nama_diagnosa || "",
        kls_rawat_naik: sepData.kls_rawat_naik || "none",
        pembiayaan: sepData.pembiayaan || "none",
        penanggung_jawab: sepData.penanggung_jawab || "",
        no_telp: phone,
        poli_tujuan: sepData.kode_poli || "",
        nama_poli: sepData.nama_poli || "",
        dpjp_layan: sepData.kode_dpjp || "",
        nama_dpjp: sepData.nama_dpjp || "",
        poli_eksekutif: sepData.poli_eks || "0",
        cob: sepData.cob || "0",
        katarak: sepData.katarak || "0",
        laka_lantas: sepData.laka_lantas || "0",
      });
      setEditSEPOpen(true);
    }
  };

  const handleSearchPoliSEP = async (keyword: string) => {
    try {
      const res = await vclaimApi.searchPoli(keyword);
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const handleSearchDokterSEP = async (keyword: string) => {
    if (!keyword) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Masukkan kode spesialis (contoh: INT, BED, ANA)",
      });
      return [];
    }
    try {
      const poliCode = (sepEditForm.poli_tujuan || sepData?.kode_poli || "").trim().toUpperCase();
      const kwUpper = keyword.trim().toUpperCase();
      const isEmergencyPoli = poliCode === "IGD" || poliCode === "UGD" || kwUpper === "IGD" || kwUpper === "UGD";
      const jnsPelayanan = isEmergencyPoli ? "1" : (sepData?.jns_pelayanan || "2");
      const tglSEP = sepData?.tgl_sep || new Date().toISOString().split("T")[0];
      const res = await vclaimApi.searchDokterDPJP(jnsPelayanan, tglSEP, keyword);
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const handleSearchDiagnosaSEP = async (keyword: string) => {
    try {
      const res = await vclaimApi.searchDiagnosa(keyword);
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const handleUpdateSEP = async () => {
    if (!sepData?.no_sep) return;

    if (!sepEditForm.poli_tujuan) {
      toast({ variant: "destructive", title: "Error", description: "Poli tujuan wajib dipilih" });
      return;
    }
    if (!sepEditForm.diag_awal) {
      toast({ variant: "destructive", title: "Error", description: "Diagnosa awal wajib diisi" });
      return;
    }

    setUpdatingSEP(true);
    try {
      await api.put(`/bpjs/vclaim/sep/${sepData.no_sep}`, {
        no_sep: sepData.no_sep,
        kls_rawat_hak: sepData.kls_rawat_hak,
        kls_rawat_naik: sepEditForm.kls_rawat_naik === "none" ? "" : sepEditForm.kls_rawat_naik,
        pembiayaan: sepEditForm.pembiayaan === "none" ? "" : sepEditForm.pembiayaan,
        penanggung_jawab: sepEditForm.penanggung_jawab,
        no_mr: sepData.no_mr,
        catatan: sepEditForm.catatan,
        diag_awal: sepEditForm.diag_awal,
        poli_tujuan: sepEditForm.poli_tujuan,
        poli_eksekutif: sepEditForm.poli_eksekutif,
        cob: sepEditForm.cob,
        katarak: sepEditForm.katarak,
        laka_lantas: sepEditForm.laka_lantas,
        dpjp_layan: sepEditForm.dpjp_layan,
        no_telp: sepEditForm.no_telp,
      });
      toast({
        title: "Berhasil",
        description: "SEP berhasil diupdate",
      });
      setEditSEPOpen(false);
      await loadRegistration();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mengupdate SEP",
      });
    } finally {
      setUpdatingSEP(false);
    }
  };

  const handleDeleteSEP = async () => {
    if (!sepData?.no_sep) return;

    setDeletingSEP(true);
    try {
      await api.delete(`/bpjs/vclaim/sep/${sepData.no_sep}`);
      toast({
        title: "Berhasil",
        description: "SEP berhasil dihapus",
      });
      setSepData(null);
      setDeleteSEPOpen(false);
      await loadRegistration();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menghapus SEP",
      });
    } finally {
      setDeletingSEP(false);
    }
  };

  const handleActivateCheckin = async () => {
    if (!bpjsQueue) return;

    setActivatingCheckin(true);
    try {
      const response = await bpjsApi.activateQueueCheckin(bpjsQueue.id);
      toast({
        title: "Berhasil",
        description: response.data.message,
      });
      // Reload data
      await loadRegistration();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mengaktifkan check-in",
      });
    } finally {
      setActivatingCheckin(false);
    }
  };

  const handleDeleteSPRI = async () => {
    if (!spriData?.no_spri) return;
    setDeletingSPRI(true);
    try {
      await api.delete(`/bpjs/vclaim/spri/${spriData.no_spri}`);
      toast({ title: "Berhasil", description: "SPRI berhasil dihapus dari BPJS" });
      setDeleteSPRIOpen(false);
      setSpriData(null);
      await loadRegistration();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menghapus SPRI dari BPJS",
      });
    } finally {
      setDeletingSPRI(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!registration) {
    return (
      <PageShell>
        <PageHeader
          icon={FileText}
          title="Detail Pendaftaran"
          description="Data pendaftaran tidak ditemukan"
          onBack={() => navigate(-1)}
        />
        <PageContent>
          <div className="border border-neutral-200 dark:border-neutral-800 bg-background p-8 text-center space-y-3 max-w-lg mx-auto mt-8">
            <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold">Pendaftaran Tidak Ditemukan</h3>
              <p className="text-xs text-muted-foreground">
                {notFoundError || "Data pendaftaran yang dicari tidak tersedia atau sudah dihapus."}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button variant="outline" size="sm" className="rounded-none text-xs" onClick={() => navigate(-1)}>
                Kembali
              </Button>
              <Button size="sm" className="rounded-none text-xs" onClick={() => navigate("/registrations")}>
                Ke Daftar Pendaftaran
              </Button>
            </div>
          </div>
        </PageContent>
      </PageShell>
    );
  }

  const statusColors: Record<string, string> = {
    registered: "default",
    in_queue: "secondary",
    in_progress: "outline",
    completed: "default",
    cancelled: "destructive",
  };

  const getStatusVariant = (status: string) => {
    return statusColors[status] || "outline";
  };

  const visitTypeLabels: Record<string, string> = {
    inpatient: "Rawat Inap",
    outpatient: "Rawat Jalan",
    emergency: "UGD / IGD",
    lab: "Laboratorium",
    laboratory: "Laboratorium",
    radiology: "Radiologi",
    pharmacy: "Farmasi",
    consultation: "Konsultasi",
    surgery: "Operasi",
  };

  const visitStatusLabels: Record<string, string> = {
    waiting: "Menunggu",
    in_queue: "Dalam Antrean",
    in_progress: "Sedang Dilayani",
    completed: "Selesai",
    discharged: "Pulang",
    cancelled: "Dibatalkan",
  };

  type InpatientVisitInfo = {
    id?: number;
    ID?: number;
    visit_type?: string;
    status?: string;
    room?: { id?: number; ID?: number; name?: string; code?: string };
    doctor?: { nama_lengkap?: string; nama?: string; name?: string; spesialisasi?: string; specialization?: string };
  };
  const regAny = registration as typeof registration & {
    visits?: InpatientVisitInfo[];
  };
  const activeInpatientVisit: InpatientVisitInfo | undefined =
    registration.registration_type === "inpatient"
      ? registration.visit?.visit_type === "inpatient"
        ? (registration.visit as InpatientVisitInfo)
        : regAny.visits?.find((v) => v.visit_type === "inpatient" && v.status !== "cancelled")
      : undefined;
  const displayRoom = activeInpatientVisit?.room || registration.destination_room;
  const originRoom =
    activeInpatientVisit?.room &&
    registration.destination_room &&
    (activeInpatientVisit.room.id || activeInpatientVisit.room.ID) !==
      (registration.destination_room.id || registration.destination_room.ID)
      ? registration.destination_room
      : null;
  const displayDoctor = activeInpatientVisit?.doctor || registration.doctor;

  return (
    <PageShell>
      <PageHeader
        title={formatPatientName(registration.patient?.nama_lengkap || registration.patient?.name, registration.patient?.jenis_kelamin, undefined, registration.patient?.tanggal_lahir) || "-"}
        description={`No. RM ${registration.patient?.no_rm || registration.patient?.medical_record_number || "-"} | No. Pendaftaran ${registration.registration_number}`}
        icon={User}
        onBack={() => navigate("/registrations")}
        badges={
          <>
            {(() => {
              const regSource =
                registration.registration_source ||
                (registration.notes?.includes("Booking MJKN:")
                  ? "mjkn"
                  : registration.queue_id
                    ? "kiosk"
                    : "manual");
              const sourceClass =
                regSource === "mjkn"
                  ? "border-sky-200 bg-sky-50 text-sky-700"
                  : regSource === "kiosk"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-slate-100 text-slate-700";
              return (
                <Badge variant="outline" className={`rounded-none ${sourceClass}`}>
                  {registrationSourceLabels[regSource] || regSource}
                </Badge>
              );
            })()}
            <Badge variant={getStatusVariant(registration.status) as any} className="rounded-none">
              {registrationStatusLabels[registration.status]}
            </Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="icon" className="h-8 w-8 rounded-none" onClick={handleOpenEditPayment}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Ubah Pembayaran</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {registration.visit && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="icon" className="h-8 w-8 rounded-none" onClick={() => setInformedConsentOpen(true)}>
                      <FileText className="h-4 w-4 text-blue-600" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Informed Consent</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="rounded-none">{paymentMethodLabels[registration.payment_method]}</Badge>
          <Badge variant="outline" className="rounded-none">{registrationTypeLabels[registration.registration_type]}</Badge>
          {displayRoom?.name && <Badge variant="outline" className="rounded-none">{displayRoom.name}</Badge>}
          {registration.visit?.room_queue?.queue_number && (
            <Badge variant="outline" className="rounded-none font-mono">Antrian {registration.visit.room_queue.queue_number}</Badge>
          )}
        </div>
      </PageHeader>

      <PageContent className="flex-none pb-8">
        <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.35fr)_minmax(380px,0.95fr)]">
          <div className="space-y-4">
            <FlatSection title="Informasi Pasien" eyebrow="Identity Block">
              <div className="grid gap-3 lg:grid-cols-4">
                <DetailItem
                  label="Nama Lengkap"
                  value={formatPatientName(registration.patient?.nama_lengkap || registration.patient?.name, registration.patient?.jenis_kelamin, undefined, registration.patient?.tanggal_lahir) || "-"}
                />
                <DetailItem label="No. Rekam Medis" value={registration.patient?.no_rm || registration.patient?.medical_record_number || "-"} mono />
                <DetailItem label="NIK" value={registration.patient?.nik || "-"} mono />
                <DetailItem label="Jenis Kelamin" value={(registration.patient?.jenis_kelamin || registration.patient?.gender) === "L" ? "Laki-laki" : "Perempuan"} />
                <DetailItem
                  label="Tanggal Lahir"
                  value={
                    (registration.patient?.tanggal_lahir || registration.patient?.date_of_birth)
                      ? format(new Date(registration.patient.tanggal_lahir || registration.patient.date_of_birth!), "dd MMMM yyyy", { locale: localeId })
                      : "-"
                  }
                />
              </div>
            </FlatSection>

            <FlatSection title="Informasi Pendaftaran" eyebrow="Registration Ledger">
              <div className="grid gap-3 lg:grid-cols-4">
                <DetailItem label="Nomor Pendaftaran" value={registration.registration_number} mono />
                <DetailItem
                  label="Tanggal Pendaftaran"
                  value={format(new Date(registration.registration_date), "dd MMMM yyyy HH:mm", { locale: localeId })}
                />
                <DetailItem label="Jenis Pendaftaran" value={registrationTypeLabels[registration.registration_type]} />
                <DetailItem label="Didaftarkan Oleh" value={registration.registered_by?.full_name || registration.registered_by?.name || "-"} />
                <DetailItem label="Status" value={<Badge variant={getStatusVariant(registration.status) as any}>{registrationStatusLabels[registration.status]}</Badge>} />
                {registration.queue?.queue_number && (
                  <DetailItem label="Antrian Loket" value={registration.queue.queue_number} mono />
                )}
              </div>
            </FlatSection>

            <FlatSection title="Informasi Layanan" eyebrow="Clinical Routing">
              <div className="grid gap-3 lg:grid-cols-4">
                <DetailItem
                  label="Poli atau Ruangan"
                  value={
                    displayRoom ? (
                      <div>
                        <Button
                          variant="link"
                          className="h-auto p-0 text-sm font-medium text-primary"
                          onClick={() => navigate(`/rooms/show/${displayRoom?.id || displayRoom?.ID}`)}
                        >
                          {displayRoom.name}
                        </Button>
                        {originRoom && (
                          <div className="text-xs text-muted-foreground">Asal: {originRoom.name}</div>
                        )}
                      </div>
                    ) : (
                      "-"
                    )
                  }
                />
                <DetailItem label="Kode Ruangan" value={displayRoom?.code || "-"} mono />
                <DetailItem
                  label="Dokter"
                  value={
                    <div>
                      <div>{displayDoctor?.nama_lengkap || displayDoctor?.nama || displayDoctor?.name || "-"}</div>
                      {(displayDoctor?.spesialisasi || displayDoctor?.specialization) && (
                        <div className="text-xs text-muted-foreground">
                          {displayDoctor.spesialisasi || displayDoctor.specialization}
                        </div>
                      )}
                    </div>
                  }
                />
                {registration.visit?.room_queue && (
                  <DetailItem
                    label="Antrian Ruangan"
                    value={
                      <div className="space-y-1">
                        <div className="font-mono text-2xl font-bold text-primary">{registration.visit.room_queue.queue_number}</div>
                        <Badge variant="outline">{registration.visit.room_queue.status}</Badge>
                      </div>
                    }
                  />
                )}
              </div>
            </FlatSection>

            {(registration.complaint || registration.notes) && (
              <FlatSection title="Informasi Tambahan" eyebrow="Narrative Notes">
                <div className="grid gap-4 md:grid-cols-2">
                  {registration.complaint && (
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Keluhan</div>
                      <div className="text-sm text-foreground">{registration.complaint}</div>
                    </div>
                  )}
                  {registration.notes && (
                    <div className="space-y-1">
                      <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Catatan</div>
                      <div className="text-sm text-foreground">{registration.notes}</div>
                    </div>
                  )}
                </div>
              </FlatSection>
            )}

            {registration.visit && (
              <FlatSection title="Informasi Kunjungan" eyebrow="Visit Summary">
                <div className="grid gap-3 lg:grid-cols-4">
                  <DetailItem label="Nomor Kunjungan" value={registration.visit.visit_number} mono />
                  <DetailItem
                    label="Jenis Kunjungan"
                    value={visitTypeLabels[registration.visit.visit_type] || registration.visit.visit_type}
                  />
                  <DetailItem
                    label="Status Kunjungan"
                    value={
                      <Badge variant="outline">
                        {visitStatusLabels[registration.visit.status] || registration.visit.status}
                      </Badge>
                    }
                  />
                </div>
              </FlatSection>
            )}
          </div>

          <div className="space-y-4">
            <FlatSection
              title="Informasi Pembayaran"
              eyebrow="Coverage"
              actions={
                <Button variant="ghost" size="sm" onClick={handleOpenEditPayment}>
                  <Pencil className="h-4 w-4" />
                  Ubah
                </Button>
              }
            >
              <div className="grid gap-3 lg:grid-cols-2">
                <DetailItem
                  label="Metode Pembayaran"
                  value={<Badge variant={registration.payment_method === "cash" ? "default" : "secondary"}>{paymentMethodLabels[registration.payment_method]}</Badge>}
                />
                {registration.payment_method === "bpjs" && registration.bpjs_number && (
                  <DetailItem label="Nomor BPJS" value={registration.bpjs_number} mono />
                )}
                {registration.payment_method === "insurance" && (
                  <>
                    <DetailItem label="Nama Asuransi" value={registration.insurance_name || "-"} />
                    <DetailItem label="Nomor Polis" value={registration.insurance_number || "-"} mono />
                  </>
                )}
              </div>

              {registration.payment_method === "bpjs" && sepData && (
                <div className="mt-4 border border-blue-200 bg-blue-50/50 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-blue-900">
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>SEP Aktif</span>
                        <Badge variant="outline" className="rounded-none text-[10px] bg-white">
                          {sepData.jns_pelayanan === "1" || sepData.jns_pelayanan?.toLowerCase().includes("inap")
                            ? "Rawat Inap"
                            : "Rawat Jalan"}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                        <div>
                          No. SEP: <span className="font-mono font-semibold text-foreground">{sepData.no_sep}</span>
                        </div>
                        <div>
                          Tanggal SEP: <span className="font-medium text-foreground">{sepData.tgl_sep || "-"}</span>
                        </div>
                        <div>
                          No. Kartu: <span className="font-mono font-medium text-foreground">{sepData.no_kartu || "-"}</span>
                        </div>
                        <div>
                          Kelas Rawat: <span className="font-medium text-foreground">{sepData.kls_rawat_hak ? `Kelas ${sepData.kls_rawat_hak}` : "-"}</span>
                        </div>
                        <div>
                          Poli: <span className="font-medium text-foreground">{sepData.nama_poli || sepData.kode_poli || "-"}</span>
                        </div>
                        <div>
                          DPJP:{" "}
                          <span className="font-medium text-foreground">
                            {sepData.nama_dpjp ||
                              sepData.kode_dpjp ||
                              spriData?.nama_dokter ||
                              displayDoctor?.nama_lengkap ||
                              "-"}
                          </span>
                        </div>
                        <div className="sm:col-span-2">
                          Diagnosa:{" "}
                          <span className="font-medium text-foreground">
                            {sepData.diag_awal
                              ? `${sepData.diag_awal}${sepData.nama_diagnosa ? ` - ${sepData.nama_diagnosa}` : ""}`
                              : sepData.nama_diagnosa || "-"}
                          </span>
                        </div>
                        {sepData.no_rujukan && (
                          <div>
                            No. Rujukan: <span className="font-mono font-medium text-foreground">{sepData.no_rujukan}</span>
                          </div>
                        )}
                        {((sepData as any).no_surat_kontrol || (sepData as any).no_surat || spriData?.no_spri) && (
                          <div>
                            No. SPRI / Kontrol:{" "}
                            <span className="font-mono font-medium text-foreground">
                              {(sepData as any).no_surat_kontrol || (sepData as any).no_surat || spriData?.no_spri}
                            </span>
                          </div>
                        )}
                        {sepData.catatan && (
                          <div className="sm:col-span-2">
                            Catatan: <span className="font-medium text-foreground">{sepData.catatan}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-600 hover:bg-blue-100 hover:text-blue-700"
                              onClick={handleOpenEditSEP}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Edit SEP</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:bg-red-100 hover:text-destructive"
                              disabled={deletingSEP}
                              onClick={() => setDeleteSEPOpen(true)}
                            >
                              {deletingSEP ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Hapus SEP</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </div>
                </div>
              )}
            </FlatSection>

            {registration.payment_method === "bpjs" && spriData && (
              <FlatSection
                title="SPRI"
                eyebrow="Inpatient Order"
                actions={
                  spriData.status === "active" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-red-100 hover:text-destructive"
                      disabled={deletingSPRI}
                      onClick={() => setDeleteSPRIOpen(true)}
                    >
                      {deletingSPRI ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      Hapus
                    </Button>
                  ) : undefined
                }
              >
                <div className="grid gap-3 lg:grid-cols-1">
                  <DetailItem label="Nomor SPRI" value={spriData.no_spri} mono />
                  <DetailItem label="Status" value={spriData.status === "active" ? "Aktif" : spriData.status === "cancelled" ? "Dibatalkan" : spriData.status} />
                  <DetailItem
                    label="Tanggal Rencana Kontrol"
                    value={spriData.tgl_rencana_kontrol ? format(new Date(spriData.tgl_rencana_kontrol), "dd MMMM yyyy", { locale: localeId }) : "-"}
                  />
                  <DetailItem label="Poli Kontrol" value={spriData.nama_poli || spriData.kode_poli || "-"} />
                  <DetailItem label="Dokter DPJP" value={spriData.nama_dokter || spriData.kode_dokter || "-"} />
                  {spriData.nama_diagnosa && <DetailItem label="Diagnosa" value={spriData.nama_diagnosa} />}
                  <DetailItem label="Dibuat Oleh" value={spriData.user_buat || "-"} />
                </div>
              </FlatSection>
            )}

            {bpjsQueue && (bpjsQueue.jenis_pasien || "JKN").toUpperCase() === "JKN" && (
              <FlatSection
                title="Informasi Antrian BPJS"
                eyebrow={bpjsQueue.source === "mjkn" || registration.registration_source === "mjkn" ? "MJKN Sync" : "BPJS Antrol"}
              >
                <div className="space-y-4">
                  <div className="border border-border/70 bg-muted/30 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className={`border p-2 ${bpjsQueue.status === "booking" ? "bg-yellow-100" : bpjsQueue.status === "checkin" ? "bg-green-100" : bpjsQueue.status === "batal" ? "bg-red-100" : "bg-blue-100"}`}>
                          {bpjsQueue.status === "booking" && <Clock className="h-5 w-5 text-yellow-600" />}
                          {bpjsQueue.status === "checkin" && <CheckCircle className="h-5 w-5 text-green-600" />}
                          {bpjsQueue.status === "batal" && <AlertCircle className="h-5 w-5 text-red-600" />}
                          {!['booking', 'checkin', 'batal'].includes(bpjsQueue.status) && <Clock className="h-5 w-5 text-blue-600" />}
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-foreground">
                            {bpjsQueue.status === 'booking' && 'Menunggu Check-in'}
                            {bpjsQueue.status === 'checkin' && 'Sudah Check-in'}
                            {bpjsQueue.status === 'dipanggil' && 'Dipanggil'}
                            {bpjsQueue.status === 'dilayani' && 'Sedang Dilayani'}
                            {bpjsQueue.status === 'selesai' && 'Selesai'}
                            {bpjsQueue.status === 'batal' && 'Dibatalkan'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {bpjsQueue.status === 'booking'
                              ? 'Pasien sudah booking via MJKN. Aktivasi check-in saat pasien datang.'
                              : bpjsQueue.waktu_checkin
                                ? `Check-in: ${format(new Date(bpjsQueue.waktu_checkin), 'dd MMM yyyy HH:mm', { locale: localeId })}`
                                : '-'}
                          </div>
                        </div>
                      </div>
                      {bpjsQueue.status === 'booking' && (
                        <Button onClick={handleActivateCheckin} disabled={activatingCheckin} className="bg-green-600 hover:bg-green-700">
                          {activatingCheckin ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                          Aktivasi Check-in
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 lg:grid-cols-2">
                    <DetailItem label="Kode Booking" value={bpjsQueue.kode_booking} mono />
                    <DetailItem label="Nomor Antrian MJKN" value={bpjsQueue.nomor_antrean} mono />
                    <DetailItem label="Tanggal Periksa" value={format(new Date(bpjsQueue.tanggal_periksa), "dd MMMM yyyy", { locale: localeId })} />
                    <DetailItem label="Jam Praktek" value={bpjsQueue.jam_praktek} />
                    <DetailItem label="Poli BPJS" value={<div><div>{bpjsQueue.nama_poli}</div><div className="text-xs text-muted-foreground">{bpjsQueue.kode_poli}</div></div>} />
                    <DetailItem label="Dokter BPJS" value={<div><div>{bpjsQueue.nama_dokter}</div><div className="text-xs text-muted-foreground">{bpjsQueue.kode_dokter}</div></div>} />
                    <DetailItem label="Nomor Kartu BPJS" value={bpjsQueue.no_kartu} mono />
                    <DetailItem
                      label="Jenis Kunjungan"
                      value={
                        bpjsQueue.jenis_kunjungan === 1
                          ? "Rujukan FKTP"
                          : bpjsQueue.jenis_kunjungan === 2
                            ? "Rujukan Internal"
                            : bpjsQueue.jenis_kunjungan === 3
                              ? "Kontrol"
                              : bpjsQueue.jenis_kunjungan === 4
                                ? "Rujukan Antar RS"
                                : "-"
                      }
                    />
                    {bpjsQueue.nomor_referensi && <DetailItem label="Nomor Referensi" value={bpjsQueue.nomor_referensi} mono />}
                    <DetailItem label="Estimasi Dilayani" value={format(new Date(bpjsQueue.estimasi_dilayani), "HH:mm", { locale: localeId })} />
                  </div>

                  <div className="space-y-2 border-t border-border/70 pt-4">
                    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Progress Task BPJS</div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={bpjsQueue.task3_at ? "default" : "outline"} className={bpjsQueue.task3_at ? "bg-green-600" : ""}>Task 3: Tunggu Poli {bpjsQueue.task3_at ? "OK" : ""}</Badge>
                      <Badge variant={bpjsQueue.task4_at ? "default" : "outline"} className={bpjsQueue.task4_at ? "bg-green-600" : ""}>Task 4: Dipanggil {bpjsQueue.task4_at ? "OK" : ""}</Badge>
                      <Badge variant={bpjsQueue.task5_at ? "default" : "outline"} className={bpjsQueue.task5_at ? "bg-green-600" : ""}>Task 5: Selesai {bpjsQueue.task5_at ? "OK" : ""}</Badge>
                      <Badge variant={bpjsQueue.task6_at ? "default" : "outline"} className={bpjsQueue.task6_at ? "bg-green-600" : ""}>Task 6: Tunggu Farmasi {bpjsQueue.task6_at ? "OK" : ""}</Badge>
                      <Badge variant={bpjsQueue.task7_at ? "default" : "outline"} className={bpjsQueue.task7_at ? "bg-green-600" : ""}>Task 7: Serah Obat {bpjsQueue.task7_at ? "OK" : ""}</Badge>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-border/70 pt-4">
                    <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Sinkronisasi</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={bpjsQueue.sync_status === 'success' ? "default" : bpjsQueue.sync_status === 'failed' ? "destructive" : "secondary"}>
                        {bpjsQueue.sync_status}
                      </Badge>
                      {bpjsQueue.last_sync_at && (
                        <span className="text-xs text-muted-foreground">
                          Terakhir: {format(new Date(bpjsQueue.last_sync_at), "dd/MM HH:mm")}
                        </span>
                      )}
                    </div>
                    {bpjsQueue.sync_error && <p className="text-xs text-red-500">{bpjsQueue.sync_error}</p>}
                  </div>
                </div>
              </FlatSection>
            )}
          </div>
        </div>
      </PageContent>

      {/* Modal Edit SEP */}
      <Dialog open={editSEPOpen} onOpenChange={setEditSEPOpen}>
        <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-hidden flex flex-col p-0 rounded-none gap-0">
          <DialogHeader className="shrink-0 border-b border-neutral-200 dark:border-neutral-800 px-5 py-3.5">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Pencil className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                  Edit SEP
                </DialogTitle>
                <DialogDescription className="text-xs font-mono mt-0.5">
                  No. SEP: <strong className="text-foreground">{sepData?.no_sep}</strong>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Ringkasan SEP Readonly */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Kartu BPJS</div>
                <p className="font-mono text-xs font-semibold mt-0.5">{sepData?.no_kartu || "-"}</p>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Pasien</div>
                <p className="text-xs font-semibold mt-0.5 truncate">{sepData?.nama_pasien || "-"}</p>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kelas Hak</div>
                <p className="text-xs font-medium mt-0.5">
                  {sepData?.kls_rawat_hak ? `Kelas ${sepData.kls_rawat_hak}` : "-"}
                </p>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal SEP</div>
                <p className="text-xs font-medium mt-0.5">
                  {sepData?.tgl_sep ? new Date(sepData.tgl_sep).toLocaleDateString("id-ID") : "-"}
                </p>
              </div>
            </div>

            {/* Pelayanan & Diagnosa */}
            <div className="space-y-3 border border-neutral-200 dark:border-neutral-800 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Pelayanan &amp; Diagnosa
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Poli Tujuan *</Label>
                  <div className="flex gap-1.5">
                    <Input
                      value={
                        sepEditForm.nama_poli
                          ? `${sepEditForm.nama_poli} (${sepEditForm.poli_tujuan})`
                          : sepEditForm.poli_tujuan
                      }
                      readOnly
                      placeholder="Pilih poli tujuan"
                      className="h-8 text-xs rounded-none flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 rounded-none shrink-0"
                      onClick={() => setSepPoliModalOpen(true)}
                      title="Cari Poli Tujuan BPJS"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Dokter DPJP</Label>
                  <div className="flex gap-1.5">
                    <Input
                      value={
                        sepEditForm.nama_dpjp
                          ? `${sepEditForm.nama_dpjp} (${sepEditForm.dpjp_layan})`
                          : sepEditForm.dpjp_layan
                      }
                      readOnly
                      placeholder="Pilih dokter DPJP"
                      className="h-8 text-xs rounded-none flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 rounded-none shrink-0"
                      onClick={() => setSepDokterModalOpen(true)}
                      title="Cari Dokter DPJP BPJS"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="diag_awal" className="text-xs font-medium">Diagnosa Awal (ICD-10) *</Label>
                <div className="flex gap-1.5">
                  <Input
                    id="diag_awal"
                    placeholder="Kode atau pilih diagnosa ICD-10"
                    value={
                      sepEditForm.nama_diagnosa
                        ? `${sepEditForm.diag_awal} - ${sepEditForm.nama_diagnosa}`
                        : sepEditForm.diag_awal
                    }
                    onChange={(e) =>
                      setSepEditForm((prev) => ({
                        ...prev,
                        diag_awal: e.target.value,
                        nama_diagnosa: "",
                      }))
                    }
                    className="h-8 text-xs rounded-none flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 rounded-none shrink-0"
                    onClick={() => setSepDiagnosaModalOpen(true)}
                    title="Cari Diagnosa ICD-10 BPJS"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Naik Kelas & Pembiayaan */}
            <div className="space-y-3 border border-neutral-200 dark:border-neutral-800 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Naik Kelas &amp; Pembiayaan
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Naik Kelas</Label>
                  <Select
                    value={sepEditForm.kls_rawat_naik || "none"}
                    onValueChange={(v) =>
                      setSepEditForm((prev) => ({
                        ...prev,
                        kls_rawat_naik: v,
                        pembiayaan: v === "none" ? "none" : prev.pembiayaan,
                      }))
                    }
                  >
                    <SelectTrigger className="h-8 text-xs rounded-none">
                      <SelectValue placeholder="Pilih kelas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" className="text-xs">Tidak Naik Kelas</SelectItem>
                      <SelectItem value="1" className="text-xs">VVIP</SelectItem>
                      <SelectItem value="2" className="text-xs">VIP</SelectItem>
                      <SelectItem value="3" className="text-xs">Kelas 1</SelectItem>
                      <SelectItem value="4" className="text-xs">Kelas 2</SelectItem>
                      <SelectItem value="5" className="text-xs">Kelas 3</SelectItem>
                      <SelectItem value="6" className="text-xs">ICCU</SelectItem>
                      <SelectItem value="7" className="text-xs">ICU</SelectItem>
                      <SelectItem value="8" className="text-xs">Diatas Kelas 1</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Pembiayaan</Label>
                  <Select
                    value={sepEditForm.pembiayaan || "none"}
                    onValueChange={(v) => setSepEditForm((prev) => ({ ...prev, pembiayaan: v }))}
                    disabled={!sepEditForm.kls_rawat_naik || sepEditForm.kls_rawat_naik === "none"}
                  >
                    <SelectTrigger className="h-8 text-xs rounded-none">
                      <SelectValue placeholder="Pilih pembiayaan" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" className="text-xs">-</SelectItem>
                      <SelectItem value="1" className="text-xs">Pribadi</SelectItem>
                      <SelectItem value="2" className="text-xs">Pemberi Kerja</SelectItem>
                      <SelectItem value="3" className="text-xs">Asuransi Tambahan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="penanggung_jawab" className="text-xs font-medium">Penanggung Jawab</Label>
                  <Input
                    id="penanggung_jawab"
                    placeholder="Nama penanggung jawab"
                    value={sepEditForm.penanggung_jawab}
                    onChange={(e) => setSepEditForm((prev) => ({ ...prev, penanggung_jawab: e.target.value }))}
                    disabled={!sepEditForm.kls_rawat_naik || sepEditForm.kls_rawat_naik === "none"}
                    className="h-8 text-xs rounded-none"
                  />
                </div>
              </div>
            </div>

            {/* Informasi Tambahan */}
            <div className="space-y-3 border border-neutral-200 dark:border-neutral-800 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Informasi Tambahan &amp; Kontak
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Poli Eksekutif</Label>
                  <Select
                    value={sepEditForm.poli_eksekutif}
                    onValueChange={(v) => setSepEditForm((prev) => ({ ...prev, poli_eksekutif: v }))}
                  >
                    <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0" className="text-xs">Tidak</SelectItem>
                      <SelectItem value="1" className="text-xs">Ya</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">COB</Label>
                  <Select
                    value={sepEditForm.cob}
                    onValueChange={(v) => setSepEditForm((prev) => ({ ...prev, cob: v }))}
                  >
                    <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0" className="text-xs">Tidak</SelectItem>
                      <SelectItem value="1" className="text-xs">Ya</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Katarak</Label>
                  <Select
                    value={sepEditForm.katarak}
                    onValueChange={(v) => setSepEditForm((prev) => ({ ...prev, katarak: v }))}
                  >
                    <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0" className="text-xs">Tidak</SelectItem>
                      <SelectItem value="1" className="text-xs">Ya</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Lakalantas</Label>
                  <Select
                    value={sepEditForm.laka_lantas}
                    onValueChange={(v) => setSepEditForm((prev) => ({ ...prev, laka_lantas: v }))}
                  >
                    <SelectTrigger className="h-8 text-xs rounded-none"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0" className="text-xs">Bukan KLL</SelectItem>
                      <SelectItem value="1" className="text-xs">KLL &amp; Bukan KK</SelectItem>
                      <SelectItem value="2" className="text-xs">KLL &amp; KK</SelectItem>
                      <SelectItem value="3" className="text-xs">KK</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label htmlFor="no_telp" className="text-xs font-medium">No. Telepon</Label>
                  <Input
                    id="no_telp"
                    placeholder="No. telepon"
                    value={sepEditForm.no_telp}
                    onChange={(e) => setSepEditForm((prev) => ({ ...prev, no_telp: e.target.value }))}
                    className="h-8 text-xs rounded-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="catatan" className="text-xs font-medium">Catatan</Label>
                <Textarea
                  id="catatan"
                  placeholder="Catatan tambahan untuk SEP"
                  value={sepEditForm.catatan}
                  onChange={(e) => setSepEditForm((prev) => ({ ...prev, catatan: e.target.value }))}
                  rows={2}
                  className="text-xs rounded-none min-h-[58px]"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-5 py-3">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none text-xs"
              onClick={() => setEditSEPOpen(false)}
            >
              Batal
            </Button>
            <Button
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={handleUpdateSEP}
              disabled={updatingSEP}
            >
              {updatingSEP && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Update SEP
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Search Modals untuk Edit SEP */}
      <SearchModal
        open={sepPoliModalOpen}
        onOpenChange={setSepPoliModalOpen}
        title="Cari Poli Tujuan"
        placeholder="Ketik nama poli..."
        columns={[
          { key: "kode", label: "Kode", width: "100px" },
          { key: "nama", label: "Nama Poli" },
        ]}
        onSearch={handleSearchPoliSEP}
        onSelect={(item) => {
          setSepEditForm((prev) => ({
            ...prev,
            poli_tujuan: item.kode,
            nama_poli: item.nama,
          }));
        }}
      />

      <SearchModal
        open={sepDokterModalOpen}
        onOpenChange={setSepDokterModalOpen}
        title="Cari Dokter DPJP"
        placeholder="Ketik kode spesialis (INT, BED, ANA)..."
        columns={[
          { key: "kode", label: "Kode", width: "100px" },
          { key: "nama", label: "Nama Dokter" },
        ]}
        onSearch={handleSearchDokterSEP}
        onSelect={(item) => {
          setSepEditForm((prev) => ({
            ...prev,
            dpjp_layan: item.kode,
            nama_dpjp: item.nama,
          }));
        }}
      />

      <SearchModal
        open={sepDiagnosaModalOpen}
        onOpenChange={setSepDiagnosaModalOpen}
        title="Cari Diagnosa (ICD-10)"
        placeholder="Ketik kode atau nama diagnosa..."
        columns={[
          { key: "kode", label: "Kode", width: "100px" },
          { key: "nama", label: "Nama Diagnosa" },
        ]}
        onSearch={handleSearchDiagnosaSEP}
        onSelect={(item) => {
          setSepEditForm((prev) => ({
            ...prev,
            diag_awal: item.kode,
            nama_diagnosa: item.nama,
          }));
        }}
      />

      {/* Modal Edit Pembayaran */}
      <Dialog open={editPaymentOpen} onOpenChange={setEditPaymentOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ubah Metode Pembayaran</DialogTitle>
            <DialogDescription>
              Ubah penjamin / asuransi untuk pendaftaran ini.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Metode Pembayaran</Label>
              <Select
                value={paymentForm.payment_method}
                onValueChange={(val) => setPaymentForm(prev => ({ ...prev, payment_method: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih metode pembayaran" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Umum / Cash</SelectItem>
                  <SelectItem value="bpjs">BPJS</SelectItem>
                  <SelectItem value="insurance">Asuransi Lain</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {paymentForm.payment_method === "bpjs" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="bpjs_number">Nomor BPJS</Label>
                  <Input
                    id="bpjs_number"
                    placeholder="Masukkan nomor kartu BPJS"
                    value={paymentForm.bpjs_number}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, bpjs_number: e.target.value }))}
                  />
                </div>

                {/* SEP Lookup Section */}
                <div className="space-y-3 rounded-lg border p-3 bg-blue-50/50 border-blue-200">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-blue-600" />
                    Assign SEP (Opsional)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Masukkan nomor SEP"
                      value={sepInputNumber}
                      onChange={(e) => {
                        setSepInputNumber(e.target.value);
                        if (foundSEP) {
                          setFoundSEP(null);
                          setSepSearchError("");
                          setSelectedVisitId("");
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSearchSEP();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleSearchSEP}
                      disabled={searchingSEP || !sepInputNumber.trim()}
                    >
                      {searchingSEP ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </div>

                  {sepSearchError && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {sepSearchError}
                    </p>
                  )}

                  {/* SEP Preview */}
                  {foundSEP && (
                    <div className="space-y-3">
                      <div className="rounded-md border bg-white p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-green-600" />
                          <span className="text-sm font-medium text-green-700">SEP Ditemukan</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-muted-foreground">No. SEP:</span>
                            <p className="font-mono font-medium">{foundSEP.noSep}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Tanggal:</span>
                            <p className="font-medium">{foundSEP.tglSep}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Peserta:</span>
                            <p className="font-medium">{foundSEP.peserta?.nama || "-"}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">No. Kartu:</span>
                            <p className="font-mono font-medium">{foundSEP.peserta?.noKartu || "-"}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Poli:</span>
                            <p className="font-medium">{foundSEP.poli || "-"}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Diagnosa:</span>
                            <p className="font-medium">{foundSEP.diagnosa || "-"}</p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Jenis Pelayanan:</span>
                            <p className="font-medium">
                              {foundSEP.jnsPelayanan === "1" ? "Rawat Inap" : foundSEP.jnsPelayanan === "2" ? "Rawat Jalan" : foundSEP.jnsPelayanan}
                            </p>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Kelas Rawat:</span>
                            <p className="font-medium">Kelas {foundSEP.peserta?.klsRawat?.klsRawatHak || "-"}</p>
                          </div>
                        </div>
                      </div>

                      {/* Visit Selector */}
                      {registration?.visits && registration.visits.length > 0 && (
                        <div className="space-y-2">
                          <Label className="text-xs">Assign ke Visit (Opsional)</Label>
                          <Select
                            value={selectedVisitId}
                            onValueChange={setSelectedVisitId}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih visit untuk assign SEP" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Tidak assign ke visit</SelectItem>
                              {registration.visits.map((v) => (
                                <SelectItem key={v.id || v.ID} value={String(v.id || v.ID)}>
                                  {v.visit_number} - {v.visit_type === "emergency" ? "UGD" : v.visit_type === "inpatient" ? "Rawat Inap" : v.visit_type === "outpatient" ? "Rawat Jalan" : v.visit_type}
                                  {v.room?.name ? ` (${v.room.name})` : ""}
                                  {" "}- {v.status}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      <Button
                        className="w-full"
                        onClick={handleSaveSEP}
                        disabled={savingSEP}
                      >
                        {savingSEP ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="mr-2 h-4 w-4" />
                        )}
                        Simpan SEP & Assign ke Pendaftaran
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}

            {paymentForm.payment_method === "insurance" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="insurance_name">Nama Asuransi</Label>
                  <Input
                    id="insurance_name"
                    placeholder="Masukkan nama asuransi"
                    value={paymentForm.insurance_name}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, insurance_name: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="insurance_number">Nomor Polis</Label>
                  <Input
                    id="insurance_number"
                    placeholder="Masukkan nomor polis asuransi"
                    value={paymentForm.insurance_number}
                    onChange={(e) => setPaymentForm(prev => ({ ...prev, insurance_number: e.target.value }))}
                  />
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditPaymentOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleUpdatePayment} disabled={updatingPayment}>
              {updatingPayment && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Delete SEP */}
      <AlertDialog open={deleteSEPOpen} onOpenChange={setDeleteSEPOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Hapus SEP?
            </AlertDialogTitle>
            <AlertDialogDescription>
              SEP dengan nomor <strong className="font-mono">{sepData?.no_sep}</strong> akan dihapus dari BPJS VClaim.
              <br /><br />
              <span className="text-destructive font-medium">âš ï¸ Tindakan ini tidak dapat dibatalkan.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingSEP}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSEP}
              disabled={deletingSEP}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingSEP && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus SEP
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Hapus SPRI dari BPJS */}
      <AlertDialog open={deleteSPRIOpen} onOpenChange={setDeleteSPRIOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Hapus SPRI dari BPJS?
            </AlertDialogTitle>
            <AlertDialogDescription>
              SPRI <strong className="font-mono">{spriData?.no_spri}</strong> akan dihapus dari sistem BPJS VClaim.
              <br /><br />
              <span className="text-destructive font-medium">⚠️ Tindakan ini tidak dapat dibatalkan.</span>
              <br />
              <span className="text-muted-foreground text-sm">Jika BPJS mengembalikan kode 200, data lokal akan ikut dihapus sekaligus.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingSPRI}>Kembali</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSPRI}
              disabled={deletingSPRI}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingSPRI && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus dari BPJS
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>



      <RegistrationConsentManager
        open={informedConsentOpen}
        onOpenChange={setInformedConsentOpen}
        registration={registration}
      />
    </PageShell>
  );
}
