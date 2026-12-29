import { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  Loader2,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Bed,
  Check,
  ExternalLink,
  ChevronLeft,
  Pencil,
  Search,
  Trash2,
  Fingerprint,
} from "lucide-react";
import {
  admissionRequestApi,
  type AdmissionRequest,
} from "@/lib/api/admission-request";
import {
  roomsApi,
  type Room,
  type RoomUnit,
  type Bed as RoomBed,
} from "@/lib/api/rooms";
import { employeesApi } from "@/lib/api/employees";
import { patientsApi, type Patient, api } from "@/lib/api";
import { vclaimApi, type SEPLocal, type SPRILocal, type VClaimSEP } from "@/lib/api/vclaim";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { SEPFormSheet } from "@/components/sep/sep-form-sheet";
import { SEPInapFormSheet } from "@/components/sep/sep-inap-form-sheet";
import { SPRIFormSheet } from "@/components/sep/spri-form-sheet";
import { EditPaymentDialog } from "@/pages/registrations/edit-payment-dialog";
import { formatPatientName } from "@/lib/print-utils";
import { SignOnBehalfDialog } from "@/components/signature/sign-on-behalf-dialog";
import {
  FingerprintBridgeDialog,
  launchBPJSFingerprintWithBridge,
  type FingerprintBridgePayload,
} from "@/components/bpjs/fingerprint-bridge";

interface RoomWithBeds extends Room {
  available_beds?: number;
  total_beds?: number;
}

interface RoomUnitWithBeds extends RoomUnit {
  beds?: RoomBed[];
}

interface Doctor {
  id: number;
  nama_lengkap: string;
  nip?: string;
  spesialisasi?: string;
}

