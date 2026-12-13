/**
 * Unified Surat (Letters/Certificates) Form Component
 * Menggabungkan semua jenis surat ke dalam satu tab dengan pilihan jenis surat
 */

import { useState, useEffect, useCallback } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  Save,
  Loader2,
  FileText,
  Calendar,
  Printer,
  Trash2,
  Clock,
  Plus,
  Edit,
  ShieldCheck,
  Heart,
  Baby,
  Briefcase,
  Activity,
  Skull,
  ChevronLeft,
  ArrowRight,
  BedDouble,
  Users,
} from "lucide-react";
import {
  medicalRecordsApi,
  printApi,
  signatureApi,
  visitsApi,
  DOCUMENT_TYPES,
} from "@/lib/api";
import { SignOnBehalfDialog } from "@/components/signature/sign-on-behalf-dialog";
import type {
  SickLetter,
  HealthCertificate,
  BirthCertificate,
  LeaveCertificate,
  MCUCertificate,
  OpnameCertificate,
  CompanionCertificate,
} from "@/lib/api/medical-records";
import { useToast } from "@/hooks/use-toast";
import { format, addDays, differenceInDays } from "date-fns";
import { id as localeId } from "date-fns/locale";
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

// ============================================================
// TYPES
// ============================================================

type LetterType =
  | "sick-letter"
  | "health-certificate"
  | "birth-certificate"
  | "leave-certificate"
  | "mcu-certificate"
  | "opname-certificate"
  | "companion-certificate"
  | "death-certificate";

interface SuratFormProps {
  visitId: number;
  readOnly?: boolean;
  initialType?: LetterType | null;
}

interface LetterTypeOption {
  id: LetterType;
  label: string;
  icon: React.ReactNode;
  description: string;
  color: string;
}

const letterTypes: LetterTypeOption[] = [
  {
    id: "sick-letter",
    label: "Surat Sakit",
    icon: <FileText className="h-5 w-5" />,
    description: "Surat keterangan sakit untuk pasien",
    color: "",
  },
  {
    id: "health-certificate",
    label: "Surat Sehat",
    icon: <Heart className="h-5 w-5" />,
    description: "Surat keterangan sehat",
    color: "",
  },
  {
    id: "birth-certificate",
    label: "Surat Kelahiran",
    icon: <Baby className="h-5 w-5" />,
    description: "Surat keterangan kelahiran bayi",
    color: "",
  },
  {
    id: "leave-certificate",
    label: "Surat Cuti",
    icon: <Briefcase className="h-5 w-5" />,
    description: "Surat keterangan cuti medis",
    color: "",
  },
  {
    id: "mcu-certificate",
    label: "MCU",
    icon: <Activity className="h-5 w-5" />,
    description: "Surat Medical Check-Up",
    color: "",
  },
  {
    id: "opname-certificate",
    label: "Surat Opname",
    icon: <BedDouble className="h-5 w-5" />,
    description: "Surat keterangan perawatan inap (opname)",
    color: "",
  },
  {
    id: "companion-certificate",
    label: "Surat Menunggui",
    icon: <Users className="h-5 w-5" />,
    description: "Surat keterangan menunggui pasien dirawat",
    color: "",
  },
  {
    id: "death-certificate",
    label: "Surat Kematian",
    icon: <Skull className="h-5 w-5" />,
    description: "Surat keterangan kematian",
    color: "",
  },
];

// ============================================================
// MAIN COMPONENT
// ============================================================

