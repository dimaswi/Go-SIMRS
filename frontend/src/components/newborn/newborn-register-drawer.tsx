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
        className="w-full sm:w-[620px] sm:max-w-[620px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]"
      >
        {/* Sticky Warm Paper Header */}
        <SheetHeader className="px-5 py-3.5 pr-12 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0 text-left shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
              <Baby className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                Daftarkan Bayi Baru Lahir
              </SheetTitle>
              <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                Otomatis membuat No. RM baru, registrasi rawat inap, kunjungan, dan billing tersendiri.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="flex-1">
          <div className="divide-y divide-[var(--line)] [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
            {/* STEP 1: DATA IBU */}
            <section className="px-5 py-4 bg-[var(--subtle)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  01 · Data Ibu (Rawat Inap)
                </div>
                {!motherContext && pickedMother && (
                  <button
                    type="button"
                    onClick={() => setPickedMother(null)}
                    className="font-mono text-[11px] font-semibold text-[var(--wa)] hover:underline"
                  >
                    Ganti Ibu
                  </button>
                )}
              </div>

              {activeMother ? (
                <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 border-b border-[var(--line)]">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--ink)] truncate">
                        {activeMother.patientName}
                      </p>
                      <p className="font-mono text-[11px] text-[var(--ink-3)] mt-0.5">
                        RM {activeMother.noRm}
                        {activeMother.roomName ? ` · ${activeMother.roomName}` : ""}
                        {activeMother.bedLabel ? ` (${activeMother.bedLabel})` : ""}
                      </p>
                    </div>
                    <UserCheck className="h-4 w-4 text-[var(--wa)] shrink-0" />
                  </div>
                  <div className="px-3.5 py-2 bg-[var(--rail)] text-[11px] text-[var(--ink-2)]">
                    Alamat, data orang tua, dan penanggung jawab bayi otomatis mengikuti data Ibu.
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-3)]" />
                    <Input
                      value={motherSearch}
                      onChange={(e) => setMotherSearch(e.target.value)}
                      placeholder="Cari nama Ibu, No. RM, atau No. Registrasi..."
                      className="h-8 pl-9 rounded-[5px] bg-[var(--canvas)] text-xs"
                    />
                  </div>
                  <div className="rounded-[6px] border border-[var(--line)] max-h-48 overflow-y-auto divide-y divide-[var(--line)] bg-[var(--canvas)]">
                    {loadingMothers ? (
                      <div className="py-6 flex items-center justify-center text-xs text-[var(--ink-3)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />
                        Memuat pasien ibu rawat inap...
                      </div>
                    ) : mothers.length === 0 ? (
                      <div className="py-6 text-center text-xs text-[var(--ink-3)]">
                        Tidak ada pasien ibu rawat inap aktif yang cocok.
                      </div>
                    ) : (
                      mothers.map((visit) => (
                        <button
                          key={visit.id}
                          type="button"
                          onClick={() => handlePickMother(visit)}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-[var(--subtle)] transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--ink)] truncate">
                              {visit.registration?.patient?.nama_lengkap}
                            </p>
                            <p className="font-mono text-[10px] text-[var(--ink-3)] mt-0.5">
                              RM {visit.registration?.patient?.no_rm} · {visit.room?.name || "Rawat Inap"}
                              {visit.bed ? ` · Bed ${visit.bed.bed_number}` : ""}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-[4px] border border-[var(--line)] bg-[var(--rail)] text-[var(--ink-2)] shrink-0">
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
            <section className="px-5 py-4 bg-[var(--canvas)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                02 · Identitas & Kelahiran Bayi
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <Label>
                    Nama Bayi <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    value={babyName}
                    onChange={(e) => setBabyName(e.target.value)}
                    placeholder="By. Ny. ..."
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label>Jenis Kelamin</Label>
                  <Select
                    value={jenisKelamin}
                    onValueChange={(v) => setJenisKelamin(v as "L" | "P")}
                  >
                    <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="L">Laki-laki</SelectItem>
                      <SelectItem value="P">Perempuan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>Tgl Lahir</Label>
                  <Input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label>Jam Lahir</Label>
                  <Input
                    type="time"
                    value={birthTime}
                    onChange={(e) => setBirthTime(e.target.value)}
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Berat (gr)</Label>
                    <Input
                      type="number"
                      value={birthWeight}
                      onChange={(e) => setBirthWeight(e.target.value)}
                      placeholder="3200"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Panjang (cm)</Label>
                    <Input
                      type="number"
                      value={birthLength}
                      onChange={(e) => setBirthLength(e.target.value)}
                      placeholder="49"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-3)]">
                Untuk bayi kembar, tambahkan angka di belakang nama (mis. By. Ny. Siti I / II).
              </p>
            </section>

            {/* STEP 3: PENEMPATAN RAWAT INAP */}
            <section className="px-5 py-4 bg-[var(--subtle)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                03 · Penempatan Rawat Inap
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPlacementMode("rooming_in")}
                  className={cn(
                    "p-3 rounded-[6px] text-left border transition-colors space-y-1",
                    placementMode === "rooming_in"
                      ? "border-[var(--wa)] bg-[var(--wa-tint)]"
                      : "border-[var(--line)] bg-[var(--canvas)] hover:border-[var(--line-strong)]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                      <HeartHandshake className={cn("h-3.5 w-3.5", placementMode === "rooming_in" ? "text-[var(--wa)]" : "text-[var(--ink-3)]")} />
                      Rawat Gabung
                    </span>
                    {placementMode === "rooming_in" && (
                      <Check className="h-3.5 w-3.5 text-[var(--wa)]" />
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)]">
                    Ikut kamar Ibu ({activeMother?.roomName || "kamar Ibu"}) tanpa menempati bed baru.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setPlacementMode("separate_bed")}
                  className={cn(
                    "p-3 rounded-[6px] text-left border transition-colors space-y-1",
                    placementMode === "separate_bed"
                      ? "border-[var(--wa)] bg-[var(--wa-tint)]"
                      : "border-[var(--line)] bg-[var(--canvas)] hover:border-[var(--line-strong)]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                      <BedDouble className={cn("h-3.5 w-3.5", placementMode === "separate_bed" ? "text-[var(--wa)]" : "text-[var(--ink-3)]")} />
                      Bed Bayi / Perinatologi
                    </span>
                    {placementMode === "separate_bed" && (
                      <Check className="h-3.5 w-3.5 text-[var(--wa)]" />
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)]">
                    Pilih ruangan & tempat tidur / inkubator tersendiri untuk bayi.
                  </p>
                </button>
              </div>

              {placementMode === "separate_bed" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <Label>
                      Ruangan Bayi <span className="text-destructive">*</span>
                    </Label>
                    <Select value={selectedRoomId} onValueChange={setSelectedRoomId}>
                      <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                        <SelectValue placeholder="Pilih ruangan..." />
                      </SelectTrigger>
                      <SelectContent>
                        {rooms.map((room) => (
                          <SelectItem key={room.id} value={String(room.id)} className="text-xs">
                            {room.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label>
                      Tempat Tidur <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      value={selectedBedId}
                      onValueChange={setSelectedBedId}
                      disabled={!selectedRoomId || loadingBeds}
                    >
                      <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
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
                      <SelectContent>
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
            <section className="px-5 py-4 bg-[var(--canvas)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                04 · DPJP & Penjaminan
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Dokter Penanggung Jawab (DPJP)</Label>
                  <Combobox
                    options={doctorOptions}
                    value={selectedDoctorId}
                    onValueChange={setSelectedDoctorId}
                    placeholder="Pilih DPJP..."
                    searchPlaceholder="Cari nama dokter..."
                    emptyText="Dokter tidak ditemukan."
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label>Metode Pembayaran</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bpjs">BPJS Kesehatan</SelectItem>
                      <SelectItem value="cash">Umum / Tunai</SelectItem>
                      <SelectItem value="insurance">Asuransi Lain</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {paymentMethod === "bpjs" && (
                  <div className="sm:col-span-2 space-y-1">
                    <Label>
                      No. Kartu BPJS Bayi{" "}
                      <span className="font-normal normal-case tracking-normal text-[var(--ink-3)]">
                        (opsional — bisa diisi nanti saat buat SEP Bayi)
                      </span>
                    </Label>
                    <Input
                      value={bpjsNumber}
                      onChange={(e) => setBpjsNumber(e.target.value)}
                      placeholder="13 digit nomor kartu BPJS bayi jika sudah ada"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                    />
                  </div>
                )}

                <div className="sm:col-span-2 space-y-1">
                  <Label>
                    Catatan <span className="font-normal normal-case tracking-normal text-[var(--ink-3)]">(opsional)</span>
                  </Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catatan singkat kondisi bayi saat masuk..."
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>
              </div>
            </section>
          </div>
        </ScrollArea>

        {/* Sticky Warm Paper Footer */}
        <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-[5px] px-3 text-xs"
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="brand"
            size="sm"
            className="h-8 rounded-[5px] px-3.5 text-xs"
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
