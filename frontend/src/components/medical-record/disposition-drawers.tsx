import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
} from "@/components/ui/sheet";
import {
  Save,
  Loader2,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Home,
  Ambulance,
  Hospital,
  FileText,
  ExternalLink,
  Send,
  Search,
  type LucideIcon,
  Plus,
  X,
} from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import { SearchModal } from "@/components/sep/search-modal";
import {
  BPJS_FIELD_CLASS,
  BPJSStatePanel,
} from "@/components/sep/bpjs-sheet-chrome";
import { cn } from "@/lib/utils";
import { BedSelectionModal } from "@/components/medical-record/bed-selection-modal";
import { BPJSControlSection } from "@/components/medical-record/bpjs-control-section";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { icd10Api } from "@/lib/api/icd";
import { medicalRecordsApi, type DeathCertificate } from "@/lib/api/medical-records";
import { ppkApi } from "@/lib/api/ppk";
import {
  vclaimApi,
  type SEPLocal,
  type SuratKontrolResponse,
  type VClaimReferralLocal,
  type VClaimSPRIResponse,
} from "@/lib/api/vclaim";
import { roomsApi, schedulesApi, type Room } from "@/lib/api/rooms";

// Type for available doctor from schedule
interface AvailableDoctor {
  employee_id: number;
  employee_name: string;
  start_time: string;
  end_time: string;
  max_patients: number;
  consult_fee: number;
}

// Common form data interface
export interface DispositionFormData {
  disposition_type: string;
  disposition_note: string;
  discharge_status: string;
  discharge_condition: string;
  // Referral fields
  referral_facility: string;
  referral_address: string;
  referral_phone: string;
  referral_specialist: string;
  referral_reason: string;
  referral_urgency: string;
  referral_diagnosis: string;
  referral_therapy: string;
  referral_lab_result: string;
  referral_notes: string;
  referral_mode?: "manual" | "bpjs_v1" | "bpjs_v2" | "bpjs_khusus";
  referral_no_rujukan?: string;
  referral_no_sep?: string;
  referral_tgl_rujukan?: string;
  referral_tgl_rencana_kunjungan?: string;
  referral_faskes?: string;
  referral_ppk_code?: string;
  referral_jns_pelayanan?: string;
  referral_tipe_rujukan?: string;
  referral_poli_code?: string;
  referral_diag_code?: string;
  referral_khusus_id?: string;
  referral_khusus_diagnosa_codes?: string;
  referral_khusus_procedure_codes?: string;
  // Admission fields
  admission_type: string;
  admission_reason: string;
  admission_priority: string;
  preferred_class: string;
  special_notes: string;
  suggested_bed_id?: number;
  suggested_bed_name?: string;
  // Death fields
  death_time: string;
  death_cause: string;
  // Follow-up fields
  follow_up_date: string;
  follow_up_instruction: string;
  follow_up_room_id?: number;
  follow_up_doctor_id?: number;
  // Discharge fields
  discharge_medication: string;
  discharge_instruction: string;
  // Outpatient transfer fields (UGD → Rawat Jalan)
  outpatient_room_id?: number;
  outpatient_doctor_id?: number;
  transfer_reason?: string;
}

const DISPOSITION_BODY_CLASS = "flex w-full max-w-full flex-col gap-5 [&_input]:rounded-[5px] [&_input]:border-[var(--line-strong)] [&_input]:bg-[var(--canvas)] [&_textarea]:rounded-[5px] [&_textarea]:border-[var(--line-strong)] [&_textarea]:bg-[var(--canvas)] [&_[role=combobox]]:h-8 [&_[role=combobox]]:rounded-[5px] [&_[role=combobox]]:border-[var(--line-strong)] [&_[role=combobox]]:bg-[var(--canvas)] [&_[role=combobox]]:shadow-none";
const DISPOSITION_TEXTAREA_CLASS = "min-h-[96px] resize-y";


interface DispositionSheetShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eyebrow: string;
  title: string;
  description: ReactNode;
  icon: LucideIcon;
  metaLabel: string;
  railTitle: string;
  railDescription: ReactNode;
  railPoints: string[];
  railStatus?: ReactNode;
  footer: ReactNode;
  children: ReactNode;
  patientData?: {
    nama_lengkap: string;
    no_rm: string;
  } | null;
  headerAction?: ReactNode;
  bodyClassName?: string;
  contentClassName?: string;
}

function DispositionSheetShell({
  open,
  onOpenChange,
  title,
  icon: Icon,
  metaLabel,
  footer,
  children,
  patientData,
  headerAction,
  bodyClassName,
  contentClassName,
}: DispositionSheetShellProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={cn(
          "flex w-full flex-col gap-0 p-0 sm:max-w-[720px] border-l border-[var(--line-strong)]",
          contentClassName
        )}
      >
        <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
          <SheetHeader className="flex flex-row items-center justify-between pr-8 space-y-0 gap-3">
            <div className="flex items-center gap-3 min-w-0 text-left">
              <div className="size-8 shrink-0 rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)] flex items-center justify-center">
                <Icon className="h-4 w-4" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-heading text-[13.5px] font-bold leading-tight tracking-[-0.015em] text-[var(--ink)] truncate">{title}</h4>
                  <Badge variant="secondary">
                    {metaLabel}
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  {patientData ? `${patientData.nama_lengkap} • RM ${patientData.no_rm}` : "Data Pasien Tidak Tersedia"}
                </p>
              </div>
            </div>
            {headerAction && <div className="flex-shrink-0">{headerAction}</div>}
          </SheetHeader>
        </div>

        <ScrollArea className="flex-1 min-h-0 bg-[var(--subtle)]">
          <div className="px-5 py-4">
            <div className={bodyClassName ?? DISPOSITION_BODY_CLASS}>{children}</div>
          </div>
        </ScrollArea>

        <SheetFooter className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] sm:justify-end gap-2">
          {footer}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

// Props for the discharge drawer (pulang / kontrol / aps)
interface DischargeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formData: DispositionFormData;
  onFormChange: (field: string, value: string | number | undefined) => void;
  onSubmit: () => void;
  saving: boolean;
  isDisabled: boolean;
  patientData: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
    nik?: string;
    no_bpjs?: string;
    tanggal_lahir?: string;
    jenis_kelamin?: string;
  } | null;
  dischargeConditionOptions: { value: string; label: string }[];
  visitId?: number;
  isBPJS?: boolean;
  isRawatInap?: boolean;
  activeSEP?: SEPLocal | null;
  existingSuratKontrol?: SuratKontrolResponse | null;
  onSuratKontrolCreated?: (skData: SuratKontrolResponse) => void;
  onSuratKontrolCleared?: () => void;
  autoUpdateTglPulangSEP?: boolean;
  onAutoUpdateTglPulangSEPChange?: (checked: boolean) => void;
  sepTglPulang?: string;
  onSepTglPulangChange?: (value: string) => void;
  updatingTglPulangSEP?: boolean;
  onUpdateTglPulangSEPNow?: () => void;
  existingFollowUp?: {
    id: number;
    registration_number: string;
    scheduled_date: string;
    destination_room_id: number;
    destination_room_name: string;
    doctor_id?: number;
    doctor_name?: string;
    status: string;
  } | null;
  cancelingFollowUp?: boolean;
  onCancelFollowUp?: () => void;
}

const dischargeDrawerMeta: Record<string, { title: string; description: string; metaLabel: string; icon: LucideIcon }> = {
  pulang: {
    title: "Pemulangan Pasien (Pulang)",
    description: "Catat kondisi pulang, instruksi, dan obat pulang pasien.",
    metaLabel: "PULANG",
    icon: Home,
  },
  kontrol: {
    title: "Pemulangan Pasien (Pulang + Kontrol)",
    description: "Catat kondisi pulang, terbitkan SKDP BPJS (jika BPJS), dan buat jadwal kontrol SIMRS dalam satu langkah.",
    metaLabel: "PULANG + KONTROL",
    icon: Calendar,
  },
  aps: {
    title: "Atas Permintaan Sendiri (APS)",
    description: "Dokumentasikan pasien pulang atas permintaan sendiri beserta kondisi keluarnya.",
    metaLabel: "APS",
    icon: ExternalLink,
  },
};

