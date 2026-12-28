import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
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
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  newbornsApi,
  type NewbornVisitItem,
  type RegisterNewbornResponse,
} from "@/lib/api/newborns";
import { roomsApi, type Room, type Bed } from "@/lib/api/rooms";
import { employeesApi, type Employee } from "@/lib/api/employees";
import {
  Baby,
  BedDouble,
  Check,
  HeartHandshake,
  Loader2,
  Search,
  UserCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface NewbornMotherContext {
  visitId: number;
  patientName: string;
  noRm: string;
  roomId?: number;
  roomName?: string;
  bedLabel?: string;
  doctorId?: number;
  doctorName?: string;
  paymentMethod?: string;
}

export interface NewbornPrefill {
  jenisKelamin?: "L" | "P";
  birthWeight?: string;
  birthLength?: string;
}

interface NewbornRegisterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** If provided, mother is pre-selected (e.g. from Bersalin tab in Mother's Medical Record) */
  motherContext?: NewbornMotherContext | null;
  /** Optional clinical values pre-filled from Bersalin Bayi Baru Lahir form */
  prefill?: NewbornPrefill;
  onSuccess?: (result: RegisterNewbornResponse) => void;
}

function buildDefaultBabyName(motherName: string): string {
  const clean = motherName
    .trim()
    .replace(/^(Ny\.?\s+|Ibu\s+)/i, "")
    .trim();
  return clean ? `By. Ny. ${clean}` : "By. Ny. ";
}

export function NewbornRegisterDrawer({
  open,
  onOpenChange,
  motherContext,
  prefill,
  onSuccess,
}: NewbornRegisterDrawerProps) {
  const { toast } = useToast();

  // Mother selection (used when motherContext is not provided, e.g. from /registrations)
  const [motherSearch, setMotherSearch] = useState("");
  const [mothers, setMothers] = useState<NewbornVisitItem[]>([]);
  const [loadingMothers, setLoadingMothers] = useState(false);
  const [pickedMother, setPickedMother] = useState<NewbornMotherContext | null>(null);

  const activeMother = motherContext || pickedMother;

  // Rooms, beds, doctors
  const [rooms, setRooms] = useState<Room[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [loadingBeds, setLoadingBeds] = useState(false);
  const [doctors, setDoctors] = useState<Employee[]>([]);

  // Form fields
  const [babyName, setBabyName] = useState("");
  const [jenisKelamin, setJenisKelamin] = useState<"L" | "P">("L");
  const [birthDate, setBirthDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [birthTime, setBirthTime] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const [birthWeight, setBirthWeight] = useState("");
  const [birthLength, setBirthLength] = useState("");
  const [placementMode, setPlacementMode] = useState<"rooming_in" | "separate_bed">("rooming_in");
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [selectedBedId, setSelectedBedId] = useState<string>("");
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("cash");
  const [bpjsNumber, setBpjsNumber] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Initialize form whenever drawer opens
  useEffect(() => {
    if (!open) return;

    const now = new Date();
    setBirthDate(now.toISOString().slice(0, 10));
    setBirthTime(
      `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
    );
    setJenisKelamin(prefill?.jenisKelamin === "P" ? "P" : "L");
    setBirthWeight(prefill?.birthWeight || "");
    setBirthLength(prefill?.birthLength || "");
    setPlacementMode("rooming_in");
    setSelectedRoomId("");
    setSelectedBedId("");
    setBpjsNumber("");
    setNotes("");

    if (motherContext) {
      setBabyName(buildDefaultBabyName(motherContext.patientName));
      setSelectedDoctorId(motherContext.doctorId ? String(motherContext.doctorId) : "");
      setPaymentMethod("cash");
    } else {
      setPickedMother(null);
      setBabyName("");
      setSelectedDoctorId("");
      setPaymentMethod("cash");
      setMotherSearch("");
    }

    // Load doctors & inpatient rooms in parallel
    Promise.all([
      roomsApi.getAll({ is_active: "true", lite: true, limit: 150 }),
      employeesApi.getAll({ tipe_karyawan: "dokter", is_active: "true", limit: 200 }),
    ])
      .then(([roomsRes, empRes]) => {
        const allRooms = roomsRes.data.data || [];
        setRooms(
          allRooms.filter(
            (r) => r.service_type === "rawat_inap" || r.has_bed
          )
        );
        setDoctors(empRes.data.data || []);
      })
      .catch(() => {});
  }, [open, motherContext, prefill?.jenisKelamin, prefill?.birthWeight, prefill?.birthLength]);

  // Load eligible mothers when opened in picker mode
  useEffect(() => {
    if (!open || motherContext) return;
    const timer = setTimeout(async () => {
      setLoadingMothers(true);
      try {
        const res = await newbornsApi.getEligibleMothers(motherSearch.trim() || undefined);
        setMothers(res.data.data || []);
      } catch {
        setMothers([]);
      } finally {
        setLoadingMothers(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [open, motherContext, motherSearch]);

  // Load available beds when separate_bed room changes
  useEffect(() => {
    if (placementMode !== "separate_bed" || !selectedRoomId) {
      setBeds([]);
      setSelectedBedId("");
      return;
    }
    setLoadingBeds(true);
    roomsApi
      .getAllBeds(Number(selectedRoomId))
      .then((res) => {
        const allBeds = res.data.data || [];
        setBeds(allBeds.filter((b) => b.status === "available"));
      })
      .catch(() => setBeds([]))
      .finally(() => setLoadingBeds(false));
  }, [placementMode, selectedRoomId]);

  const handlePickMother = (visit: NewbornVisitItem) => {
    const pName = visit.registration?.patient?.nama_lengkap || "";
    const ctx: NewbornMotherContext = {
      visitId: visit.id,
      patientName: pName,
      noRm: visit.registration?.patient?.no_rm || "",
      roomId: visit.room_id,
      roomName: visit.room?.name,
      bedLabel: visit.bed
        ? `${visit.bed.room_unit?.name ? `${visit.bed.room_unit.name} · ` : ""}Bed ${visit.bed.bed_number}`
        : undefined,
      doctorId: visit.doctor_id,
      doctorName: visit.doctor?.nama_lengkap,
      paymentMethod: visit.registration?.payment_method || "cash",
    };
    setPickedMother(ctx);
    setBabyName(buildDefaultBabyName(pName));
    if (ctx.doctorId) setSelectedDoctorId(String(ctx.doctorId));
    setPaymentMethod("cash");
  };

  const doctorOptions = useMemo(
    () =>
      doctors.map((doc) => ({
        value: String(doc.id),
        label: doc.nama_lengkap,
        badge: doc.spesialisasi || undefined,
      })),
    [doctors]
  );

  const canSubmit = useMemo(() => {
    if (!activeMother) return false;
    if (!babyName.trim()) return false;
    if (placementMode === "separate_bed" && (!selectedRoomId || !selectedBedId)) return false;
    return !submitting;
  }, [activeMother, babyName, placementMode, selectedRoomId, selectedBedId, submitting]);

  const handleSubmit = async () => {
    if (!activeMother || !canSubmit) return;
    setSubmitting(true);
    try {
      const res = await newbornsApi.register({
        mother_visit_id: activeMother.visitId,
        baby_name: babyName.trim(),
        jenis_kelamin: jenisKelamin,
        birth_date: birthDate,
        birth_time: birthTime,
        birth_weight: birthWeight.trim() || undefined,
        birth_length: birthLength.trim() || undefined,
        placement_mode: placementMode,
        room_id:
          placementMode === "separate_bed"
            ? Number(selectedRoomId)
            : activeMother.roomId || undefined,
        bed_id: placementMode === "separate_bed" ? Number(selectedBedId) : undefined,
        doctor_id: selectedDoctorId ? Number(selectedDoctorId) : undefined,
        payment_method: paymentMethod,
        bpjs_number: paymentMethod === "bpjs" ? bpjsNumber.trim() || undefined : undefined,
        notes: notes.trim() || undefined,
      });

      toast({
        variant: "success",
        title: "Bayi berhasil didaftarkan ke Rawat Inap",
        description: `${res.data.patient.nama_lengkap} · No. RM ${res.data.patient.no_rm} (${res.data.registration.registration_number})`,
      });
      onOpenChange(false);
      onSuccess?.(res.data);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal mendaftarkan bayi",
        description: err.response?.data?.error || "Periksa kembali data yang diisi.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:w-[600px] sm:max-w-[600px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
      >
        {/* Sticky Header */}
        <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1 text-left shrink-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500 flex items-center gap-1.5">
            <Baby className="h-3.5 w-3.5" />
            RAWAT INAP · BAYI BARU LAHIR
          </p>
          <SheetTitle className="text-base font-bold tracking-tight text-foreground">
            Daftarkan Bayi Baru Lahir
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Otomatis membuat No. RM baru, registrasi rawat inap, kunjungan, dan billing tersendiri.
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1">
          <div className="px-6 py-5 space-y-6">
            {/* STEP 1: DATA IBU */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                  01 · Data Ibu (Rawat Inap)
                </p>
                {!motherContext && pickedMother && (
                  <button
                    type="button"
                    onClick={() => setPickedMother(null)}
                    className="font-mono text-[10px] text-neutral-500 hover:text-foreground underline"
                  >
                    Ganti Ibu
                  </button>
                )}
              </div>

              {activeMother ? (
                <div className="border border-neutral-200 dark:border-neutral-800 border-l-2 border-l-neutral-900 dark:border-l-white bg-neutral-50/50 dark:bg-neutral-900/40">
                  <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground truncate">
                        {activeMother.patientName}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground mt-0.5">
                        RM {activeMother.noRm}
                        {activeMother.roomName ? ` · ${activeMother.roomName}` : ""}
                        {activeMother.bedLabel ? ` (${activeMother.bedLabel})` : ""}
                      </p>
                    </div>
                    <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  </div>
                  <div className="px-4 py-2 text-[11px] text-muted-foreground">
                    Alamat, data orang tua, dan penanggung jawab bayi otomatis mengikuti data Ibu.
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                    <Input
                      value={motherSearch}
                      onChange={(e) => setMotherSearch(e.target.value)}
                      placeholder="Cari nama Ibu, No. RM, atau No. Registrasi..."
                      className="h-9 pl-9 rounded-none text-xs"
                    />
                  </div>
                  <div className="border border-neutral-200 dark:border-neutral-800 max-h-48 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 bg-background">
                    {loadingMothers ? (
                      <div className="py-6 flex items-center justify-center text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />
                        Memuat pasien ibu rawat inap...
                      </div>
                    ) : mothers.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted-foreground">
                        Tidak ada pasien ibu rawat inap aktif yang cocok.
                      </div>
                    ) : (
                      mothers.map((visit) => (
                        <button
                          key={visit.id}
                          type="button"
                          onClick={() => handlePickMother(visit)}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-neutral-50 dark:hover:bg-neutral-900/60 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {visit.registration?.patient?.nama_lengkap}
                            </p>
                            <p className="font-mono text-[10px] text-muted-foreground mt-0.5">
                              RM {visit.registration?.patient?.no_rm} · {visit.room?.name || "Rawat Inap"}
                              {visit.bed ? ` · Bed ${visit.bed.bed_number}` : ""}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 border border-neutral-300 dark:border-neutral-700 text-muted-foreground shrink-0">
                            Pilih
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* STEP 2: IDENTITAS BAYI */}
            <section className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                02 · Identitas & Kelahiran Bayi
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Nama Bayi <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    value={babyName}
                    onChange={(e) => setBabyName(e.target.value)}
                    placeholder="By. Ny. ..."
                    className="h-9 rounded-none text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Untuk bayi kembar, tambahkan angka di belakang (mis. By. Ny. Siti I / II).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Jenis Kelamin</Label>
                  <Select
                    value={jenisKelamin}
                    onValueChange={(v) => setJenisKelamin(v as "L" | "P")}
                  >
                    <SelectTrigger className="h-9 rounded-none text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-none">
                      <SelectItem value="L">Laki-laki</SelectItem>
                      <SelectItem value="P">Perempuan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Tgl Lahir</Label>
                    <Input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="h-9 rounded-none font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Jam Lahir</Label>
                    <Input
                      type="time"
                      value={birthTime}
                      onChange={(e) => setBirthTime(e.target.value)}
                      className="h-9 rounded-none font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Berat Lahir (gram)</Label>
                  <Input
                    type="number"
                    value={birthWeight}
                    onChange={(e) => setBirthWeight(e.target.value)}
                    placeholder="mis. 3200"
                    className="h-9 rounded-none font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Panjang Badan (cm)</Label>
                  <Input
                    type="number"
                    value={birthLength}
                    onChange={(e) => setBirthLength(e.target.value)}
                    placeholder="mis. 49"
                    className="h-9 rounded-none font-mono text-xs"
                  />
                </div>
              </div>
            </section>

            {/* STEP 3: PENEMPATAN RAWAT INAP */}
            <section className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                03 · Penempatan Rawat Inap
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPlacementMode("rooming_in")}
                  className={cn(
                    "p-3.5 text-left border transition-colors space-y-1",
                    placementMode === "rooming_in"
                      ? "border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900"
                      : "border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/40"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <HeartHandshake className="h-3.5 w-3.5" />
                      Rawat Gabung
                    </span>
                    {placementMode === "rooming_in" && (
                      <Check className="h-3.5 w-3.5 text-foreground" />
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Ikut kamar Ibu ({activeMother?.roomName || "kamar Ibu"}) tanpa menempati bed baru.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPlacementMode("separate_bed")}
                  className={cn(
                    "p-3.5 text-left border transition-colors space-y-1",
                    placementMode === "separate_bed"
                      ? "border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900"
                      : "border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/40"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <BedDouble className="h-3.5 w-3.5" />
                      Bed Bayi / Perinatologi
                    </span>
                    {placementMode === "separate_bed" && (
                      <Check className="h-3.5 w-3.5 text-foreground" />
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Pilih ruangan & tempat tidur / inkubator tersendiri untuk bayi.
                  </p>
                </button>
              </div>

              {placementMode === "separate_bed" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Ruangan Bayi <span className="text-destructive">*</span>
                    </Label>
                    <Select value={selectedRoomId} onValueChange={setSelectedRoomId}>
                      <SelectTrigger className="h-9 rounded-none text-xs">
                        <SelectValue placeholder="Pilih ruangan..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-none">
                        {rooms.map((room) => (
                          <SelectItem key={room.id} value={String(room.id)} className="text-xs">
                            {room.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Tempat Tidur <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={selectedBedId}
                      onValueChange={setSelectedBedId}
                      disabled={!selectedRoomId || loadingBeds}
                    >
                      <SelectTrigger className="h-9 rounded-none text-xs">
                        <SelectValue
                          placeholder={
                            loadingBeds
                              ? "Memuat bed..."
                              : !selectedRoomId
                                ? "Pilih ruangan dulu"
                                : beds.length === 0
                                  ? "Tidak ada bed kosong"
                                  : "Pilih bed kosong..."
                          }
                        />
                      </SelectTrigger>
                      <SelectContent className="rounded-none">
                        {beds.map((bed) => (
                          <SelectItem key={bed.id} value={String(bed.id)} className="text-xs">
                            {bed.room_unit?.name ? `${bed.room_unit.name} · ` : ""}Bed{" "}
                            {bed.bed_number}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </section>

            {/* STEP 4: DPJP & PENJAMIN */}
            <section className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                04 · DPJP & Penjaminan
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Dokter Penanggung Jawab (DPJP)</Label>
                  <Combobox
                    options={doctorOptions}
                    value={selectedDoctorId}
                    onValueChange={setSelectedDoctorId}
                    placeholder="Pilih DPJP..."
                    searchPlaceholder="Cari nama dokter..."
                    emptyText="Dokter tidak ditemukan."
                    className="h-9 rounded-none text-xs"
                    popoverClassName="rounded-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Metode Pembayaran</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger className="h-9 rounded-none text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-none">
                      <SelectItem value="bpjs">BPJS Kesehatan</SelectItem>
                      <SelectItem value="cash">Umum / Tunai</SelectItem>
                      <SelectItem value="insurance">Asuransi Lain</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {paymentMethod === "bpjs" && (
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label className="text-xs font-semibold">
                      No. Kartu BPJS Bayi{" "}
                      <span className="font-normal text-muted-foreground">
                        (opsional — bisa diisi nanti saat buat SEP Bayi)
                      </span>
                    </Label>
                    <Input
                      value={bpjsNumber}
                      onChange={(e) => setBpjsNumber(e.target.value)}
                      placeholder="13 digit nomor kartu BPJS bayi jika sudah ada"
                      className="h-9 rounded-none font-mono text-xs"
                    />
                  </div>
                )}

                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Catatan <span className="font-normal text-muted-foreground">(opsional)</span>
                  </Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catatan singkat kondisi bayi saat masuk..."
                    className="h-9 rounded-none text-xs"
                  />
                </div>
              </div>
            </section>
          </div>
        </ScrollArea>

        {/* Sticky Footer */}
        <div className="px-6 py-3.5 border-t border-neutral-200 dark:border-neutral-800 bg-background flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 rounded-none px-4 text-xs font-semibold"
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9 rounded-none px-4 text-xs font-semibold"
            onClick={handleSubmit}
            disabled={!canSubmit}
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <Baby className="h-3.5 w-3.5 mr-1.5" />
            )}
            Daftarkan Bayi ke Rawat Inap
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
