import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { patientsApi, roomsApi, registrationApi, api } from "@/lib/api";
import { schedulesApi } from "@/lib/api/rooms";
import type { Patient, Room, RoomStaff, Registration } from "@/lib/api";
import {
  Loader2,
  UserPlus,
  Search,
  FileText,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { SEPFormSheet } from "@/components/sep/sep-form-sheet";
import { formatPatientName } from "@/lib/print-utils";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { cn } from "@/lib/utils";

export default function RegistrationCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Step: search or registration
  const [step, setStep] = useState<"search" | "registration">("search");
  const [existingPatient, setExistingPatient] = useState<Patient | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchAddress, setSearchAddress] = useState("");
  const [searchBirthDate, setSearchBirthDate] = useState("");
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Registration data
  const [destinationRoomId, setDestinationRoomId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bpjs" | "insurance">("cash");
  const [bpjsNumber, setBpjsNumber] = useState("");
  const [insuranceName, setInsuranceName] = useState("");
  const [insuranceNumber, setInsuranceNumber] = useState("");
  const [complaint, setComplaint] = useState("");
  const [priority, setPriority] = useState<"normal" | "urgent" | "emergency">("normal");
  const [selectedServiceType, setSelectedServiceType] = useState<string>("");

  // SEP BPJS
  const [sepSheetOpen, setSepSheetOpen] = useState(false);
  const [sepNumber, setSepNumber] = useState("");
  const [sepData, setSepData] = useState<any>(null);

  // Master data
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomStaff, setRoomStaff] = useState<RoomStaff[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const [scheduledFollowUps, setScheduledFollowUps] = useState<Registration[]>([]);
  const doctorRequired = !["farmasi", "penunjang_medis"].includes(selectedServiceType);

  useEffect(() => {
    setPageTitle("Pendaftaran Baru");
  }, []);

  const formatScheduledDate = (date?: string) => {
    if (!date) return "-";
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  };

  const isScheduledFollowUpActive = (registration: Registration) => {
    return registration.is_follow_up && ["scheduled", "no_show"].includes(registration.status);
  };

  const isBlockingActiveRegistration = (registration: Registration) => {
    if (isScheduledFollowUpActive(registration)) {
      return false;
    }

    return !["completed", "discharged", "cancelled", "no_show"].includes(registration.status);
  };

  const handleSearch = async () => {
    if (!searchQuery || searchQuery.length < 2) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Masukkan minimal 2 karakter untuk mencari",
      });
      return;
    }

    setSearchLoading(true);
    setHasSearched(true);
    try {
      const response = await patientsApi.search(searchQuery, 50, {
        address: searchAddress || undefined,
        birthDate: searchBirthDate || undefined,
      });
      const data = response.data?.data || response.data || [];
      setSearchResults(Array.isArray(data) ? data : []);

      if (Array.isArray(data) && data.length === 0) {
        toast({
          title: "Tidak Ada Hasil",
          description: "Tidak ada pasien yang ditemukan dengan kata kunci tersebut",
        });
      }
    } catch (error) {
      console.error("Failed to search patients:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal mencari pasien",
      });
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleResetSearch = () => {
    setSearchQuery("");
    setSearchAddress("");
    setSearchBirthDate("");
    setSearchResults([]);
    setExistingPatient(null);
    setHasSearched(false);
  };

  const handleSelectPatient = (patient: Patient) => {
    setExistingPatient(patient);
    setPaymentMethod("cash");
    setBpjsNumber("");
    setSepNumber("");
    setSepData(null);
  };

  const loadRooms = async () => {
    setLoadingRooms(true);
    try {
      const response = await roomsApi.getAll({ limit: 1000, is_active: "true", lite: true });
      const allRooms = response.data.data || [];
      const filteredRooms = allRooms.filter(
        (room: Room) =>
          room.room_type !== "depo_farmasi" &&
          room.room_type !== "gudang_farmasi" &&
          room.is_active === true
      );
      setRooms(filteredRooms);
    } catch (error) {
      console.error("Failed to load rooms:", error);
    } finally {
      setLoadingRooms(false);
    }
  };

  const handleUseExistingPatient = async (patientToUse?: Patient) => {
    const patient = patientToUse || existingPatient;
    if (!patient) return;

    if (patientToUse) {
      setExistingPatient(patientToUse);
      setPaymentMethod("cash");
      setBpjsNumber("");
      setSepNumber("");
      setSepData(null);
    }

    setLoading(true);
    try {
      const response = await registrationApi.getAll({
        patient_id: patient.id,
        limit: 20,
      });

      const registrations = response.data.data || [];
      const activeFollowUps = registrations.filter(isScheduledFollowUpActive);
      const blockingRegistrations = registrations.filter(isBlockingActiveRegistration);

      setScheduledFollowUps(activeFollowUps);

      if (blockingRegistrations.length > 0) {
        const blocking = blockingRegistrations[0];
        toast({
          variant: "destructive",
          title: "Tidak Dapat Mendaftar",
          description: `Pasien masih memiliki pendaftaran aktif yang belum diselesaikan${
            blocking.registration_number ? ` (${blocking.registration_number})` : ""
          }.`,
        });
        setLoading(false);
        return;
      }

      if (activeFollowUps.length > 0) {
        toast({
          title: "Jadwal Kontrol Tetap Aktif",
          description:
            "Pasien memiliki jadwal kontrol aktif. Pendaftaran baru tetap diperbolehkan dan jadwal kontrol tidak akan dibatalkan.",
        });
      }

      setStep("registration");
      loadRooms();
    } catch (error: any) {
      console.error("Error checking patient registrations:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memeriksa status pendaftaran pasien",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRoomChange = async (roomId: string) => {
    const id = Number(roomId);
    setDestinationRoomId(id);
    setDoctorId(null);
    setRoomStaff([]);
    if (!id) return;

    try {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, "0");
      const day = String(today.getDate()).padStart(2, "0");
      const todayDate = `${year}-${month}-${day}`;

      const response = await schedulesApi.getAvailableDoctorsByDate(id, todayDate);

      const doctors = (response.data.data || []).map(
        (doc) =>
          ({
            employee_id: doc.employee_id,
            employee: {
              id: doc.employee_id,
              nama_lengkap: doc.employee_name,
            },
          }) as unknown as RoomStaff
      );

      setRoomStaff(doctors);
    } catch (error) {
      console.error("Failed to load available doctors:", error);
    }
  };

  // Pre-fill BPJS number & recover only unlinked SEP created today (never pull previous visit's SEP)
  useEffect(() => {
    if (paymentMethod === "bpjs" && existingPatient) {
      if (existingPatient.no_bpjs) {
        setBpjsNumber(existingPatient.no_bpjs);
        const today = new Date().toISOString().split("T")[0];
        api
          .get(`/bpjs/vclaim/sep/list?no_kartu=${existingPatient.no_bpjs}&status=active&limit=10`)
          .then((res) => {
            const seps = res.data.data || [];
            const unlinkedToday = seps.filter(
              (s: any) =>
                s.status !== "deleted" &&
                !s.registration_id &&
                !s.visit_id &&
                String(s.tgl_sep || "").slice(0, 10) === today
            );
            if (unlinkedToday.length > 0) {
              const latestSEP = unlinkedToday[0];
              setSepNumber(latestSEP.no_sep);
              setSepData({
                poli: { nama: latestSEP.nama_poli || "-" },
                dokter: { nama: latestSEP.nama_dpjp || "-" },
                diagnosa: { nama: latestSEP.nama_diagnosa || "-" },
              });
            }
          })
          .catch(() => {});
      }
    } else if (paymentMethod !== "bpjs") {
      setSepNumber("");
      setSepData(null);
    }
  }, [paymentMethod, existingPatient]);

  const handleRegistration = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!existingPatient) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Pasien tidak ditemukan",
      });
      return;
    }

    if (!destinationRoomId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Pilih ruangan tujuan",
      });
      return;
    }

    if (doctorRequired && !doctorId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Dokter harus dipilih untuk layanan ini",
      });
      return;
    }

    if (paymentMethod === "bpjs" && !bpjsNumber) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Nomor BPJS harus diisi",
      });
      return;
    }

    if (paymentMethod === "insurance" && (!insuranceName || !insuranceNumber)) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Nama dan nomor asuransi harus diisi",
      });
      return;
    }

    setLoading(true);
    try {
      const needsRoomQueue =
        selectedServiceType !== "gawat_darurat" && selectedServiceType !== "rawat_inap";

      const registrationData: any = {
        patient_id: existingPatient.id,
        registration_type:
          selectedServiceType === "rawat_inap"
            ? "inpatient"
            : selectedServiceType === "gawat_darurat"
              ? "emergency"
              : "outpatient",
        destination_room_id: destinationRoomId,
        doctor_id: doctorId || undefined,
        payment_method: paymentMethod,
        bpjs_number: paymentMethod === "bpjs" ? bpjsNumber : undefined,
        insurance_name: paymentMethod === "insurance" ? insuranceName : undefined,
        insurance_number: paymentMethod === "insurance" ? insuranceNumber : undefined,
        complaint: complaint || undefined,
        create_visit: true,
        create_room_queue: needsRoomQueue,
        queue_priority: priority,
        sep_number: paymentMethod === "bpjs" && sepNumber ? sepNumber : undefined,
      };

      const response = await registrationApi.create(registrationData);

      const registration = response.data.data;
      const regData = registration as any;
      let visit = null;

      if (regData.visits && Array.isArray(regData.visits) && regData.visits.length > 0) {
        visit = regData.visits[0];
      } else if (regData.visit) {
        visit = regData.visit;
      }

      let roomQueueNumber = "";
      if (needsRoomQueue && visit?.room_queue?.queue_number) {
        roomQueueNumber = visit.room_queue.queue_number;
      }

      const roomName = registration.destination_room?.name || "";

      toast({
        title: "Pendaftaran Berhasil!",
        description: (
          <div className="flex flex-col gap-1 text-sm mt-1">
            <div>
              <span className="font-medium">Pasien:</span>{" "}
              {formatPatientName(
                existingPatient.nama_lengkap,
                existingPatient.jenis_kelamin,
                existingPatient.status_perkawinan,
                existingPatient.tanggal_lahir
              )}{" "}
              ({existingPatient.no_rm})
            </div>
            <div>
              <span className="font-medium">Ruangan:</span> {roomName}
            </div>
            {roomQueueNumber && (
              <div>
                <span className="font-medium">Antrian:</span>{" "}
                <span className="font-bold">{roomQueueNumber}</span>
              </div>
            )}
            {sepNumber && (
              <div>
                <span className="font-medium">SEP:</span> {sepNumber}
              </div>
            )}
          </div>
        ),
        duration: 10000,
      });

      navigate("/registrations");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal membuat pendaftaran",
      });
    } finally {
      setLoading(false);
    }
  };

  const formattedPatientName = existingPatient
    ? formatPatientName(
        existingPatient.nama_lengkap,
        existingPatient.jenis_kelamin,
        existingPatient.status_perkawinan,
        existingPatient.tanggal_lahir
      )
    : "";

  return (
    <PageShell>
      <PageHeader
        title="Pendaftaran Pasien"
        description={
          step === "search"
            ? "Cari dan pilih pasien untuk membuat pendaftaran kunjungan"
            : `${formattedPatientName} • RM ${existingPatient?.no_rm || "-"}`
        }
        count={step === "search" && hasSearched ? searchResults.length : undefined}
        icon={UserPlus}
        onBack={() => (step === "registration" ? setStep("search") : navigate("/registrations"))}
        actions={
          <div className="flex items-center gap-2">
            {step === "registration" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep("search")}
                className="h-8 rounded-[5px] text-xs"
              >
                <Search className="mr-1.5 h-3.5 w-3.5" />
                Ganti Pasien
              </Button>
            ) : (
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={() => navigate("/patients/create")}
                className="h-8 rounded-[5px] text-xs"
              >
                <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                Pasien Baru
              </Button>
            )}
          </div>
        }
      />

      <PageContent className="flex-none !p-0">
        {step === "search" && (
          <div className="flex flex-col">
            {/* Search Toolbar Band */}
            <div className="border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
                <div className="space-y-1.5 md:col-span-5">
                  <Label htmlFor="searchQuery">Identitas Pasien</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
                    <Input
                      id="searchQuery"
                      autoFocus
                      placeholder="Nama, NIK, No. RM, atau No. BPJS..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSearch();
                      }}
                      className="h-8 rounded-[5px] pl-8 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 md:col-span-3">
                  <Label htmlFor="searchAddress">Filter Alamat</Label>
                  <Input
                    id="searchAddress"
                    placeholder="Kecamatan, desa, jalan"
                    value={searchAddress}
                    onChange={(e) => setSearchAddress(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSearch();
                    }}
                    className="h-8 rounded-[5px] text-xs"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="searchBirthDate">Tanggal Lahir</Label>
                  <Input
                    id="searchBirthDate"
                    type="date"
                    value={searchBirthDate}
                    onChange={(e) => setSearchBirthDate(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSearch();
                    }}
                    className="h-8 rounded-[5px] text-xs"
                  />
                </div>

                <div className="flex items-center gap-1.5 md:col-span-2">
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    onClick={handleSearch}
                    disabled={searchLoading}
                    className="h-8 flex-1 rounded-[5px] text-xs"
                  >
                    {searchLoading ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Cari
                  </Button>
                  {(searchQuery || searchAddress || searchBirthDate || searchResults.length > 0) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleResetSearch}
                      title="Reset pencarian"
                      className="h-8 w-8 shrink-0 rounded-[5px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Selected Patient Quick Action Bar */}
            {existingPatient && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--wa)]/20 bg-[var(--wa-tint)]/55 px-5 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 text-xs">
                  <span className="font-semibold text-[var(--ink)]">{formattedPatientName}</span>
                  <span className="font-mono text-[11px] text-[var(--wa)] font-semibold">
                    RM {existingPatient.no_rm}
                  </span>
                  <span className="text-[var(--ink-3)]">•</span>
                  <span className="font-mono text-[11px] text-[var(--ink-2)]">
                    NIK {existingPatient.nik || "-"}
                  </span>
                  {existingPatient.no_bpjs && (
                    <>
                      <span className="text-[var(--ink-3)]">•</span>
                      <span className="font-mono text-[11px] text-[var(--ink-2)]">
                        BPJS {existingPatient.no_bpjs}
                      </span>
                    </>
                  )}
                  <span className="text-[var(--ink-3)]">•</span>
                  <span className="truncate max-w-[320px] text-[var(--ink-2)]">
                    {existingPatient.alamat_domisili || existingPatient.alamat_ktp || "-"}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  onClick={() => handleUseExistingPatient()}
                  disabled={loading}
                  className="h-7 rounded-[5px] px-3 text-xs shrink-0"
                >
                  {loading ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Lanjut Pendaftaran
                </Button>
              </div>
            )}

            {/* Results Table Band */}
            <div className="bg-[var(--canvas)]">
              {searchLoading ? (
                <div className="flex h-52 items-center justify-center gap-2 text-xs text-[var(--ink-3)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
                  Mencari data pasien...
                </div>
              ) : searchResults.length > 0 ? (
                <Table
                  containerClassName="border-none rounded-none shadow-none"
                  className="border-collapse"
                >
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[100px] whitespace-nowrap">No. RM</TableHead>
                      <TableHead className="whitespace-nowrap">Nama Lengkap</TableHead>
                      <TableHead className="w-[56px] whitespace-nowrap">JK</TableHead>
                      <TableHead className="w-[110px] whitespace-nowrap">Tgl Lahir</TableHead>
                      <TableHead className="w-[155px] whitespace-nowrap">NIK</TableHead>
                      <TableHead className="w-[130px] whitespace-nowrap">No. BPJS</TableHead>
                      <TableHead className="whitespace-nowrap">Alamat</TableHead>
                      <TableHead className="w-[96px] text-right whitespace-nowrap">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {searchResults.map((patient) => {
                      const isSelected = existingPatient?.id === patient.id;
                      return (
                        <TableRow
                          key={patient.id}
                          className={cn(
                            "cursor-pointer transition-colors",
                            isSelected ? "bg-[var(--wa-tint)]/45 hover:bg-[var(--wa-tint)]/60" : ""
                          )}
                          onClick={() => handleSelectPatient(patient)}
                          onDoubleClick={() => handleUseExistingPatient(patient)}
                        >
                          <TableCell className="font-mono text-xs font-semibold text-[var(--ink)] whitespace-nowrap">
                            {patient.no_rm}
                          </TableCell>
                          <TableCell className="font-medium text-xs text-[var(--ink)] max-w-[240px] truncate">
                            {formatPatientName(
                              patient.nama_lengkap,
                              patient.jenis_kelamin,
                              patient.status_perkawinan,
                              patient.tanggal_lahir
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-[var(--ink-2)] whitespace-nowrap">
                            {patient.jenis_kelamin === "L" ? "L" : "P"}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-[var(--ink-2)] whitespace-nowrap">
                            {patient.tanggal_lahir || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-[var(--ink-2)] whitespace-nowrap">
                            {patient.nik || "-"}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-[var(--ink-2)] whitespace-nowrap">
                            {patient.no_bpjs || "-"}
                          </TableCell>
                          <TableCell className="text-xs text-[var(--ink-2)] max-w-[260px] truncate">
                            {patient.alamat_domisili || patient.alamat_ktp || "-"}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <Button
                              type="button"
                              variant={isSelected ? "brand" : "outline"}
                              size="sm"
                              disabled={loading}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUseExistingPatient(patient);
                              }}
                              className="h-7 rounded-[5px] px-2.5 text-[11px]"
                            >
                              Pilih
                              <ArrowRight className="ml-1 h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <div className="flex min-h-[260px] flex-col items-center justify-center gap-1.5 px-6 py-10 text-center">
                  <p className="text-xs font-medium text-[var(--ink-2)]">
                    {hasSearched
                      ? "Pasien tidak ditemukan"
                      : "Cari pasien berdasarkan nama, No. RM, NIK, atau No. BPJS"}
                  </p>
                  <p className="text-[11px] text-[var(--ink-3)]">
                    {hasSearched
                      ? "Coba kata kunci lain atau daftarkan melalui tombol Pasien Baru di pojok kanan atas."
                      : "Tekan Enter untuk menjalankan pencarian, lalu klik Pilih atau double-click baris pasien."}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {step === "registration" && existingPatient && (
          <form onSubmit={handleRegistration} className="flex flex-col">
            {/* Active Follow-Up Notice */}
            {scheduledFollowUps.length > 0 && (
              <div className="border-b border-amber-200 bg-amber-50/75 px-5 py-3 text-amber-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-amber-900">
                      Pasien memiliki {scheduledFollowUps.length} jadwal kontrol aktif
                    </div>
                    <div className="text-amber-800">
                      Pendaftaran baru tetap diperbolehkan dan jadwal kontrol tidak akan dibatalkan.
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 pt-0.5 font-mono text-[11px] text-amber-900">
                      {scheduledFollowUps.slice(0, 3).map((reg) => (
                        <span key={reg.id || reg.ID}>
                          • {formatScheduledDate(reg.scheduled_date)}
                          {reg.destination_room?.name ? ` (${reg.destination_room.name})` : ""}
                        </span>
                      ))}
                      {scheduledFollowUps.length > 3 && (
                        <span>+{scheduledFollowUps.length - 3} lainnya</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Band 1: Ringkasan Identitas Pasien */}
            <div className="border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-3.5">
              <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <div className="min-w-0 lg:col-span-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Nama Pasien
                  </div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-[var(--ink)]">
                    {formattedPatientName}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    No. RM
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--wa)]">
                    {existingPatient.no_rm}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    NIK
                  </div>
                  <div className="mt-0.5 truncate font-mono text-xs text-[var(--ink)]">
                    {existingPatient.nik || "-"}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Tgl Lahir / JK
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-[var(--ink)]">
                    {existingPatient.tanggal_lahir || "-"} ({existingPatient.jenis_kelamin === "L" ? "L" : "P"})
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    No. BPJS
                  </div>
                  <div className="mt-0.5 truncate font-mono text-xs text-[var(--ink)]">
                    {existingPatient.no_bpjs || "-"}
                  </div>
                </div>
              </div>
            </div>

            {/* Band 2: Tujuan Layanan */}
            <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-5">
              <div className="mb-3.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Tujuan Layanan
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Pilih unit layanan, ruangan tujuan, dokter pemeriksa, dan prioritas kunjungan.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="service_type">Tipe Layanan *</Label>
                  <Combobox
                    options={[
                      { value: "rawat_jalan", label: "Rawat Jalan" },
                      { value: "gawat_darurat", label: "UGD" },
                      { value: "rawat_inap", label: "Rawat Inap" },
                      { value: "penunjang_medis", label: "Penunjang Medis" },
                      { value: "farmasi", label: "Farmasi" },
                    ]}
                    value={selectedServiceType}
                    onValueChange={(value) => {
                      setSelectedServiceType(value || "");
                      setDestinationRoomId(null);
                      setDoctorId(null);
                      setRoomStaff([]);
                    }}
                    placeholder="Pilih tipe layanan"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="destination_room">Ruangan Tujuan *</Label>
                  <Combobox
                    options={
                      !selectedServiceType
                        ? []
                        : (rooms || [])
                            .filter((room) => room.service_type === selectedServiceType)
                            .map((room) => ({
                              value: room.id.toString(),
                              label: room.name,
                            }))
                    }
                    value={destinationRoomId?.toString() || ""}
                    onValueChange={handleRoomChange}
                    placeholder={!selectedServiceType ? "Pilih tipe layanan dulu" : "Pilih ruangan"}
                    disabled={!selectedServiceType}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="doctor">Dokter {doctorRequired ? "*" : "(Opsional)"}</Label>
                  {destinationRoomId && roomStaff.length > 0 ? (
                    <Combobox
                      options={roomStaff.map((staff) => ({
                        value: staff.employee_id.toString(),
                        label: staff.employee?.nama_lengkap || "Unknown",
                      }))}
                      value={doctorId?.toString() || ""}
                      onValueChange={(value) => setDoctorId(value ? Number(value) : null)}
                      placeholder="Pilih dokter"
                    />
                  ) : (
                    <Input
                      disabled
                      placeholder={
                        !destinationRoomId
                          ? "Pilih ruangan tujuan dulu"
                          : doctorRequired
                            ? "Tidak ada dokter tersedia"
                            : "Tidak wajib untuk layanan ini"
                      }
                      className="h-8 rounded-[5px] bg-[var(--subtle)] text-xs"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="priority">Prioritas</Label>
                  <Combobox
                    options={[
                      { value: "normal", label: "Normal" },
                      { value: "urgent", label: "Mendesak" },
                      { value: "emergency", label: "Darurat" },
                    ]}
                    value={priority}
                    onValueChange={(value) =>
                      setPriority(value as "normal" | "urgent" | "emergency")
                    }
                    placeholder="Pilih prioritas"
                  />
                </div>
              </div>
            </div>

            {/* Band 3: Penjamin & Pembayaran */}
            <div className="border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-5">
              <div className="mb-3.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Penjamin &amp; Pembayaran
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Pilih metode pembayaran dan lengkapi nomor kepesertaan bila menggunakan BPJS atau asuransi.
                </p>
              </div>

              <div className="space-y-4">
                {/* Segmented Payment Method Selector */}
                <div className="inline-flex rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
                  {(
                    [
                      { value: "cash", label: "Umum (Tunai)" },
                      { value: "bpjs", label: "BPJS" },
                      { value: "insurance", label: "Asuransi" },
                    ] as const
                  ).map((opt) => {
                    const active = paymentMethod === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPaymentMethod(opt.value)}
                        className={cn(
                          "rounded-[5px] px-3.5 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "bg-[var(--canvas)] font-semibold text-[var(--ink)] shadow-[0_1px_2px_rgba(24,23,21,0.08)]"
                            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {paymentMethod === "bpjs" && (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12 items-end">
                    <div className="space-y-1.5 md:col-span-4">
                      <Label htmlFor="bpjs_number">Nomor Kartu BPJS *</Label>
                      <Input
                        id="bpjs_number"
                        value={bpjsNumber}
                        onChange={(e) => setBpjsNumber(e.target.value)}
                        placeholder={existingPatient?.no_bpjs || "13 digit nomor kartu BPJS"}
                        className="h-8 rounded-[5px] font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-2">
                      <Label>Kelas Hak</Label>
                      <Input
                        disabled
                        value={existingPatient?.kelas_bpjs || "-"}
                        className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-6">
                      <div className="flex items-center justify-between">
                        <Label>SEP BPJS</Label>
                        {sepNumber ? (
                          <Badge
                            variant="outline"
                            className="h-5 rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] px-1.5 font-mono text-[10px] text-[var(--wa)]"
                          >
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Terbit
                          </Badge>
                        ) : (
                          <span className="text-[10px] font-mono text-[var(--ink-3)]">
                            Belum ada SEP
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          readOnly
                          value={sepNumber || ""}
                          placeholder="SEP belum dibuat (opsional sebelum simpan)"
                          className="h-8 flex-1 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                        />
                        <Button
                          type="button"
                          variant={sepNumber ? "outline" : "brand"}
                          size="sm"
                          onClick={() => setSepSheetOpen(true)}
                          className="h-8 shrink-0 rounded-[5px] px-3 text-xs"
                        >
                          <FileText className="mr-1.5 h-3.5 w-3.5" />
                          {sepNumber ? "Lihat / Edit SEP" : "+ Buat SEP"}
                        </Button>
                      </div>
                    </div>

                    {sepNumber && sepData && (
                      <div className="md:col-span-12 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[5px] border border-[var(--wa)]/25 bg-[var(--wa-tint)]/45 px-3 py-2 text-xs text-[var(--ink-2)]">
                        <span>
                          Poli: <strong className="text-[var(--ink)]">{sepData.poli?.nama || "-"}</strong>
                        </span>
                        <span>•</span>
                        <span>
                          Dokter: <strong className="text-[var(--ink)]">{sepData.dokter?.nama || "-"}</strong>
                        </span>
                        <span>•</span>
                        <span>
                          Diagnosa: <strong className="text-[var(--ink)]">{sepData.diagnosa?.nama || "-"}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {paymentMethod === "insurance" && (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5 lg:col-span-2">
                      <Label htmlFor="insurance_name">Nama Asuransi *</Label>
                      <Input
                        id="insurance_name"
                        value={insuranceName}
                        onChange={(e) => setInsuranceName(e.target.value)}
                        placeholder="Masukkan nama asuransi"
                        className="h-8 rounded-[5px] text-xs"
                      />
                    </div>
                    <div className="space-y-1.5 lg:col-span-2">
                      <Label htmlFor="insurance_number">Nomor Polis *</Label>
                      <Input
                        id="insurance_number"
                        value={insuranceNumber}
                        onChange={(e) => setInsuranceNumber(e.target.value)}
                        placeholder="Masukkan nomor polis"
                        className="h-8 rounded-[5px] font-mono text-xs"
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === "cash" && (
                  <p className="text-xs text-[var(--ink-3)]">
                    Pasien terdaftar dengan penjamin umum (tunai). Metode pembayaran tetap dapat diubah setelah pendaftaran dibuat.
                  </p>
                )}
              </div>
            </div>

            {/* Band 4: Keluhan Utama */}
            <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-5">
              <div className="mb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Keluhan Utama
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Opsional — catatan awal keluhan atau alasan datang untuk petugas ruangan.
                </p>
              </div>
              <Textarea
                id="complaint"
                value={complaint}
                onChange={(e) => setComplaint(e.target.value)}
                placeholder="Tuliskan keluhan utama atau catatan singkat..."
                rows={3}
                className="rounded-[5px] text-xs"
              />
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-2 bg-[var(--subtle)] px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep("search")}
                className="h-8 rounded-[5px] px-3.5 text-xs"
              >
                Kembali
              </Button>
              <Button
                type="submit"
                variant="brand"
                size="sm"
                disabled={loading || loadingRooms}
                className="h-8 rounded-[5px] px-4 text-xs"
              >
                {loading ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                )}
                Simpan Pendaftaran
              </Button>
            </div>
          </form>
        )}
      </PageContent>

      {/* SEP Form Sheet */}
      {existingPatient && (
        <SEPFormSheet
          open={sepSheetOpen}
          onOpenChange={setSepSheetOpen}
          patient={{
            id: existingPatient.id,
            no_rm: existingPatient.no_rm,
            nama_lengkap: existingPatient.nama_lengkap,
            nik: existingPatient.nik,
            no_bpjs: bpjsNumber || existingPatient.no_bpjs,
            tanggal_lahir: existingPatient.tanggal_lahir,
            jenis_kelamin: existingPatient.jenis_kelamin,
            no_telepon: existingPatient.no_telepon,
            kelas_bpjs: existingPatient.kelas_bpjs,
          }}
          registrationId={undefined}
          initialValues={{
            jenisPelayanan: selectedServiceType === "rawat_inap" ? "1" : "2",
          }}
          onSEPCreated={(noSEP, data) => {
            setSepNumber(noSEP);
            setSepData(data);
          }}
        />
      )}
    </PageShell>
  );
}