export function DischargeDrawer({
  open,
  onOpenChange,
  formData,
  onFormChange,
  onSubmit,
  saving,
  isDisabled,
  patientData,
  dischargeConditionOptions,
  visitId,
  isBPJS = false,
  isRawatInap = false,
  activeSEP,
  existingSuratKontrol,
  onSuratKontrolCreated,
  onSuratKontrolCleared,
  autoUpdateTglPulangSEP = true,
  onAutoUpdateTglPulangSEPChange,
  sepTglPulang,
  onSepTglPulangChange,
  updatingTglPulangSEP = false,
  onUpdateTglPulangSEPNow,
  existingFollowUp,
  cancelingFollowUp = false,
  onCancelFollowUp,
}: DischargeDrawerProps) {
  const isAPS = formData.disposition_type === "aps";
  const isKontrol = formData.disposition_type === "kontrol";
  const meta = dischargeDrawerMeta[isAPS ? "aps" : isKontrol ? "kontrol" : "pulang"];

  const [followUpRooms, setFollowUpRooms] = useState<Room[]>([]);
  const [availableDoctors, setAvailableDoctors] = useState<AvailableDoctor[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);

  useEffect(() => {
    if (!open || !isKontrol) return;
    roomsApi
      .getAll({ limit: 1000, is_active: "true" })
      .then((res) => {
        const all = res.data?.data || [];
        setFollowUpRooms(all.filter((r: Room) => r.service_type === "rawat_jalan"));
      })
      .catch(() => setFollowUpRooms([]));
  }, [open, isKontrol]);

  useEffect(() => {
    if (!open || !isKontrol || !formData.follow_up_room_id || !formData.follow_up_date) {
      setAvailableDoctors([]);
      return;
    }
    setLoadingDoctors(true);
    schedulesApi
      .getAvailableDoctorsByDate(formData.follow_up_room_id, formData.follow_up_date)
      .then((res) => {
        const docs: AvailableDoctor[] = res.data?.data || [];
        setAvailableDoctors(docs);
        if (docs.length === 1 && !formData.follow_up_doctor_id) {
          onFormChange("follow_up_doctor_id", docs[0].employee_id);
        }
      })
      .catch(() => setAvailableDoctors([]))
      .finally(() => setLoadingDoctors(false));
  }, [open, isKontrol, formData.follow_up_room_id, formData.follow_up_date]);

  const submitLabel = isKontrol
    ? "Simpan & Buat Kontrol"
    : isAPS
      ? "Simpan Pulang APS"
      : "Simpan & Pulangkan";

  const footer = (
    <div className="flex w-full justify-end gap-2">
      <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
        Batal
      </Button>
      <Button variant="brand" size="sm" onClick={onSubmit} disabled={saving || isDisabled}>
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
        {submitLabel}
      </Button>
    </div>
  );

  return (
    <DispositionSheetShell
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Pasien Pulang"
      title={meta.title}
      description={meta.description}
      icon={meta.icon}
      metaLabel={meta.metaLabel}
      railTitle="Kondisi Pemulangan"
      railDescription=""
      railPoints={[]}
      footer={footer}
      patientData={patientData}
      contentClassName="sm:max-w-[640px]"
      bodyClassName="flex w-full max-w-full flex-col space-y-4"
    >
      {isBPJS && isRawatInap && activeSEP?.no_sep && (
        <div className="border border-blue-200 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-800 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className={cn("h-4 w-4", activeSEP.tgl_pulang ? "text-emerald-600" : "text-blue-600")} />
              <span className="text-xs font-semibold text-foreground">
                SEP Rawat Inap: <span className="font-mono">{activeSEP.no_sep}</span>
              </span>
            </div>
            {activeSEP.tgl_pulang ? (
              <Badge variant="outline" className="rounded-none text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300">
                Tgl Pulang SEP: {activeSEP.tgl_pulang}
              </Badge>
            ) : (
              <Badge variant="outline" className="rounded-none text-[10px] bg-amber-50 text-amber-800 border-amber-300">
                Tgl Pulang SEP Belum Di-update
              </Badge>
            )}
          </div>
          {!activeSEP.tgl_pulang && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox
                  checked={autoUpdateTglPulangSEP}
                  onCheckedChange={(checked) => onAutoUpdateTglPulangSEPChange?.(Boolean(checked))}
                  disabled={isDisabled}
                />
                <span>Otomatis Update Tgl Pulang SEP saat Simpan</span>
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={sepTglPulang || ""}
                  onChange={(e) => onSepTglPulangChange?.(e.target.value)}
                  disabled={isDisabled || updatingTglPulangSEP}
                  className="h-7 w-[138px] rounded-none text-xs"
                />
                {onUpdateTglPulangSEPNow && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onUpdateTglPulangSEPNow}
                    disabled={isDisabled || updatingTglPulangSEP || !sepTglPulang}
                    className="h-7 rounded-none text-[11px] px-2.5 bg-background"
                  >
                    {updatingTglPulangSEP ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : null}
                    Update Sekarang
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {isBPJS && isKontrol && visitId && (
        <div className="space-y-2">
          <BPJSControlSection
            dispositionType="pulang"
            activeSEP={activeSEP || null}
            patient={patientData}
            visitId={visitId}
            isDisabled={isDisabled}
            existingSuratKontrol={existingSuratKontrol}
            onSuratKontrolCreated={onSuratKontrolCreated}
            onSuratKontrolCleared={onSuratKontrolCleared}
            defaultEnabled={true}
            controlMode="bpjs"
          />
          <p className="text-[11px] text-muted-foreground border-l-2 border-emerald-500 pl-2">
            Pendaftaran, kunjungan, dan antrean kontrol SIMRS akan dibuat otomatis mengikuti Poli &amp; Dokter pada Surat Kontrol BPJS saat Anda klik <strong>Simpan &amp; Buat Kontrol</strong>.
          </p>
        </div>
      )}

      {/* Discharge Condition & Instructions */}
      <div className="space-y-3">
        <div className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
          Kondisi &amp; Catatan Pemulangan
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs font-medium text-[var(--ink-2)]">
              Kondisi Pasien Saat Pulang
            </Label>
            <Combobox
              options={dischargeConditionOptions}
              value={formData.discharge_condition}
              onValueChange={(value) => onFormChange("discharge_condition", value)}
              placeholder="Pilih kondisi keluar..."
              searchPlaceholder="Cari kondisi..."
              emptyText="Kondisi tidak ditemukan"
              disabled={isDisabled}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="disposition_note_drawer" className="text-xs font-medium text-[var(--ink-2)]">
              Catatan Pemulangan
            </Label>
            <Input
              id="disposition_note_drawer"
              placeholder="Catatan singkat kondisi/status pulang..."
              value={formData.disposition_note}
              onChange={(e) => onFormChange("disposition_note", e.target.value)}
              disabled={isDisabled}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="discharge_instruction_drawer" className="text-xs font-medium text-[var(--ink-2)]">
              Instruksi untuk Pasien
            </Label>
            <Textarea
              id="discharge_instruction_drawer"
              placeholder="Instruksi yang harus diikuti pasien setelah pulang..."
              value={formData.discharge_instruction}
              onChange={(e) => onFormChange("discharge_instruction", e.target.value)}
              className="min-h-[68px] resize-y text-xs"
              disabled={isDisabled}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="discharge_medication_drawer" className="text-xs font-medium text-[var(--ink-2)]">
              Obat Pulang
            </Label>
            <Textarea
              id="discharge_medication_drawer"
              placeholder="Daftar obat yang dibawa pulang beserta aturan pakai..."
              value={formData.discharge_medication}
              onChange={(e) => onFormChange("discharge_medication", e.target.value)}
              className="min-h-[68px] resize-y text-xs"
              disabled={isDisabled}
            />
          </div>
        </div>
      </div>

      {/* Existing Scheduled Follow-Up Registration (Umum / BPJS) */}
      {isKontrol && existingFollowUp && (
        <div className="border border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30 p-3 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Jadwal Kontrol SIMRS Sudah Terdaftar
                </span>
                <Badge variant="outline" className="rounded-none text-[10px] font-mono bg-background">
                  {existingFollowUp.registration_number}
                </Badge>
              </div>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-300 pl-6">
                Tgl Kontrol: <strong>{existingFollowUp.scheduled_date}</strong>
                {existingFollowUp.destination_room_name ? ` • ${existingFollowUp.destination_room_name}` : ""}
                {existingFollowUp.doctor_name ? ` • ${existingFollowUp.doctor_name}` : ""}
              </p>
            </div>
            {onCancelFollowUp && !isDisabled && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onCancelFollowUp}
                disabled={cancelingFollowUp}
                className="h-7 rounded-none text-[11px] px-2.5 border-destructive/40 text-destructive hover:bg-destructive/10 shrink-0"
              >
                {cancelingFollowUp ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
                Hapus Jadwal Kontrol
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Jadwal Kontrol SIMRS — hanya untuk pasien Umum / Non-BPJS jika belum ada jadwal terdaftar */}
      {isKontrol && !isBPJS && !existingFollowUp && (
        <div className="border-t border-[var(--line)] pt-4 space-y-3">
          <div className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
            Jadwal Kontrol &amp; Antrean Kontrol SIMRS
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium text-[var(--ink-2)]">Tanggal Kontrol</Label>
              <Input
                type="date"
                value={formData.follow_up_date || ""}
                onChange={(e) => onFormChange("follow_up_date", e.target.value)}
                disabled={isDisabled}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-medium text-[var(--ink-2)]">Poli Tujuan Kontrol</Label>
              <Combobox
                options={followUpRooms.map((r) => ({ value: String(r.id), label: r.name }))}
                value={formData.follow_up_room_id ? String(formData.follow_up_room_id) : ""}
                onValueChange={(val) => {
                  onFormChange("follow_up_room_id", val ? Number(val) : undefined);
                  onFormChange("follow_up_doctor_id", undefined);
                }}
                placeholder="Pilih poli kontrol..."
                searchPlaceholder="Cari poli..."
                disabled={isDisabled}
                className="h-8 text-xs"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-[var(--ink-2)]">Dokter Tujuan</Label>
            <Combobox
              options={availableDoctors.map((d) => ({
                value: String(d.employee_id),
                label: `${d.employee_name} (${d.start_time}-${d.end_time})`,
              }))}
              value={formData.follow_up_doctor_id ? String(formData.follow_up_doctor_id) : ""}
              onValueChange={(val) => onFormChange("follow_up_doctor_id", val ? Number(val) : undefined)}
              placeholder={loadingDoctors ? "Memuat jadwal..." : "Pilih dokter (opsional)..."}
              searchPlaceholder="Cari dokter..."
              emptyText="Tidak ada jadwal praktik pada tanggal tersebut"
              disabled={isDisabled || loadingDoctors}
              className="h-8 text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium text-[var(--ink-2)]">Instruksi / Catatan Kontrol</Label>
            <Textarea
              placeholder="Catatan atau instruksi saat pasien kontrol kembali..."
              value={formData.follow_up_instruction || ""}
              onChange={(e) => onFormChange("follow_up_instruction", e.target.value)}
              className="min-h-[60px] resize-y text-xs"
              disabled={isDisabled}
            />
          </div>
        </div>
      )}
    </DispositionSheetShell>
  );
}

// Props for admission drawer (rawat_inap)
interface AdmissionDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formData: DispositionFormData;
  onFormChange: (field: string, value: string | number | undefined) => void;
  onSubmit: () => void;
  saving: boolean;
  isDisabled: boolean;
  patientData: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
    nik?: string;
    no_bpjs?: string;
    tanggal_lahir?: string;
    jenis_kelamin?: string;
  } | null;
  spriResult?: VClaimSPRIResponse | null;
  visitId?: number;
  isBPJS?: boolean;
  activeSEP?: SEPLocal | null;
  onSPRICreated?: (spriData: VClaimSPRIResponse) => void;
  onSPRICleared?: () => void;
}

export function AdmissionDrawer({
  open,
  onOpenChange,
  formData,
  onFormChange,
  onSubmit,
  saving,
  isDisabled,
  patientData,
  spriResult,
  visitId,
  isBPJS = false,
  activeSEP,
  onSPRICreated,
  onSPRICleared,
}: AdmissionDrawerProps) {
  const [bedModalOpen, setBedModalOpen] = useState(false);

  const footer = (
    <div className="flex w-full justify-end gap-2">
      <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
        Batal
      </Button>
      <Button variant="brand" size="sm" onClick={onSubmit} disabled={saving || isDisabled}>
        {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
        Simpan &amp; Lanjut Rawat Inap
      </Button>
    </div>
  );

  return (
    <DispositionSheetShell
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Pasien Pulang"
      title="Lanjut Rawat Inap"
      description="Terbitkan SPRI BPJS (jika BPJS), konfirmasi status lanjut rawat inap, dan permintaan admisi kamar dalam satu langkah."
      icon={Hospital}
      metaLabel="RAWAT INAP"
      railTitle="Lanjut Rawat Inap"
      railDescription="SPRI BPJS VClaim, Permintaan Rawat Inap, dan SPRI Umum dapat diproses langsung dari sini."
      railPoints={[
        "Untuk pasien BPJS, terbitkan SPRI VClaim langsung di panel atas bila belum terbit.",
        "Pilih saran tempat tidur dan isi alasan/indikasi rawat inap untuk bagian admisi.",
      ]}
      footer={footer}
      patientData={patientData}
    >
      {isBPJS && visitId ? (
        <BPJSControlSection
          dispositionType="rawat_inap"
          activeSEP={activeSEP || null}
          patient={patientData}
          visitId={visitId}
          isDisabled={isDisabled}
          existingSPRI={spriResult}
          onSPRICreated={onSPRICreated}
          onSPRICleared={onSPRICleared}
          defaultEnabled={true}
          controlMode="bpjs"
        />
      ) : spriResult ? (
        <Alert className="bg-emerald-50 border-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle className="text-emerald-700">SPRI Sudah Terbit</AlertTitle>
          <AlertDescription className="text-emerald-700 text-xs">
            No. SPRI: <strong>{spriResult.noSPRI}</strong> ({spriResult.tglRencanaKontrol})
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Saran Bed Selection */}
      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-[var(--ink-2)]">Saran Tempat Tidur</Label>
        <div className="flex items-center">
          <Input
            readOnly
            value={formData.suggested_bed_name || ""}
            placeholder="Belum ada tempat tidur yang disarankan..."
            disabled={isDisabled}
            onClick={() => !isDisabled && setBedModalOpen(true)}
            className="h-8 text-xs rounded-r-none border-r-0 cursor-pointer flex-1"
          />
          {formData.suggested_bed_id && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => {
                onFormChange("suggested_bed_id", undefined);
                onFormChange("suggested_bed_name", "");
              }}
              disabled={isDisabled}
              className="h-8 w-8 rounded-none border-r-0 shrink-0 text-[var(--ink-3)] hover:text-[var(--danger)]"
              title="Hapus Saran Bed"
            >
              <X className="size-3.5" />
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setBedModalOpen(true)}
            disabled={isDisabled}
            className="h-8 w-8 rounded-l-none shrink-0"
            title={formData.suggested_bed_id ? "Ubah Saran Bed" : "Pilih Saran Bed"}
          >
            <Search className="size-3.5" />
          </Button>
        </div>
      </div>

      <BedSelectionModal
        open={bedModalOpen}
        onOpenChange={setBedModalOpen}
        onSelect={(bed) => {
          onFormChange("suggested_bed_id", bed.id);
          const roomName = bed.room_unit?.room?.name ? `${bed.room_unit.room.name} - ` : "";
          const unitName = bed.room_unit?.name || "";
          onFormChange("suggested_bed_name", `${roomName}${unitName} (Bed ${bed.bed_number})`);
        }}
      />

      {/* Priority Selection */}
      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-[var(--ink-2)]">
          Prioritas <span className="text-destructive">*</span>
        </Label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {[
            { value: "normal", label: "Normal", desc: "Prioritas standar", activeClass: "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)]" },
            { value: "urgent", label: "Urgent", desc: "Perlu segera", activeClass: "border-[var(--warn)] bg-[var(--warn-tint)] text-[var(--warn-ink)]" },
            { value: "emergency", label: "Emergency", desc: "Sangat mendesak", activeClass: "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]" },
          ].map((opt) => {
            const active = formData.admission_priority === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onFormChange("admission_priority", opt.value)}
                disabled={isDisabled}
                className={cn(
                  "px-3 py-2.5 rounded-[6px] border text-left transition-colors cursor-pointer",
                  active
                    ? opt.activeClass
                    : "border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--hover)]"
                )}
              >
                <div className="font-semibold text-xs">{opt.label}</div>
                <div className={cn("text-[11px] mt-0.5", active ? "opacity-85" : "text-[var(--ink-3)]")}>{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label className="text-xs font-medium text-[var(--ink-2)]">Alasan / Indikasi Rawat Inap</Label>
          <Textarea
            placeholder="Jelaskan alasan klinis pasien perlu dirawat inap..."
            value={formData.admission_reason}
            onChange={(e) => onFormChange("admission_reason", e.target.value)}
            className="min-h-[84px] resize-y text-xs"
            disabled={isDisabled}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-xs font-medium text-[var(--ink-2)]">Catatan Khusus</Label>
          <Textarea
            placeholder="Catatan khusus untuk bagian admisi (misal: ruang isolasi, dll)..."
            value={formData.special_notes || ""}
            onChange={(e) => onFormChange("special_notes", e.target.value)}
            className="min-h-[84px] resize-y text-xs"
            disabled={isDisabled}
          />
        </div>
      </div>
    </DispositionSheetShell>
  );
}

// Props for referral drawer (rujuk)
interface ReferralDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formData: DispositionFormData;
  onFormChange: (field: string, value: string | number | undefined) => void;
  onSubmit: () => void;
  saving: boolean;
  isDisabled: boolean;
  visitId: number;
  registrationId?: number;
  isBPJS?: boolean;
  activeSEP: SEPLocal | null;
  patientData: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
    nik?: string;
    no_bpjs?: string;
    tanggal_lahir?: string;
    jenis_kelamin?: string;
  } | null;
}

export function ReferralDrawer({
  open,
  onOpenChange,
  formData,
  onFormChange,
  onSubmit,
  saving,
  isDisabled,
  visitId,
  registrationId,
  isBPJS = false,
  activeSEP,
  patientData,
}: ReferralDrawerProps) {
  const { toast } = useToast();
  const referralMode = isBPJS ? formData.referral_mode || "manual" : "manual";
  const [ppkOptions, setPpkOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [bpjsSubmitting, setBpjsSubmitting] = useState(false);
  const [bpjsReferral, setBpjsReferral] = useState<VClaimReferralLocal | null>(null);
  const [ppkDialogOpen, setPpkDialogOpen] = useState(false);
  const [ppkSaving, setPpkSaving] = useState(false);
  const [diagnosaModalOpen, setDiagnosaModalOpen] = useState(false);
  const [poliModalOpen, setPoliModalOpen] = useState(false);
  const [ppkSearchModalOpen, setPpkSearchModalOpen] = useState(false);
  const [manualFaskesSource, setManualFaskesSource] = useState<"bpjs" | "manual">("bpjs");
  const [selectedDiagnosaNama, setSelectedDiagnosaNama] = useState("");
  const [selectedPoliNama, setSelectedPoliNama] = useState("");
  const [ppkForm, setPpkForm] = useState({ kode_bpjs: "", nama: "", alamat: "", telepon: "" });

  const selectedPPKName = useMemo(() => {
    return ppkOptions.find((p) => p.value === (formData.referral_ppk_code || ""))?.label || "";
  }, [ppkOptions, formData.referral_ppk_code]);

  const loadPPK = async () => {
    try {
      const res = await ppkApi.getAll({ active: true, limit: 1000 });
      const items = res.data.data || [];
      setPpkOptions(items.map((item) => ({ value: item.kode_bpjs, label: item.nama })));
    } catch {
      toast({ variant: "destructive", title: "Gagal", description: "Gagal memuat master PPK." });
    }
  };

  const loadExistingReferral = async () => {
    if (!isBPJS || !visitId) {
      setBpjsReferral(null);
      return;
    }
    try {
      const res = await vclaimApi.getRujukanByVisit(visitId);
      const local = res.data.data;
      setBpjsReferral(local);
      onFormChange("referral_no_rujukan", local.no_rujukan || "");
      onFormChange("referral_no_sep", local.no_sep || "");
      onFormChange("referral_tgl_rujukan", local.tgl_rujukan || "");
      onFormChange("referral_tgl_rencana_kunjungan", local.tgl_rencana_kunjungan || "");
      onFormChange("referral_ppk_code", local.ppk_dirujuk || "");
      onFormChange("referral_jns_pelayanan", local.jns_pelayanan || "2");
      onFormChange("referral_tipe_rujukan", local.tipe_rujukan || "0");
      onFormChange("referral_poli_code", local.poli_rujukan || "");
      onFormChange("referral_diag_code", local.diag_rujukan || "");
      setSelectedPoliNama(local.poli_rujukan_nama || "");
      setSelectedDiagnosaNama(local.diag_rujukan_nama || "");
      onFormChange("referral_khusus_id", local.khusus_id_rujukan || "");
      onFormChange("referral_khusus_diagnosa_codes", local.khusus_diagnosa_codes || "");
      onFormChange("referral_khusus_procedure_codes", local.khusus_procedure_codes || "");
      if (!formData.referral_mode && (local.version === "v1" || local.version === "v2")) {
        onFormChange("referral_mode", local.version === "v1" ? "bpjs_v1" : "bpjs_v2");
      }
    } catch {
      setBpjsReferral(null);
      setSelectedPoliNama("");
      setSelectedDiagnosaNama("");
    }
  };

  useEffect(() => {
    if (!open) return;
    if (!isBPJS) {
      if (formData.referral_mode !== "manual") {
        onFormChange("referral_mode", "manual");
      }
    } else if (!formData.referral_mode) {
      onFormChange("referral_mode", activeSEP?.no_sep ? "bpjs_v2" : "manual");
    }
    if (isBPJS && !formData.referral_no_sep && activeSEP?.no_sep) {
      onFormChange("referral_no_sep", activeSEP.no_sep);
    }
    if (!formData.referral_tgl_rujukan) {
      onFormChange("referral_tgl_rujukan", new Date().toISOString().split("T")[0]);
    }
    if (!formData.referral_faskes) {
      onFormChange("referral_faskes", "2");
    }
    loadPPK();
    if (isBPJS) {
      loadExistingReferral();
    } else {
      setBpjsReferral(null);
    }
  }, [open, visitId, isBPJS]);

  const searchReferralDiagnosa = async (keyword: string) => {
    try {
      const res = await icd10Api.search({
        search: keyword,
        limit: 50,
        valid_only: true,
      });
      return (res || []).map((item) => ({ kode: item.code, nama: item.display }));
    } catch {
      return [];
    }
  };

  const searchReferralPoliSpesialistik = async (keyword: string) => {
    if (!formData.referral_ppk_code) {
      toast({
        variant: "destructive",
        title: "PPK belum dipilih",
        description: "Pilih PPK dirujuk terlebih dahulu sebelum mencari kode poli.",
      });
      return [];
    }

    if (!formData.referral_tgl_rujukan) {
      toast({
        variant: "destructive",
        title: "Tanggal rujukan belum diisi",
        description: "Isi tanggal rujukan untuk mengambil list spesialistik BPJS.",
      });
      return [];
    }

    try {
      const res = await vclaimApi.getRujukanSpesialistik(
        formData.referral_ppk_code,
        formData.referral_tgl_rujukan,
        keyword || undefined,
      );
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const savePPK = async () => {
    if (!ppkForm.kode_bpjs.trim() || !ppkForm.nama.trim()) {
      toast({ variant: "destructive", title: "Validasi", description: "Kode BPJS dan nama PPK wajib diisi." });
      return;
    }

    setPpkSaving(true);
    try {
      const res = await ppkApi.create({
        kode_bpjs: ppkForm.kode_bpjs.trim(),
        nama: ppkForm.nama.trim(),
        alamat: ppkForm.alamat.trim(),
        telepon: ppkForm.telepon.trim(),
        is_active: true,
      });
      const created = res.data.data;
      setPpkDialogOpen(false);
      setPpkForm({ kode_bpjs: "", nama: "", alamat: "", telepon: "" });
      await loadPPK();
      onFormChange("referral_ppk_code", created.kode_bpjs);
      onFormChange("referral_facility", created.nama);
      toast({ title: "Berhasil", description: "PPK baru berhasil ditambahkan." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menambah PPK.",
      });
    } finally {
      setPpkSaving(false);
    }
  };

  const createOrUpdateBPJSReferral = async () => {
    if (!activeSEP?.no_sep && !formData.referral_no_sep) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "SEP aktif tidak ditemukan." });
      return;
    }
    if (!formData.referral_ppk_code) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "PPK tujuan wajib dipilih." });
      return;
    }
    if (!formData.referral_diag_code) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Kode diagnosis rujukan wajib diisi." });
      return;
    }
    if (!formData.referral_tgl_rujukan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Tanggal rujukan wajib diisi." });
      return;
    }
    if (referralMode === "bpjs_v2" && !formData.referral_tgl_rencana_kunjungan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Tanggal rencana kunjungan wajib diisi untuk V2." });
      return;
    }

    setBpjsSubmitting(true);
    try {
      const basePayload = {
        no_sep: formData.referral_no_sep || activeSEP?.no_sep || "",
        visit_id: visitId,
        registration_id: registrationId || activeSEP?.registration_id,
        patient_id: patientData?.id,
        sep_id: activeSEP?.id,
        tgl_rujukan: formData.referral_tgl_rujukan,
        ppk_dirujuk: formData.referral_ppk_code,
        jns_pelayanan: formData.referral_jns_pelayanan || "2",
        catatan: formData.referral_reason || "",
        diag_rujukan: formData.referral_diag_code,
        tipe_rujukan: formData.referral_tipe_rujukan || "0",
        poli_rujukan: formData.referral_tipe_rujukan === "2" ? "" : (formData.referral_poli_code || ""),
      };

      let noRujukan = formData.referral_no_rujukan || "";
      if (referralMode === "bpjs_v1") {
        if (noRujukan) {
          await vclaimApi.updateRujukanV1(noRujukan, basePayload);
        } else {
          const res = await vclaimApi.createRujukanV1(basePayload);
          noRujukan = res.data.data?.noRujukan || "";
        }
      }

      if (referralMode === "bpjs_v2") {
        const payload = {
          ...basePayload,
          tgl_rencana_kunjungan: formData.referral_tgl_rencana_kunjungan || "",
        };
        if (noRujukan) {
          await vclaimApi.updateRujukanV2(noRujukan, payload);
        } else {
          const res = await vclaimApi.createRujukanV2(payload);
          noRujukan = res.data.data?.noRujukan || "";
        }
      }

      if (noRujukan) {
        onFormChange("referral_no_rujukan", noRujukan);
      }
      onFormChange("referral_facility", selectedPPKName || formData.referral_facility || "");
      onFormChange("referral_reason", formData.referral_reason || "");
      onFormChange(
        "referral_diagnosis",
        selectedDiagnosaNama
          ? `${formData.referral_diag_code || ""} - ${selectedDiagnosaNama}`
          : (formData.referral_diag_code || ""),
      );
      onFormChange("referral_specialist", selectedPoliNama || formData.referral_specialist || "");
      await loadExistingReferral();

      toast({ title: "Berhasil", description: "Rujukan BPJS berhasil disimpan." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menyimpan rujukan BPJS.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const createRujukanKhusus = async () => {
    if (!formData.referral_no_rujukan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Nomor rujukan wajib diisi untuk rujukan khusus." });
      return;
    }

    const diagnosaCodes = (formData.referral_khusus_diagnosa_codes || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const procedureCodes = (formData.referral_khusus_procedure_codes || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!diagnosaCodes.length) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Minimal satu kode diagnosis khusus wajib diisi." });
      return;
    }

    setBpjsSubmitting(true);
    try {
      await vclaimApi.createRujukanKhusus({
        no_rujukan: formData.referral_no_rujukan,
        diagnosa_codes: diagnosaCodes,
        procedure_codes: procedureCodes,
      });
      await loadExistingReferral();
      toast({ title: "Berhasil", description: "Rujukan khusus BPJS berhasil dibuat." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal membuat rujukan khusus.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const deleteReferral = async () => {
    if (!formData.referral_no_rujukan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Nomor rujukan belum tersedia." });
      return;
    }
    setBpjsSubmitting(true);
    try {
      await vclaimApi.deleteRujukan(formData.referral_no_rujukan);
      onFormChange("referral_no_rujukan", "");
      onFormChange("referral_khusus_id", "");
      setBpjsReferral(null);
      toast({ title: "Berhasil", description: "Rujukan BPJS berhasil dihapus." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menghapus rujukan.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const deleteRujukanKhusus = async () => {
    if (!formData.referral_khusus_id || !formData.referral_no_rujukan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "ID khusus atau nomor rujukan belum tersedia." });
      return;
    }
    setBpjsSubmitting(true);
    try {
      await vclaimApi.deleteRujukanKhusus({
        id_rujukan: formData.referral_khusus_id,
        no_rujukan: formData.referral_no_rujukan,
      });
      onFormChange("referral_khusus_id", "");
      await loadExistingReferral();
      toast({ title: "Berhasil", description: "Rujukan khusus BPJS berhasil dihapus." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menghapus rujukan khusus.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const footer = (
    <div className="flex w-full justify-end gap-2">
      <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
        Batal
      </Button>
      <Button size="sm" onClick={onSubmit} disabled={saving || isDisabled} className="h-8 text-xs">
        {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
        Simpan Rujukan
      </Button>
    </div>
  );

  return (
    <>
      <DispositionSheetShell
        open={open}
        onOpenChange={onOpenChange}
        eyebrow="Pasien Pulang"
        title="Rujukan Pasien"
        description="Pisahkan jalur rujukan manual, BPJS reguler, dan BPJS khusus dengan pilihan yang lebih jelas sebelum data klinis diisi."
        icon={Ambulance}
        metaLabel="RUJUK"
        railTitle="Checklist Rujukan"
        railDescription=""
        railPoints={[]}
        footer={footer}
        patientData={patientData}
        bodyClassName="mx-auto flex w-full max-w-[1320px] flex-col divide-y divide-border/70"
        headerAction={
          isBPJS ? (
            <div className="inline-flex items-center rounded-none border border-border/60 bg-muted p-0.5">
              {(
                [
                  { value: "manual", label: "Manual SIMRS" },
                  { value: "bpjs_v1", label: "BPJS V1" },
                  { value: "bpjs_v2", label: "BPJS V2" },
                  { value: "bpjs_khusus", label: "BPJS Khusus" },
                ] as const
              ).map((opt) => {
                const active = referralMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onFormChange("referral_mode", opt.value)}
                    disabled={isDisabled}
                    className={cn(
                      "h-7 rounded-none px-2.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                      isDisabled && "cursor-not-allowed opacity-50"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
      >
        {referralMode === "manual" && (
          <>
            <div className="py-3 first:pt-1 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Rujukan SIMRS
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {manualFaskesSource === "bpjs" && (
                    <div className="inline-flex items-center rounded-none border border-border/60 bg-muted p-0.5">
                      {(
                        [
                          { value: "2", label: "FKRTL (RS)" },
                          { value: "1", label: "FKTP" },
                        ] as const
                      ).map((opt) => {
                        const active = (formData.referral_faskes || "2") === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => onFormChange("referral_faskes", opt.value)}
                            disabled={isDisabled}
                            className={cn(
                              "h-6 rounded-none px-2 text-[11px] font-medium transition-colors",
                              active
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground",
                              isDisabled && "cursor-not-allowed opacity-50"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="inline-flex items-center rounded-none border border-border/60 bg-muted p-0.5">
                    {(
                      [
                        { value: "bpjs", label: "Faskes BPJS" },
                        { value: "manual", label: "Input Manual" },
                      ] as const
                    ).map((opt) => {
                      const active = manualFaskesSource === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setManualFaskesSource(opt.value)}
                          disabled={isDisabled}
                          className={cn(
                            "h-6 rounded-none px-2.5 text-[11px] font-medium transition-colors",
                            active
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground",
                            isDisabled && "cursor-not-allowed opacity-50"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    Fasilitas Tujuan <span className="text-destructive">*</span>
                  </Label>
                  {manualFaskesSource === "bpjs" ? (
                    <div className="flex items-center">
                      <Input
                        placeholder="Pilih faskes dari referensi BPJS..."
                        value={formData.referral_facility}
                        onChange={(e) => onFormChange("referral_facility", e.target.value)}
                        disabled={isDisabled}
                        className="h-8 text-xs rounded-r-none border-r-0 flex-1"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => setPpkSearchModalOpen(true)}
                        disabled={isDisabled}
                        className="h-8 w-8 rounded-l-none shrink-0"
                        title="Cari faskes dari referensi BPJS"
                      >
                        <Search className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <Input
                      placeholder="Nama fasilitas kesehatan tujuan"
                      value={formData.referral_facility}
                      onChange={(e) => onFormChange("referral_facility", e.target.value)}
                      disabled={isDisabled}
                      className="h-8 text-xs rounded-md"
                    />
                  )}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Spesialis Tujuan</Label>
                  <Input
                    placeholder="Contoh: Sp.PD, Sp.JP, Sp.B, dll"
                    value={formData.referral_specialist}
                    onChange={(e) => onFormChange("referral_specialist", e.target.value)}
                    disabled={isDisabled}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Urgensi Rujukan</Label>
                  <Combobox
                    options={[
                      { value: "cito", label: "CITO" },
                      { value: "urgent", label: "Urgent" },
                      { value: "elektif", label: "Elektif" },
                    ]}
                    value={formData.referral_urgency}
                    onValueChange={(value) => onFormChange("referral_urgency", value)}
                    placeholder="Pilih urgensi..."
                    searchPlaceholder="Cari..."
                    emptyText="Tidak ditemukan"
                    disabled={isDisabled}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label className="text-xs font-medium">Alamat Fasilitas</Label>
                  <Input
                    placeholder="Alamat lengkap fasilitas tujuan"
                    value={formData.referral_address}
                    onChange={(e) => onFormChange("referral_address", e.target.value)}
                    disabled={isDisabled}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Telepon Fasilitas</Label>
                  <Input
                    placeholder="Nomor telepon fasilitas"
                    value={formData.referral_phone}
                    onChange={(e) => onFormChange("referral_phone", e.target.value)}
                    disabled={isDisabled}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
              </div>
            </div>

            <div className="py-3 last:pb-1 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Ringkasan Klinis
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">
                    Alasan Rujukan <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    placeholder="Alasan pasien dirujuk ke fasilitas lain..."
                    value={formData.referral_reason}
                    onChange={(e) => onFormChange("referral_reason", e.target.value)}
                    className="min-h-[68px] resize-y text-xs rounded-md"
                    disabled={isDisabled}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Diagnosis / Ringkasan Klinis</Label>
                  <Textarea
                    placeholder="Diagnosis dan ringkasan kondisi klinis pasien..."
                    value={formData.referral_diagnosis}
                    onChange={(e) => onFormChange("referral_diagnosis", e.target.value)}
                    className="min-h-[68px] resize-y text-xs rounded-md"
                    disabled={isDisabled}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Terapi yang Sudah Diberikan</Label>
                  <Textarea
                    placeholder="Terapi dan tindakan yang sudah dilakukan..."
                    value={formData.referral_therapy}
                    onChange={(e) => onFormChange("referral_therapy", e.target.value)}
                    className="min-h-[68px] resize-y text-xs rounded-md"
                    disabled={isDisabled}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Hasil Pemeriksaan Penunjang</Label>
                  <Textarea
                    placeholder="Hasil lab, radiologi, atau pemeriksaan penunjang lainnya..."
                    value={formData.referral_lab_result}
                    onChange={(e) => onFormChange("referral_lab_result", e.target.value)}
                    className="min-h-[68px] resize-y text-xs rounded-md"
                    disabled={isDisabled}
                  />
                </div>
                <div className="space-y-1 md:col-span-2">
                  <Label className="text-xs font-medium">Catatan Tambahan untuk RS Tujuan</Label>
                  <Textarea
                    placeholder="Catatan tambahan yang perlu diketahui RS tujuan..."
                    value={formData.referral_notes}
                    onChange={(e) => onFormChange("referral_notes", e.target.value)}
                    className="min-h-[60px] resize-y text-xs rounded-md"
                    disabled={isDisabled}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {(referralMode === "bpjs_v1" || referralMode === "bpjs_v2") && (
          <div className="py-3 first:pt-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Rujukan BPJS {referralMode === "bpjs_v1" ? "V1" : "V2"}
              </div>
              <Badge variant="outline" className="h-5 text-[10px]">
                {referralMode === "bpjs_v1" ? "V1" : "V2"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Nomor SEP</Label>
                <Input
                  value={formData.referral_no_sep || activeSEP?.no_sep || ""}
                  onChange={(e) => onFormChange("referral_no_sep", e.target.value)}
                  disabled={isDisabled}
                  placeholder="Nomor SEP"
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Nomor Rujukan</Label>
                <Input
                  value={formData.referral_no_rujukan || ""}
                  onChange={(e) => onFormChange("referral_no_rujukan", e.target.value)}
                  disabled={isDisabled}
                  placeholder="Terisi setelah create"
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className={cn("space-y-1", referralMode !== "bpjs_v2" && "md:col-span-2")}>
                <Label className="text-xs font-medium">Tanggal Rujukan</Label>
                <Input
                  type="date"
                  value={formData.referral_tgl_rujukan || ""}
                  onChange={(e) => onFormChange("referral_tgl_rujukan", e.target.value)}
                  disabled={isDisabled}
                  className="h-8 text-xs rounded-md"
                />
              </div>
              {referralMode === "bpjs_v2" && (
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Tgl Rencana Kunjungan</Label>
                  <Input
                    type="date"
                    value={formData.referral_tgl_rencana_kunjungan || ""}
                    onChange={(e) => onFormChange("referral_tgl_rencana_kunjungan", e.target.value)}
                    disabled={isDisabled}
                    className="h-8 text-xs rounded-md"
                  />
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs font-medium">Tingkat Faskes Tujuan</Label>
                <Combobox
                  options={[
                    { value: "1", label: "Faskes Tingkat 1 (Puskesmas/Klinik)" },
                    { value: "2", label: "Faskes Tingkat 2 (Rumah Sakit)" },
                  ]}
                  value={formData.referral_faskes || "2"}
                  onValueChange={(value) => {
                    onFormChange("referral_faskes", value);
                    onFormChange("referral_ppk_code", "");
                    onFormChange("referral_facility", "");
                  }}
                  placeholder="Pilih tingkat faskes"
                  disabled={isDisabled}
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-medium">PPK Dirujuk</Label>
                  {!isDisabled && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[11px]"
                      onClick={() => setPpkDialogOpen(true)}
                    >
                      <Plus className="h-3 w-3 mr-0.5" />
                      PPK Baru
                    </Button>
                  )}
                </div>
                <div className="relative w-full">
                  <Input
                    value={
                      formData.referral_facility
                        ? `${formData.referral_ppk_code || ""} - ${formData.referral_facility}`
                        : formData.referral_ppk_code || ""
                    }
                    readOnly
                    disabled={isDisabled}
                    placeholder={`Pilih dari master BPJS (Faskes ${formData.referral_faskes || "2"})`}
                    className={cn("h-8 pr-8 text-xs rounded-md cursor-pointer", isDisabled ? "bg-muted" : "bg-background")}
                    onClick={() => {
                      if (!isDisabled) setPpkSearchModalOpen(true);
                    }}
                  />
                  <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Jenis Pelayanan</Label>
                <Combobox
                  options={[{ value: "1", label: "Rawat Inap" }, { value: "2", label: "Rawat Jalan" }]}
                  value={formData.referral_jns_pelayanan || "2"}
                  onValueChange={(value) => onFormChange("referral_jns_pelayanan", value)}
                  placeholder="Pilih jenis pelayanan"
                  searchPlaceholder="Cari..."
                  emptyText="Tidak ada opsi"
                  disabled={isDisabled}
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Tipe Rujukan</Label>
                <Combobox
                  options={[{ value: "0", label: "Penuh" }, { value: "1", label: "Partial" }, { value: "2", label: "Rujuk Balik" }]}
                  value={formData.referral_tipe_rujukan || "0"}
                  onValueChange={(value) => onFormChange("referral_tipe_rujukan", value)}
                  placeholder="Pilih tipe"
                  searchPlaceholder="Cari..."
                  emptyText="Tidak ada opsi"
                  disabled={isDisabled}
                  className="h-8 text-xs rounded-md"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">Kode Diagnosa Rujukan</Label>
                <div className="relative w-full">
                  <Input
                    value={
                      selectedDiagnosaNama
                        ? `${formData.referral_diag_code || ""} - ${selectedDiagnosaNama}`
                        : formData.referral_diag_code || ""
                    }
                    readOnly
                    disabled={isDisabled}
                    placeholder="Pilih kode diagnosa dari master SIMRS"
                    className={cn("h-8 pr-8 text-xs rounded-md cursor-pointer", isDisabled ? "bg-muted" : "bg-background")}
                    onClick={() => {
                      if (!isDisabled) setDiagnosaModalOpen(true);
                    }}
                  />
                  <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Kode Poli Rujukan</Label>
                <div className="relative w-full">
                  <Input
                    value={
                      selectedPoliNama
                        ? `${formData.referral_poli_code || ""} - ${selectedPoliNama}`
                        : formData.referral_poli_code || ""
                    }
                    readOnly
                    disabled={isDisabled || formData.referral_tipe_rujukan === "2"}
                    placeholder={formData.referral_tipe_rujukan === "2" ? "Kosong untuk tipe 2" : "Pilih dari list spesialistik BPJS"}
                    className={cn(
                      "h-8 pr-8 text-xs rounded-md cursor-pointer",
                      isDisabled || formData.referral_tipe_rujukan === "2" ? "bg-muted" : "bg-background"
                    )}
                    onClick={() => {
                      if (!(isDisabled || formData.referral_tipe_rujukan === "2")) setPoliModalOpen(true);
                    }}
                  />
                  <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>

              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium">Catatan Rujukan</Label>
                <Textarea
                  value={formData.referral_reason}
                  onChange={(e) => onFormChange("referral_reason", e.target.value)}
                  className="min-h-[60px] resize-y text-xs rounded-md"
                  placeholder="Catatan klinis rujukan"
                  disabled={isDisabled}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-8 text-xs"
                onClick={deleteReferral}
                disabled={isDisabled || bpjsSubmitting || !formData.referral_no_rujukan}
              >
                Hapus Rujukan BPJS
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                onClick={createOrUpdateBPJSReferral}
                disabled={isDisabled || bpjsSubmitting}
              >
                {bpjsSubmitting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                {formData.referral_no_rujukan ? "Update Rujukan BPJS" : "Buat Rujukan BPJS"}
              </Button>
            </div>
          </div>
        )}

        {referralMode === "bpjs_khusus" && (
          <div className="py-3 first:pt-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Rujukan Khusus BPJS
              </div>
              <Badge variant="outline" className="h-5 text-[10px]">Khusus</Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Nomor Rujukan Dasar</Label>
                <Input
                  value={formData.referral_no_rujukan || ""}
                  onChange={(e) => onFormChange("referral_no_rujukan", e.target.value)}
                  disabled={isDisabled}
                  placeholder="No rujukan dari V1/V2"
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Kode Diagnosis Khusus</Label>
                <Input
                  value={formData.referral_khusus_diagnosa_codes || ""}
                  onChange={(e) => onFormChange("referral_khusus_diagnosa_codes", e.target.value)}
                  disabled={isDisabled}
                  placeholder="Pisahkan dengan koma, contoh: primer;Z49.1,sekunder;I10"
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Kode Prosedur Khusus</Label>
                <Input
                  value={formData.referral_khusus_procedure_codes || ""}
                  onChange={(e) => onFormChange("referral_khusus_procedure_codes", e.target.value)}
                  disabled={isDisabled}
                  placeholder="Pisahkan dengan koma, contoh: 95.04,89.12"
                  className="h-8 text-xs rounded-md"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">ID Rujukan Khusus</Label>
                <Input
                  value={formData.referral_khusus_id || bpjsReferral?.khusus_id_rujukan || ""}
                  onChange={(e) => onFormChange("referral_khusus_id", e.target.value)}
                  disabled={isDisabled}
                  placeholder="Terisi setelah create jika tersedia"
                  className="h-8 text-xs rounded-md"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-8 text-xs"
                onClick={deleteRujukanKhusus}
                disabled={isDisabled || bpjsSubmitting || !formData.referral_khusus_id || !formData.referral_no_rujukan}
              >
                Hapus Rujukan Khusus
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                onClick={createRujukanKhusus}
                disabled={isDisabled || bpjsSubmitting}
              >
                {bpjsSubmitting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                Buat Rujukan Khusus
              </Button>
            </div>
          </div>
        )}

        {referralMode !== "manual" && (
          <div className="py-3 last:pb-1 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Ringkasan Klinis Rujukan
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium">Ringkasan Klinis</Label>
                <Textarea
                  placeholder="Diagnosis dan ringkasan kondisi klinis pasien..."
                  value={formData.referral_diagnosis}
                  onChange={(e) => onFormChange("referral_diagnosis", e.target.value)}
                  className="min-h-[68px] resize-y text-xs rounded-md"
                  disabled={isDisabled}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Terapi yang Sudah Diberikan</Label>
                <Textarea
                  placeholder="Terapi dan tindakan yang sudah dilakukan..."
                  value={formData.referral_therapy}
                  onChange={(e) => onFormChange("referral_therapy", e.target.value)}
                  className="min-h-[68px] resize-y text-xs rounded-md"
                  disabled={isDisabled}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Hasil Pemeriksaan Penunjang</Label>
                <Textarea
                  placeholder="Hasil lab, radiologi, atau pemeriksaan penunjang lainnya..."
                  value={formData.referral_lab_result}
                  onChange={(e) => onFormChange("referral_lab_result", e.target.value)}
                  className="min-h-[68px] resize-y text-xs rounded-md"
                  disabled={isDisabled}
                />
              </div>
            </div>
          </div>
        )}
      </DispositionSheetShell>

      <SearchModal
        open={diagnosaModalOpen}
        onOpenChange={setDiagnosaModalOpen}
        title="Cari Diagnosa Rujukan (SIMRS ICD-10)"
        placeholder="Ketik kode atau nama diagnosa..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Diagnosa" },
        ]}
        onSearch={searchReferralDiagnosa}
        onSelect={(item) => {
          setSelectedDiagnosaNama(item.nama || "");
          onFormChange("referral_diag_code", item.kode || "");
          onFormChange("referral_diagnosis", item.kode && item.nama ? `${item.kode} - ${item.nama}` : (item.kode || ""));
        }}
      />

      <SearchModal
        open={poliModalOpen}
        onOpenChange={setPoliModalOpen}
        title="Cari Kode Poli Rujukan (List Spesialistik BPJS)"
        placeholder="Ketik kode/nama spesialistik (opsional)..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Spesialistik" },
          { key: "kapasitas", label: "Kapasitas", width: "120px" },
          { key: "jumlah_rujukan", label: "Jml Rujukan", width: "140px" },
          { key: "persentase", label: "Persentase", width: "120px" },
        ]}
        minSearchLength={0}
        onSearch={searchReferralPoliSpesialistik}
        onSelect={(item) => {
          setSelectedPoliNama(item.nama || "");
          onFormChange("referral_poli_code", item.kode || "");
          onFormChange("referral_specialist", item.nama || "");
        }}
      />

      <SearchModal
        open={ppkSearchModalOpen}
        onOpenChange={setPpkSearchModalOpen}
        title="Cari Fasilitas Kesehatan (PPK BPJS)"
        placeholder="Ketik kode atau nama faskes..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Faskes" },
        ]}
        onSearch={async (keyword) => {
          try {
            const res = await vclaimApi.searchFaskes(keyword, formData.referral_faskes || "2");
            return res.data.data || [];
          } catch (e) {
            return [];
          }
        }}
        onSelect={(item) => {
          onFormChange("referral_ppk_code", item.kode || "");
          onFormChange("referral_facility", item.nama || "");
        }}
      />

      <Dialog open={ppkDialogOpen} onOpenChange={setPpkDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah PPK Baru</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 py-2">
            <div className="space-y-2">
              <Label>Kode BPJS</Label>
              <Input value={ppkForm.kode_bpjs} onChange={(e) => setPpkForm((prev) => ({ ...prev, kode_bpjs: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Nama PPK</Label>
              <Input value={ppkForm.nama} onChange={(e) => setPpkForm((prev) => ({ ...prev, nama: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Alamat</Label>
              <Input value={ppkForm.alamat} onChange={(e) => setPpkForm((prev) => ({ ...prev, alamat: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Telepon</Label>
              <Input value={ppkForm.telepon} onChange={(e) => setPpkForm((prev) => ({ ...prev, telepon: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPpkDialogOpen(false)} disabled={ppkSaving}>Batal</Button>
            <Button onClick={savePPK} disabled={ppkSaving}>
              {ppkSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Simpan PPK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Props for death drawer (meninggal)
interface DeathDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formData: DispositionFormData;
  onFormChange: (field: string, value: string | number | undefined) => void;
  onSubmit: () => void;
  saving: boolean;
  isDisabled: boolean;
  visitId?: number;
  patientData?: {
    nama_lengkap: string;
    no_rm: string;
  } | null;
  onNavigateToDeathCertificate?: () => void;
}

function formatDeathDateTimeLocal(raw?: string): string {
  if (!raw) return "";
  // Already YYYY-MM-DDTHH:mm
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return raw.slice(0, 16);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

function buildDeathCauseFromCert(cert: DeathCertificate): string {
  const parts: string[] = [];
  if (cert.primary_cause_name) {
    parts.push(cert.primary_cause_code ? `${cert.primary_cause_name} (${cert.primary_cause_code})` : cert.primary_cause_name);
  } else if (cert.primary_cause_code) {
    parts.push(cert.primary_cause_code);
  }
  if (cert.underlying_cause_name) {
    parts.push(`Penyebab dasar: ${cert.underlying_cause_name}${cert.underlying_cause_code ? ` (${cert.underlying_cause_code})` : ""}`);
  }
  if (parts.length === 0 && cert.notes) {
    parts.push(cert.notes);
  }
  return parts.join(" — ");
}

export function DeathDrawer({
  open,
  onOpenChange,
  formData,
  onFormChange,
  onSubmit,
  saving,
  isDisabled,
  visitId,
  patientData,
  onNavigateToDeathCertificate,
}: DeathDrawerProps) {
  const [loadingCert, setLoadingCert] = useState(false);
  const [deathCert, setDeathCert] = useState<DeathCertificate | null>(null);

  useEffect(() => {
    if (!open || !visitId) {
      return;
    }
    let cancelled = false;
    setLoadingCert(true);
    medicalRecordsApi
      .getDeathCertificates(visitId)
      .then((res) => {
        if (cancelled) return;
        const certs = res.data || [];
        if (certs.length > 0) {
          const latest = certs[0];
          setDeathCert(latest);
          const formattedTime = formatDeathDateTimeLocal(latest.death_datetime);
          if (formattedTime) {
            onFormChange("death_time", formattedTime);
          }
          const causeText = buildDeathCauseFromCert(latest);
          if (causeText) {
            onFormChange("death_cause", causeText);
          }
        } else {
          setDeathCert(null);
        }
      })
      .catch(() => {
        if (!cancelled) setDeathCert(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingCert(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, visitId]);

  const handleGoToDeathCertificate = () => {
    onOpenChange(false);
    onNavigateToDeathCertificate?.();
  };

  const missingDeathCert = Boolean(visitId) && !loadingCert && !deathCert;

  const footer = (
    <div className="flex w-full justify-end gap-2">
      <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">
        Batal
      </Button>
      {missingDeathCert && onNavigateToDeathCertificate ? (
        <Button size="sm" onClick={handleGoToDeathCertificate} className="h-8 text-xs">
          <FileText className="mr-1.5 h-3.5 w-3.5" />
          Buat Surat Kematian
        </Button>
      ) : (
        <Button
          size="sm"
          onClick={onSubmit}
          disabled={saving || isDisabled || loadingCert || missingDeathCert}
          className="h-8 text-xs"
        >
          {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
          Simpan
        </Button>
      )}
    </div>
  );

  return (
    <DispositionSheetShell
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Pasien Pulang"
      title="Dokumentasi Kematian"
      description="Catat waktu meninggal dan sebab klinis secara ringkas sebelum dokumen lanjutan dilengkapi di surat kematian."
      icon={FileText}
      metaLabel="DEATH"
      railTitle="Checklist Kematian"
      railDescription=""
      railPoints={[]}
      footer={footer}
      patientData={patientData}
      bodyClassName="mx-auto flex w-full max-w-[1320px] flex-col divide-y divide-border/70"
    >
      {/* Status Surat Kematian */}
      <div className="py-3 first:pt-1 space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Surat Keterangan Kematian
        </div>

        {loadingCert ? (
          <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Memeriksa surat keterangan kematian...</span>
          </div>
        ) : deathCert ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-emerald-500 bg-emerald-50/40 px-3 py-2 text-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Surat Kematian Tersedia — Data Diisi Otomatis</span>
                {deathCert.certificate_number && (
                  <Badge variant="outline" className="h-5 font-mono text-[10px]">
                    {deathCert.certificate_number}
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground">
                Waktu dan penyebab kematian telah diisi dari Surat Kematian.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => {
                const formattedTime = formatDeathDateTimeLocal(deathCert.death_datetime);
                if (formattedTime) onFormChange("death_time", formattedTime);
                const causeText = buildDeathCauseFromCert(deathCert);
                if (causeText) onFormChange("death_cause", causeText);
              }}
              disabled={isDisabled}
            >
              Terapkan Ulang
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-amber-500 bg-amber-50/60 px-3 py-2.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">Surat Keterangan Kematian Belum Dibuat</div>
                <p className="text-amber-800">
                  Silakan buat Surat Keterangan Kematian terlebih dahulu di tab <strong>Surat Kematian</strong> agar waktu dan penyebab kematian terisi otomatis.
                </p>
              </div>
            </div>
            {onNavigateToDeathCertificate && (
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs shrink-0"
                onClick={handleGoToDeathCertificate}
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                Buat Surat Kematian
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Data Kematian Dasar */}
      <div className="py-3 last:pb-1 space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Data Kematian Dasar
        </div>
        <div className="space-y-2.5">
          <div className="space-y-1">
            <Label className="text-xs font-medium">Waktu Kematian</Label>
            <Input
              type="datetime-local"
              value={formData.death_time}
              onChange={(e) => onFormChange("death_time", e.target.value)}
              disabled={isDisabled || missingDeathCert}
              className="h-8 text-xs rounded-md"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs font-medium">Penyebab Kematian</Label>
            <Textarea
              placeholder="Penyebab kematian pasien..."
              value={formData.death_cause}
              onChange={(e) => onFormChange("death_cause", e.target.value)}
              className="min-h-[80px] resize-y text-xs rounded-md"
              disabled={isDisabled || missingDeathCert}
            />
          </div>
        </div>
      </div>
    </DispositionSheetShell>
  );
}

// ============================================================
// OUTPATIENT TRANSFER DRAWER (UGD → Rawat Jalan)
// ============================================================

interface OutpatientTransferDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formData: DispositionFormData;
  onFormChange: (field: string, value: string | number | undefined) => void;
  onSubmit: () => void;
  saving: boolean;
  isDisabled: boolean;
  poliRooms: Room[];
  availableDoctors: AvailableDoctor[];
  loadingDoctors: boolean;
}

export function OutpatientTransferDrawer({
  open,
  onOpenChange,
  formData,
  onFormChange,
  onSubmit,
  saving,
  isDisabled,
  poliRooms,
  availableDoctors,
  loadingDoctors,
}: OutpatientTransferDrawerProps) {
  const footer = (
    <div className="flex w-full justify-end gap-3">
      <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-none border-border/70">
        Batal
      </Button>
      <Button
        onClick={onSubmit}
        disabled={saving || isDisabled || !(formData as any).outpatient_room_id || !(formData as any).outpatient_doctor_id}
        className="rounded-none"
      >
        {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
        Transfer ke Rawat Jalan
      </Button>
    </div>
  );

  return (
    <DispositionSheetShell
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Pasien Pulang"
      title="Transfer ke Rawat Jalan"
      description="Alihkan pasien dari UGD ke poli rawat jalan dengan pilihan poli dan dokter yang lebih jelas untuk petugas triase dan pendaftaran."
      icon={Hospital}
      metaLabel="TRANSFER"
      railTitle="Checklist Transfer"
      railDescription="Drawer transfer kini memakai rel panduan di kiri agar petugas tetap melihat konteks billing dan antrian sambil mengisi field yang sama."
      railPoints={[
        "Pilih poli tujuan lebih dulu agar daftar dokter yang muncul benar-benar relevan.",
        "Tentukan dokter tujuan sebelum catatan transfer ditulis agar ringkasan lebih akurat.",
        "Gunakan alasan rujuk dan catatan tambahan untuk menjelaskan konteks klinis perpindahan pasien.",
      ]}
      railStatus={(formData as any).outpatient_room_id && (formData as any).outpatient_doctor_id ? (
        <BPJSStatePanel
          tone="success"
          title="Transfer siap dikirim"
          description="Poli dan dokter sudah dipilih, sehingga antrian rawat jalan bisa dibuat otomatis setelah submit."
        />
      ) : undefined}
      footer={footer}
    >
      <Alert className="bg-blue-50 border-blue-200">
        <Send className="h-4 w-4 text-blue-600" />
        <AlertDescription className="text-blue-700">
          Pasien akan dipindahkan dari UGD ke poli rawat jalan.
          Pendaftaran dan billing tetap satu dengan <strong>biaya pendaftaran UGD</strong> dan <strong>biaya pendaftaran rawat jalan</strong>.
        </AlertDescription>
      </Alert>

      {/* Poli Selection */}
      <div className="space-y-2">
        <Label className="text-sm font-semibold">
          Poli Tujuan <span className="text-destructive">*</span>
        </Label>
        <Combobox
          options={poliRooms.map(r => ({ value: r.id.toString(), label: r.name }))}
          value={(formData as any).outpatient_room_id?.toString() || ""}
          onValueChange={(value) => {
            onFormChange("outpatient_room_id", value ? parseInt(value) : undefined);
            onFormChange("outpatient_doctor_id", undefined);
          }}
          placeholder="Pilih poli rawat jalan..."
          searchPlaceholder="Cari poli..."
          emptyText="Poli tidak ditemukan"
          disabled={isDisabled}
          className={BPJS_FIELD_CLASS}
        />
      </div>

      {/* Doctor Selection */}
      <div className="space-y-2">
        <Label className="text-sm font-semibold">
          Dokter <span className="text-destructive">*</span>
        </Label>
        {loadingDoctors ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground p-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Memuat jadwal dokter...</span>
          </div>
        ) : availableDoctors.length === 0 && (formData as any).outpatient_room_id ? (
          <Alert className="bg-amber-50 border-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-700">
              Tidak ada dokter yang praktik saat ini di poli yang dipilih.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {availableDoctors.map((doctor) => (
              <button
                key={doctor.employee_id}
                type="button"
                onClick={() => onFormChange("outpatient_doctor_id", doctor.employee_id)}
                disabled={isDisabled}
                className={cn(
                  "p-3 rounded-lg border-2 text-left transition-all",
                  (formData as any).outpatient_doctor_id === doctor.employee_id
                    ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                    : "border-muted hover:border-primary/50 hover:bg-muted/30"
                )}
              >
                <div className="font-medium text-sm">{doctor.employee_name}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Jam praktik: {doctor.start_time} - {doctor.end_time}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Transfer Reason */}
      <div className="space-y-2">
        <Label className="text-sm font-semibold">Alasan Rujuk</Label>
        <Textarea
          placeholder="Alasan pasien dirujuk ke rawat jalan..."
          value={(formData as any).transfer_reason || ""}
          onChange={(e) => onFormChange("transfer_reason", e.target.value)}
          className={DISPOSITION_TEXTAREA_CLASS}
          disabled={isDisabled}
        />
      </div>

      {/* Disposition Note */}
      <div className="space-y-2">
        <Label className="text-sm">Catatan Tambahan</Label>
        <Textarea
          placeholder="Catatan tambahan..."
          value={formData.disposition_note}
          onChange={(e) => onFormChange("disposition_note", e.target.value)}
          className={DISPOSITION_TEXTAREA_CLASS}
          disabled={isDisabled}
        />
      </div>

      {/* Summary */}
      {(formData as any).outpatient_room_id && (formData as any).outpatient_doctor_id && (
        <Alert className="bg-green-50 border-green-200">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertTitle className="text-green-700">Konfirmasi Transfer</AlertTitle>
          <AlertDescription className="text-green-600">
            Pasien akan dipindahkan ke{' '}
            <strong>{poliRooms.find(r => r.id === (formData as any).outpatient_room_id)?.name}</strong>
            {' '}dengan dokter{' '}
            <strong>{availableDoctors.find(d => d.employee_id === (formData as any).outpatient_doctor_id)?.employee_name}</strong>.
            <br />
            <span className="text-xs mt-1 block">Antrian rawat jalan akan dibuat otomatis.</span>
          </AlertDescription>
        </Alert>
      )}
    </DispositionSheetShell>
  );
}