export default function AdmissionRequestShowPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [request, setRequest] = useState<AdmissionRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  // Room/Bed/Doctor Selection
  const [inpatientRooms, setInpatientRooms] = useState<RoomWithBeds[]>([]);
  const [roomUnits, setRoomUnits] = useState<RoomUnitWithBeds[]>([]);
  const [availableBeds, setAvailableBeds] = useState<RoomBed[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [loadingBeds, setLoadingBeds] = useState(false);
  const [loadingDoctors, setLoadingDoctors] = useState(false);

  const [selectedRoomId, setSelectedRoomId] = useState<number | undefined>();
  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null);
  const [selectedBedId, setSelectedBedId] = useState<number | undefined>();
  const [autoSelectData, setAutoSelectData] = useState<{unitId?: number, bedId?: number} | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | undefined>();
  const [processNotes, setProcessNotes] = useState("");

  // Reject Dialog
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  // BPJS Warning Dialog (pasien BPJS tanpa SEP)
  const [bpjsWarningOpen, setBpjsWarningOpen] = useState(false);

  // SEP Form
  const [sepSheetOpen, setSepSheetOpen] = useState(false);
  const [sepNumber, setSepNumber] = useState("");
  const [deleteSEPOpen, setDeleteSEPOpen] = useState(false);
  const [deletingSEP, setDeletingSEP] = useState(false);
  const [patientDetail, setPatientDetail] = useState<Patient | null>(null);
  const [_loadingPatient, setLoadingPatient] = useState(false);
  const [inpatientVisitId, setInpatientVisitId] = useState<number | null>(null);

  // Edit Payment
  const [editPaymentOpen, setEditPaymentOpen] = useState(false);

  // Assign SEP
  const [outpatientSepSheetOpen, setOutpatientSepSheetOpen] = useState(false);
  const [assignSepOpen, setAssignSepOpen] = useState(false);
  const [assignSepTarget, setAssignSepTarget] = useState<"outpatient" | "inpatient">("inpatient");
  const [sepInputNumber, setSepInputNumber] = useState("");
  const [searchingSEP, setSearchingSEP] = useState(false);
  const [savingSEP, setSavingSEP] = useState(false);
  const [foundSEP, setFoundSEP] = useState<VClaimSEP | null>(null);
  const [sepSearchError, setSepSearchError] = useState("");

  // SPRI (Surat Perintah Rawat Inap)
  const [spriSheetOpen, setSpriSheetOpen] = useState(false);
  const [spriNumber, setSpriNumber] = useState("");
  const [existingSPRI, setExistingSPRI] = useState<SPRILocal | null>(null);
  const [existingOutpatientSEP, setExistingOutpatientSEP] = useState<SEPLocal | null>(null);

  // Success / Signature Modal
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [signatureDialogOpen, setSignatureDialogOpen] = useState(false);

  // BPJS Fingerprint
  const [launchingFingerprint, setLaunchingFingerprint] = useState(false);
  const [fpBridgeOpen, setFpBridgeOpen] = useState(false);
  const [fpBridgePayload, setFpBridgePayload] = useState<FingerprintBridgePayload | null>(null);

  const handleLaunchFingerprint = useCallback(async (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    event?.stopPropagation();
    setLaunchingFingerprint(true);
    try {
      const result = await launchBPJSFingerprintWithBridge({
        auto_submit: true,
        bpjs_card_number: patientDetail?.no_bpjs || undefined,
      });
      if (result.launched) {
        toast({
          variant: "success",
          title: "Aplikasi sidik jari dibuka",
          description: result.message,
        });
      } else if (result.payload) {
        setFpBridgePayload(result.payload);
        setFpBridgeOpen(true);
      }
    } catch (error: any) {
      const message = error.response?.data?.error || "Gagal membuka aplikasi sidik jari BPJS";
      const detail = error.response?.data?.detail;
      toast({
        variant: "destructive",
        title: "Gagal",
        description: detail ? `${message}: ${detail}` : message,
      });
    } finally {
      setLaunchingFingerprint(false);
    }
  }, [patientDetail?.no_bpjs, toast]);

  useEffect(() => {
    if (id) {
      fetchRequest();
    }
  }, [id]);

  useEffect(() => {
    if (request?.status === "pending") {
      fetchInpatientRooms();
      fetchDoctors();
      
      if (request.suggested_bed && request.suggested_bed.room_unit?.room?.id) {
         setAutoSelectData({
            unitId: request.suggested_bed.room_unit.id,
            bedId: request.suggested_bed.id
         });
         setSelectedRoomId(request.suggested_bed.room_unit.room.id);
      }

      // Fetch patient detail for SEP form
      const patientId = getPatient(request)?.id;
      if (patientId) {
        fetchPatientDetail(patientId);
        // Fetch existing SEP for rawat inap (jns_pelayanan=1) for this patient
        fetchExistingSEP(patientId, request.source_visit_id);
        // Fetch existing SPRI
        fetchExistingSPRI(request.registration_id, request.source_visit_id);
        // Fetch outpatient SEP (needed for SPRI form)
        fetchOutpatientSEP(request.source_visit_id, request.registration_id);
      }
    }
  }, [request?.status]);

  useEffect(() => {
    if (selectedRoomId) {
      fetchBedsForRoom(selectedRoomId, autoSelectData);
      setAutoSelectData(null);
    } else {
      setRoomUnits([]);
      setAvailableBeds([]);
      setSelectedUnitId(null);
      setSelectedBedId(undefined);
    }
  }, [selectedRoomId]);

  const fetchRequest = async () => {
    try {
      setLoading(true);
      const response = await admissionRequestApi.getById(Number(id));
      const data = response.data?.data;
      setRequest(data);
      setPageTitle(`Permintaan ${data?.request_number || ""}`);
    } catch (error) {
      console.error("Failed to fetch admission request:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data permintaan rawat inap",
      });
      navigate("/registrations?tab=admission_requests");
    } finally {
      setLoading(false);
    }
  };

  const fetchPatientDetail = async (patientId: number) => {
    try {
      setLoadingPatient(true);
      const response = await patientsApi.getById(patientId);
      setPatientDetail(response.data);
    } catch (error) {
      console.error("Failed to fetch patient detail:", error);
    } finally {
      setLoadingPatient(false);
    }
  };

  const fetchExistingSEP = async (_patientId: number, sourceVisitId?: number) => {
    try {
      // Cari SEP rawat inap yang SUDAH terhubung ke source visit ini
      // Tidak boleh ambil SEP dari visit/registrasi lain
      if (sourceVisitId) {
        try {
          const visitSEPRes = await vclaimApi.getSEPByVisit(sourceVisitId);
          if (visitSEPRes.data?.data?.no_sep) {
            // Check if it's rawat inap SEP (jns_pelayanan = 1)
            if (visitSEPRes.data.data.jns_pelayanan === "1") {
              setSepNumber(visitSEPRes.data.data.no_sep);
              return;
            }
          }
        } catch {
          // No SEP found for this visit — SEP belum dibuat, biarkan kosong
        }
      }

      // Cari SEP rawat inap by registration_id dari admission request
      if (request?.registration_id) {
        try {
          const regSEPRes = await vclaimApi.getSEPByRegistration(request.registration_id);
          if (regSEPRes.data?.data?.no_sep) {
            if (regSEPRes.data.data.jns_pelayanan === "1") {
              setSepNumber(regSEPRes.data.data.no_sep);
              return;
            }
          }
        } catch {
          // No SEP found for this registration — biarkan kosong
        }
      }

      // SEP belum ada — user harus buat SEP baru via form
      // TIDAK fallback ke SEP pasien lain agar tidak salah ambil
    } catch (error) {
      console.error("Failed to fetch existing SEP:", error);
    }
  };

  const fetchExistingSPRI = async (registrationId?: number, sourceVisitId?: number) => {
    try {
      // Try by source visit first
      if (sourceVisitId) {
        try {
          const res = await vclaimApi.getSPRIByVisit(sourceVisitId);
          if (res.data?.data?.no_spri) {
            setExistingSPRI(res.data.data);
            setSpriNumber(res.data.data.no_spri);
            return;
          }
        } catch { /* not found */ }
      }
      // Then by registration
      if (registrationId) {
        try {
          const res = await vclaimApi.getSPRIByRegistration(registrationId);
          if (res.data?.data?.no_spri) {
            setExistingSPRI(res.data.data);
            setSpriNumber(res.data.data.no_spri);
            return;
          }
        } catch { /* not found */ }
      }
    } catch (error) {
      console.error("Failed to fetch existing SPRI:", error);
    }
  };

  const fetchOutpatientSEP = async (sourceVisitId?: number, registrationId?: number) => {
    try {
      // Get the outpatient SEP (jns_pelayanan=2) from source visit — needed for SPRI creation
      if (sourceVisitId) {
        try {
          const res = await vclaimApi.getSEPByVisit(sourceVisitId);
          if (res.data?.data?.no_sep && res.data.data.jns_pelayanan === "2") {
            setExistingOutpatientSEP(res.data.data);
            return;
          }
          // Could also be a UGD SEP (jns_pelayanan=2 for gawat_darurat)
          if (res.data?.data?.no_sep) {
            setExistingOutpatientSEP(res.data.data);
            return;
          }
        } catch { /* not found */ }
      }
      if (registrationId) {
        try {
          const res = await vclaimApi.getSEPByRegistration(registrationId);
          if (res.data?.data?.no_sep) {
            setExistingOutpatientSEP(res.data.data);
            return;
          }
        } catch { /* not found */ }
      }
    } catch (error) {
      console.error("Failed to fetch outpatient SEP:", error);
    }
  };

  const getPatient = (req: AdmissionRequest) => {
    return (
      req.patient ||
      req.registration?.patient ||
      req.source_visit?.registration?.patient
    );
  };

  const fetchInpatientRooms = async () => {
    try {
      setLoadingRooms(true);
      const response = await roomsApi.getAll({
        room_type: "rawat_inap",
        is_active: "true",
      });
      const rooms = response.data?.data || [];

      const roomsWithBeds = await Promise.all(
        rooms.map(async (room: Room) => {
          try {
            const unitsRes = await roomsApi.getUnits(room.id);
            const units = unitsRes.data?.data || [];
            let totalBeds = 0;
            let availableBeds = 0;

            for (const unit of units) {
              if (unit.beds) {
                totalBeds += unit.beds.length;
                availableBeds += unit.beds.filter(
                  (b: RoomBed) => b.status === "available"
                ).length;
              }
            }

            return {
              ...room,
              total_beds: totalBeds,
              available_beds: availableBeds,
            };
          } catch {
            return { ...room, total_beds: 0, available_beds: 0 };
          }
        })
      );

      setInpatientRooms(roomsWithBeds);
    } catch (error) {
      console.error("Failed to fetch rooms:", error);
    } finally {
      setLoadingRooms(false);
    }
  };

  const fetchBedsForRoom = async (roomId: number, preselect?: {unitId?: number, bedId?: number} | null) => {
    try {
      setLoadingBeds(true);
      const response = await roomsApi.getUnits(roomId);
      const units: RoomUnitWithBeds[] = response.data?.data || [];
      setRoomUnits(units);

      const allBeds: RoomBed[] = [];
      units.forEach((unit) => {
        if (unit.beds) {
          allBeds.push(...unit.beds);
        }
      });
      setAvailableBeds(allBeds);

      if (preselect?.unitId) {
        setSelectedUnitId(preselect.unitId);
      } else {
        const firstAvailableUnit = units.find((u) =>
          u.beds?.some((b: RoomBed) => b.status === "available")
        );
        if (firstAvailableUnit) {
          setSelectedUnitId(firstAvailableUnit.id);
        }
      }
      
      if (preselect?.bedId) {
        setSelectedBedId(preselect.bedId);
      }
    } catch (error) {
      console.error("Failed to fetch beds:", error);
    } finally {
      setLoadingBeds(false);
    }
  };

  const fetchDoctors = async () => {
    try {
      setLoadingDoctors(true);
      const response = await employeesApi.getAll({
        tipe_karyawan: "dokter",
        is_active: "true",
      });
      const employees = response.data?.data || [];
      setDoctors(
        employees.map((e) => ({
          id: e.id,
          nama_lengkap: e.nama_lengkap,
          nip: e.nip,
          spesialisasi: e.spesialisasi,
        }))
      );
    } catch (error) {
      console.error("Failed to fetch doctors:", error);
    } finally {
      setLoadingDoctors(false);
    }
  };

  const handleProcessClick = () => {
    if (!request || !selectedRoomId || !selectedBedId || !selectedDoctorId) {
      toast({
        variant: "destructive",
        title: "Validasi Gagal",
        description: "Pilih ruangan, bed, dan dokter terlebih dahulu",
      });
      return;
    }

    // Jika BPJS dan belum ada SPRI atau SEP → tampilkan warning dialog
    if (isBPJS && (!spriNumber || !sepNumber)) {
      setBpjsWarningOpen(true);
      return;
    }

    // Langsung proses
    handleProcess();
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

  const handleAssignSEP = async () => {
    if (!foundSEP || !request) return;
    setSavingSEP(true);
    try {
      const patientId = patientDetail?.id || getPatient(request)?.id || 0;
      const targetJnsPelayanan =
        foundSEP.jnsPelayanan || (assignSepTarget === "inpatient" ? "1" : "2");
      const targetVisitId =
        assignSepTarget === "inpatient"
          ? inpatientVisitId || request.source_visit_id
          : request.source_visit_id;

      await api.post("/bpjs/vclaim/sep/import", {
        no_sep: foundSEP.noSep,
        no_kartu: foundSEP.peserta?.noKartu || "",
        nama_pasien: foundSEP.peserta?.nama || "",
        nik: foundSEP.peserta?.nik || "",
        tgl_lahir: foundSEP.peserta?.tglLahir || "",
        jenis_kelamin: foundSEP.peserta?.jnsKelamin || "",
        tgl_sep: foundSEP.tglSep || "",
        jns_pelayanan: targetJnsPelayanan,
        kls_rawat_hak: foundSEP.peserta?.klsRawat?.klsRawatHak || "",
        no_mr: foundSEP.peserta?.noMr || "",
        kode_poli: foundSEP.poli || "",
        nama_poli: foundSEP.poli || "",
        diag_awal: foundSEP.diagnosa || "",
        nama_diagnosa: foundSEP.diagnosa || "",
        catatan: foundSEP.catatan || "",
        patient_id: patientId,
        registration_id: request.registration_id,
        visit_id: targetVisitId,
      });

      if (assignSepTarget === "outpatient" || targetJnsPelayanan === "2") {
        await fetchOutpatientSEP(request.source_visit_id, request.registration_id);
      } else {
        setSepNumber(foundSEP.noSep);
      }

      toast({
        title: "Berhasil",
        description: `SEP ${foundSEP.noSep} berhasil ditautkan ke ${
          assignSepTarget === "inpatient" ? "Rawat Inap" : "Kunjungan Pertama"
        }`,
      });
      setAssignSepOpen(false);
      setFoundSEP(null);
      setSepInputNumber("");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal menambahkan SEP",
      });
    } finally {
      setSavingSEP(false);
    }
  };

  const handleRemoveSEP = async () => {
    if (!sepNumber) return;
    setDeletingSEP(true);
    try {
      await vclaimApi.deleteSEP(sepNumber, "");
      setSepNumber("");
      setDeleteSEPOpen(false);
      toast({
        title: "Berhasil",
        description: "SEP berhasil dihapus dari BPJS VClaim dan kunjungan ini",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal menghapus SEP",
      });
    } finally {
      setDeletingSEP(false);
    }
  };

  const handleProcess = async () => {
    if (!request || !selectedRoomId || !selectedBedId || !selectedDoctorId) {
      return;
    }

    try {
      setProcessing(true);
      const response = await admissionRequestApi.process(request.id, {
        room_id: selectedRoomId,
        bed_id: selectedBedId,
        doctor_id: selectedDoctorId,
        admin_notes: processNotes,
        payment_method: isBPJS ? "bpjs" : "cash",
      });

      // Get updated request with inpatient_visit_id from response
      const updatedRequest = response.data?.data;
      let newVisitId: number | null = null;

      if (updatedRequest) {
        setRequest(updatedRequest);
        if (updatedRequest.inpatient_visit_id) {
          newVisitId = updatedRequest.inpatient_visit_id;
          setInpatientVisitId(newVisitId);
        }
      }

      // Auto-update SEP dengan visit_id baru
      if (sepNumber && newVisitId) {
        try {
          await api.patch(`/bpjs/vclaim/sep/${sepNumber}/visit`, {
            visit_id: newVisitId,
          });
        } catch (sepError) {
          console.error("Failed to update SEP visit_id:", sepError);
          // Don't fail the whole process, just log warning
        }
      }

      toast({
        title: "Berhasil",
        description:
          "Permintaan rawat inap berhasil diproses. Kunjungan rawat inap telah dibuat.",
      });

      const regId = updatedRequest?.registration_id || request?.registration_id;
      if (regId) {
        navigate(`/registrations/${regId}`);
      } else {
        navigate("/registrations?tab=admission_requests");
      }
    } catch (error) {
      console.error("Failed to process request:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memproses permintaan rawat inap",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!request || !rejectReason.trim()) {
      toast({
        variant: "destructive",
        title: "Validasi Gagal",
        description: "Masukkan alasan penolakan",
      });
      return;
    }

    try {
      setRejecting(true);
      await admissionRequestApi.reject(request.id, {
        rejection_reason: rejectReason,
      });

      toast({
        title: "Ditolak",
        description: "Permintaan rawat inap telah ditolak",
      });

      setRejectDialogOpen(false);
      navigate("/registrations?tab=admission_requests");
    } catch (error) {
      console.error("Failed to reject request:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal menolak permintaan",
      });
    } finally {
      setRejecting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge
            variant="outline"
            className="bg-yellow-50 text-yellow-700 border-yellow-300"
          >
            <Clock className="h-3 w-3 mr-1" /> Menunggu
          </Badge>
        );
      case "approved":
        return (
          <Badge
            variant="outline"
            className="bg-green-50 text-green-700 border-green-300"
          >
            <CheckCircle className="h-3 w-3 mr-1" /> Disetujui
          </Badge>
        );
      case "rejected":
        return (
          <Badge
            variant="outline"
            className="bg-red-50 text-red-700 border-red-300"
          >
            <XCircle className="h-3 w-3 mr-1" /> Ditolak
          </Badge>
        );
      case "cancelled":
        return (
          <Badge
            variant="outline"
            className="bg-gray-50 text-gray-700 border-gray-300"
          >
            Dibatalkan
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "emergency":
        return <Badge variant="destructive">Emergency</Badge>;
      case "urgent":
        return (
          <Badge className="bg-orange-500 hover:bg-orange-600">Urgent</Badge>
        );
      default:
        return <Badge variant="secondary">Normal</Badge>;
    }
  };

  const selectedUnit = roomUnits.find((u) => u.id === selectedUnitId);
  const bedsInUnit = selectedUnit?.beds || [];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!request) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-4">
        <p className="text-muted-foreground">Permintaan tidak ditemukan</p>
        <Button variant="outline" asChild>
          <Link to="/registrations?tab=admission_requests">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Kembali
          </Link>
        </Button>
      </div>
    );
  }

  const patient = getPatient(request);
  const isPending = request.status === "pending";
  // Gunakan metode pembayaran dari registrasi (default Umum/cash, tidak otomatis ikut master pasien BPJS)
  const registrationPaymentMethod = request.registration?.payment_method || "cash";
  const isBPJS = registrationPaymentMethod === "bpjs";
  const patientFullName =
    formatPatientName(
      patient?.name || patient?.nama_lengkap,
      patientDetail?.jenis_kelamin,
      undefined,
      patientDetail?.tanggal_lahir,
    ) || "N/A";
  const doctorOptions = doctors.map((doctor) => ({
    value: String(doctor.id),
    label: `${doctor.nama_lengkap}${doctor.spesialisasi ? ` — ${doctor.spesialisasi}` : doctor.nip ? ` (${doctor.nip})` : ""}`,
  }));
  const selectedRoomObj = inpatientRooms.find((r) => r.id === selectedRoomId);
  const selectedBedObj =
    bedsInUnit.find((b) => b.id === selectedBedId) ||
    availableBeds.find((b) => b.id === selectedBedId);
  const selectedDoctorObj = doctors.find((d) => d.id === selectedDoctorId);

  return (
    <PageShell>
      <PageHeader
        icon={Bed}
        title={request.request_number}
        description="Permintaan Rawat Inap"
        onBack={() => navigate("/registrations?tab=admission_requests")}
        badges={
          <>
            {getStatusBadge(request.status)}
            {getPriorityBadge(request.priority)}
          </>
        }
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-[5px] px-3 text-xs font-medium gap-1.5"
            onClick={handleLaunchFingerprint}
            disabled={launchingFingerprint}
            title="Buka aplikasi sidik jari BPJS"
            aria-label="Buka aplikasi sidik jari BPJS"
          >
            {launchingFingerprint ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Fingerprint className="h-3.5 w-3.5" />
            )}
            <span>Sidik Jari BPJS</span>
          </Button>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)]">
          {/* Left Column: Detail Permintaan & Dokumen BPJS */}
          <aside className="bg-[var(--subtle)] divide-y divide-[var(--line)] min-w-0">
            {/* Detail Permintaan */}
            <section className="p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Detail Permintaan
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Identitas pasien, unit asal, dan metode penjaminan.
                </p>
              </div>

              {/* Patient Summary */}
              <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-3 space-y-1">
                <Link
                  to={`/patient-search/${patient?.id}`}
                  className="block text-sm font-bold text-[var(--ink)] hover:text-[var(--wa)] hover:underline transition-colors truncate"
                  title={patientFullName}
                >
                  {patientFullName}
                </Link>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--ink-3)]">
                  <span className="font-mono font-medium text-[var(--ink-2)]">
                    RM {patient?.medical_record_number || patient?.no_rm || "N/A"}
                  </span>
                  {patient?.birth_date && (
                    <>
                      <span>·</span>
                      <span className="font-mono">
                        {format(new Date(patient.birth_date), "dd MMM yyyy", {
                          locale: idLocale,
                        })}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Compact Key-Value Metadata */}
              <dl className="divide-y divide-[var(--line)] border-y border-[var(--line)] text-xs">
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--ink-3)] shrink-0">Tipe Admisi</dt>
                  <dd className="font-medium capitalize text-[var(--ink)] text-right truncate">
                    {request.admission_type}
                  </dd>
                </div>
                {request.preferred_class && (
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--ink-3)] shrink-0">Kelas Pilihan</dt>
                    <dd className="font-medium capitalize text-[var(--ink)] text-right truncate">
                      {request.preferred_class.replace(/_/g, " ")}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--ink-3)] shrink-0">Asal Unit</dt>
                  <dd className="text-right min-w-0">
                    {request.source_visit?.id || request.source_visit_id ? (
                      <Link
                        to={`/visits/${request.source_visit?.id || request.source_visit_id}`}
                        className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--wa)] hover:underline max-w-full"
                      >
                        <span className="truncate">
                          {request.source_visit?.room?.name || request.registration?.destination_room?.name || "N/A"}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </Link>
                    ) : (
                      <span className="font-medium text-[var(--ink)]">
                        {request.source_visit?.room?.name || request.registration?.destination_room?.name || "N/A"}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--ink-3)] shrink-0">Tanggal Request</dt>
                  <dd className="font-mono text-[var(--ink)] text-right whitespace-nowrap">
                    {format(new Date(request.requested_at), "dd MMM yyyy, HH:mm", {
                      locale: idLocale,
                    })}
                  </dd>
                </div>
                {request.requested_by && (
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[var(--ink-3)] shrink-0">Diminta Oleh</dt>
                    <dd className="font-medium text-[var(--ink)] text-right truncate">
                      {request.requested_by.name || request.requested_by.username}
                    </dd>
                  </div>
                )}
                {request.suggested_bed && (
                  <div className="flex items-start justify-between gap-3 py-2">
                    <dt className="text-[var(--ink-3)] shrink-0">Saran Bed</dt>
                    <dd className="font-medium text-[var(--ink)] text-right">
                      {request.suggested_bed.room_unit?.room?.name} · {request.suggested_bed.room_unit?.name} (Bed {request.suggested_bed.bed_number})
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-[var(--ink-3)] shrink-0">Pembayaran</dt>
                  <dd className="flex items-center gap-1.5">
                    {isBPJS ? (
                      <Badge className="rounded-[4px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)] hover:bg-[var(--wa-tint)] text-[10px] h-5 px-2">
                        BPJS
                      </Badge>
                    ) : request.registration?.payment_method === "insurance" ? (
                      <Badge variant="outline" className="rounded-[4px] bg-[var(--canvas)] text-[10px] h-5 px-2">
                        Asuransi
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="rounded-[4px] bg-[var(--canvas)] text-[10px] h-5 px-2">
                        Umum / Cash
                      </Badge>
                    )}
                    {isPending && request.registration_id && (
                      <button
                        type="button"
                        onClick={() => setEditPaymentOpen(true)}
                        className="flex size-6 items-center justify-center rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-3)] hover:text-[var(--ink)] transition-colors"
                        title="Ubah metode pembayaran"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Clinical Reason & Notes */}
              {(request.admission_reason || request.diagnosis || request.special_notes) && (
                <div className="space-y-2.5 text-xs">
                  {request.admission_reason && (
                    <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                        Alasan Rawat Inap
                      </div>
                      <p className="mt-1 text-[var(--ink)] leading-relaxed">{request.admission_reason}</p>
                    </div>
                  )}
                  {request.diagnosis && (
                    <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                        Diagnosis
                      </div>
                      <p className="mt-1 text-[var(--ink)] leading-relaxed">{request.diagnosis}</p>
                    </div>
                  )}
                  {request.special_notes && (
                    <div className="rounded-[6px] border border-amber-200 bg-amber-50/70 px-3 py-2.5 dark:border-amber-900 dark:bg-amber-950/30">
                      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-3 w-3" />
                        Catatan Khusus
                      </div>
                      <p className="mt-1 text-amber-900 dark:text-amber-200 leading-relaxed">{request.special_notes}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Rejection Info */}
              {request.status === "rejected" && request.rejection_reason && (
                <div className="flex items-start gap-2 rounded-[6px] border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                  <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <div>
                    <div className="font-semibold">Alasan Penolakan</div>
                    <p className="mt-0.5">{request.rejection_reason}</p>
                  </div>
                </div>
              )}

              {/* Processed Info */}
              {request.status === "approved" && (
                <div className="space-y-3 rounded-[6px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--wa-ink)]">
                    <CheckCircle className="h-3.5 w-3.5" />
                    Hasil Proses Admisi
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {request.approved_room && (
                      <div className="rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-2.5 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Ruangan</div>
                        <div className="mt-0.5 font-semibold text-[var(--ink)]">{request.approved_room.name}</div>
                      </div>
                    )}
                    {request.approved_bed && (
                      <div className="rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-2.5 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Bed</div>
                        <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">{request.approved_bed.bed_number}</div>
                      </div>
                    )}
                    {request.doctor && (
                      <div className="col-span-2 rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-2.5 py-2">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">DPJP</div>
                        <div className="mt-0.5 font-semibold text-[var(--ink)]">{request.doctor.nama_lengkap}</div>
                      </div>
                    )}
                  </div>
                  {request.inpatient_visit_id && (
                    <Button asChild variant="brand" size="sm" className="w-full h-8 rounded-[5px] text-xs font-semibold gap-1.5">
                      <Link to={`/visits/${request.inpatient_visit_id}`}>
                        <ExternalLink className="h-3.5 w-3.5" />
                        Lihat Kunjungan Rawat Inap
                      </Link>
                    </Button>
                  )}
                </div>
              )}
            </section>

            {/* Dokumen BPJS */}
            {isBPJS && (
              <section className="p-5 space-y-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Dokumen BPJS
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                    Kunjungan awal ({request.source_visit?.room?.name || request.registration?.destination_room?.name || "UGD / Rajal"}) &amp; rawat inap.
                  </p>
                </div>

                <div className="divide-y divide-[var(--line)] rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
                  {/* Step 1: SEP UGD / Rawat Jalan */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink)]">
                        1. SEP UGD / Rajal
                      </span>
                      {existingOutpatientSEP?.no_sep ? (
                        <Badge variant="outline" className="rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)] text-[10px] h-5 px-1.5">
                          Terbit
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="rounded-[4px] border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-3)] text-[10px] h-5 px-1.5">
                          Belum Ada
                        </Badge>
                      )}
                    </div>
                    {existingOutpatientSEP?.no_sep ? (
                      <div className="font-mono text-xs font-medium text-[var(--wa-ink)]">
                        {existingOutpatientSEP.no_sep}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setOutpatientSepSheetOpen(true)}
                          disabled={!patientDetail}
                          className="h-7 rounded-[5px] px-2.5 text-xs"
                        >
                          Buat SEP UGD/Rajal
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setAssignSepTarget("outpatient");
                            setAssignSepOpen(true);
                          }}
                          className="h-7 rounded-[5px] px-2 text-xs text-[var(--ink-3)] hover:text-[var(--ink)] gap-1"
                        >
                          <Search className="h-3 w-3" />
                          Assign SEP
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Step 2: SPRI */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink)]">
                        2. SPRI (Perintah Ranap)
                      </span>
                      {spriNumber ? (
                        <Badge variant="outline" className="rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)] text-[10px] h-5 px-1.5">
                          Terbit
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="rounded-[4px] border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-3)] text-[10px] h-5 px-1.5">
                          Belum Ada
                        </Badge>
                      )}
                    </div>
                    {spriNumber ? (
                      <div className="font-mono text-xs font-medium text-[var(--wa-ink)]">
                        {spriNumber}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setSpriSheetOpen(true)}
                          disabled={!patientDetail}
                          className="h-7 rounded-[5px] px-2.5 text-xs"
                        >
                          Buat SPRI
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Step 3: SEP Rawat Inap */}
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink)]">
                        3. SEP Rawat Inap
                      </span>
                      {sepNumber ? (
                        <Badge variant="outline" className="rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)] text-[10px] h-5 px-1.5">
                          Terbit
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="rounded-[4px] border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-3)] text-[10px] h-5 px-1.5">
                          Belum Ada
                        </Badge>
                      )}
                    </div>
                    {sepNumber ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-[var(--wa-ink)] truncate">
                          {sepNumber}
                        </span>
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => setDeleteSEPOpen(true)}
                            className="text-[var(--ink-3)] hover:text-destructive transition-colors shrink-0"
                            title="Hapus SEP Rawat Inap"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="brand"
                            onClick={() => setSepSheetOpen(true)}
                            disabled={!patientDetail || !spriNumber}
                            className="h-7 rounded-[5px] px-2.5 text-xs"
                          >
                            Buat SEP Ranap
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setAssignSepTarget("inpatient");
                              setAssignSepOpen(true);
                            }}
                            className="h-7 rounded-[5px] px-2.5 text-xs gap-1"
                          >
                            <Search className="h-3 w-3" />
                            Assign SEP
                          </Button>
                        </div>
                        {!spriNumber && (
                          <p className="text-[11px] text-[var(--ink-3)] leading-snug">
                            Buat SPRI dulu untuk aktifkan SEP Ranap, atau gunakan Assign SEP.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </aside>

          {/* Right Column: Proses Admisi */}
          <div className="bg-[var(--canvas)] flex flex-col divide-y divide-[var(--line)] min-w-0">
            {isPending ? (
              <>
                {/* Penempatan Ruangan & Tempat Tidur */}
                <section className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                        Proses Admisi — Ruangan &amp; Tempat Tidur <span className="text-destructive">*</span>
                      </h2>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                        Pilih ruangan rawat inap, kamar/unit, lalu tempat tidur yang tersedia.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--ink-2)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px] border border-[var(--wa)]/40 bg-[var(--wa-tint)]" />
                        Tersedia
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px] border border-rose-300 bg-rose-100" />
                        Terisi
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px] bg-[var(--wa)]" />
                        Dipilih
                      </span>
                    </div>
                  </div>

                  {/* Ruangan */}
                  {loadingRooms ? (
                    <div className="flex items-center justify-center py-6 gap-2 text-xs text-[var(--ink-3)]">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memuat daftar ruangan...
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
                      {inpatientRooms.map((room) => {
                        const isSelected = selectedRoomId === room.id;
                        const availableBedCount = room.available_beds || 0;
                        const totalBedCount = room.total_beds || 0;

                        return (
                          <button
                            key={room.id}
                            type="button"
                            onClick={() => {
                              setSelectedRoomId(room.id);
                              setSelectedBedId(undefined);
                              setSelectedUnitId(null);
                            }}
                            disabled={availableBedCount === 0}
                            className={cn(
                              "relative rounded-[6px] border px-3 py-2.5 text-left transition-colors",
                              isSelected
                                ? "border-[var(--wa)] bg-[var(--wa-tint)]"
                                : availableBedCount === 0
                                  ? "border-[var(--line)] bg-[var(--rail)] opacity-50 cursor-not-allowed"
                                  : "border-[var(--line)] bg-[var(--canvas)] hover:border-[var(--wa)]/50",
                            )}
                          >
                            {isSelected && (
                              <Check className="absolute top-2.5 right-2.5 h-3.5 w-3.5 text-[var(--wa)]" />
                            )}
                            <div className="pr-5 text-xs font-semibold text-[var(--ink)] truncate">
                              {room.name}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-[var(--ink-3)] truncate">
                              {room.code}
                            </div>
                            <div
                              className={cn(
                                "mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] font-medium",
                                availableBedCount > 0 ? "text-[var(--wa-ink)]" : "text-rose-600",
                              )}
                            >
                              <Bed className="h-3 w-3" />
                              {availableBedCount}/{totalBedCount} tersedia
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Unit & Bed (Flat, no card-inside-card) */}
                  {selectedRoomId && (
                    <div className="space-y-3 border-t border-[var(--line)] pt-4">
                      {loadingBeds ? (
                        <div className="flex items-center gap-2 py-3 text-xs text-[var(--ink-3)]">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Memuat kamar &amp; tempat tidur...
                        </div>
                      ) : roomUnits.length > 0 ? (
                        <>
                          <div className="space-y-1.5">
                            <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                              Kamar / Unit
                            </Label>
                            <div className="flex flex-wrap gap-1.5">
                              {roomUnits.map((unit) => {
                                const availableCount =
                                  unit.beds?.filter((b: RoomBed) => b.status === "available").length || 0;
                                const totalCount = unit.beds?.length || 0;
                                const isSelected = selectedUnitId === unit.id;

                                return (
                                  <button
                                    key={unit.id}
                                    type="button"
                                    onClick={() => setSelectedUnitId(unit.id)}
                                    disabled={availableCount === 0}
                                    className={cn(
                                      "inline-flex h-8 items-center gap-2 rounded-[5px] border px-2.5 text-xs transition-colors",
                                      isSelected
                                        ? "border-[var(--wa)] bg-[var(--wa-tint)] font-semibold text-[var(--wa-ink)]"
                                        : availableCount === 0
                                          ? "border-[var(--line)] bg-[var(--rail)] text-[var(--ink-3)] opacity-50 cursor-not-allowed"
                                          : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--wa)]/50",
                                    )}
                                  >
                                    <span>{unit.name}</span>
                                    <span
                                      className={cn(
                                        "font-mono text-[10px]",
                                        availableCount > 0 ? "text-[var(--wa-ink)]" : "text-rose-600",
                                      )}
                                    >
                                      {availableCount}/{totalCount}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {selectedUnit && (
                            <div className="space-y-1.5">
                              <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                                Tempat Tidur — {selectedUnit.name}
                              </Label>
                              <TooltipProvider delayDuration={150}>
                                <div className="flex flex-wrap gap-2">
                                  {bedsInUnit.map((bed: RoomBed) => {
                                    const isAvailable = bed.status === "available";
                                    const isSelected = selectedBedId === bed.id;

                                    return (
                                      <Tooltip key={bed.id}>
                                        <TooltipTrigger asChild>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (isAvailable) {
                                                setSelectedBedId(isSelected ? undefined : bed.id);
                                              }
                                            }}
                                            disabled={!isAvailable}
                                            className={cn(
                                              "inline-flex h-9 min-w-[68px] items-center justify-center gap-1.5 rounded-[5px] border px-2.5 text-xs font-medium transition-colors",
                                              isSelected
                                                ? "border-[var(--wa)] bg-[var(--wa)] text-white"
                                                : isAvailable
                                                  ? "border-[var(--wa)]/35 bg-[var(--wa-tint)] text-[var(--wa-ink)] hover:border-[var(--wa)]"
                                                  : "border-rose-200 bg-rose-50 text-rose-500 cursor-not-allowed opacity-75 dark:border-rose-900 dark:bg-rose-950/30",
                                            )}
                                          >
                                            <Bed className="h-3.5 w-3.5 shrink-0" />
                                            <span className="font-mono">{bed.bed_number}</span>
                                          </button>
                                        </TooltipTrigger>
                                        <TooltipContent side="top" className="text-xs">
                                          <p className="font-semibold">Bed {bed.bed_number}</p>
                                          <p className={isAvailable ? "text-emerald-600" : "text-rose-600"}>
                                            {isAvailable ? "Tersedia" : "Terisi"}
                                          </p>
                                        </TooltipContent>
                                      </Tooltip>
                                    );
                                  })}
                                </div>
                              </TooltipProvider>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="rounded-[6px] border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-700">
                          Tidak ada unit/kamar tersedia di ruangan ini.
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* DPJP & Catatan Admisi */}
                <section className="bg-[var(--subtle)]/50 p-5 space-y-4 flex-1">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      DPJP &amp; Catatan Admisi
                    </h2>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                      Pilih dokter penanggung jawab rawat inap dan catatan proses admisi.
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                        Dokter Penanggung Jawab (DPJP) <span className="text-destructive">*</span>
                      </Label>
                      <Combobox
                        options={doctorOptions}
                        value={selectedDoctorId ? String(selectedDoctorId) : ""}
                        onValueChange={(value) => setSelectedDoctorId(value ? Number(value) : undefined)}
                        placeholder="Cari dan pilih DPJP..."
                        searchPlaceholder="Cari nama dokter atau NIP..."
                        emptyText="Dokter tidak ditemukan"
                        loading={loadingDoctors}
                        className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="process_notes" className="text-[11px] font-medium text-[var(--ink-2)]">
                        Catatan Tambahan
                      </Label>
                      <Textarea
                        id="process_notes"
                        placeholder="Catatan tambahan untuk proses admisi (opsional)..."
                        value={processNotes}
                        onChange={(e) => setProcessNotes(e.target.value)}
                        rows={3}
                        className="min-h-[72px] rounded-[5px] bg-[var(--canvas)] resize-none text-xs"
                      />
                    </div>
                  </div>
                </section>

                {/* Footer Action Bar */}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 bg-[var(--canvas)] px-5 py-3.5">
                  <div className="text-xs text-[var(--ink-3)] min-w-0 truncate">
                    {selectedRoomObj && selectedBedObj && selectedDoctorObj ? (
                      <span className="font-medium text-[var(--wa-ink)]">
                        {selectedRoomObj.name} · Bed {selectedBedObj.bed_number} · {selectedDoctorObj.nama_lengkap}
                      </span>
                    ) : (
                      <span>Pilih ruangan, tempat tidur, dan DPJP untuk melanjutkan.</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setRejectDialogOpen(true)}
                      className="h-8 rounded-[5px] px-3.5 text-xs font-medium text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 gap-1.5"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Tolak
                    </Button>
                    <Button
                      type="button"
                      variant="brand"
                      onClick={handleProcessClick}
                      className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
                      disabled={processing || !selectedRoomId || !selectedBedId || !selectedDoctorId}
                    >
                      {processing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Memproses...
                        </>
                      ) : (
                        <>
                          <CheckCircle className="h-3.5 w-3.5" />
                          Proses Admisi
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
                <div
                  className={cn(
                    "mb-3 flex size-12 items-center justify-center rounded-[8px]",
                    request.status === "approved"
                      ? "bg-[var(--wa-tint)] text-[var(--wa)]"
                      : request.status === "rejected"
                        ? "bg-rose-50 text-rose-600 dark:bg-rose-950/50"
                        : "bg-[var(--subtle)] text-[var(--ink-3)]",
                  )}
                >
                  {request.status === "approved" ? (
                    <CheckCircle className="h-6 w-6" />
                  ) : request.status === "rejected" ? (
                    <XCircle className="h-6 w-6" />
                  ) : (
                    <Clock className="h-6 w-6" />
                  )}
                </div>
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  {request.status === "approved"
                    ? "Permintaan Disetujui"
                    : request.status === "rejected"
                      ? "Permintaan Ditolak"
                      : "Permintaan Dibatalkan"}
                </h3>
                <p className="mt-1 text-xs text-[var(--ink-3)]">
                  {request.status === "approved"
                    ? "Kunjungan rawat inap telah dibuat dan dapat diakses melalui tombol di panel kiri."
                    : request.status === "rejected"
                      ? "Permintaan rawat inap telah ditolak."
                      : "Permintaan rawat inap telah dibatalkan."}
                </p>
              </div>
            )}
          </div>
        </div>
      </PageContent>

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-[8px] border-[var(--line)] bg-[var(--canvas)] p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)]">
            <div className="flex items-center gap-3 pr-6">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-rose-50 text-rose-600 shrink-0 dark:bg-rose-950/50">
                <XCircle className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold text-[var(--ink)]">
                  Tolak Permintaan Rawat Inap
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--ink-3)] truncate">
                  {patientFullName} · RM {patient?.medical_record_number || patient?.no_rm}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reject_reason" className="text-[11px] font-medium text-[var(--ink-2)]">
                Alasan Penolakan <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="reject_reason"
                placeholder="Masukkan alasan penolakan..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="min-h-[96px] rounded-[5px] resize-none text-xs"
              />
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t border-[var(--line)] bg-[var(--subtle)] flex items-center justify-between sm:justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] px-4 text-xs"
              onClick={() => setRejectDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
              onClick={handleReject}
              disabled={rejecting || !rejectReason.trim()}
            >
              {rejecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
              Tolak Permintaan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* BPJS Warning Dialog - Pasien BPJS tanpa SPRI/SEP lengkap */}
      <Dialog open={bpjsWarningOpen} onOpenChange={setBpjsWarningOpen}>
        <DialogContent className="sm:max-w-md rounded-[8px] border-[var(--line)] bg-[var(--canvas)] p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)]">
            <div className="flex items-center gap-3 pr-6">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-amber-50 text-amber-600 shrink-0 dark:bg-amber-950/50">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold text-[var(--ink)]">
                  SPRI / SEP Belum Lengkap
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--ink-3)]">
                  Pasien BPJS ini belum memiliki {!spriNumber ? "SPRI dan SEP" : "SEP"} Rawat Inap.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5">
            <div className="rounded-[6px] border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-xs text-amber-900 leading-relaxed dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Pasien akan tetap didaftarkan sebagai <strong>BPJS</strong>. SPRI dan SEP dapat dilengkapi kemudian melalui halaman pendaftaran.
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t border-[var(--line)] bg-[var(--subtle)] flex items-center justify-between sm:justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] px-3.5 text-xs"
              onClick={() => setBpjsWarningOpen(false)}
            >
              Batal, Lengkapi Dulu
            </Button>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-8 rounded-[5px] px-3.5 text-xs font-semibold"
              onClick={() => {
                setBpjsWarningOpen(false);
                handleProcess();
              }}
            >
              Lanjut Tanpa SPRI/SEP
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SEP Kunjungan Pertama (UGD / Rawat Jalan) Form Sheet */}
      {patientDetail && (
        <SEPFormSheet
          open={outpatientSepSheetOpen}
          onOpenChange={setOutpatientSepSheetOpen}
          patient={{
            id: patientDetail.id,
            no_rm: patientDetail.no_rm,
            nama_lengkap: patientDetail.nama_lengkap,
            nik: patientDetail.nik,
            no_bpjs: patientDetail.no_bpjs,
            tanggal_lahir: patientDetail.tanggal_lahir,
            jenis_kelamin: patientDetail.jenis_kelamin,
            no_telepon: patientDetail.no_telepon,
            kelas_bpjs: patientDetail.kelas_bpjs,
          }}
          visitId={request?.source_visit_id || undefined}
          registrationId={request?.registration_id}
          initialValues={{
            jenisPelayanan: "2",
          }}
          onSEPCreated={(noSEP) => {
            fetchOutpatientSEP(request?.source_visit_id, request?.registration_id);
            toast({
              title: "Berhasil",
              description: `SEP Kunjungan Pertama berhasil dibuat: ${noSEP}`,
            });
          }}
        />
      )}

      {/* SEP Rawat Inap Form Sheet */}
      {patientDetail && (
        <SEPInapFormSheet
          open={sepSheetOpen}
          onOpenChange={setSepSheetOpen}
          patient={{
            id: patientDetail.id,
            no_rm: patientDetail.no_rm,
            nama_lengkap: patientDetail.nama_lengkap,
            nik: patientDetail.nik,
            no_bpjs: patientDetail.no_bpjs,
            tanggal_lahir: patientDetail.tanggal_lahir,
            jenis_kelamin: patientDetail.jenis_kelamin,
            no_telepon: patientDetail.no_telepon,
            kelas_bpjs: patientDetail.kelas_bpjs,
          }}
          visitId={inpatientVisitId || request?.source_visit_id || undefined}
          registrationId={request?.registration_id}
          spri={existingSPRI}
          outpatientSEP={existingOutpatientSEP}
          onSEPCreated={(noSEP) => {
            setSepNumber(noSEP);
            toast({
              title: "Berhasil",
              description: `SEP Rawat Inap berhasil dibuat: ${noSEP}`,
            });
          }}
        />
      )}

      {/* Edit Payment Dialog */}
      {request?.registration_id && (
        <EditPaymentDialog
          open={editPaymentOpen}
          onOpenChange={setEditPaymentOpen}
          registrationId={request.registration_id}
          currentPaymentMethod={request.registration?.payment_method || "cash"}
          currentBpjsNumber={request.registration?.bpjs_number}
          patientBpjsNumber={patientDetail?.no_bpjs}
          onSuccess={() => fetchRequest()}
        />
      )}

      {/* Assign SEP Dialog */}
      <Dialog open={assignSepOpen} onOpenChange={(open) => {
        setAssignSepOpen(open);
        if (!open) {
          setFoundSEP(null);
          setSepInputNumber("");
          setSepSearchError("");
        }
      }}>
        <DialogContent className="sm:max-w-[480px] rounded-[8px] border-[var(--line)] bg-[var(--canvas)] p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)]">
            <div className="flex items-center gap-3 pr-6">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
                <Search className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold text-[var(--ink)]">
                  Assign SEP ({assignSepTarget === "inpatient" ? "Rawat Inap" : "UGD / Rajal"})
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--ink-3)]">
                  Cari nomor SEP dari BPJS VClaim lalu tautkan ke {assignSepTarget === "inpatient" ? "Rawat Inap" : "Kunjungan Pertama"}.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nomor SEP</Label>
              <div className="flex items-stretch">
                <Input
                  placeholder="Masukkan nomor SEP..."
                  value={sepInputNumber}
                  onChange={(e) => {
                    setSepInputNumber(e.target.value);
                    if (foundSEP) {
                      setFoundSEP(null);
                      setSepSearchError("");
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleSearchSEP();
                    }
                  }}
                  className="h-8 flex-1 rounded-l-[5px] rounded-r-none font-mono text-xs"
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={handleSearchSEP}
                  disabled={searchingSEP || !sepInputNumber.trim()}
                  title="Cari SEP di BPJS VClaim"
                  className="h-8 w-8 rounded-l-none rounded-r-[5px] border-l-0 shrink-0"
                >
                  {searchingSEP ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>

            {sepSearchError && (
              <p className="text-xs text-destructive">{sepSearchError}</p>
            )}

            {foundSEP && (
              <div className="rounded-[6px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--wa-ink)]">
                  <CheckCircle className="h-3.5 w-3.5" />
                  SEP Ditemukan
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">No. SEP</span>
                    <p className="font-mono font-medium text-[var(--ink)]">{foundSEP.noSep}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Tgl SEP</span>
                    <p className="font-mono text-[var(--ink)]">{foundSEP.tglSep}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Peserta</span>
                    <p className="font-medium text-[var(--ink)]">{foundSEP.peserta?.nama}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">No. Kartu</span>
                    <p className="font-mono text-[var(--ink)]">{foundSEP.peserta?.noKartu}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Pelayanan</span>
                    <p className="text-[var(--ink)]">{foundSEP.jnsPelayanan === "1" ? "Rawat Inap" : "Rawat Jalan"}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Diagnosis</span>
                    <p className="text-[var(--ink)] truncate" title={foundSEP.diagnosa}>{foundSEP.diagnosa}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-5 py-3 border-t border-[var(--line)] bg-[var(--subtle)] flex items-center justify-between sm:justify-between gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-4 text-xs" onClick={() => setAssignSepOpen(false)}>
              Batal
            </Button>
            <Button type="button" variant="brand" size="sm" className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5" onClick={handleAssignSEP} disabled={!foundSEP || savingSEP}>
              {savingSEP ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
              Tambahkan SEP
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SPRI Form Sheet */}
      {patientDetail && (
        <SPRIFormSheet
          open={spriSheetOpen}
          onOpenChange={setSpriSheetOpen}
          activeSEP={existingOutpatientSEP}
          patient={{
            id: patientDetail.id,
            no_rm: patientDetail.no_rm,
            nama_lengkap: patientDetail.nama_lengkap,
            nik: patientDetail.nik,
            no_bpjs: patientDetail.no_bpjs,
            tanggal_lahir: patientDetail.tanggal_lahir,
            jenis_kelamin: patientDetail.jenis_kelamin,
          }}
          visitId={request?.source_visit_id || 0}
          registrationId={request?.registration_id}
          onSPRICreated={(spriData) => {
            setSpriNumber(spriData.noSPRI);
            fetchExistingSPRI(request?.registration_id, request?.source_visit_id);
            toast({
              title: "Berhasil",
              description: `SPRI berhasil dibuat: ${spriData.noSPRI}`,
            });
          }}
        />
      )}

      {/* Success Dialog */}
      <Dialog open={successDialogOpen} onOpenChange={(open) => {
        if (!open) {
          navigate("/registrations?tab=admission_requests");
        }
      }}>
        <DialogContent className="sm:max-w-md rounded-[8px] border-[var(--line)] bg-[var(--canvas)] p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)]">
            <div className="flex items-center gap-3 pr-6">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
                <CheckCircle className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold text-[var(--ink)]">
                  Pendaftaran Rawat Inap Berhasil
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--ink-3)]">
                  Kunjungan rawat inap telah dibuat untuk pasien ini.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="p-5 text-xs text-[var(--ink-2)] leading-relaxed">
            Apakah Anda ingin wali dan pasien menandatangani <strong>Persetujuan Umum Rawat Inap</strong> sekarang?
          </div>
          <DialogFooter className="px-5 py-3 border-t border-[var(--line)] bg-[var(--subtle)] flex items-center justify-between sm:justify-between gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-4 text-xs" onClick={() => setSuccessDialogOpen(false)}>
              Nanti Saja
            </Button>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-8 rounded-[5px] px-4 text-xs font-semibold"
              onClick={() => {
                setSuccessDialogOpen(false);
                setSignatureDialogOpen(true);
              }}
            >
              Tandatangani Sekarang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Signature Modal */}
      <SignOnBehalfDialog
        open={signatureDialogOpen}
        onOpenChange={(open) => {
          setSignatureDialogOpen(open);
          if (!open) {
            navigate("/registrations?tab=admission_requests");
          }
        }}
        documentType="general_consent_inpatient"
        documentId={inpatientVisitId || 0}
        visitId={inpatientVisitId || 0}
        signerHint="Silakan lengkapi Tanda Tangan"
        documentTitle="Persetujuan Umum Rawat Inap"
        slotLabels={{
          left: "Wali",
          right: "Pasien"
        }}
        fixedRoles={{
          left: "wali",
          right: "pasien"
        }}
        requiredSignatures={2}
      />

      <FingerprintBridgeDialog
        open={fpBridgeOpen}
        onOpenChange={setFpBridgeOpen}
        payload={fpBridgePayload}
      />

      <ConfirmDialog
        open={deleteSEPOpen}
        onOpenChange={setDeleteSEPOpen}
        onConfirm={handleRemoveSEP}
        title="Hapus SEP?"
        description={
          <>
            SEP <strong className="font-mono">{sepNumber}</strong> akan dihapus dari BPJS VClaim dan dilepas dari permintaan rawat inap ini. Tindakan ini tidak dapat dibatalkan.
          </>
        }
        confirmText="Hapus SEP"
        cancelText="Batal"
        variant="destructive"
        loading={deletingSEP}
      />
    </PageShell>
  );
}
