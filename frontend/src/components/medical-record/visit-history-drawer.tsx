import { useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  medicalRecordsApi,
  type PatientHistoryProfile,
  type PatientHistoryRegistrationGroup,
  type PatientHistorySupportOrder,
  type PatientHistoryVisitItem,
} from "@/lib/api/medical-records";
import { format } from "date-fns";
import { id as localeId } from "date-fns/locale";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  BedDouble,
  Calendar,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardList,
  Clock,
  ExternalLink,
  FileImage,
  FileText,
  FlaskConical,
  History,
  Loader2,
  Pill,
  RefreshCw,
  Search,
  Star,
  Stethoscope,
  Syringe,
  Tag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface VisitHistoryDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: number;
  currentVisitId: number;
  currentVisitType?: string;
  currentServiceType?: string;
  patientName?: string;
  onVisitSelect: (visitId: number) => void;
}

const VISIT_TYPE_LABELS: Record<string, string> = {
  outpatient: "Rawat Jalan",
  inpatient: "Rawat Inap",
  emergency: "UGD",
  lab: "Laboratorium",
  radiology: "Radiologi",
  pharmacy: "Farmasi",
  surgery: "Operasi",
  consultation: "Konsultasi",
  procedure: "Tindakan",
};

const TRIAGE_LEVEL_META: Record<string, { label: string; className: string }> = {
  "0": { label: "DOA / Hitam", className: "bg-neutral-900 text-white" },
  "1": { label: "Level 1 - Resusitasi (Merah)", className: "bg-red-600 text-white" },
  "2": { label: "Level 2 - Emergensi (Oranye)", className: "bg-orange-600 text-white" },
  "3": { label: "Level 3 - Urgensi (Kuning)", className: "bg-amber-500 text-neutral-950" },
  "4": { label: "Level 4 - Semi Urgensi (Hijau)", className: "bg-emerald-600 text-white" },
  "5": { label: "Level 5 - Non Urgensi (Biru)", className: "bg-sky-600 text-white" },
  merah: { label: "Merah (Gawat Darurat)", className: "bg-red-600 text-white" },
  kuning: { label: "Kuning (Urgent)", className: "bg-amber-500 text-neutral-950" },
  hijau: { label: "Hijau (Non Urgent)", className: "bg-emerald-600 text-white" },
  hitam: { label: "Hitam (Meninggal/DOA)", className: "bg-neutral-900 text-white" },
};

const DISPOSITION_LABELS: Record<string, string> = {
  pulang: "Pulang",
  rawat_inap: "Rawat Inap",
  rawat_jalan: "Alih Rawat Jalan",
  rujuk: "Rujuk Keluar",
  meninggal: "Meninggal",
  aps: "Pulang Atas Permintaan Sendiri",
  dod: "DOD (Death on Departure)",
};

const MEDICAL_ENUM_LABELS: Record<string, string> = {
  composmentis: "Compos Mentis",
  kendaraan_pribadi: "Kendaraan Pribadi",
  autoanamnesis: "Autoanamnesis",
  alloanamnesis: "Alloanamnesis",
  pulang_sehat: "Pulang Sehat",
  pindah_rs: "Pindah RS",
  belum_sembuh: "Belum Sembuh",
};