export function SuratForm({ visitId, readOnly = false, initialType = null }: SuratFormProps) {
  const [selectedType, setSelectedType] = useState<LetterType | null>(initialType);
  const [letterCounts, setLetterCounts] = useState<Record<string, number>>({});
  const [loadingCounts, setLoadingCounts] = useState(true);

  useEffect(() => {
    if (initialType) {
      setSelectedType(initialType);
    }
  }, [initialType]);

  // Load counts for all letter types
  const loadCounts = useCallback(async () => {
    setLoadingCounts(true);
    try {
      const [sick, health, birth, leave, mcu, opname, companion, death] = await Promise.allSettled([
        medicalRecordsApi.getSickLetters(visitId),
        medicalRecordsApi.getHealthCertificates(visitId),
        medicalRecordsApi.getBirthCertificates(visitId),
        medicalRecordsApi.getLeaveCertificates(visitId),
        medicalRecordsApi.getMCUCertificates(visitId),
        medicalRecordsApi.getOpnameCertificates(visitId),
        medicalRecordsApi.getCompanionCertificates(visitId),
        medicalRecordsApi.getDeathCertificates(visitId),
      ]);
      setLetterCounts({
        "sick-letter": sick.status === "fulfilled" ? (sick.value.data?.length || 0) : 0,
        "health-certificate": health.status === "fulfilled" ? (health.value.data?.length || 0) : 0,
        "birth-certificate": birth.status === "fulfilled" ? (birth.value.data?.length || 0) : 0,
        "leave-certificate": leave.status === "fulfilled" ? (leave.value.data?.length || 0) : 0,
        "mcu-certificate": mcu.status === "fulfilled" ? (mcu.value.data?.length || 0) : 0,
        "opname-certificate": opname.status === "fulfilled" ? (opname.value.data?.length || 0) : 0,
        "companion-certificate": companion.status === "fulfilled" ? (companion.value.data?.length || 0) : 0,
        "death-certificate": death.status === "fulfilled" ? (death.value.data?.length || 0) : 0,
      });
    } catch {
      // ignore
    } finally {
      setLoadingCounts(false);
    }
  }, [visitId]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  const handleCountUpdate = (type: LetterType, count: number) => {
    setLetterCounts((prev) => ({ ...prev, [type]: count }));
  };

  const totalLetters = Object.values(letterCounts).reduce((total, count) => total + count, 0);

  if (loadingCounts) {
    return (
      <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 p-6 sm:p-8 flex items-center justify-center min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Show type selector or form content
  if (!selectedType) {
    return (
      <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
        {/* Header Strip */}
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Pilih Jenis Surat
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Pilih jenis surat keterangan medis yang ingin dibuat atau dilihat riwayatnya.
            </p>
          </div>
          <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-[11px] font-mono text-muted-foreground">
            {totalLetters} dokumen tersimpan
          </span>
        </div>

        {/* Grid Selection */}
        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {letterTypes.map((lt) => {
              const count = letterCounts[lt.id] || 0;
              return (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() => setSelectedType(lt.id)}
                  className={cn(
                    "p-4 rounded-none border text-left transition-all flex flex-col gap-2 group",
                    "border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-neutral-100 hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-neutral-900 dark:text-neutral-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-muted-foreground group-hover:text-neutral-900 dark:group-hover:text-neutral-100 transition-colors">
                        {lt.icon}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider truncate">{lt.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {count > 0 && (
                        <Badge variant="secondary" className="rounded-none font-mono text-[10px] h-5 px-1.5">
                          {count}
                        </Badge>
                      )}
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{lt.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const selectedTypeInfo = letterTypes.find((lt) => lt.id === selectedType)!;
  const selectedCount = letterCounts[selectedType] || 0;

  return (
    <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5">
      {/* Header Strip */}
      <div className="px-4 sm:px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setSelectedType(null)}
            title="Kembali ke pilihan jenis surat"
            className="h-7 w-7 rounded-none shrink-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="h-5 w-px bg-neutral-200 dark:bg-neutral-800 shrink-0" />
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">{selectedTypeInfo.icon}</span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100 truncate">
                {selectedTypeInfo.label}
              </h3>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {selectedTypeInfo.description}
            </p>
          </div>
        </div>

        <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-[11px] font-mono text-muted-foreground shrink-0">
          {selectedCount} dokumen
        </span>
      </div>

      {/* Render appropriate form */}
      {selectedType === "sick-letter" && (
        <SickLetterSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("sick-letter", c)}
        />
      )}
      {selectedType === "health-certificate" && (
        <HealthCertificateSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("health-certificate", c)}
        />
      )}
      {selectedType === "birth-certificate" && (
        <BirthCertificateSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("birth-certificate", c)}
        />
      )}
      {selectedType === "leave-certificate" && (
        <LeaveCertificateSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("leave-certificate", c)}
        />
      )}
      {selectedType === "mcu-certificate" && (
        <MCUCertificateSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("mcu-certificate", c)}
        />
      )}
      {selectedType === "opname-certificate" && (
        <OpnameCertificateSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("opname-certificate", c)}
        />
      )}
      {selectedType === "companion-certificate" && (
        <CompanionCertificateSubForm
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("companion-certificate", c)}
        />
      )}
      {selectedType === "death-certificate" && (
        <DeathCertificateSubFormWrapper
          visitId={visitId}
          readOnly={readOnly}
          onCountChange={(c) => handleCountUpdate("death-certificate", c)}
        />
      )}
    </div>
  );
}

// ============================================================
// SUB FORM: SURAT SAKIT
// ============================================================

interface SubFormProps {
  visitId: number;
  readOnly?: boolean;
  onCountChange?: (count: number) => void;
}

function SickLetterSubForm({ visitId, readOnly = false, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [letters, setLetters] = useState<SickLetter[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Signature
  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    start_date: format(new Date(), "yyyy-MM-dd"),
    end_date: format(new Date(), "yyyy-MM-dd"),
    days: 1,
    purpose: "Untuk dapat dipergunakan sebagaimana mestinya",
    institution: "",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await medicalRecordsApi.getSickLetters(visitId);
      const data = res.data || [];
      setLetters(data);
      onCountChange?.(data.length);
      data.forEach((l: SickLetter) => checkSignature(l.id));
    } catch {
      setLetters([]);
    } finally {
      setLoading(false);
    }
  }, [visitId]);

  useEffect(() => { loadData(); }, [loadData]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.SICK_LETTER, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleDateChange = (field: "start_date" | "end_date", value: string) => {
    const d = { ...formData, [field]: value };
    if (d.start_date && d.end_date) {
      const days = differenceInDays(new Date(d.end_date), new Date(d.start_date)) + 1;
      d.days = days > 0 ? days : 1;
    }
    setFormData(d);
  };

  const handleDaysChange = (v: number) => {
    const days = v > 0 ? v : 1;
    setFormData({
      ...formData,
      days,
      end_date: format(addDays(new Date(formData.start_date), days - 1), "yyyy-MM-dd"),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await medicalRecordsApi.saveSickLetter(visitId, {
        id: editingId || undefined,
        visit_id: visitId,
        ...formData,
        reason: "",
      } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat sakit diperbarui" : "Surat sakit disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (l: SickLetter) => {
    setFormData({
      start_date: l.start_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      end_date: l.end_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      days: l.days || 1,
      purpose: l.purpose || "Untuk dapat dipergunakan sebagaimana mestinya",
      institution: l.institution || "",
      notes: l.notes || "",
    });
    setEditingId(l.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteSickLetter(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat sakit dihapus" });
      await loadData();
      if (editingId === deletingId) { setFormData(defaultForm); setEditingId(null); }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally {
      setDeleteDialogOpen(false);
      setDeletingId(null);
    }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.sickLetterById(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "-";
    try { return format(new Date(d), "dd MMM yyyy", { locale: localeId }); } catch { return d; }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={letters.length} />
      {activeTab === "form" && (
        <fieldset
          disabled={readOnly}
          className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800"
        >
          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Periode Istirahat & Keterangan
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Mulai
                </Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => handleDateChange("start_date", e.target.value)}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Selesai
                </Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => handleDateChange("end_date", e.target.value)}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Clock className="h-3 w-3 inline mr-1" />
                  Jumlah Hari
                </Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.days}
                  onChange={(e) => handleDaysChange(parseInt(e.target.value) || 1)}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tujuan / Keperluan</Label>
                <Input
                  placeholder="Untuk dapat dipergunakan sebagaimana mestinya"
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Instansi / Perusahaan</Label>
                <Input
                  placeholder="Nama instansi (opsional)"
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Catatan Tambahan</Label>
              <Textarea
                placeholder="Catatan tambahan (opsional)"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                className="rounded-none text-xs"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={letters}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              {
                key: "date",
                label: "Tanggal",
                render: (l: any) => (
                  <>
                    {fmtDate(l.start_date)}
                    {l.days > 1 && <span className="text-muted-foreground"> → {fmtDate(l.end_date)}</span>}
                  </>
                ),
              },
              {
                key: "days",
                label: "Lama",
                render: (l: any) => (
                  <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-1.5 font-mono">
                    {l.days} hari
                  </Badge>
                ),
              },
              { key: "institution", label: "Tujuan", render: (l: any) => l.institution || l.purpose || "-" },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat sakit."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat Sakit?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.SICK_LETTER}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat Sakit"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => { checkSignature(signatureLetterId); setSignatureLetterId(null); toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" }); }}
        />
      )}
    </>
  );
}

// ============================================================
// SUB FORM: SURAT SEHAT (Health Certificate)
// ============================================================

function HealthCertificateSubForm({ visitId, readOnly = false, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [items, setItems] = useState<HealthCertificate[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Signature
  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    exam_date: format(new Date(), "yyyy-MM-dd"),
    purpose: "Untuk dapat dipergunakan sebagaimana mestinya",
    institution: "",
    result: "sehat",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await medicalRecordsApi.getHealthCertificates(visitId);
      const data = res.data || [];
      setItems(data);
      onCountChange?.(data.length);
      data.forEach((l: HealthCertificate) => checkSignature(l.id));
    } catch { setItems([]); } finally { setLoading(false); }
  }, [visitId]);

  useEffect(() => { loadData(); }, [loadData]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.HEALTH_CERTIFICATE, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await medicalRecordsApi.saveHealthCertificate(visitId, { id: editingId || undefined, visit_id: visitId, ...formData } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat sehat diperbarui" : "Surat sehat disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setSaving(false); }
  };

  const handleEdit = (item: HealthCertificate) => {
    setFormData({
      exam_date: item.exam_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      purpose: item.purpose || "",
      institution: item.institution || "",
      result: item.result || "sehat",
      notes: item.notes || "",
    });
    setEditingId(item.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteHealthCertificate(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat sehat dihapus" });
      await loadData();
      if (editingId === deletingId) { setFormData(defaultForm); setEditingId(null); }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setDeleteDialogOpen(false); setDeletingId(null); }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.healthCertificate(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "-";
    try { return format(new Date(d), "dd MMM yyyy", { locale: localeId }); } catch { return d; }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={items.length} />
      {activeTab === "form" && (
        <fieldset
          disabled={readOnly}
          className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800"
        >
          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Hasil Pemeriksaan & Keperluan
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Pemeriksaan
                </Label>
                <Input
                  type="date"
                  value={formData.exam_date}
                  onChange={(e) => setFormData({ ...formData, exam_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Hasil Pemeriksaan</Label>
                <Select value={formData.result} onValueChange={(v) => setFormData({ ...formData, result: v })}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="sehat" className="text-xs">Sehat</SelectItem>
                    <SelectItem value="sehat_dengan_catatan" className="text-xs">Sehat dengan Catatan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tujuan / Keperluan</Label>
                <Input
                  placeholder="Untuk dapat dipergunakan sebagaimana mestinya"
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Instansi / Perusahaan</Label>
                <Input
                  placeholder="Nama instansi (opsional)"
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Catatan</Label>
              <Textarea
                placeholder="Catatan tambahan (opsional)"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                className="rounded-none text-xs"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={items}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              { key: "date", label: "Tanggal", render: (l: any) => fmtDate(l.exam_date) },
              {
                key: "result",
                label: "Hasil",
                render: (l: any) => (
                  <Badge
                    variant={l.result === "sehat" ? "default" : "secondary"}
                    className={cn("rounded-none text-[10px] h-5 px-1.5", l.result === "sehat" && "bg-emerald-600 hover:bg-emerald-600")}
                  >
                    {l.result === "sehat" ? "Sehat" : "Sehat (Catatan)"}
                  </Badge>
                ),
              },
              { key: "institution", label: "Tujuan", render: (l: any) => l.institution || l.purpose || "-" },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat sehat."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat Sehat?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.HEALTH_CERTIFICATE}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat Sehat"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => { checkSignature(signatureLetterId); setSignatureLetterId(null); toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" }); }}
        />
      )}
    </>
  );
}

// ============================================================
// SUB FORM: SURAT KELAHIRAN (Birth Certificate)
// ============================================================

function BirthCertificateSubForm({ visitId, readOnly = false, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [items, setItems] = useState<BirthCertificate[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Signature
  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    birth_date: format(new Date(), "yyyy-MM-dd"),
    birth_time: format(new Date(), "HH:mm"),
    baby_name: "",
    gender: "laki-laki",
    birth_weight: "",
    birth_length: "",
    birth_method: "normal",
    mother_name: "",
    father_name: "",
    mother_mrn: "",
    dpjp_name: "",
    midwife_name: "",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await medicalRecordsApi.getBirthCertificates(visitId);
      const data = res.data || [];
      setItems(data);
      onCountChange?.(data.length);
      data.forEach((l: BirthCertificate) => checkSignature(l.id));
    } catch { setItems([]); } finally { setLoading(false); }
  }, [visitId]);

  useEffect(() => { loadData(); }, [loadData]);

  // Auto-fill mother/father names from patient/registration data
  useEffect(() => {
    const fetchVisitData = async () => {
      try {
        const visitRes = await visitsApi.getById(visitId);
        const patient = visitRes.data?.registration?.patient;
        const doctor = visitRes.data?.doctor;
        if (patient) {
          const patientName = (patient.nama_lengkap || "").trim();
          const defaultMotherName = patientName ? `Ny. ${patientName}` : "";
          const defaultBabyName = defaultMotherName ? `By ${defaultMotherName}` : "";
          setFormData((prev) => ({
            ...prev,
            mother_name: prev.mother_name || defaultMotherName,
            baby_name: prev.baby_name || defaultBabyName,
            mother_mrn: prev.mother_mrn || patient.no_rm || "",
            father_name: prev.father_name || (
              patient.hubungan_penanggung_jawab?.toLowerCase() === "suami"
                ? patient.nama_penanggung_jawab || ""
                : ""
            ),
            dpjp_name: prev.dpjp_name || doctor?.nama_lengkap || "",
          }));
        }
      } catch { /* visit data may not be accessible */ }
    };
    fetchVisitData();
  }, [visitId]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.BIRTH_CERTIFICATE, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await medicalRecordsApi.saveBirthCertificate(visitId, {
        id: editingId || undefined,
        visit_id: visitId,
        ...formData,
        birth_weight: formData.birth_weight ? parseFloat(formData.birth_weight) : 0,
        birth_length: formData.birth_length ? parseFloat(formData.birth_length) : 0,
      } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat kelahiran diperbarui" : "Surat kelahiran disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setSaving(false); }
  };

  const handleEdit = (item: BirthCertificate) => {
    setFormData({
      birth_date: item.birth_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      birth_time: item.birth_time || "",
      baby_name: item.baby_name || "",
      gender: item.gender || "laki-laki",
      birth_weight: item.birth_weight ? String(item.birth_weight) : "",
      birth_length: item.birth_length ? String(item.birth_length) : "",
      birth_method: item.birth_method || "normal",
      mother_name: item.mother_name || "",
      father_name: item.father_name || "",
      mother_mrn: item.mother_mrn || "",
      dpjp_name: item.dpjp_name || "",
      midwife_name: item.midwife_name || "",
      notes: item.notes || "",
    });
    setEditingId(item.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteBirthCertificate(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat kelahiran dihapus" });
      await loadData();
      if (editingId === deletingId) { setFormData(defaultForm); setEditingId(null); }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setDeleteDialogOpen(false); setDeletingId(null); }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.birthCertificate(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "-";
    try { return format(new Date(d), "dd MMM yyyy", { locale: localeId }); } catch { return d; }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={items.length} />
      {activeTab === "form" && (
        <fieldset
          disabled={readOnly}
          className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800"
        >
          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Data Kelahiran Bayi
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Lahir
                </Label>
                <Input
                  type="date"
                  value={formData.birth_date}
                  onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Clock className="h-3 w-3 inline mr-1" />
                  Waktu Lahir
                </Label>
                <Input
                  type="time"
                  value={formData.birth_time}
                  onChange={(e) => setFormData({ ...formData, birth_time: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Jenis Kelamin</Label>
                <Select value={formData.gender} onValueChange={(v) => setFormData({ ...formData, gender: v })}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="laki-laki" className="text-xs">Laki-laki</SelectItem>
                    <SelectItem value="perempuan" className="text-xs">Perempuan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Nama Bayi</Label>
              <Input
                placeholder="Nama bayi (opsional jika belum ditentukan)"
                value={formData.baby_name}
                onChange={(e) => setFormData({ ...formData, baby_name: e.target.value })}
                className="h-9 rounded-none text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Berat Lahir (gram)</Label>
                <Input
                  type="number"
                  placeholder="cth: 3200"
                  value={formData.birth_weight}
                  onChange={(e) => setFormData({ ...formData, birth_weight: e.target.value })}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Panjang Lahir (cm)</Label>
                <Input
                  type="number"
                  placeholder="cth: 49"
                  value={formData.birth_length}
                  onChange={(e) => setFormData({ ...formData, birth_length: e.target.value })}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Metode Persalinan</Label>
                <Select value={formData.birth_method} onValueChange={(v) => setFormData({ ...formData, birth_method: v })}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="normal" className="text-xs">Normal / Spontan</SelectItem>
                    <SelectItem value="sectio_caesarea" className="text-xs">Sectio Caesarea</SelectItem>
                    <SelectItem value="vakum" className="text-xs">Vakum Ekstraksi</SelectItem>
                    <SelectItem value="forcep" className="text-xs">Forcep</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Data Orang Tua & Penolong Persalinan
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Nama Ibu</Label>
                <Input
                  placeholder="Ny. Nama lengkap ibu"
                  value={formData.mother_name}
                  onChange={(e) => setFormData({ ...formData, mother_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">No. RM Ibu</Label>
                <Input
                  placeholder="Nomor rekam medis ibu"
                  value={formData.mother_mrn}
                  onChange={(e) => setFormData({ ...formData, mother_mrn: e.target.value })}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Nama Ayah</Label>
                <Input
                  placeholder="Nama lengkap ayah"
                  value={formData.father_name}
                  onChange={(e) => setFormData({ ...formData, father_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Nama DPJP</Label>
                <Input
                  placeholder="Nama dokter penanggung jawab"
                  value={formData.dpjp_name}
                  onChange={(e) => setFormData({ ...formData, dpjp_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Nama Bidan</Label>
                <Input
                  placeholder="Nama bidan penolong"
                  value={formData.midwife_name}
                  onChange={(e) => setFormData({ ...formData, midwife_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Catatan</Label>
              <Textarea
                placeholder="Catatan tambahan (opsional)"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                className="rounded-none text-xs"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={items}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              {
                key: "date",
                label: "Tanggal Lahir",
                render: (l: any) => (
                  <>
                    {fmtDate(l.birth_date)}
                    {l.birth_time && <span className="text-muted-foreground"> {l.birth_time}</span>}
                  </>
                ),
              },
              {
                key: "baby",
                label: "Bayi",
                render: (l: any) => (
                  <>
                    {l.baby_name || "Belum diberi nama"}{" "}
                    <Badge variant="secondary" className="ml-1 rounded-none text-[10px] h-5 px-1.5 font-mono">
                      {l.gender === "laki-laki" ? "L" : "P"}
                    </Badge>
                  </>
                ),
              },
              {
                key: "weight",
                label: "BB / PB",
                render: (l: any) => (
                  <span className="font-mono">
                    {l.birth_weight ? `${l.birth_weight}g` : "-"} / {l.birth_length ? `${l.birth_length}cm` : "-"}
                  </span>
                ),
              },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat kelahiran."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat Kelahiran?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.BIRTH_CERTIFICATE}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat Kelahiran"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => { checkSignature(signatureLetterId); setSignatureLetterId(null); toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" }); }}
        />
      )}
    </>
  );
}

// ============================================================
// SUB FORM: SURAT CUTI (Leave Certificate)
// ============================================================

function LeaveCertificateSubForm({ visitId, readOnly = false, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [items, setItems] = useState<LeaveCertificate[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Signature
  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    leave_type: "sakit",
    start_date: format(new Date(), "yyyy-MM-dd"),
    end_date: format(new Date(), "yyyy-MM-dd"),
    days: 1,
    reason: "",
    diagnosis: "",
    institution: "",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await medicalRecordsApi.getLeaveCertificates(visitId);
      const data = res.data || [];
      setItems(data);
      onCountChange?.(data.length);
      data.forEach((l: LeaveCertificate) => checkSignature(l.id));
    } catch { setItems([]); } finally { setLoading(false); }
  }, [visitId]);

  useEffect(() => { loadData(); }, [loadData]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.LEAVE_CERTIFICATE, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleDateChange = (field: "start_date" | "end_date", value: string) => {
    const d = { ...formData, [field]: value };
    if (d.start_date && d.end_date) {
      const days = differenceInDays(new Date(d.end_date), new Date(d.start_date)) + 1;
      d.days = days > 0 ? days : 1;
    }
    setFormData(d);
  };

  const handleDaysChange = (v: number) => {
    const days = v > 0 ? v : 1;
    setFormData({
      ...formData,
      days,
      end_date: format(addDays(new Date(formData.start_date), days - 1), "yyyy-MM-dd"),
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await medicalRecordsApi.saveLeaveCertificate(visitId, { id: editingId || undefined, visit_id: visitId, ...formData } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat cuti diperbarui" : "Surat cuti disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setSaving(false); }
  };

  const handleEdit = (item: LeaveCertificate) => {
    setFormData({
      leave_type: item.leave_type || "sakit",
      start_date: item.start_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      end_date: item.end_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      days: item.days || 1,
      reason: item.reason || "",
      diagnosis: item.diagnosis || "",
      institution: item.institution || "",
      notes: item.notes || "",
    });
    setEditingId(item.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteLeaveCertificate(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat cuti dihapus" });
      await loadData();
      if (editingId === deletingId) { setFormData(defaultForm); setEditingId(null); }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setDeleteDialogOpen(false); setDeletingId(null); }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.leaveCertificate(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "-";
    try { return format(new Date(d), "dd MMM yyyy", { locale: localeId }); } catch { return d; }
  };

  const leaveTypeLabels: Record<string, string> = {
    sakit: "Sakit",
    hamil: "Hamil",
    melahirkan: "Melahirkan",
    lainnya: "Lainnya",
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={items.length} />
      {activeTab === "form" && (
        <fieldset
          disabled={readOnly}
          className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800"
        >
          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Jenis & Periode Cuti Medis
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Jenis Cuti</Label>
                <Select value={formData.leave_type} onValueChange={(v) => setFormData({ ...formData, leave_type: v })}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="sakit" className="text-xs">Cuti Sakit</SelectItem>
                    <SelectItem value="hamil" className="text-xs">Cuti Hamil</SelectItem>
                    <SelectItem value="melahirkan" className="text-xs">Cuti Melahirkan</SelectItem>
                    <SelectItem value="lainnya" className="text-xs">Lainnya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Mulai
                </Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => handleDateChange("start_date", e.target.value)}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Selesai
                </Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => handleDateChange("end_date", e.target.value)}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Clock className="h-3 w-3 inline mr-1" />
                  Jumlah Hari
                </Label>
                <Input
                  type="number"
                  min="1"
                  value={formData.days}
                  onChange={(e) => handleDaysChange(parseInt(e.target.value) || 1)}
                  className="h-9 rounded-none text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Diagnosis</Label>
                <Input
                  placeholder="Diagnosis terkait (opsional)"
                  value={formData.diagnosis}
                  onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Instansi / Perusahaan</Label>
                <Input
                  placeholder="Nama instansi (opsional)"
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Alasan</Label>
              <Textarea
                placeholder="Alasan / keterangan cuti"
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                rows={2}
                className="rounded-none text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Catatan</Label>
              <Textarea
                placeholder="Catatan tambahan (opsional)"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                className="rounded-none text-xs"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={items}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              {
                key: "type",
                label: "Jenis",
                render: (l: any) => (
                  <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-1.5">
                    {leaveTypeLabels[l.leave_type] || l.leave_type}
                  </Badge>
                ),
              },
              { key: "date", label: "Periode", render: (l: any) => <>{fmtDate(l.start_date)} → {fmtDate(l.end_date)}</> },
              {
                key: "days",
                label: "Lama",
                render: (l: any) => (
                  <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-1.5 font-mono">
                    {l.days} hari
                  </Badge>
                ),
              },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat cuti."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat Cuti?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.LEAVE_CERTIFICATE}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat Cuti"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => { checkSignature(signatureLetterId); setSignatureLetterId(null); toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" }); }}
        />
      )}
    </>
  );
}

// ============================================================
// SUB FORM: MCU (Medical Check-Up)
// ============================================================

function MCUCertificateSubForm({ visitId, readOnly = false, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [items, setItems] = useState<MCUCertificate[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Signature
  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    exam_date: format(new Date(), "yyyy-MM-dd"),
    purpose: "",
    institution: "",
    conclusion: "layak",
    recommendation: "",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await medicalRecordsApi.getMCUCertificates(visitId);
      const data = res.data || [];
      setItems(data);
      onCountChange?.(data.length);
      data.forEach((l: MCUCertificate) => checkSignature(l.id));
    } catch { setItems([]); } finally { setLoading(false); }
  }, [visitId]);

  useEffect(() => { loadData(); }, [loadData]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.MCU_CERTIFICATE, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await medicalRecordsApi.saveMCUCertificate(visitId, { id: editingId || undefined, visit_id: visitId, ...formData } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat MCU diperbarui" : "Surat MCU disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setSaving(false); }
  };

  const handleEdit = (item: MCUCertificate) => {
    setFormData({
      exam_date: item.exam_date?.split("T")[0] || format(new Date(), "yyyy-MM-dd"),
      purpose: item.purpose || "",
      institution: item.institution || "",
      conclusion: item.conclusion || "layak",
      recommendation: item.recommendation || "",
      notes: item.notes || "",
    });
    setEditingId(item.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteMCUCertificate(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat MCU dihapus" });
      await loadData();
      if (editingId === deletingId) { setFormData(defaultForm); setEditingId(null); }
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally { setDeleteDialogOpen(false); setDeletingId(null); }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.mcuCertificate(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "-";
    try { return format(new Date(d), "dd MMM yyyy", { locale: localeId }); } catch { return d; }
  };

  const conclusionLabels: Record<string, string> = {
    layak: "Layak",
    tidak_layak: "Tidak Layak",
    layak_dengan_catatan: "Layak (Catatan)",
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8 min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={items.length} />
      {activeTab === "form" && (
        <fieldset
          disabled={readOnly}
          className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800"
        >
          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Hasil Medical Check-Up
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">
                  <Calendar className="h-3 w-3 inline mr-1" />
                  Tanggal Pemeriksaan
                </Label>
                <Input
                  type="date"
                  value={formData.exam_date}
                  onChange={(e) => setFormData({ ...formData, exam_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Kesimpulan</Label>
                <Select value={formData.conclusion} onValueChange={(v) => setFormData({ ...formData, conclusion: v })}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="layak" className="text-xs">Layak</SelectItem>
                    <SelectItem value="tidak_layak" className="text-xs">Tidak Layak</SelectItem>
                    <SelectItem value="layak_dengan_catatan" className="text-xs">Layak dengan Catatan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tujuan / Keperluan MCU</Label>
                <Input
                  placeholder="cth: Pemeriksaan kesehatan calon karyawan"
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Instansi / Perusahaan</Label>
                <Input
                  placeholder="Nama instansi (opsional)"
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Rekomendasi</Label>
                <Textarea
                  placeholder="Rekomendasi dokter (opsional)"
                  value={formData.recommendation}
                  onChange={(e) => setFormData({ ...formData, recommendation: e.target.value })}
                  rows={2}
                  className="rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Catatan</Label>
                <Textarea
                  placeholder="Catatan tambahan (opsional)"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                  className="rounded-none text-xs"
                />
              </div>
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={items}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              { key: "date", label: "Tanggal", render: (l: any) => fmtDate(l.exam_date) },
              {
                key: "conclusion",
                label: "Kesimpulan",
                render: (l: any) => {
                  const color =
                    l.conclusion === "layak"
                      ? "bg-emerald-600 hover:bg-emerald-600"
                      : l.conclusion === "tidak_layak"
                      ? "bg-destructive hover:bg-destructive"
                      : "";
                  return (
                    <Badge variant="default" className={cn("rounded-none text-[10px] h-5 px-1.5", color)}>
                      {conclusionLabels[l.conclusion] || l.conclusion}
                    </Badge>
                  );
                },
              },
              { key: "institution", label: "Instansi", render: (l: any) => l.institution || l.purpose || "-" },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat MCU."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat MCU?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.MCU_CERTIFICATE}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat MCU"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => { checkSignature(signatureLetterId); setSignatureLetterId(null); toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" }); }}
        />
      )}
    </>
  );
}

// ============================================================
// SUB FORM: SURAT OPNAME
// ============================================================

function OpnameCertificateSubForm({ visitId, readOnly, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [items, setItems] = useState<OpnameCertificate[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    admission_date: format(new Date(), "yyyy-MM-dd"),
    discharge_date: "",
    room_name: "",
    diagnosis: "",
    purpose: "",
    institution: "",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, visitRes] = await Promise.allSettled([
        medicalRecordsApi.getOpnameCertificates(visitId),
        visitsApi.getById(visitId),
      ]);
      const data = res.status === "fulfilled" ? res.value.data || [] : [];
      setItems(data);
      onCountChange?.(data.length);
      data.forEach((l: OpnameCertificate) => checkSignature(l.id));

      if (visitRes.status === "fulfilled") {
        const v = visitRes.value.data;
        const admissionSource = v?.admission_time || v?.check_in_time;
        setFormData((prev) => ({
          ...prev,
          room_name: prev.room_name || v?.room?.name || "",
          admission_date: admissionSource
            ? format(new Date(admissionSource), "yyyy-MM-dd")
            : prev.admission_date,
          discharge_date: v?.discharge_time
            ? format(new Date(v.discharge_time), "yyyy-MM-dd")
            : prev.discharge_date,
        }));
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [visitId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.OPNAME_CERTIFICATE, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleSave = async () => {
    if (!formData.admission_date) {
      toast({ variant: "destructive", title: "Validasi", description: "Tanggal masuk opname wajib diisi" });
      return;
    }
    setSaving(true);
    try {
      await medicalRecordsApi.saveOpnameCertificate(visitId, {
        id: editingId || undefined,
        visit_id: visitId,
        ...formData,
      } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat opname diperbarui" : "Surat opname disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: OpnameCertificate) => {
    setFormData({
      admission_date: item.admission_date ? item.admission_date.split("T")[0] : format(new Date(), "yyyy-MM-dd"),
      discharge_date: item.discharge_date ? item.discharge_date.split("T")[0] : "",
      room_name: item.room_name || "",
      diagnosis: item.diagnosis || "",
      purpose: item.purpose || "",
      institution: item.institution || "",
      notes: item.notes || "",
    });
    setEditingId(item.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteOpnameCertificate(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat opname dihapus" });
      await loadData();
    } catch {
      toast({ variant: "destructive", title: "Gagal" });
    } finally {
      setDeleteDialogOpen(false);
      setDeletingId(null);
    }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.opnameCertificate(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "Sekarang";
    try {
      return format(new Date(d), "dd MMM yyyy", { locale: localeId });
    } catch {
      return d;
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={items.length} />
      {activeTab === "form" && (
        <fieldset disabled={readOnly} className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tanggal Masuk Opname *</Label>
                <Input
                  type="date"
                  value={formData.admission_date}
                  onChange={(e) => setFormData({ ...formData, admission_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tanggal Keluar (Opsional)</Label>
                <Input
                  type="date"
                  value={formData.discharge_date}
                  onChange={(e) => setFormData({ ...formData, discharge_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Ruangan / Kamar</Label>
                <Input
                  placeholder="Nama ruangan perawatan"
                  value={formData.room_name}
                  onChange={(e) => setFormData({ ...formData, room_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Diagnosis (Opsional)</Label>
                <Input
                  placeholder="Diagnosis pasien"
                  value={formData.diagnosis}
                  onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Keperluan</Label>
                <Input
                  placeholder="cth: Keterangan rawat inap untuk kantor/sekolah"
                  value={formData.purpose}
                  onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Instansi / Perusahaan</Label>
                <Input
                  placeholder="Nama instansi (opsional)"
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Catatan</Label>
                <Textarea
                  placeholder="Catatan tambahan (opsional)"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                  className="rounded-none text-xs"
                />
              </div>
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={items}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              {
                key: "period",
                label: "Periode Opname",
                render: (l: any) => `${fmtDate(l.admission_date)} - ${fmtDate(l.discharge_date)}`,
              },
              { key: "room_name", label: "Ruangan", render: (l: any) => l.room_name || "-" },
              { key: "institution", label: "Instansi / Keperluan", render: (l: any) => l.institution || l.purpose || "-" },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat opname."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat Opname?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.OPNAME_CERTIFICATE}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat Keterangan Opname"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => {
            checkSignature(signatureLetterId);
            setSignatureLetterId(null);
            toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" });
          }}
        />
      )}
    </>
  );
}

// ============================================================
// SUB FORM: SURAT MENUNGGUI
// ============================================================

function CompanionCertificateSubForm({ visitId, readOnly, onCountChange }: SubFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [items, setItems] = useState<CompanionCertificate[]>([]);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [signatureLetterId, setSignatureLetterId] = useState<number | null>(null);
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [signatureStatuses, setSignatureStatuses] = useState<Record<number, { is_signed: boolean }>>({});

  const defaultForm = {
    companion_name: "",
    companion_nik: "",
    companion_birth_date: "",
    companion_address: "",
    relationship: "",
    companion_institution: "",
    start_date: format(new Date(), "yyyy-MM-dd"),
    end_date: "",
    room_name: "",
    notes: "",
  };
  const [formData, setFormData] = useState(defaultForm);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, visitRes] = await Promise.allSettled([
        medicalRecordsApi.getCompanionCertificates(visitId),
        visitsApi.getById(visitId),
      ]);
      const data = res.status === "fulfilled" ? res.value.data || [] : [];
      setItems(data);
      onCountChange?.(data.length);
      data.forEach((l: CompanionCertificate) => checkSignature(l.id));

      if (visitRes.status === "fulfilled") {
        const v = visitRes.value.data;
        const startSource = v?.admission_time || v?.check_in_time;
        setFormData((prev) => ({
          ...prev,
          room_name: prev.room_name || v?.room?.name || "",
          start_date: startSource
            ? format(new Date(startSource), "yyyy-MM-dd")
            : prev.start_date,
          end_date: v?.discharge_time
            ? format(new Date(v.discharge_time), "yyyy-MM-dd")
            : prev.end_date,
        }));
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [visitId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const checkSignature = async (id: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.COMPANION_CERTIFICATE, id);
      setSignatureStatuses((prev) => ({ ...prev, [id]: res.data }));
    } catch {
      setSignatureStatuses((prev) => ({ ...prev, [id]: { is_signed: false } }));
    }
  };

  const handleSave = async () => {
    if (!formData.companion_name.trim()) {
      toast({ variant: "destructive", title: "Validasi", description: "Nama penunggu pasien wajib diisi" });
      return;
    }
    if (!formData.start_date) {
      toast({ variant: "destructive", title: "Validasi", description: "Tanggal mulai menunggui wajib diisi" });
      return;
    }
    setSaving(true);
    try {
      await medicalRecordsApi.saveCompanionCertificate(visitId, {
        id: editingId || undefined,
        visit_id: visitId,
        ...formData,
      } as any);
      toast({ title: "Berhasil", description: editingId ? "Surat menunggui diperbarui" : "Surat menunggui disimpan" });
      await loadData();
      setFormData(defaultForm);
      setEditingId(null);
      setActiveTab("history");
    } catch (e: any) {
      toast({ variant: "destructive", title: "Gagal", description: e.response?.data?.error || "Terjadi kesalahan" });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: CompanionCertificate) => {
    setFormData({
      companion_name: item.companion_name || "",
      companion_nik: item.companion_nik || "",
      companion_birth_date: item.companion_birth_date || "",
      companion_address: item.companion_address || "",
      relationship: item.relationship || "",
      companion_institution: item.companion_institution || "",
      start_date: item.start_date ? item.start_date.split("T")[0] : format(new Date(), "yyyy-MM-dd"),
      end_date: item.end_date ? item.end_date.split("T")[0] : "",
      room_name: item.room_name || "",
      notes: item.notes || "",
    });
    setEditingId(item.id);
    setActiveTab("form");
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await medicalRecordsApi.deleteCompanionCertificate(visitId, deletingId);
      toast({ title: "Berhasil", description: "Surat menunggui dihapus" });
      await loadData();
    } catch {
      toast({ variant: "destructive", title: "Gagal" });
    } finally {
      setDeleteDialogOpen(false);
      setDeletingId(null);
    }
  };

  const handlePrint = async (id: number) => {
    setPrinting(true);
    try {
      await printApi.companionCertificate(visitId, id);
      toast({ title: "Berhasil", description: "Surat dicetak" });
    } catch {
      toast({ variant: "destructive", title: "Gagal mencetak" });
    } finally {
      setPrinting(false);
    }
  };

  const fmtDate = (d?: string) => {
    if (!d) return "Sekarang";
    try {
      return format(new Date(d), "dd MMM yyyy", { locale: localeId });
    } catch {
      return d;
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <SubFormTabs activeTab={activeTab} setActiveTab={setActiveTab} editingId={editingId} count={items.length} />
      {activeTab === "form" && (
        <fieldset disabled={readOnly} className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Nama Penunggu *</Label>
                <Input
                  placeholder="Nama lengkap penunggu pasien"
                  value={formData.companion_name}
                  onChange={(e) => setFormData({ ...formData, companion_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Hubungan dengan Pasien</Label>
                <Input
                  placeholder="cth: Suami / Istri / Anak / Orang Tua"
                  value={formData.relationship}
                  onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">NIK Penunggu (Opsional)</Label>
                <Input
                  placeholder="NIK penunggu"
                  value={formData.companion_nik}
                  onChange={(e) => setFormData({ ...formData, companion_nik: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tanggal Lahir Penunggu</Label>
                <Input
                  placeholder="cth: 10 Mei 1990"
                  value={formData.companion_birth_date}
                  onChange={(e) => setFormData({ ...formData, companion_birth_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Instansi / Pekerjaan</Label>
                <Input
                  placeholder="Nama instansi (opsional)"
                  value={formData.companion_institution}
                  onChange={(e) => setFormData({ ...formData, companion_institution: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Alamat Penunggu</Label>
              <Input
                placeholder="Alamat lengkap penunggu (opsional)"
                value={formData.companion_address}
                onChange={(e) => setFormData({ ...formData, companion_address: e.target.value })}
                className="h-9 rounded-none text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tanggal Mulai *</Label>
                <Input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Tanggal Selesai (Opsional)</Label>
                <Input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-muted-foreground">Ruangan / Kamar</Label>
                <Input
                  placeholder="Nama ruangan perawatan"
                  value={formData.room_name}
                  onChange={(e) => setFormData({ ...formData, room_name: e.target.value })}
                  className="h-9 rounded-none text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-muted-foreground">Catatan</Label>
              <Textarea
                placeholder="Catatan tambahan (opsional)"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                className="rounded-none text-xs"
              />
            </div>
          </div>

          {!readOnly && (
            <div className="px-4 sm:px-5 py-3 flex items-center justify-end gap-2 bg-neutral-50/40 dark:bg-neutral-900/20">
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFormData(defaultForm);
                    setEditingId(null);
                  }}
                  className="h-8 rounded-none text-xs"
                >
                  Batal Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {editingId ? "Update" : "Simpan"}
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {activeTab === "history" && (
        <div className="p-4 sm:p-5">
          <HistoryTable
            items={items}
            columns={[
              { key: "letter_number", label: "No. Surat" },
              { key: "companion_name", label: "Nama Penunggu", render: (l: any) => l.companion_name || "-" },
              { key: "relationship", label: "Hubungan", render: (l: any) => l.relationship || "-" },
              {
                key: "period",
                label: "Periode",
                render: (l: any) => `${fmtDate(l.start_date)} - ${fmtDate(l.end_date)}`,
              },
            ]}
            signatureStatuses={signatureStatuses}
            readOnly={readOnly}
            printing={printing}
            onPrint={handlePrint}
            onEdit={handleEdit}
            onDelete={(id) => {
              setDeletingId(id);
              setDeleteDialogOpen(true);
            }}
            onSign={(id) => {
              setSignatureLetterId(id);
              setShowSignatureDialog(true);
            }}
            emptyMessage="Belum ada surat menunggui."
          />
        </div>
      )}
      <DeleteDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} onConfirm={handleDelete} title="Hapus Surat Menunggui?" />
      {signatureLetterId && (
        <SignOnBehalfDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.COMPANION_CERTIFICATE}
          documentId={signatureLetterId}
          visitId={visitId}
          documentTitle="Surat Keterangan Menunggui"
          signerHint="Pilih penandatangan"
          requiredSignatures={2}
          onSuccess={() => {
            checkSignature(signatureLetterId);
            setSignatureLetterId(null);
            toast({ variant: "success", title: "Berhasil", description: "Ditandatangani" });
          }}
        />
      )}
    </>
  );
}

// ============================================================
// DEATH CERTIFICATE WRAPPER (uses existing DeathCertificateForm)
// ============================================================

import { DeathCertificateForm } from "./death-certificate-form";

function DeathCertificateSubFormWrapper({ visitId, readOnly = false, onCountChange }: SubFormProps) {
  return <DeathCertificateForm visitId={visitId} readOnly={readOnly} onCountChange={onCountChange} />;
}

// ============================================================
// SHARED COMPONENTS
// ============================================================

function SubFormTabs({
  activeTab,
  setActiveTab,
  editingId,
  count,
}: {
  activeTab: "form" | "history";
  setActiveTab: (t: "form" | "history") => void;
  editingId: number | null;
  count: number;
}) {
  return (
    <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 px-4 sm:px-5">
      <div className="flex gap-6">
        <button
          type="button"
          onClick={() => setActiveTab("form")}
          className={cn(
            "py-2.5 text-xs font-bold uppercase tracking-wider transition-colors relative flex items-center gap-2",
            activeTab === "form"
              ? "text-neutral-900 dark:text-neutral-100"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Plus className="h-3.5 w-3.5" />
          {editingId ? "Edit Surat" : "Buat Surat"}
          {activeTab === "form" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-900 dark:bg-white" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={cn(
            "py-2.5 text-xs font-bold uppercase tracking-wider transition-colors relative flex items-center gap-2",
            activeTab === "history"
              ? "text-neutral-900 dark:text-neutral-100"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Clock className="h-3.5 w-3.5" />
          Riwayat
          {count > 0 && (
            <Badge variant="secondary" className="rounded-none text-[10px] h-4 px-1.5 font-mono">
              {count}
            </Badge>
          )}
          {activeTab === "history" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-900 dark:bg-white" />
          )}
        </button>
      </div>
    </div>
  );
}

interface ColumnDef {
  key: string;
  label: string;
  render?: (item: any) => React.ReactNode;
}

function HistoryTable({
  items,
  columns,
  signatureStatuses,
  readOnly,
  printing,
  onPrint,
  onEdit,
  onDelete,
  onSign,
  emptyMessage,
}: {
  items: any[];
  columns: ColumnDef[];
  signatureStatuses?: Record<number, { is_signed: boolean }>;
  readOnly?: boolean;
  printing?: boolean;
  onPrint?: (id: number) => void;
  onEdit: (item: any) => void;
  onDelete: (id: number) => void;
  onSign?: (id: number) => void;
  emptyMessage: string;
}) {
  if (items.length === 0) {
    return (
      <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-10 px-4 text-center">
        <FileText className="h-7 w-7 text-muted-foreground mx-auto mb-2 opacity-60" />
        <p className="text-xs text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="bg-neutral-50 dark:bg-neutral-900 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
            {columns.map((col) => (
              <th key={col.key} className="px-3 py-2 text-left">
                {col.label}
              </th>
            ))}
            {signatureStatuses && <th className="px-3 py-2 text-left">Status</th>}
            <th className="w-32 px-3 py-2 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.id}
              className="border-b border-neutral-200 dark:border-neutral-800 last:border-b-0 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30 transition-colors"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={cn("px-3 py-2.5", col.key === "letter_number" && "font-mono font-medium text-foreground")}
                >
                  {col.render ? col.render(item) : item[col.key] || "-"}
                </td>
              ))}
              {signatureStatuses && (
                <td className="px-3 py-2.5 whitespace-nowrap">
                  {signatureStatuses[item.id]?.is_signed ? (
                    <Badge variant="default" className="rounded-none text-[10px] h-5 px-1.5 gap-1 bg-emerald-600 hover:bg-emerald-600">
                      <ShieldCheck className="h-3 w-3" />
                      Signed
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-1.5">
                      Belum
                    </Badge>
                  )}
                </td>
              )}
              <td className="px-3 py-2.5 text-right whitespace-nowrap">
                <div className="flex justify-end gap-1">
                  {onPrint && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 rounded-none"
                      onClick={() => onPrint(item.id)}
                      disabled={printing}
                      title="Cetak"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {onSign && signatureStatuses && !readOnly && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => onSign(item.id)}
                      title={signatureStatuses[item.id]?.is_signed ? "Kelola / Ubah Tanda Tangan" : "Tanda Tangan"}
                      className={cn(
                        "h-7 w-7 rounded-none hover:bg-neutral-200/60 dark:hover:bg-neutral-800",
                        signatureStatuses[item.id]?.is_signed
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-neutral-900 dark:text-neutral-100"
                      )}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {!readOnly && (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 rounded-none"
                        onClick={() => onEdit(item)}
                        title="Edit"
                      >
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => onDelete(item.id)}
                        title="Hapus"
                        className="h-7 w-7 rounded-none text-destructive hover:text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DeleteDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
  title: string;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="rounded-none">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            Apakah Anda yakin ingin menghapus surat ini? Tindakan ini tidak dapat dibatalkan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-none">Batal</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="rounded-none bg-destructive text-destructive-foreground">
            Hapus
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
