import { useState, useEffect, useMemo } from "react";
import { format } from "date-fns";
import { id as localeID } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  usersApi,
  signatureApi,
  DOCUMENT_TYPE_LABELS,
  type SignatureLog,
  type MedicalRecordEditLog,
} from "@/lib/api";
import { resolveBackendFileUrl } from "@/lib/api/client";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { TableRowsSkeleton } from "@/components/ui/page-skeleton";
import {
  ShieldCheck,
  FileEdit,
  SlidersHorizontal,
  RefreshCw,
  Search,
  X,
  Camera,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const RECORD_TYPE_LABELS: Record<string, string> = {
  triage: "Triage",
  anamnesis: "Anamnesis",
  physical_exam: "Pemeriksaan Fisik",
  diagnosis: "Diagnosis",
  assessment_plan: "Asesmen & Rencana",
  cppt: "CPPT",
  vital_sign: "Tanda Vital",
  nursing_care: "Asuhan Keperawatan",
  prescription: "Resep",
};

type SelectedAuditEntry =
  | { kind: "signature"; log: SignatureLog; photoUrl: string | null }
  | { kind: "edit"; log: MedicalRecordEditLog };

function extractPhotoUrl(notes?: string): string | null {
  if (!notes) return null;
  const match = notes.match(/photo=([^;]+)/);
  return match?.[1] ? resolveBackendFileUrl(match[1]) : null;
}

function getActionStyle(action: string): string {
  switch (action.toLowerCase()) {
    case "sign":
    case "create":
      return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
    case "revoke":
    case "delete":
      return "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300";
    case "edit":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
    default:
      return "border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300";
  }
}

export default function AuditLogPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<"signature" | "edit">("signature");
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<SelectedAuditEntry | null>(null);

  // Common filters
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [users, setUsers] = useState<{ id: number; full_name: string; email: string }[]>([]);

  // Signature logs
  const [signatureLogs, setSignatureLogs] = useState<SignatureLog[]>([]);
  const [signatureLoading, setSignatureLoading] = useState(true);
  const [signaturePage, setSignaturePage] = useState(1);
  const [signatureTotal, setSignatureTotal] = useState(0);
  const [signatureDocType, setSignatureDocType] = useState<string>("");

  // Medical record edit logs
  const [editLogs, setEditLogs] = useState<MedicalRecordEditLog[]>([]);
  const [editLoading, setEditLoading] = useState(true);
  const [editPage, setEditPage] = useState(1);
  const [editTotal, setEditTotal] = useState(0);
  const [recordType, setRecordType] = useState<string>("");

  const pageSize = 20;

  useEffect(() => {
    document.title = "Audit Log - Rekam Medis & Tanda Tangan";
    loadUsers();
    loadSignatureLogs(1);
    loadEditLogs(1);
  }, []);

  const loadUsers = async () => {
    try {
      const response = await usersApi.getAll();
      setUsers(response.data.data || []);
    } catch (error) {
      console.error("Failed to load users:", error);
    }
  };

  const loadSignatureLogs = async (
    page = 1,
    overrides?: {
      startDate?: string;
      endDate?: string;
      userId?: string;
      docType?: string;
    }
  ) => {
    setSignatureLoading(true);
    try {
      const effUser = overrides?.userId !== undefined ? overrides.userId : selectedUserId;
      const effDoc = overrides?.docType !== undefined ? overrides.docType : signatureDocType;
      const effStart = overrides?.startDate !== undefined ? overrides.startDate : startDate;
      const effEnd = overrides?.endDate !== undefined ? overrides.endDate : endDate;

      const response = await signatureApi.getSignatureLogs({
        user_id: effUser ? parseInt(effUser, 10) : undefined,
        document_type: effDoc || undefined,
        start_date: effStart || undefined,
        end_date: effEnd || undefined,
        page,
        page_size: pageSize,
      });
      setSignatureLogs(response.data.data || []);
      setSignatureTotal(response.data.total || 0);
      setSignaturePage(page);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal memuat log tanda tangan.",
      });
    } finally {
      setSignatureLoading(false);
    }
  };

  const loadEditLogs = async (
    page = 1,
    overrides?: {
      startDate?: string;
      endDate?: string;
      userId?: string;
      recordType?: string;
    }
  ) => {
    setEditLoading(true);
    try {
      const effUser = overrides?.userId !== undefined ? overrides.userId : selectedUserId;
      const effRec = overrides?.recordType !== undefined ? overrides.recordType : recordType;
      const effStart = overrides?.startDate !== undefined ? overrides.startDate : startDate;
      const effEnd = overrides?.endDate !== undefined ? overrides.endDate : endDate;

      const response = await signatureApi.getMedicalRecordEditLogs({
        user_id: effUser ? parseInt(effUser, 10) : undefined,
        record_type: effRec || undefined,
        start_date: effStart || undefined,
        end_date: effEnd || undefined,
        page,
        page_size: pageSize,
      });
      setEditLogs(response.data.data || []);
      setEditTotal(response.data.total || 0);
      setEditPage(page);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal memuat log perubahan rekam medis.",
      });
    } finally {
      setEditLoading(false);
    }
  };

  const handleApplyFilters = () => {
    loadSignatureLogs(1);
    loadEditLogs(1);
  };

  const handleResetFilters = () => {
    setStartDate("");
    setEndDate("");
    setSelectedUserId("");
    setSignatureDocType("");
    setRecordType("");
    setSearchQuery("");
    loadSignatureLogs(1, { startDate: "", endDate: "", userId: "", docType: "" });
    loadEditLogs(1, { startDate: "", endDate: "", userId: "", recordType: "" });
  };

  const formatDateTime = (dateStr: string) => {
    try {
      return format(new Date(dateStr), "dd MMM yyyy, HH:mm", { locale: localeID });
    } catch {
      return dateStr;
    }
  };

  const activeFilterCount = [
    startDate,
    endDate,
    selectedUserId,
    activeTab === "signature" ? signatureDocType : recordType,
  ].filter(Boolean).length;

  const filteredSignatureLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return signatureLogs;
    return signatureLogs.filter((log) => {
      const docLabel = (DOCUMENT_TYPE_LABELS[log.document_type] || log.document_type).toLowerCase();
      const patientName = log.visit?.registration?.patient?.nama_lengkap?.toLowerCase() || "";
      const patientRm = log.visit?.registration?.patient?.no_rm?.toLowerCase() || "";
      return (
        log.signer_name?.toLowerCase().includes(q) ||
        log.signer_nip?.toLowerCase().includes(q) ||
        docLabel.includes(q) ||
        patientName.includes(q) ||
        patientRm.includes(q) ||
        log.action?.toLowerCase().includes(q)
      );
    });
  }, [signatureLogs, searchQuery]);

  const filteredEditLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return editLogs;
    return editLogs.filter((log) => {
      const recLabel = (RECORD_TYPE_LABELS[log.record_type] || log.record_type).toLowerCase();
      const patientName = log.visit?.registration?.patient?.nama_lengkap?.toLowerCase() || "";
      const patientRm = log.visit?.registration?.patient?.no_rm?.toLowerCase() || "";
      return (
        log.edited_by?.full_name?.toLowerCase().includes(q) ||
        log.edited_by?.email?.toLowerCase().includes(q) ||
        recLabel.includes(q) ||
        patientName.includes(q) ||
        patientRm.includes(q) ||
        log.reason?.toLowerCase().includes(q) ||
        log.action?.toLowerCase().includes(q)
      );
    });
  }, [editLogs, searchQuery]);

  const signatureTotalPages = Math.max(1, Math.ceil(signatureTotal / pageSize));
  const editTotalPages = Math.max(1, Math.ceil(editTotal / pageSize));
  const isRefreshing = signatureLoading || editLoading;

  return (
    <PageShell>
      <PageHeader
        icon={ShieldCheck}
        title="Audit Log Sistem"
        description="Riwayat tanda tangan digital dan perubahan data rekam medis"
        onBack={() => navigate(-1)}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleApplyFilters}
              className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 mr-1.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              variant={showFilters || activeFilterCount > 0 ? "default" : "outline"}
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
              className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 mr-1.5" />
              Filter
              {activeFilterCount > 0 && (
                <span className="ml-1.5 font-mono text-[10px] px-1 bg-background/20">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </div>
        }
      />

      <PageContent noPadding>
        {/* Top Toolbar: Tabs + Inline Search */}
        <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("signature")}
              className={`h-8 px-3 text-xs font-semibold transition-colors flex items-center gap-2 border ${
                activeTab === "signature"
                  ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Log Tanda Tangan</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  activeTab === "signature" ? "opacity-80" : "text-neutral-400"
                }`}
              >
                {signatureTotal}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className={`h-8 px-3 text-xs font-semibold transition-colors flex items-center gap-2 border ${
                activeTab === "edit"
                  ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
              }`}
            >
              <FileEdit className="h-3.5 w-3.5" />
              <span>Perubahan Rekam Medis</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  activeTab === "edit" ? "opacity-80" : "text-neutral-400"
                }`}
              >
                {editTotal}
              </span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari petugas, pasien, No. RM..."
              className="h-8 pl-8 pr-7 rounded-none text-xs bg-background border-neutral-300 dark:border-neutral-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Inline Filter Bar */}
        {showFilters && (
          <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-950/30 px-4 py-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div className="space-y-1">
                <Label className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                  Dari Tanggal
                </Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-8 rounded-none text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                  Sampai Tanggal
                </Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-8 rounded-none text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                  Petugas / User
                </Label>
                <Select
                  value={selectedUserId || "all"}
                  onValueChange={(v) => setSelectedUserId(v === "all" ? "" : v)}
                >
                  <SelectTrigger className="h-8 rounded-none text-xs bg-background">
                    <SelectValue placeholder="Semua User" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua User</SelectItem>
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id.toString()} className="text-xs">
                        {user.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                  {activeTab === "signature" ? "Jenis Dokumen" : "Jenis Record"}
                </Label>
                {activeTab === "signature" ? (
                  <Select
                    value={signatureDocType || "all"}
                    onValueChange={(v) => setSignatureDocType(v === "all" ? "" : v)}
                  >
                    <SelectTrigger className="h-8 rounded-none text-xs bg-background">
                      <SelectValue placeholder="Semua Dokumen" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Dokumen</SelectItem>
                      {Object.entries(DOCUMENT_TYPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value} className="text-xs">
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={recordType || "all"}
                    onValueChange={(v) => setRecordType(v === "all" ? "" : v)}
                  >
                    <SelectTrigger className="h-8 rounded-none text-xs bg-background">
                      <SelectValue placeholder="Semua Record" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Record</SelectItem>
                      {Object.entries(RECORD_TYPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value} className="text-xs">
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={handleApplyFilters}
                  className="h-8 rounded-none text-xs font-semibold flex-1"
                >
                  Terapkan
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                  className="h-8 rounded-none text-xs"
                >
                  Reset
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: SIGNATURE LOGS */}
        {activeTab === "signature" && (
          <div>
            {signatureLoading && signatureLogs.length === 0 ? (
              <TableRowsSkeleton rows={10} columns={6} />
            ) : filteredSignatureLogs.length === 0 ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                Tidak ada log tanda tangan yang sesuai filter.
              </div>
            ) : (
              <>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/75 dark:bg-neutral-900/75 text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                        <th className="py-2.5 px-4 whitespace-nowrap">Waktu</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Penandatangan</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Dokumen</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Pasien</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Aksi</th>
                        <th className="py-2.5 px-4 whitespace-nowrap text-right">IP Address</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {filteredSignatureLogs.map((log) => {
                        const photoUrl = extractPhotoUrl(log.notes);
                        return (
                          <tr
                            key={log.id}
                            onClick={() =>
                              setSelectedEntry({ kind: "signature", log, photoUrl })
                            }
                            className="hover:bg-neutral-50/80 dark:hover:bg-neutral-900/50 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px] text-muted-foreground tabular-nums">
                              {formatDateTime(log.signed_at)}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-semibold text-foreground leading-tight">
                                {log.signer_name}
                              </div>
                              {log.signer_nip && (
                                <div className="font-mono text-[10px] text-muted-foreground mt-0.5">
                                  NIP {log.signer_nip}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-foreground">
                              {DOCUMENT_TYPE_LABELS[log.document_type] || log.document_type}
                            </td>
                            <td className="py-2.5 px-4">
                              {log.visit?.registration?.patient ? (
                                <div>
                                  <div className="font-medium text-foreground">
                                    {log.visit.registration.patient.nama_lengkap}
                                  </div>
                                  <div className="font-mono text-[10px] text-muted-foreground">
                                    RM {log.visit.registration.patient.no_rm}
                                  </div>
                                </div>
                              ) : log.signer_role === "Pasien" ? (
                                <div>
                                  <div className="font-medium text-foreground">
                                    {log.signer_name}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground">Dari TTD</div>
                                </div>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-block font-mono text-[10px] font-semibold uppercase px-2 py-0.5 border ${getActionStyle(
                                    log.action
                                  )}`}
                                >
                                  {log.action}
                                </span>
                                {photoUrl && (
                                  <span
                                    className="inline-flex items-center gap-1 font-mono text-[10px] text-neutral-500 border border-neutral-300 dark:border-neutral-700 px-1.5 py-0.5"
                                    title="Memiliki foto validasi"
                                  >
                                    <Camera className="h-3 w-3" />
                                    Foto
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-[11px] text-muted-foreground">
                              {log.ip_address || "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                {signatureTotal > pageSize && (
                  <div className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono text-[11px] tabular-nums">
                      {(signaturePage - 1) * pageSize + 1}–
                      {Math.min(signaturePage * pageSize, signatureTotal)} dari {signatureTotal}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums">
                        Hal {signaturePage} / {signatureTotalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={signaturePage === 1}
                        onClick={() => loadSignatureLogs(signaturePage - 1)}
                        className="h-7 w-7 p-0 rounded-none"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={signaturePage >= signatureTotalPages}
                        onClick={() => loadSignatureLogs(signaturePage + 1)}
                        className="h-7 w-7 p-0 rounded-none"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: MEDICAL RECORD EDIT LOGS */}
        {activeTab === "edit" && (
          <div>
            {editLoading && editLogs.length === 0 ? (
              <TableRowsSkeleton rows={10} columns={7} />
            ) : filteredEditLogs.length === 0 ? (
              <div className="py-16 text-center text-xs text-muted-foreground">
                Tidak ada log perubahan rekam medis yang sesuai filter.
              </div>
            ) : (
              <>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/75 dark:bg-neutral-900/75 text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                        <th className="py-2.5 px-4 whitespace-nowrap">Waktu</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Petugas</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Record</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Pasien</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Aksi</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Alasan</th>
                        <th className="py-2.5 px-4 whitespace-nowrap text-right">IP Address</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {filteredEditLogs.map((log) => (
                        <tr
                          key={log.id}
                          onClick={() => setSelectedEntry({ kind: "edit", log })}
                          className="hover:bg-neutral-50/80 dark:hover:bg-neutral-900/50 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px] text-muted-foreground tabular-nums">
                            {formatDateTime(log.edited_at)}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-foreground leading-tight">
                              {log.edited_by?.full_name || "—"}
                            </div>
                            {log.edited_by?.email && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                {log.edited_by.email}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-foreground">
                            {RECORD_TYPE_LABELS[log.record_type] || log.record_type}
                          </td>
                          <td className="py-2.5 px-4">
                            {log.visit?.registration?.patient ? (
                              <div>
                                <div className="font-medium text-foreground">
                                  {log.visit.registration.patient.nama_lengkap}
                                </div>
                                <div className="font-mono text-[10px] text-muted-foreground">
                                  RM {log.visit.registration.patient.no_rm}
                                </div>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-block font-mono text-[10px] font-semibold uppercase px-2 py-0.5 border ${getActionStyle(
                                log.action
                              )}`}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td
                            className="py-2.5 px-4 max-w-[220px] truncate text-muted-foreground"
                            title={log.reason}
                          >
                            {log.reason || "—"}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-[11px] text-muted-foreground">
                            {log.ip_address || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {editTotal > pageSize && (
                  <div className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-mono text-[11px] tabular-nums">
                      {(editPage - 1) * pageSize + 1}–{Math.min(editPage * pageSize, editTotal)}{" "}
                      dari {editTotal}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums">
                        Hal {editPage} / {editTotalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={editPage === 1}
                        onClick={() => loadEditLogs(editPage - 1)}
                        className="h-7 w-7 p-0 rounded-none"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={editPage >= editTotalPages}
                        onClick={() => loadEditLogs(editPage + 1)}
                        className="h-7 w-7 p-0 rounded-none"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </PageContent>

      {/* Audit Detail Drawer (replaces photo dialog + shows full metadata) */}
      <Sheet open={!!selectedEntry} onOpenChange={(open) => !open && setSelectedEntry(null)}>
        <SheetContent
          side="right"
          className="w-full sm:w-[500px] sm:max-w-[500px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1 text-left shrink-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              {selectedEntry?.kind === "signature"
                ? "AUDIT LOG · TANDA TANGAN DIGITAL"
                : "AUDIT LOG · PERUBAHAN REKAM MEDIS"}
            </p>
            <SheetTitle className="text-base font-bold tracking-tight text-foreground">
              {selectedEntry?.kind === "signature"
                ? DOCUMENT_TYPE_LABELS[selectedEntry.log.document_type] ||
                  selectedEntry.log.document_type
                : selectedEntry
                  ? RECORD_TYPE_LABELS[selectedEntry.log.record_type] ||
                    selectedEntry.log.record_type
                  : "Detail Log"}
            </SheetTitle>
            <SheetDescription className="font-mono text-xs text-muted-foreground">
              {selectedEntry
                ? formatDateTime(
                    selectedEntry.kind === "signature"
                      ? selectedEntry.log.signed_at
                      : selectedEntry.log.edited_at
                  )
                : ""}
            </SheetDescription>
          </SheetHeader>

          {selectedEntry && (
            <ScrollArea className="flex-1">
              <div className="px-6 py-5 space-y-5">
                {/* Key-Value Metadata Grid */}
                <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      Aksi
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold uppercase px-2 py-0.5 border ${getActionStyle(
                        selectedEntry.log.action
                      )}`}
                    >
                      {selectedEntry.log.action}
                    </span>
                  </div>

                  <div className="px-4 py-3 flex items-start justify-between gap-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      {selectedEntry.kind === "signature" ? "Penandatangan" : "Petugas"}
                    </span>
                    <div className="text-right">
                      <p className="font-semibold text-foreground">
                        {selectedEntry.kind === "signature"
                          ? selectedEntry.log.signer_name
                          : selectedEntry.log.edited_by?.full_name || "—"}
                      </p>
                      {selectedEntry.kind === "signature" && selectedEntry.log.signer_nip && (
                        <p className="font-mono text-[10px] text-muted-foreground">
                          NIP {selectedEntry.log.signer_nip}
                        </p>
                      )}
                      {selectedEntry.kind === "edit" && selectedEntry.log.edited_by?.email && (
                        <p className="text-[11px] text-muted-foreground">
                          {selectedEntry.log.edited_by.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 flex items-start justify-between gap-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      Pasien
                    </span>
                    <div className="text-right">
                      {selectedEntry.log.visit?.registration?.patient ? (
                        <>
                          <p className="font-medium text-foreground">
                            {selectedEntry.log.visit.registration.patient.nama_lengkap}
                          </p>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            RM {selectedEntry.log.visit.registration.patient.no_rm}
                          </p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                      IP Address
                    </span>
                    <span className="font-mono text-foreground">
                      {selectedEntry.log.ip_address || "—"}
                    </span>
                  </div>
                </div>

                {/* Reason / Notes */}
                {selectedEntry.kind === "edit" && selectedEntry.log.reason && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Alasan Perubahan
                    </p>
                    <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 p-3.5 text-xs text-foreground leading-relaxed">
                      {selectedEntry.log.reason}
                    </div>
                  </div>
                )}

                {selectedEntry.kind === "signature" && selectedEntry.log.notes && (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Catatan Sistem
                    </p>
                    <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 p-3.5 text-xs font-mono text-muted-foreground break-all">
                      {selectedEntry.log.notes}
                    </div>
                  </div>
                )}

                {/* Validation Photo */}
                {selectedEntry.kind === "signature" && selectedEntry.photoUrl && (
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Foto Validasi Wajah
                    </p>
                    <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-2">
                      <img
                        src={selectedEntry.photoUrl}
                        alt="Foto Validasi Wajah"
                        className="w-full max-h-[340px] object-contain"
                      />
                    </div>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}

          <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setSelectedEntry(null)}
            >
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}
