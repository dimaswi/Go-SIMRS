import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertCircle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  FileText,
  Loader2,
  RefreshCw,
  Send,
  TestTube,
  XCircle,
} from "lucide-react";

export interface EncounterResourceItem {
  id?: number;
  icd10_code?: string;
  icd10_name?: string;
  code?: string;
  name?: string;
  medicine_name?: string;
  quantity?: number;
  dispensed_qty?: number;
  unit?: string;
  dosage?: string;
  dispensed_by?: string;
  reviewed_by?: string;
  order_number?: string;
  type?: string;
  type_display?: string;
  data_exists?: boolean;
  can_send?: boolean;
  status?: string;
  sent?: boolean;
  value?: number | string;
  snomed_code?: string;
  snomed_display?: string;
  category?: string;
  criticality?: string;
  procedure_type?: string;
  has_loinc_mapping?: boolean;
  loinc_code?: string;
  loinc_display?: string;
  has_specimen_mapping?: boolean;
  servicerequest_sent?: boolean;
  servicerequest_id?: string;
  specimen_sent?: boolean;
  specimen_id?: string;
  diagnosticreport_sent?: boolean;
  diagnosticreport_id?: string;
  can_send_servicerequest?: boolean;
  can_send_specimen?: boolean;
  can_send_diagnosticreport?: boolean;
  can_send_all?: boolean;
  source?: string;
  source_display?: string;
  description?: string;
  plan?: string;
  instruction?: string;
  profession?: string;
  record_date?: string;
  created_by?: string;
  follow_up_date?: string;
  disposition_type?: string;
  discharge_condition?: string;
}

export interface EncounterResource {
  resource: string;
  description: string;
  required?: boolean;
  category?: string;
  sent?: boolean;
  all_sent?: boolean;
  sent_count?: number;
  total?: number;
  available?: boolean;
  count?: number;
  prerequisites?: string[];
  note?: string;
  items?: string[] | EncounterResourceItem[];
}

export interface EncounterStatusData {
  summary: {
    visit_id?: number;
    visit_number: string;
    patient_name: string;
    status: string;
    completion_percentage: number;
    sent_required: number;
    required_resources: number;
    ready_to_send?: boolean;
  };
  prerequisites: {
    patient_ihs: boolean;
    practitioner_ihs: boolean;
    location_id: boolean;
  };
  resources: EncounterResource[];
  next_steps?: string[];
}

interface SatuSehatEncounterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  statusData: EncounterStatusData | null;
  sending: string | null;
  onRefreshStatus: (visitId: number) => void;
  onSendEncounter: (visitId: number) => void;
  onSendVitalSigns: (visitId: number) => void;
  onSendProcedure: (itemId: number, visitId: number) => void;
  onSendMedicationRequest: (itemId: number, visitId: number) => void;
  onSendMedicationDispense: (itemId: number, visitId: number) => void;
  onSendQuestionnaireResponse: (itemId: number, visitId: number) => void;
  onSendMedicationAdministration: (itemId: number, visitId: number) => void;
  onSendComposition: (visitId: number) => void;
  onSendClinicalImpression: (
    visitId: number,
    type: "history" | "rationale" | "prognosis" | "triage"
  ) => void;
  onSendAllergy: (allergyId: number, visitId: number) => void;
  onSendAllAllergies: (visitId: number) => void;
  onSendMedicationStatement: (itemId: number, visitId: number) => void;
  onSendCarePlan: (
    itemId: number,
    source: "cppt" | "disposition" | "assessment",
    visitId: number
  ) => void;
  onSendAllLabResources: (itemId: number, visitId: number) => void;
}

type FilterMode = "all" | "pending" | "sent" | "empty";

interface WorkflowStage {
  id: string;
  step: string;
  title: string;
  resources: string[];
}

const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    id: "core",
    step: "01",
    title: "Kunjungan & Asesmen Inti",
    resources: ["Encounter", "Condition", "Observation", "ClinicalImpression"],
  },
  {
    id: "clinical",
    step: "02",
    title: "Tindakan, Lab & Alergi",
    resources: ["Procedure", "Lab/Radiology", "AllergyIntolerance"],
  },
  {
    id: "pharmacy",
    step: "03",
    title: "Farmasi & Obat",
    resources: [
      "MedicationRequest",
      "QuestionnaireResponse",
      "MedicationDispense",
      "MedicationAdministration",
      "MedicationStatement",
    ],
  },
  {
    id: "summary",
    step: "04",
    title: "Rencana & Resume Medis",
    resources: ["CarePlan", "Composition"],
  },
];