function formatMedicalEnumLabel(value?: string): string {
  if (!value) return "-";
  const trimmed = value.trim();
  if (!trimmed) return "-";
  const mapped = MEDICAL_ENUM_LABELS[trimmed.toLowerCase()];
  if (mapped) return mapped;
  if (trimmed.includes("_")) {
    return trimmed
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(" ");
  }
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

interface StructuredInfoItem {
  label: string;
  value?: string;
  danger?: boolean;
  colSpan2?: boolean;
}

function StructuredInfoGrid({
  items,
  colsClass = "sm:grid-cols-2 lg:grid-cols-3",
}: {
  items: StructuredInfoItem[];
  colsClass?: string;
}) {
  const visibleItems = items.filter((item) => Boolean(item.value && item.value.trim()));
  if (visibleItems.length === 0) return null;

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-x-5 gap-y-2.5 rounded-sm border bg-muted/15 px-3.5 py-2.5",
        colsClass
      )}
    >
      {visibleItems.map((item) => (
        <div key={item.label} className={cn("min-w-0", item.colSpan2 && "sm:col-span-2")}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {item.label}
          </p>
          <p
            className={cn(
              "mt-0.5 text-xs font-medium leading-snug break-words",
              item.danger ? "text-red-600" : "text-foreground"
            )}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

interface VitalMetricItem {
  label: string;
  value?: string;
}

function VitalMetricsGrid({ items }: { items: VitalMetricItem[] }) {
  const visibleItems = items.filter((item) => Boolean(item.value && item.value.trim()));
  if (visibleItems.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-4">
      {visibleItems.map((item) => (
        <div key={item.label} className="rounded-sm border bg-background px-2.5 py-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
            {item.label}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-foreground truncate" title={item.value}>
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function formatGenderLabel(jk?: string): string {
  if (!jk) return "-";
  const val = jk.trim().toUpperCase();
  if (val === "L" || val === "LAKI-LAKI") return "Laki-laki";
  if (val === "P" || val === "PEREMPUAN") return "Perempuan";
  return jk;
}

function formatAgeLabel(birthDateStr?: string): string {
  if (!birthDateStr) return "-";
  const birth = new Date(birthDateStr);
  if (Number.isNaN(birth.getTime())) return "-";
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? `${age} Thn` : "-";
}

function formatTimelineDate(dateStr?: string): string {
  if (!dateStr) return "-";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return "-";
  return format(parsed, "dd MMM yyyy, HH.mm", { locale: localeId });
}

function getVisitTypeLabel(visitType?: string, serviceType?: string): string {
  if (visitType && VISIT_TYPE_LABELS[visitType]) {
    return VISIT_TYPE_LABELS[visitType];
  }
  switch (serviceType) {
    case "rawat_inap":
      return "Rawat Inap";
    case "gawat_darurat":
      return "UGD";
    case "rawat_jalan":
      return "Rawat Jalan";
    default:
      return visitType || "-";
  }
}

function SupportOrderBreakdown({
  orders,
  type,
}: {
  orders: PatientHistorySupportOrder[];
  type: "lab" | "radiology";
}) {
  const totalItems = orders.reduce((acc, o) => acc + o.items.length, 0);
  const Icon = type === "lab" ? FlaskConical : FileImage;
  const heading = type === "lab" ? "Order Laboratorium" : "Order Radiologi";

  return (
    <div className="py-3.5 space-y-2.5">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {heading} ({totalItems} Pemeriksaan)
      </p>

      <div className="space-y-2.5">
        {orders.map((order, oIdx) => (
          <div key={`${order.order_number}-${oIdx}`} className="rounded-sm border bg-muted/15 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {order.order_number}
                </Badge>
                {order.room_name && (
                  <span className="font-medium text-foreground">{order.room_name}</span>
                )}
                {order.visit_number && (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    #{order.visit_number}
                  </span>
                )}
              </div>
              {order.order_date && (
                <span className="text-[11px] text-muted-foreground">
                  {formatTimelineDate(order.order_date)}
                </span>
              )}
            </div>

            {order.clinical_notes && (
              <p className="text-[11px] text-muted-foreground">
                <span className="font-medium">Indikasi / Catatan: </span>
                <span className="text-foreground">{order.clinical_notes}</span>
              </p>
            )}

            <div className="space-y-2">
              {order.items.map((item, idx) => (
                <div key={`${item.id}-${idx}`} className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {item.code && (
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {item.code}
                      </Badge>
                    )}
                    <span className="font-medium text-foreground">{item.name}</span>
                  </div>

                  {item.results && item.results.length > 0 && (
                    <div className="ml-2 grid grid-cols-1 gap-1 border-l-2 border-muted pl-3 text-[11px] sm:grid-cols-2">
                      {item.results.map((res, rIdx) => {
                        const isFlagged = res.flag && res.flag !== "normal";
                        return (
                          <div
                            key={rIdx}
                            className="flex items-baseline justify-between gap-2 rounded-sm bg-background px-2 py-1 border"
                          >
                            <span className="text-muted-foreground">{res.parameter_name}</span>
                            <span
                              className={cn(
                                "font-mono font-semibold",
                                isFlagged ? "text-red-600" : "text-foreground"
                              )}
                            >
                              {res.value}
                              {res.unit ? ` ${res.unit}` : ""}
                              {res.normal_range ? ` (N: ${res.normal_range})` : ""}
                              {isFlagged ? ` [${res.flag?.toUpperCase()}]` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {(order.result_summary || order.conclusion || order.suggestion) && (
              <div className="border-t pt-2 text-[11px] space-y-0.5 text-muted-foreground">
                {order.result_summary && (
                  <p>
                    <span className="font-medium">Hasil: </span>
                    <span className="text-foreground">{order.result_summary}</span>
                  </p>
                )}
                {order.conclusion && (
                  <p>
                    <span className="font-medium">Kesan: </span>
                    <span className="text-foreground">{order.conclusion}</span>
                  </p>
                )}
                {order.suggestion && (
                  <p>
                    <span className="font-medium">Saran: </span>
                    <span className="text-foreground">{order.suggestion}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ClinicalVisitSection({
  visit,
  showStageHeader,
  isCurrentVisit,
  onSelectVisit,
}: {
  visit: PatientHistoryVisitItem;
  showStageHeader: boolean;
  isCurrentVisit: boolean;
  onSelectVisit: (visitId: number) => void;
}) {
  const triage = visit.triage;
  const anamnesis = visit.anamnesis;
  const vitals = visit.vital_signs;
  const inpatient = visit.inpatient_info;
  const assessment = visit.assessment_plan;

  const hasAnamnesisDetails = Boolean(
    visit.chief_complaint ||
      anamnesis?.history_of_present_illness ||
      anamnesis?.past_medical_history ||
      anamnesis?.family_history ||
      anamnesis?.social_history ||
      anamnesis?.allergies ||
      anamnesis?.current_medications
  );

  const hasVitalDetails = Boolean(
    vitals?.blood_pressure ||
      vitals?.heart_rate ||
      vitals?.respiratory_rate ||
      vitals?.temperature ||
      vitals?.oxygen_saturation ||
      vitals?.weight ||
      vitals?.height ||
      vitals?.general_condition ||
      vitals?.consciousness
  );

  const triageLevelMeta = triage?.triage_level
    ? TRIAGE_LEVEL_META[triage.triage_level.toLowerCase()]
    : undefined;

  return (
    <div className="divide-y">
      {showStageHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/20 -mx-5 px-5 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary" className="rounded-sm text-[10px] font-bold uppercase">
              {getVisitTypeLabel(visit.visit_type, visit.service_type)}
            </Badge>
            <span className="font-semibold text-foreground">{visit.room_name}</span>
            <span className="font-mono text-[11px] text-muted-foreground">#{visit.visit_number}</span>
            <span className="text-[11px] text-muted-foreground">• {formatTimelineDate(visit.visit_date)}</span>
            {visit.doctor_name && visit.doctor_name !== "-" && (
              <span className="text-[11px] text-muted-foreground">• {visit.doctor_name}</span>
            )}
            {isCurrentVisit && (
              <Badge className="h-4 rounded-sm bg-emerald-600 px-1.5 text-[9px] font-bold uppercase text-white hover:bg-emerald-600">
                Aktif
              </Badge>
            )}
          </div>
          {!isCurrentVisit && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={() => onSelectVisit(visit.id)}
            >
              <ExternalLink className="mr-1 h-3 w-3" />
              Buka
            </Button>
          )}
        </div>
      )}

      {/* Triase UGD */}
      {triage && (
        <div className="py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              Triase UGD / Gawat Darurat
            </p>
            {triage.triage_level && (
              <Badge
                className={cn(
                  "rounded-sm text-[10px] font-semibold",
                  triageLevelMeta?.className || "bg-red-600 text-white"
                )}
              >
                {triageLevelMeta?.label || `Level ${triage.triage_level}`}
              </Badge>
            )}
          </div>

          <StructuredInfoGrid
            items={[
              {
                label: "Cara Datang",
                value: triage.arrival_mode
                  ? `${formatMedicalEnumLabel(triage.arrival_mode)}${triage.rujukan_dari ? ` (Rujukan: ${triage.rujukan_dari})` : ""}`
                  : undefined,
              },
              {
                label: "Keluhan Triase",
                value: triage.triage_complaint,
              },
              {
                label: "Kesadaran / GCS",
                value:
                  triage.consciousness || triage.gcs_e || triage.gcs_v || triage.gcs_m
                    ? `${triage.consciousness ? formatMedicalEnumLabel(triage.consciousness) : "-"}${triage.gcs_e || triage.gcs_v || triage.gcs_m ? ` (E${triage.gcs_e || 0} V${triage.gcs_v || 0} M${triage.gcs_m || 0})` : ""}`
                    : undefined,
              },
              {
                label: "Skala Nyeri",
                value:
                  typeof triage.pain_scale === "number" && triage.pain_scale > 0
                    ? `${triage.pain_scale} / 10${triage.pain_location ? ` (${formatMedicalEnumLabel(triage.pain_location)})` : ""}`
                    : undefined,
              },
              {
                label: "Penilaian Awal",
                value: triage.triage_assessment,
              },
              {
                label: "Tindakan Segera",
                value: triage.immediate_actions,
              },
            ]}
          />

          <VitalMetricsGrid
            items={[
              {
                label: "Airway",
                value: triage.airway ? formatMedicalEnumLabel(triage.airway) : undefined,
              },
              {
                label: "Breathing",
                value: triage.breathing
                  ? `${formatMedicalEnumLabel(triage.breathing)}${triage.breathing_rate ? ` (${triage.breathing_rate} x/mnt)` : ""}`
                  : undefined,
              },
              {
                label: "Circulation",
                value: triage.circulation
                  ? `${formatMedicalEnumLabel(triage.circulation)}${triage.akral ? ` • ${formatMedicalEnumLabel(triage.akral)}` : ""}${triage.crt ? ` • CRT ${triage.crt}` : ""}`
                  : undefined,
              },
              {
                label: "Tekanan Darah",
                value: triage.blood_pressure ? `${triage.blood_pressure} mmHg` : undefined,
              },
              {
                label: "Nadi",
                value: triage.heart_rate ? `${triage.heart_rate} x/mnt` : undefined,
              },
              {
                label: "Suhu Tubuh",
                value: triage.temperature ? `${triage.temperature} °C` : undefined,
              },
              {
                label: "Saturasi (SpO2)",
                value: triage.oxygen_saturation ? `${triage.oxygen_saturation}%` : undefined,
              },
            ]}
          />
        </div>
      )}

      {/* Anamnesa Awal & Tanda Vital */}
      {(hasAnamnesisDetails || hasVitalDetails) && (
        <div className="py-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              <Activity className="h-3.5 w-3.5" />
              Anamnesa Awal &amp; Tanda Vital
            </p>
            {anamnesis?.anamnesis_source && (
              <Badge variant="outline" className="rounded-sm text-[10px] font-normal">
                {formatMedicalEnumLabel(anamnesis.anamnesis_source)}
              </Badge>
            )}
          </div>

          {hasAnamnesisDetails && (
            <StructuredInfoGrid
              items={[
                { label: "Keluhan Utama", value: visit.chief_complaint },
                { label: "Riwayat Penyakit Sekarang", value: anamnesis?.history_of_present_illness },
                { label: "Riwayat Penyakit Dahulu", value: anamnesis?.past_medical_history },
                { label: "Riwayat Keluarga", value: anamnesis?.family_history },
                { label: "Riwayat Sosial", value: anamnesis?.social_history },
                { label: "Obat Rutin / Saat Ini", value: anamnesis?.current_medications },
                { label: "Alergi Tercatat", value: anamnesis?.allergies, danger: true },
              ]}
            />
          )}

          {vitals && hasVitalDetails && (
            <VitalMetricsGrid
              items={[
                {
                  label: "Keadaan Umum",
                  value: vitals.general_condition ? formatMedicalEnumLabel(vitals.general_condition) : undefined,
                },
                {
                  label: "Kesadaran",
                  value: vitals.consciousness ? formatMedicalEnumLabel(vitals.consciousness) : undefined,
                },
                {
                  label: "Tekanan Darah",
                  value: vitals.blood_pressure ? `${vitals.blood_pressure} mmHg` : undefined,
                },
                {
                  label: "Nadi",
                  value: vitals.heart_rate ? `${vitals.heart_rate} x/mnt` : undefined,
                },
                {
                  label: "Pernapasan (RR)",
                  value: vitals.respiratory_rate ? `${vitals.respiratory_rate} x/mnt` : undefined,
                },
                {
                  label: "Suhu Tubuh",
                  value: vitals.temperature ? `${vitals.temperature} °C` : undefined,
                },
                {
                  label: "Saturasi (SpO2)",
                  value: vitals.oxygen_saturation ? `${vitals.oxygen_saturation}%` : undefined,
                },
                {
                  label: "BB / TB",
                  value:
                    vitals.weight || vitals.height
                      ? `${vitals.weight || "-"} kg / ${vitals.height || "-"} cm`
                      : undefined,
                },
              ]}
            />
          )}
        </div>
      )}

      {/* Rawat Inap & CPPT */}
      {inpatient && (
        <div className="py-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400">
            <BedDouble className="h-3.5 w-3.5" />
            Rawat Inap &amp; Perkembangan (CPPT: {inpatient.cppt_count})
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {(inpatient.unit_name || inpatient.bed_number) && (
              <span>
                Bed:{" "}
                <strong className="text-foreground">
                  {[inpatient.unit_name, inpatient.bed_number ? `Bed ${inpatient.bed_number}` : ""]
                    .filter(Boolean)
                    .join(" - ")}
                </strong>
              </span>
            )}
            {inpatient.inpatient_class && (
              <span>
                Kelas: <strong className="text-foreground uppercase">{inpatient.inpatient_class}</strong>
              </span>
            )}
            {inpatient.admission_time && (
              <span>
                Masuk: <strong className="text-foreground">{formatTimelineDate(inpatient.admission_time)}</strong>
              </span>
            )}
            {inpatient.discharge_time && (
              <span>
                Keluar: <strong className="text-foreground">{formatTimelineDate(inpatient.discharge_time)}</strong>
              </span>
            )}
          </div>
          {inpatient.recent_cppt && inpatient.recent_cppt.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {inpatient.recent_cppt.map((cppt) => (
                <div key={cppt.id} className="rounded-sm border bg-muted/20 p-2 text-xs space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span className="font-semibold uppercase">{cppt.profession}</span>
                    <span>{formatTimelineDate(cppt.record_date)}</span>
                  </div>
                  {cppt.subjective && <p><span className="text-muted-foreground">S:</span> {cppt.subjective}</p>}
                  {cppt.objective && <p><span className="text-muted-foreground">O:</span> {cppt.objective}</p>}
                  {cppt.assessment && <p><span className="text-muted-foreground">A:</span> {cppt.assessment}</p>}
                  {cppt.plan && <p><span className="text-muted-foreground">P:</span> {cppt.plan}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Diagnosis Pasien */}
      <div className="py-3.5 space-y-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          <Tag className="h-3.5 w-3.5" />
          Diagnosis Pasien
        </p>
        {visit.diagnoses.length > 0 ? (
          <div className="space-y-1.5">
            {visit.diagnoses.map((dx) => (
              <div key={dx.id} className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {dx.icd10_code}
                </Badge>
                <span className="font-medium text-foreground">{dx.icd10_name}</span>
                {dx.diagnosis_type && (
                  <Badge variant="secondary" className="text-[10px]">
                    {dx.diagnosis_type === "primary"
                      ? "Primer"
                      : dx.diagnosis_type === "secondary"
                        ? "Sekunder"
                        : dx.diagnosis_type}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">
            Belum ada entri diagnosis tercatat.
          </p>
        )}
      </div>

      {/* Tindakan Medis Langsung */}
      {visit.procedures.length > 0 && (
        <div className="py-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <Syringe className="h-3.5 w-3.5" />
            Tindakan Medis / Prosedur ({visit.procedures.length} Tindakan)
          </p>
          <div className="space-y-1.5">
            {visit.procedures.map((proc, idx) => (
              <div key={`${proc.source}-${proc.id}-${idx}`} className="flex flex-wrap items-center gap-2 text-xs">
                {proc.code && (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {proc.code}
                  </Badge>
                )}
                <span className="text-foreground">{proc.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rencana & Disposisi */}
      {assessment && (
        <div className="py-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <ClipboardList className="h-3.5 w-3.5" />
            Rencana Terapi &amp; Disposisi
          </p>
          <StructuredInfoGrid
            items={[
              { label: "Kesan Klinis", value: assessment.clinical_assessment },
              { label: "Prognosis", value: assessment.prognosis },
              { label: "Rencana Terapi", value: assessment.treatment_plan },
              {
                label: "Tindak Lanjut / Disposisi",
                value: assessment.disposition_type
                  ? `${DISPOSITION_LABELS[assessment.disposition_type] || formatMedicalEnumLabel(assessment.disposition_type)}${assessment.referral_facility ? ` ke ${assessment.referral_facility}` : ""}${assessment.discharge_status ? ` (${formatMedicalEnumLabel(assessment.discharge_status)})` : ""}`
                  : undefined,
              },
            ]}
          />
        </div>
      )}

      {/* Surat Medis Yang Diterbitkan */}
      {visit.medical_letters.length > 0 && (
        <div className="py-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            <FileText className="h-3.5 w-3.5" />
            Surat Medis Yang Diterbitkan
          </p>
          <div className="flex flex-wrap gap-2">
            {visit.medical_letters.map((letter, idx) => (
              <Badge
                key={`${letter.type}-${idx}`}
                variant="outline"
                className="rounded-sm bg-muted/20 px-2.5 py-1 text-xs font-semibold"
              >
                {letter.label}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function VisitHistoryDrawer({
  open,
  onOpenChange,
  patientId,
  currentVisitId,
  patientName,
  onVisitSelect,
}: VisitHistoryDrawerProps) {
  const [profile, setProfile] = useState<PatientHistoryProfile | null>(null);
  const [registrations, setRegistrations] = useState<PatientHistoryRegistrationGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUnit, setSelectedUnit] = useState("all");
  const [expandedRegIds, setExpandedRegIds] = useState<Set<number>>(new Set());

  const loadHistory = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const response = await medicalRecordsApi.getPatientHistory(patientId);
      const data = response.data;
      const groups = data.registrations || [];
      setProfile(data.patient || null);
      setRegistrations(groups);

      const initialExpanded = new Set<number>();
      const activeGroup = groups.find((g) => g.visit_ids.includes(currentVisitId));
      if (activeGroup) {
        initialExpanded.add(activeGroup.id);
      } else if (groups.length > 0) {
        initialExpanded.add(groups[0].id);
      }
      setExpandedRegIds(initialExpanded);
    } catch (error) {
      console.error("Failed to load patient medical history:", error);
      setRegistrations([]);
    } finally {
      setLoading(false);
    }
  }, [patientId, currentVisitId]);

  useEffect(() => {
    if (open && patientId) {
      setSearchQuery("");
      setSelectedUnit("all");
      void loadHistory();
    }
  }, [open, patientId, loadHistory]);

  const unitOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const reg of registrations) {
      const unitSet = new Set<string>();
      for (const t of reg.transitions) {
        if (t.room_name) unitSet.add(t.room_name);
      }
      for (const lo of reg.lab_orders) {
        if (lo.room_name) unitSet.add(lo.room_name);
      }
      for (const ro of reg.radiology_orders) {
        if (ro.room_name) unitSet.add(ro.room_name);
      }
      for (const po of reg.pharmacy_orders) {
        if (po.room_name) unitSet.add(po.room_name);
      }
      if (unitSet.size === 0 && reg.destination_room) {
        unitSet.add(reg.destination_room);
      }
      for (const unit of unitSet) {
        counts.set(unit, (counts.get(unit) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (selectedUnit !== "all") {
        const matchesUnit =
          reg.destination_room === selectedUnit ||
          reg.transitions.some((t) => t.room_name === selectedUnit) ||
          reg.lab_orders.some((o) => o.room_name === selectedUnit) ||
          reg.radiology_orders.some((o) => o.room_name === selectedUnit) ||
          reg.pharmacy_orders.some((o) => o.room_name === selectedUnit);
        if (!matchesUnit) return false;
      }

      if (!q) return true;

      const haystack = [
        reg.registration_number,
        reg.destination_room,
        reg.doctor_name,
        ...reg.transitions.flatMap((t) => [
          t.visit_number,
          t.room_name,
          t.doctor_name,
          getVisitTypeLabel(t.visit_type, t.service_type),
        ]),
        ...reg.clinical_visits.flatMap((v) => [
          v.visit_number,
          v.room_name,
          v.doctor_name,
          v.chief_complaint,
          v.anamnesis?.history_of_present_illness,
          v.anamnesis?.past_medical_history,
          v.anamnesis?.allergies,
          v.triage?.triage_complaint,
          v.triage?.triage_assessment,
          v.triage?.immediate_actions,
          v.assessment_plan?.clinical_assessment,
          v.assessment_plan?.treatment_plan,
          ...(v.inpatient_info?.recent_cppt || []).flatMap((c) => [c.subjective, c.objective, c.assessment, c.plan]),
          ...v.diagnoses.flatMap((d) => [d.icd10_code, d.icd10_name]),
          ...v.procedures.flatMap((p) => [p.code, p.name]),
          ...v.medical_letters.map((l) => l.label),
        ]),
        ...[...reg.lab_orders, ...reg.radiology_orders].flatMap((o) => [
          o.order_number,
          o.room_name,
          o.result_summary,
          o.conclusion,
          o.suggestion,
          ...o.items.flatMap((p) => [
            p.code,
            p.name,
            ...(p.results || []).flatMap((r) => [r.parameter_name, r.value]),
          ]),
        ]),
        ...reg.pharmacy_orders.flatMap((po) => [
          po.order_number,
          po.room_name,
          ...po.items.flatMap((m) => [m.name, m.dosage, m.frequency, m.instructions]),
        ]),
        ...(reg.medication_timesheets || []).flatMap((ts) => [
          ts.medicine_name,
          ts.dosage,
          ts.frequency,
          ts.instructions,
          ...ts.entries.flatMap((e) => [e.status, e.reason_detail, e.notes]),
        ]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [registrations, selectedUnit, searchQuery]);

  const toggleExpand = (regId: number) => {
    setExpandedRegIds((prev) => {
      const next = new Set(prev);
      if (next.has(regId)) {
        next.delete(regId);
      } else {
        next.add(regId);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedRegIds(new Set(filteredRegistrations.map((r) => r.id)));
  };

  const handleCollapseAll = () => {
    setExpandedRegIds(new Set());
  };

  const handleSelectVisit = (visitId: number) => {
    onVisitSelect(visitId);
    onOpenChange(false);
  };

  const displayName = profile?.nama_lengkap || patientName || "-";
  const displayNoRm = profile?.no_rm || "-";
  const displayGenderAge = `${formatGenderLabel(profile?.jenis_kelamin)}, ${formatAgeLabel(profile?.tanggal_lahir)}`;
  const displayNik = profile?.nik || "-";
  const displayBloodType =
    profile?.golongan_darah && profile.golongan_darah !== "Tidak Diketahui"
      ? profile.golongan_darah
      : "-";
  const allergies = profile?.allergies || [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-screen max-w-[100vw] flex-col gap-0 p-0 sm:w-[82vw] sm:max-w-[82vw] bg-[var(--subtle)] border-l border-[var(--line)]"
      >
        {/* Top Drawer Header */}
        <SheetHeader className="border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 space-y-0 shrink-0 text-left">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <History className="h-4 w-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight">
                    Riwayat Rekam Medis Pasien
                  </SheetTitle>
                  <Badge variant="outline" className="h-4 rounded-[4px] px-1.5 font-mono text-[10px] font-semibold">
                    RM {displayNoRm}
                  </Badge>
                  <Badge variant="info" className="h-4 rounded-[4px] px-1.5 font-mono text-[10px]">
                    {registrations.length} Pendaftaran
                  </Badge>
                </div>
                <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  Arsip longitudinal per nomor pendaftaran mencakup rawat jalan, UGD, rawat inap, order, dan terapi.
                </SheetDescription>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] px-3 text-xs shrink-0"
              onClick={() => void loadHistory()}
              disabled={loading}
            >
              <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", loading && "animate-spin")} />
              Segarkan
            </Button>
          </div>
        </SheetHeader>

        {/* Patient Info Strip */}
        <div className="grid grid-cols-2 gap-4 border-b border-[var(--line)] bg-[var(--rail)] px-5 py-2.5 sm:grid-cols-6 shrink-0">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Nama Pasien
            </p>
            <p className="mt-0.5 text-xs font-semibold text-foreground break-words" title={displayName}>
              {displayName}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Gender / Usia
            </p>
            <p className="mt-0.5 text-xs font-medium text-foreground">
              {displayGenderAge}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              NIK
            </p>
            <p className="mt-0.5 font-mono text-xs font-medium text-foreground break-all">
              {displayNik}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Gol. Darah
            </p>
            <p className="mt-0.5 text-xs font-medium text-foreground">
              {displayBloodType}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-2 min-w-0">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-red-600">
              <AlertCircle className={cn("h-3 w-3 shrink-0", allergies.length > 0 && "animate-pulse")} />
              Riwayat Alergi
            </p>
            {allergies.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {allergies.map((allergy, idx) => (
                  <Badge
                    key={`${allergy}-${idx}`}
                    variant="destructive"
                    className="h-auto rounded-sm px-2 py-0.5 text-left text-[11px] font-semibold leading-snug whitespace-normal break-words animate-allergy-blink"
                  >
                    {allergy}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tidak ada riwayat alergi
              </p>
            )}
          </div>
        </div>

        {/* Search, Unit Filter & Expand Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-background px-6 py-3 shrink-0">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari no. daftar, diagnosis, lab, radiologi, obat, dokter..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              aria-label="Filter Poli atau Unit"
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">Semua Unit ({registrations.length})</option>
              {unitOptions.map((unit) => (
                <option key={unit.name} value={unit.name}>
                  {unit.name} ({unit.count})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={handleExpandAll}
              disabled={filteredRegistrations.length === 0}
            >
              <ChevronsUpDown className="mr-1 h-3.5 w-3.5" />
              Buka Semua
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={handleCollapseAll}
              disabled={filteredRegistrations.length === 0}
            >
              <ChevronsDownUp className="mr-1 h-3.5 w-3.5" />
              Tutup Semua
            </Button>
          </div>
        </div>

        {/* Registration-Grouped Timeline Content */}
        <ScrollArea className="flex-1 bg-muted/5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-20 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-xs">Memuat riwayat rekam medis pasien...</p>
            </div>
          ) : filteredRegistrations.length === 0 ? (
            <div className="py-20 text-center text-xs text-muted-foreground">
              {registrations.length === 0
                ? "Belum ada riwayat pendaftaran tercatat untuk pasien ini."
                : "Tidak ada riwayat pendaftaran yang cocok dengan filter pencarian."}
            </div>
          ) : (
            <div className="px-6 py-5">
              <div className="relative pl-8">
                {/* Vertical timeline connector */}
                <span className="pointer-events-none absolute bottom-4 left-[11px] top-3 w-px bg-border" />

                <div className="space-y-4">
                  {filteredRegistrations.map((reg) => {
                    const containsCurrent = reg.visit_ids.includes(currentVisitId);
                    const isExpanded = expandedRegIds.has(reg.id);
                    const primaryDate = reg.transitions[0]?.visit_date || reg.registration_date;
                    const primaryVisitId = reg.transitions[0]?.visit_id || reg.visit_ids[0];
                    const totalMedItems = reg.pharmacy_orders.reduce((acc, o) => acc + o.items.length, 0);
                    const totalLabItems = reg.lab_orders.reduce((acc, o) => acc + o.items.length, 0);
                    const totalRadItems = reg.radiology_orders.reduce((acc, o) => acc + o.items.length, 0);

                    return (
                      <div key={reg.id} className="relative">
                        {/* Timeline Marker */}
                        <div className="absolute -left-8 top-3.5 flex items-center justify-center">
                          {containsCurrent ? (
                            <span className="flex h-6 w-6 items-center justify-center rounded-sm bg-foreground text-background shadow-sm">
                              <Star className="h-3 w-3 fill-current" />
                            </span>
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-sm border bg-background text-muted-foreground">
                              <span className="h-2 w-2 rounded-full bg-muted-foreground/60" />
                            </span>
                          )}
                        </div>

                        {/* Registration Card */}
                        <div
                          className={cn(
                            "rounded-sm border bg-card transition-colors",
                            containsCurrent ? "border-border shadow-sm" : "border-border"
                          )}
                        >
                          {/* Registration Card Header */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => toggleExpand(reg.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                toggleExpand(reg.id);
                              }
                            }}
                            className="flex w-full cursor-pointer items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-muted/20"
                          >
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
                                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                                  {formatTimelineDate(primaryDate)}
                                </span>
                                <Badge variant="outline" className="h-5 rounded-sm font-mono text-[10px] font-semibold">
                                  #{reg.registration_number}
                                </Badge>

                                {/* Flow of clinical units (e.g. Poli Umum -> UGD -> Rawat Inap) */}
                                <div className="flex flex-wrap items-center gap-1">
                                  {reg.transitions.map((t, idx) => (
                                    <span key={t.visit_id} className="inline-flex items-center gap-1">
                                      {idx > 0 && <ArrowRight className="h-3 w-3 text-muted-foreground" />}
                                      <Badge variant="secondary" className="h-5 rounded-sm text-[10px] font-semibold">
                                        {t.room_name}
                                      </Badge>
                                    </span>
                                  ))}
                                </div>

                                {totalLabItems > 0 && (
                                  <Badge variant="outline" className="h-5 rounded-sm text-[10px]">
                                    Lab ({totalLabItems})
                                  </Badge>
                                )}
                                {totalRadItems > 0 && (
                                  <Badge variant="outline" className="h-5 rounded-sm text-[10px]">
                                    Radiologi ({totalRadItems})
                                  </Badge>
                                )}
                                {totalMedItems > 0 && (
                                  <Badge variant="outline" className="h-5 rounded-sm text-[10px]">
                                    Obat ({totalMedItems})
                                  </Badge>
                                )}

                                {containsCurrent && (
                                  <Badge className="h-5 rounded-sm bg-emerald-600 text-[10px] font-bold uppercase tracking-wide text-white hover:bg-emerald-600">
                                    Kunjungan Ini
                                  </Badge>
                                )}
                              </div>

                              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                <Stethoscope className="h-3.5 w-3.5 shrink-0" />
                                <span>{reg.doctor_name || "-"}</span>
                                <span>•</span>
                                <span>Penjamin: {reg.payment_method || "-"}</span>
                                {reg.queue_number && (
                                  <>
                                    <span>•</span>
                                    <span>Antrian #{reg.queue_number}</span>
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 pt-0.5">
                              {!containsCurrent && primaryVisitId && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectVisit(primaryVisitId);
                                  }}
                                >
                                  <ExternalLink className="mr-1 h-3 w-3" />
                                  Buka
                                </Button>
                              )}
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                          </div>

                          {/* Expanded Registration Details */}
                          {isExpanded && (
                            <div className="divide-y border-t px-5">
                              {/* Alur Perpindahan Kunjungan (muncul bila ada pindah/lanjutan unit, mis. Rajal -> Ranap, UGD -> Ranap, Rajal <-> UGD) */}
                              {reg.transitions.length > 1 && (
                                <div className="py-3.5 space-y-2">
                                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    Alur Perpindahan Unit ({reg.transitions.length} Tahap)
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {reg.transitions.map((t, idx) => {
                                      const isCurr = t.visit_id === currentVisitId;
                                      return (
                                        <div key={t.visit_id} className="flex items-center gap-2">
                                          {idx > 0 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
                                          <div
                                            className={cn(
                                              "flex items-center gap-2 rounded-sm border px-2.5 py-1.5 text-xs",
                                              isCurr ? "border-emerald-600/50 bg-emerald-50/40 dark:bg-emerald-950/20" : "bg-muted/20"
                                            )}
                                          >
                                            <div>
                                              <p className="font-semibold text-foreground">
                                                {getVisitTypeLabel(t.visit_type, t.service_type)} • {t.room_name}
                                              </p>
                                              <p className="text-[10px] text-muted-foreground">
                                                <span className="font-mono">#{t.visit_number}</span>
                                                {t.doctor_name ? ` • ${t.doctor_name}` : ""}
                                              </p>
                                            </div>
                                            {!isCurr && (
                                              <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 px-1.5 text-[10px]"
                                                onClick={() => handleSelectVisit(t.visit_id)}
                                              >
                                                Buka
                                              </Button>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Clinical Visit Stages (chronological: Poli -> UGD -> Rawat Inap) */}
                              {reg.clinical_visits.map((visit) => (
                                <ClinicalVisitSection
                                  key={visit.id}
                                  visit={visit}
                                  showStageHeader={reg.clinical_visits.length > 1}
                                  isCurrentVisit={visit.id === currentVisitId}
                                  onSelectVisit={handleSelectVisit}
                                />
                              ))}

                              {/* Order Laboratorium Breakdown */}
                              {reg.lab_orders.length > 0 && (
                                <SupportOrderBreakdown orders={reg.lab_orders} type="lab" />
                              )}

                              {/* Order Radiologi Breakdown */}
                              {reg.radiology_orders.length > 0 && (
                                <SupportOrderBreakdown orders={reg.radiology_orders} type="radiology" />
                              )}

                              {/* Terapi & Order Obat Breakdown */}
                              <div className="py-3.5 space-y-2.5">
                                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                  <Pill className="h-3.5 w-3.5" />
                                  Terapi &amp; Order Obat ({totalMedItems} Item)
                                </p>
                                {reg.pharmacy_orders.length > 0 ? (
                                  <div className="space-y-2.5">
                                    {reg.pharmacy_orders.map((order, oIdx) => (
                                      <div key={`${order.order_number}-${oIdx}`} className="rounded-sm border bg-muted/15 p-3 space-y-2">
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <Badge variant="outline" className="font-mono text-[10px]">
                                              {order.order_number}
                                            </Badge>
                                            {order.room_name && (
                                              <span className="font-medium text-foreground">{order.room_name}</span>
                                            )}
                                            {order.prescription_type && (
                                              <Badge variant="secondary" className="text-[10px]">
                                                {order.prescription_type}
                                              </Badge>
                                            )}
                                          </div>
                                          {order.order_date && (
                                            <span className="text-[11px] text-muted-foreground">
                                              {formatTimelineDate(order.order_date)}
                                            </span>
                                          )}
                                        </div>

                                        <div className="space-y-1.5">
                                          {order.items.map((med, idx) => {
                                            const signa = [med.dosage, med.frequency, med.route, med.duration, med.instructions]
                                              .filter(Boolean)
                                              .join(" • ");
                                            return (
                                              <div
                                                key={`${med.id}-${idx}`}
                                                className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                                              >
                                                <div>
                                                  <span className="font-medium text-foreground">{med.name}</span>
                                                  {signa && (
                                                    <span className="ml-2 text-muted-foreground">({signa})</span>
                                                  )}
                                                </div>
                                                <span className="font-mono text-[11px] text-muted-foreground">
                                                  {med.quantity} {med.unit || ""}
                                                </span>
                                              </div>
                                            );
                                          })}
                                        </div>

                                        {order.notes && (
                                          <p className="border-t pt-1.5 text-[11px] text-muted-foreground">
                                            <span className="font-medium">Catatan Resep: </span>
                                            <span className="text-foreground">{order.notes}</span>
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs italic text-muted-foreground">
                                    Tidak ada resep obat pada pendaftaran ini.
                                  </p>
                                )}
                              </div>

                              {(reg.medication_timesheets || []).length > 0 && (
                                <div className="space-y-2.5 pt-2 border-t">
                                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                    <Clock className="h-3.5 w-3.5" />
                                    Timesheet Pemberian Obat ({(reg.medication_timesheets || []).length} Item)
                                  </p>
                                  <div className="space-y-2">
                                    {(reg.medication_timesheets || []).map((ts) => {
                                      const tsSigna = [ts.dosage, ts.frequency, ts.instructions].filter(Boolean).join(" • ");
                                      const statusLabelMap: Record<string, string> = {
                                        given: "Diberikan",
                                        held: "Ditunda",
                                        skipped: "Dilewati",
                                        refused: "Menolak",
                                        unavailable: "Tdk Tersedia",
                                        stopped: "Stop",
                                        scheduled: "Dijadwalkan",
                                      };
                                      return (
                                        <div key={ts.id} className="rounded-sm border bg-muted/15 p-3 space-y-2">
                                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                                            <div>
                                              <span className="font-medium text-foreground">{ts.medicine_name}</span>
                                              {tsSigna && (
                                                <span className="ml-2 text-muted-foreground">({tsSigna})</span>
                                              )}
                                            </div>
                                            <span className="font-mono text-[11px] text-muted-foreground">
                                              {ts.quantity} {ts.unit || ""}
                                            </span>
                                          </div>
                                          {ts.entries.length > 0 ? (
                                            <div className="flex flex-wrap gap-1.5 pt-1 border-t">
                                              {ts.entries.map((entry) => {
                                                const timeStr = entry.scheduled_at
                                                  ? new Date(entry.scheduled_at).toLocaleString("id-ID", {
                                                      day: "2-digit",
                                                      month: "2-digit",
                                                      hour: "2-digit",
                                                      minute: "2-digit",
                                                    })
                                                  : "-";
                                                return (
                                                  <Badge
                                                    key={entry.id}
                                                    variant={entry.status === "given" ? "default" : entry.status === "stopped" ? "destructive" : "outline"}
                                                    className="text-[10px] font-normal"
                                                  >
                                                    {timeStr}: {statusLabelMap[entry.status] || entry.status}
                                                  </Badge>
                                                );
                                              })}
                                            </div>
                                          ) : (
                                            <p className="text-[11px] italic text-muted-foreground">
                                              Belum ada catatan jam pemberian.
                                            </p>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