const RESOURCE_LABELS: Record<string, string> = {
  Encounter: "Kunjungan",
  Condition: "Diagnosis",
  Observation: "Tanda Vital",
  ClinicalImpression: "Asesmen Klinis",
  Procedure: "Tindakan",
  "Lab/Radiology": "Lab & Radiologi",
  AllergyIntolerance: "Alergi Pasien",
  MedicationRequest: "Resep Obat",
  QuestionnaireResponse: "Telaah Resep",
  MedicationDispense: "Penyerahan Obat",
  MedicationAdministration: "Pemberian Obat",
  MedicationStatement: "Riwayat Obat",
  CarePlan: "Rencana Perawatan",
  Composition: "Resume Medis",
};

function getResourceKey(r: EncounterResource, idx: number): string {
  return `${r.resource}-${r.category || idx}`;
}

function classifyResource(r: EncounterResource): "sent" | "pending" | "empty" {
  if (r.sent === true || r.all_sent === true) return "sent";
  if (r.available === false) return "empty";
  if (r.total !== undefined && r.total === 0 && r.sent === undefined) return "empty";
  return "pending";
}

export function SatuSehatEncounterDrawer({
  open,
  onOpenChange,
  loading,
  statusData,
  sending,
  onRefreshStatus,
  onSendEncounter,
  onSendVitalSigns,
  onSendProcedure,
  onSendMedicationRequest,
  onSendMedicationDispense,
  onSendQuestionnaireResponse,
  onSendMedicationAdministration,
  onSendComposition,
  onSendClinicalImpression,
  onSendAllergy,
  onSendAllAllergies,
  onSendMedicationStatement,
  onSendCarePlan,
  onSendAllLabResources,
}: SatuSehatEncounterDrawerProps) {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  // Auto-expand resources that have unsent items when statusData loads
  useEffect(() => {
    if (!statusData?.resources) return;
    const initial: Record<string, boolean> = {};
    statusData.resources.forEach((r, idx) => {
      const state = classifyResource(r);
      const hasItems = Array.isArray(r.items) && r.items.length > 0;
      if (state === "pending" && hasItems) {
        initial[getResourceKey(r, idx)] = true;
      }
    });
    setExpandedKeys(initial);
  }, [statusData?.summary.visit_number, statusData?.resources?.length]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const counts = useMemo(() => {
    const list = statusData?.resources || [];
    let pending = 0;
    let sent = 0;
    let empty = 0;
    for (const r of list) {
      const cls = classifyResource(r);
      if (cls === "sent") sent++;
      else if (cls === "pending") pending++;
      else empty++;
    }
    return { all: list.length, pending, sent, empty };
  }, [statusData]);

  const encounterResource = useMemo(
    () => statusData?.resources?.find((r) => r.resource === "Encounter"),
    [statusData]
  );

  const allPrereqsReady = Boolean(
    statusData?.prerequisites.patient_ihs &&
      statusData?.prerequisites.practitioner_ihs &&
      statusData?.prerequisites.location_id
  );

  const canSendEncounterNow = Boolean(
    statusData?.summary.visit_id &&
      allPrereqsReady &&
      encounterResource &&
      !encounterResource.sent
  );

  const groupedStages = useMemo(() => {
    const list = statusData?.resources || [];
    const indexed = list.map((resource, idx) => ({
      resource,
      key: getResourceKey(resource, idx),
      cls: classifyResource(resource),
    }));

    const filtered = indexed.filter((entry) => {
      if (filter === "all") return true;
      return entry.cls === filter;
    });

    const assigned = new Set<string>();
    const stages = WORKFLOW_STAGES.map((stage) => {
      const items = filtered.filter((entry) => {
        if (stage.resources.includes(entry.resource.resource)) {
          assigned.add(entry.key);
          return true;
        }
        return false;
      });
      return { ...stage, items };
    }).filter((stage) => stage.items.length > 0);

    const others = filtered.filter((entry) => !assigned.has(entry.key));
    if (others.length > 0) {
      stages.push({
        id: "other",
        step: "05",
        title: "Resource Lainnya",
        resources: [],
        items: others,
      });
    }
    return stages;
  }, [statusData, filter]);

  const visitId = statusData?.summary.visit_id;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:w-[780px] sm:max-w-[780px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
      >
        {/* Sticky Top Header */}
        <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-3 text-left shrink-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                  SATUSEHAT · PENGIRIMAN ENCOUNTER
                </span>
                {statusData && (
                  <span
                    className={`font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 ${
                      statusData.summary.status === "Lengkap"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : statusData.summary.status === "Sebagian"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                    }`}
                  >
                    {statusData.summary.status}
                  </span>
                )}
              </div>
              <SheetTitle className="text-base font-bold tracking-tight text-foreground truncate">
                {statusData ? statusData.summary.patient_name : "Pengiriman FHIR"}
              </SheetTitle>
              <SheetDescription className="font-mono text-xs text-muted-foreground">
                {statusData
                  ? `Visit ${statusData.summary.visit_number} · ${statusData.summary.sent_required}/${statusData.summary.required_resources} resource wajib terkirim`
                  : "Memuat status resource kunjungan..."}
              </SheetDescription>
            </div>

            {statusData && (
              <div className="flex items-center gap-2 shrink-0">
                {visitId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-none px-2.5 text-xs"
                    onClick={() => onRefreshStatus(visitId)}
                    disabled={loading}
                    title="Muat ulang status"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  </Button>
                )}
                {canSendEncounterNow && visitId && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 rounded-none px-3 text-xs font-semibold"
                    onClick={() => onSendEncounter(visitId)}
                    disabled={sending === `visit-${visitId}`}
                  >
                    {sending === `visit-${visitId}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    ) : (
                      <Send className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    Kirim Encounter
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Progress & Compact Prerequisites Strip */}
          {statusData && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-3">
                <Progress
                  value={statusData.summary.completion_percentage}
                  className="h-1.5 rounded-none flex-1"
                />
                <span className="font-mono text-xs font-bold tabular-nums text-foreground w-10 text-right">
                  {statusData.summary.completion_percentage}%
                </span>
              </div>

              <div className="grid grid-cols-3 border border-neutral-200 dark:border-neutral-800 divide-x divide-neutral-200 dark:divide-neutral-800 bg-background text-xs">
                {[
                  { label: "Patient IHS", ok: statusData.prerequisites.patient_ihs },
                  { label: "Practitioner IHS", ok: statusData.prerequisites.practitioner_ihs },
                  { label: "Location ID", ok: statusData.prerequisites.location_id },
                ].map((prereq) => (
                  <div
                    key={prereq.label}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-1.5 font-medium truncate">
                      {prereq.ok ? (
                        <CheckCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400 shrink-0" />
                      )}
                      <span className="truncate">{prereq.label}</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] uppercase font-semibold shrink-0 ${
                        prereq.ok
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {prereq.ok ? "Siap" : "Belum"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SheetHeader>

        {/* Filter Bar */}
        {statusData && !loading && (
          <div className="px-6 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-background flex items-center justify-between gap-2 overflow-x-auto shrink-0">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: "Semua", count: counts.all },
                  { id: "pending", label: "Perlu Dikirim", count: counts.pending },
                  { id: "sent", label: "Terkirim", count: counts.sent },
                  { id: "empty", label: "Kosong", count: counts.empty },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`h-7 px-2.5 text-xs font-medium transition-colors flex items-center gap-1.5 border ${
                      active
                        ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? "opacity-80" : "text-neutral-400"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Scrollable Pipeline Canvas */}
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-xs">Memuat status pengiriman FHIR...</span>
          </div>
        ) : statusData ? (
          <ScrollArea className="flex-1">
            <div className="px-6 py-5 space-y-6">
              {/* Prerequisite Blocker Banner */}
              {!allPrereqsReady && (
                <div className="border border-red-200 dark:border-red-900 border-l-2 border-l-red-600 bg-red-50/50 dark:bg-red-950/20 px-4 py-3 text-xs text-red-800 dark:text-red-300 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
                  <div className="space-y-1">
                    <p className="font-semibold">Syarat awal belum lengkap</p>
                    <p className="text-red-700/90 dark:text-red-300/90">
                      Lengkapi lookup{" "}
                      {[
                        !statusData.prerequisites.patient_ihs && "Patient IHS (tab Pasien)",
                        !statusData.prerequisites.practitioner_ihs &&
                          "Practitioner IHS (tab Karyawan)",
                        !statusData.prerequisites.location_id && "Location ID (tab Lokasi)",
                      ]
                        .filter(Boolean)
                        .join(", ")}{" "}
                      sebelum mengirim Encounter ke SatuSehat.
                    </p>
                  </div>
                </div>
              )}

              {/* Grouped Workflow Stages */}
              {groupedStages.length === 0 ? (
                <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-10 text-center text-xs text-muted-foreground">
                  Tidak ada resource pada filter ini.
                </div>
              ) : (
                groupedStages.map((stage) => (
                  <section key={stage.id} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-neutral-400">
                        {stage.step}
                      </span>
                      <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-600 dark:text-neutral-400">
                        {stage.title}
                      </h3>
                    </div>

                    <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 bg-background">
                      {stage.items.map(({ resource, key, cls }) => {
                        const hasItems =
                          Array.isArray(resource.items) && resource.items.length > 0;
                        const isExpandable =
                          hasItems || Boolean(resource.note) || Boolean(resource.prerequisites?.length);
                        const isExpanded = Boolean(expandedKeys[key]);
                        const label = RESOURCE_LABELS[resource.resource] || resource.resource;
                        const isPartial =
                          resource.all_sent === false && (resource.sent_count || 0) > 0;

                        return (
                          <div key={key} className="bg-background">
                            {/* Resource Header Row */}
                            <div
                              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                                cls === "sent"
                                  ? "border-l-2 border-l-emerald-600 bg-emerald-50/20 dark:bg-emerald-950/10"
                                  : cls === "pending"
                                    ? "border-l-2 border-l-neutral-900 dark:border-l-neutral-200"
                                    : "border-l-2 border-l-transparent opacity-70"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => isExpandable && toggleExpand(key)}
                                disabled={!isExpandable}
                                className="flex items-start gap-2.5 min-w-0 flex-1 text-left disabled:cursor-default"
                              >
                                <span className="mt-0.5 text-neutral-400 shrink-0">
                                  {isExpandable ? (
                                    isExpanded ? (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    )
                                  ) : (
                                    <span className="inline-block w-3.5" />
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-semibold text-foreground">
                                      {label}
                                    </span>
                                    <span className="font-mono text-[10px] text-neutral-500">
                                      {resource.resource}
                                    </span>
                                    {resource.required && (
                                      <span className="font-mono text-[9px] uppercase px-1 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                                        Wajib
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                                    {resource.description}
                                  </p>
                                </div>
                              </button>

                              {/* Right Status & Batch Action */}
                              <div className="flex items-center gap-2 shrink-0">
                                {/* Direct Encounter Send */}
                                {resource.resource === "Encounter" &&
                                  !resource.sent &&
                                  allPrereqsReady &&
                                  visitId && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-7 rounded-none px-2.5 text-[11px] font-semibold"
                                      onClick={() => onSendEncounter(visitId)}
                                      disabled={sending === `visit-${visitId}`}
                                    >
                                      {sending === `visit-${visitId}` ? (
                                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                      ) : (
                                        <Send className="h-3 w-3 mr-1" />
                                      )}
                                      Kirim
                                    </Button>
                                  )}

                                {/* Direct Vital Signs Send */}
                                {resource.resource === "Observation" &&
                                  resource.category === "vital-signs" &&
                                  resource.available &&
                                  !resource.sent &&
                                  visitId && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-7 rounded-none px-2.5 text-[11px] font-semibold"
                                      onClick={() => onSendVitalSigns(visitId)}
                                      disabled={sending === `vitalsigns-${visitId}`}
                                    >
                                      {sending === `vitalsigns-${visitId}` ? (
                                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                      ) : (
                                        <Send className="h-3 w-3 mr-1" />
                                      )}
                                      Kirim ({resource.items?.length || 0})
                                    </Button>
                                  )}

                                {/* Direct Allergies Send All */}
                                {resource.resource === "AllergyIntolerance" &&
                                  (resource.total || 0) > 0 &&
                                  !resource.all_sent &&
                                  visitId && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-7 rounded-none px-2.5 text-[11px] font-semibold"
                                      onClick={() => onSendAllAllergies(visitId)}
                                      disabled={sending === `all-allergies-${visitId}`}
                                    >
                                      {sending === `all-allergies-${visitId}` ? (
                                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                      ) : (
                                        <Send className="h-3 w-3 mr-1" />
                                      )}
                                      Kirim Semua ({(resource.total || 0) - (resource.sent_count || 0)})
                                    </Button>
                                  )}

                                {/* Compact Status Indicator */}
                                {cls === "sent" ? (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                    <CheckCircle className="h-3 w-3" />
                                    Terkirim
                                  </span>
                                ) : cls === "empty" ? (
                                  <span className="font-mono text-[10px] uppercase px-2 py-0.5 bg-neutral-100 text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400">
                                    Kosong
                                  </span>
                                ) : resource.all_sent !== undefined ? (
                                  <span
                                    className={`font-mono text-[10px] font-semibold tabular-nums px-2 py-0.5 ${
                                      isPartial
                                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                        : "bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200"
                                    }`}
                                  >
                                    {resource.sent_count || 0}/{resource.total || 0}
                                  </span>
                                ) : (
                                  <span className="font-mono text-[10px] uppercase font-semibold px-2 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                    Belum
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Expanded Details / Items */}
                            {isExpanded && (
                              <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-950/30 pl-10 pr-4 py-3 space-y-2.5">
                                {resource.prerequisites && resource.prerequisites.length > 0 && (
                                  <p className="font-mono text-[10px] text-neutral-500">
                                    Prasyarat: {resource.prerequisites.join(" · ")}
                                  </p>
                                )}

                                {hasItems && (
                                  <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 bg-background">
                                    {typeof resource.items![0] === "string"
                                      ? (resource.items as string[]).map((text, i) => (
                                          <div
                                            key={i}
                                            className="px-3 py-2 text-xs flex items-center gap-2.5"
                                          >
                                            <span className="font-mono text-[10px] text-neutral-400 w-5">
                                              {String(i + 1).padStart(2, "0")}
                                            </span>
                                            <span className="text-foreground">{text}</span>
                                          </div>
                                        ))
                                      : (resource.items as EncounterResourceItem[]).map(
                                          (item, i) => {
                                            const itemSent = Boolean(
                                              item.sent || item.diagnosticreport_sent
                                            );
                                            return (
                                              <div
                                                key={i}
                                                className={`px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
                                                  itemSent
                                                    ? "bg-emerald-50/30 dark:bg-emerald-950/10"
                                                    : ""
                                                }`}
                                              >
                                                <div
                                                  className={`min-w-0 flex-1 ${
                                                    itemSent
                                                      ? "text-emerald-800 dark:text-emerald-300"
                                                      : "text-foreground"
                                                  }`}
                                                >
                                                  {item.icd10_code && (
                                                    <span>
                                                      <span className="font-mono font-semibold mr-1.5">
                                                        {item.icd10_code}
                                                      </span>
                                                      {item.icd10_name}
                                                    </span>
                                                  )}
                                                  {item.code && !item.procedure_type && (
                                                    <span>
                                                      <span className="font-mono font-semibold mr-1.5">
                                                        {item.code}
                                                      </span>
                                                      {item.name}
                                                    </span>
                                                  )}
                                                  {resource.resource === "Lab/Radiology" &&
                                                    item.code && (
                                                      <span className="flex items-center gap-2 flex-wrap">
                                                        <span
                                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] uppercase font-semibold ${
                                                            item.procedure_type === "laboratory"
                                                              ? "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300"
                                                              : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                                                          }`}
                                                        >
                                                          {item.procedure_type === "laboratory" ? (
                                                            <TestTube className="h-2.5 w-2.5" />
                                                          ) : (
                                                            <FileText className="h-2.5 w-2.5" />
                                                          )}
                                                          {item.procedure_type === "laboratory"
                                                            ? "Lab"
                                                            : "Rad"}
                                                        </span>
                                                        <span className="font-mono font-semibold">
                                                          {item.code}
                                                        </span>
                                                        <span>{item.name}</span>
                                                        {item.has_loinc_mapping && item.loinc_code && (
                                                          <span className="font-mono text-[10px] text-muted-foreground">
                                                            LOINC {item.loinc_code}
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "MedicationRequest" &&
                                                    item.medicine_name && (
                                                      <span>
                                                        <strong className="font-medium">
                                                          {item.medicine_name}
                                                        </strong>{" "}
                                                        · {item.quantity} {item.unit} ({item.dosage})
                                                      </span>
                                                    )}
                                                  {resource.resource === "MedicationDispense" &&
                                                    item.medicine_name && (
                                                      <span>
                                                        <strong className="font-medium">
                                                          {item.medicine_name}
                                                        </strong>{" "}
                                                        · {item.dispensed_qty} {item.unit} (
                                                        {item.dosage})
                                                        {item.dispensed_by && (
                                                          <span className="text-muted-foreground ml-1">
                                                            oleh {item.dispensed_by}
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "QuestionnaireResponse" &&
                                                    item.order_number && (
                                                      <span>
                                                        <span className="font-mono font-semibold">
                                                          Order #{item.order_number || item.id}
                                                        </span>
                                                        {item.reviewed_by && (
                                                          <span className="text-muted-foreground ml-1.5">
                                                            oleh {item.reviewed_by}
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource ===
                                                    "MedicationAdministration" &&
                                                    item.medicine_name && (
                                                      <span>
                                                        <strong className="font-medium">
                                                          {item.medicine_name}
                                                        </strong>{" "}
                                                        · {item.quantity} {item.unit}
                                                        {item.dosage && (
                                                          <span className="text-muted-foreground ml-1">
                                                            ({item.dosage})
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "ClinicalImpression" &&
                                                    item.type_display && (
                                                      <span>
                                                        {item.type_display}
                                                        {!item.data_exists && (
                                                          <span className="text-muted-foreground ml-1.5">
                                                            (data belum diisi)
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "AllergyIntolerance" &&
                                                    item.snomed_code && (
                                                      <span>
                                                        <span className="font-mono font-semibold mr-1.5">
                                                          {item.snomed_code}
                                                        </span>
                                                        {item.snomed_display}
                                                        {item.category && (
                                                          <span className="text-muted-foreground ml-1.5">
                                                            ({item.category})
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "MedicationStatement" &&
                                                    item.description && (
                                                      <span>
                                                        {item.description}
                                                        {item.source_display && (
                                                          <span className="text-muted-foreground ml-1.5">
                                                            ({item.source_display})
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "CarePlan" &&
                                                    (item.plan || item.instruction) && (
                                                      <span className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300">
                                                          {item.source === "cppt"
                                                            ? "CPPT"
                                                            : item.source === "assessment"
                                                              ? "Plan"
                                                              : "RTL"}
                                                        </span>
                                                        <span>{item.plan || item.instruction}</span>
                                                        {item.profession && (
                                                          <span className="text-muted-foreground">
                                                            ({item.profession})
                                                          </span>
                                                        )}
                                                      </span>
                                                    )}
                                                  {resource.resource === "Composition" &&
                                                    item.name &&
                                                    item.name}
                                                  {item.name && item.value !== undefined && (
                                                    <span>
                                                      {item.name}:{" "}
                                                      <strong className="font-mono">
                                                        {item.value} {item.unit || ""}
                                                      </strong>
                                                    </span>
                                                  )}
                                                  {item.status &&
                                                    !item.code &&
                                                    !item.medicine_name &&
                                                    !item.name &&
                                                    `Order #${item.id}`}
                                                </div>

                                                {/* Per-Item Action / Status */}
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                  {resource.resource === "Lab/Radiology" &&
                                                    item.id && (
                                                      <>
                                                        {item.diagnosticreport_sent ? (
                                                          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                                                            <CheckCircle className="h-3 w-3" />
                                                            Lengkap
                                                          </span>
                                                        ) : (
                                                          <>
                                                            <div className="flex items-center gap-1 font-mono text-[10px]">
                                                              <span
                                                                className={`px-1.5 py-0.5 border ${
                                                                  item.servicerequest_sent
                                                                    ? "border-emerald-400 text-emerald-700 dark:text-emerald-400"
                                                                    : "border-neutral-300 dark:border-neutral-700 text-muted-foreground"
                                                                }`}
                                                                title={
                                                                  item.servicerequest_sent
                                                                    ? `ServiceRequest: ${item.servicerequest_id}`
                                                                    : "ServiceRequest belum dikirim"
                                                                }
                                                              >
                                                                SR {item.servicerequest_sent ? "✓" : "·"}
                                                              </span>
                                                              {item.procedure_type ===
                                                                "laboratory" && (
                                                                <span
                                                                  className={`px-1.5 py-0.5 border ${
                                                                    item.specimen_sent
                                                                      ? "border-emerald-400 text-emerald-700 dark:text-emerald-400"
                                                                      : "border-neutral-300 dark:border-neutral-700 text-muted-foreground"
                                                                  }`}
                                                                  title={
                                                                    item.specimen_sent
                                                                      ? `Specimen: ${item.specimen_id}`
                                                                      : "Specimen belum dikirim"
                                                                  }
                                                                >
                                                                  SP {item.specimen_sent ? "✓" : "·"}
                                                                </span>
                                                              )}
                                                              <span
                                                                className={`px-1.5 py-0.5 border ${
                                                                  item.diagnosticreport_sent
                                                                    ? "border-emerald-400 text-emerald-700 dark:text-emerald-400"
                                                                    : "border-neutral-300 dark:border-neutral-700 text-muted-foreground"
                                                                }`}
                                                                title={
                                                                  item.diagnosticreport_sent
                                                                    ? `DiagnosticReport: ${item.diagnosticreport_id}`
                                                                    : "DiagnosticReport belum dikirim"
                                                                }
                                                              >
                                                                DR{" "}
                                                                {item.diagnosticreport_sent
                                                                  ? "✓"
                                                                  : "·"}
                                                              </span>
                                                            </div>
                                                            {item.can_send_all && visitId ? (
                                                              <Button
                                                                type="button"
                                                                size="sm"
                                                                className="h-7 rounded-none px-2.5 text-[11px] font-semibold"
                                                                onClick={() =>
                                                                  onSendAllLabResources(
                                                                    item.id!,
                                                                    visitId
                                                                  )
                                                                }
                                                                disabled={
                                                                  sending === `lab-all-${item.id}`
                                                                }
                                                              >
                                                                {sending ===
                                                                `lab-all-${item.id}` ? (
                                                                  <Loader2 className="h-3 w-3 animate-spin" />
                                                                ) : (
                                                                  "Kirim"
                                                                )}
                                                              </Button>
                                                            ) : !item.has_loinc_mapping ? (
                                                              <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                                Perlu LOINC
                                                              </span>
                                                            ) : item.status !== "completed" ? (
                                                              <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                                {item.status}
                                                              </span>
                                                            ) : null}
                                                          </>
                                                        )}
                                                      </>
                                                    )}

                                                  {resource.resource !== "Lab/Radiology" &&
                                                    item.sent !== undefined &&
                                                    (item.sent ? (
                                                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                                                        <CheckCircle className="h-3 w-3" />
                                                        Terkirim
                                                      </span>
                                                    ) : (
                                                      <>
                                                        {resource.resource === "Procedure" &&
                                                          item.id &&
                                                          visitId && (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendProcedure(item.id!, visitId)
                                                              }
                                                              disabled={
                                                                sending === `procedure-${item.id}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `procedure-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          )}
                                                        {resource.resource ===
                                                          "MedicationRequest" &&
                                                          item.id &&
                                                          visitId && (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendMedicationRequest(
                                                                  item.id!,
                                                                  visitId
                                                                )
                                                              }
                                                              disabled={
                                                                sending === `medication-${item.id}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `medication-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          )}
                                                        {resource.resource ===
                                                          "MedicationDispense" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendMedicationDispense(
                                                                  item.id!,
                                                                  visitId
                                                                )
                                                              }
                                                              disabled={
                                                                sending === `dispense-${item.id}`
                                                              }
                                                            >
                                                              {sending === `dispense-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Resep belum dikirim
                                                            </span>
                                                          ))}
                                                        {resource.resource ===
                                                          "QuestionnaireResponse" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendQuestionnaireResponse(
                                                                  item.id!,
                                                                  visitId
                                                                )
                                                              }
                                                              disabled={
                                                                sending ===
                                                                `questionnaire-${item.id}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `questionnaire-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Resep belum dikirim
                                                            </span>
                                                          ))}
                                                        {resource.resource ===
                                                          "MedicationAdministration" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendMedicationAdministration(
                                                                  item.id!,
                                                                  visitId
                                                                )
                                                              }
                                                              disabled={
                                                                sending ===
                                                                `administration-${item.id}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `administration-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Dispense belum dikirim
                                                            </span>
                                                          ))}
                                                        {resource.resource === "Composition" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendComposition(visitId)
                                                              }
                                                              disabled={
                                                                sending ===
                                                                `composition-${visitId}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `composition-${visitId}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : !item.sent ? (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Encounter & Condition belum dikirim
                                                            </span>
                                                          ) : null)}
                                                        {resource.resource ===
                                                          "ClinicalImpression" &&
                                                          item.type &&
                                                          (item.can_send &&
                                                          item.data_exists &&
                                                          visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendClinicalImpression(
                                                                  visitId,
                                                                  item.type as
                                                                    | "history"
                                                                    | "rationale"
                                                                    | "prognosis"
                                                                    | "triage"
                                                                )
                                                              }
                                                              disabled={
                                                                sending ===
                                                                `clinical-impression-${item.type}-${visitId}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `clinical-impression-${item.type}-${visitId}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : !item.sent && !item.data_exists ? (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Data belum diisi
                                                            </span>
                                                          ) : !item.sent && item.data_exists ? (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Encounter belum dikirim
                                                            </span>
                                                          ) : null)}
                                                        {resource.resource ===
                                                          "AllergyIntolerance" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendAllergy(item.id!, visitId)
                                                              }
                                                              disabled={
                                                                sending === `allergy-${item.id}`
                                                              }
                                                            >
                                                              {sending === `allergy-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : !item.sent ? (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Encounter belum dikirim
                                                            </span>
                                                          ) : null)}
                                                        {resource.resource ===
                                                          "MedicationStatement" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendMedicationStatement(
                                                                  item.id!,
                                                                  visitId
                                                                )
                                                              }
                                                              disabled={
                                                                sending ===
                                                                `medicationstatement-${item.id}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `medicationstatement-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : !item.sent ? (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Encounter belum dikirim
                                                            </span>
                                                          ) : null)}
                                                        {resource.resource === "CarePlan" &&
                                                          item.id &&
                                                          (item.can_send && visitId ? (
                                                            <Button
                                                              type="button"
                                                              size="sm"
                                                              variant="outline"
                                                              className="h-7 rounded-none px-2.5 text-xs font-semibold"
                                                              onClick={() =>
                                                                onSendCarePlan(
                                                                  item.id!,
                                                                  item.source as
                                                                    | "cppt"
                                                                    | "disposition"
                                                                    | "assessment",
                                                                  visitId
                                                                )
                                                              }
                                                              disabled={
                                                                sending ===
                                                                `careplan-${item.source}-${item.id}`
                                                              }
                                                            >
                                                              {sending ===
                                                              `careplan-${item.source}-${item.id}` ? (
                                                                <Loader2 className="h-3 w-3 animate-spin" />
                                                              ) : (
                                                                "Kirim"
                                                              )}
                                                            </Button>
                                                          ) : !item.sent ? (
                                                            <span className="font-mono text-[10px] px-1.5 py-0.5 border border-amber-400 text-amber-700 dark:text-amber-400">
                                                              Encounter belum dikirim
                                                            </span>
                                                          ) : null)}
                                                        {![
                                                          "Procedure",
                                                          "MedicationRequest",
                                                          "MedicationDispense",
                                                          "QuestionnaireResponse",
                                                          "MedicationAdministration",
                                                          "Composition",
                                                          "ClinicalImpression",
                                                          "AllergyIntolerance",
                                                          "MedicationStatement",
                                                          "CarePlan",
                                                        ].includes(resource.resource) && (
                                                          <span className="font-mono text-[10px] text-neutral-400">
                                                            Menunggu
                                                          </span>
                                                        )}
                                                      </>
                                                    ))}
                                                </div>
                                              </div>
                                            );
                                          }
                                        )}
                                  </div>
                                )}

                                {resource.note && (
                                  <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                                    <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                                    <span>{resource.note}</span>
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}

              {/* Next Steps (compact, no emojis) */}
              {statusData.next_steps && statusData.next_steps.length > 0 && (
                <section className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                    Catatan Tindak Lanjut
                  </h3>
                  <ul className="space-y-1">
                    {statusData.next_steps.map((step, idx) => {
                      const done = step.startsWith("✅");
                      return (
                        <li
                          key={idx}
                          className={`text-xs flex items-start gap-2 ${
                            done ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
                          }`}
                        >
                          <span className="font-mono text-[10px] mt-0.5">
                            {done ? "✓" : `${idx + 1}.`}
                          </span>
                          <span>{step.replace(/^✅\s*/, "")}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          </ScrollArea>
        ) : null}

        {/* Sticky Footer */}
        <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex items-center justify-between gap-3 shrink-0">
          <span className="font-mono text-[11px] text-muted-foreground">
            {statusData
              ? `${counts.sent} terkirim · ${counts.pending} perlu dikirim · ${counts.empty} kosong`
              : ""}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-none px-4 text-xs font-semibold"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
