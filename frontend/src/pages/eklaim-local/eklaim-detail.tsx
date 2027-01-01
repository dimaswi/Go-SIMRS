import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PageShell, PageHeader } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SimpleTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  eklaimLocalApi,
  eklaimLocalStatusLabels,
  eklaimLocalStatusColors,
} from '@/lib/api/eklaim-local';
import type {
  EKlaimLocal,
  EKlaimLocalStatus,
  OriginalRM,
} from '@/lib/api/eklaim-local';
import CetakanTab from './cetakan-tab';
import ClaimDataTab from './claim-data-tab';
import IDRGCodingTab from './idrg-coding-tab';
import INACBGCodingTab from './inacbg-coding-tab';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import {
  Loader2,
  ArrowLeft,
  FileText,
  Send,
  Printer,
  Play,
  CheckCircle,
  XCircle,
  Trash2,
  ScrollText,
  AlertTriangle,
  RotateCcw,
  MoreVertical,
  UserPen,
  ChevronDown,
  ChevronRight,
  Clock,
  Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

export default function EklaimDetailPage({ mode }: { mode?: 'rekam-medis' | 'cetakan' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [detail, setDetail] = useState<EKlaimLocal | null>(null);
  const [originalRM, setOriginalRM] = useState<OriginalRM>({});
  const hasSyncedClaimDataOnLoadRef = useRef(false);
  const mainStickyHeaderRef = useRef<HTMLDivElement | null>(null);

  // Claim form payload builder (provided by ClaimDataTab)
  const claimPayloadBuilderRef = useRef<(() => Record<string, any>) | null>(null);

  // Active tab state - persisted in localStorage per claim
  const [activeTab, setActiveTabRaw] = useState(() => {
    try {
      if (mode) return mode;
      return localStorage.getItem(`eklaim-tab-${id}`) || 'claim-data';
    } catch {
      return 'claim-data';
    }
  });
  const setActiveTab = useCallback((tab: string) => {
    setActiveTabRaw(tab);
    try { localStorage.setItem(`eklaim-tab-${id}`, tab); } catch { /* ignore */ }
  }, [id]);

  // Dialogs
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [updatePatientOpen, setUpdatePatientOpen] = useState(false);
  const [showHeaderPanels, setShowHeaderPanels] = useState(false);
  const [updatePatientForm, setUpdatePatientForm] = useState({
    nomor_kartu: '',
    nomor_rm: '',
    nama_pasien: '',
    tgl_lahir: '',
    gender: 0,
  });

  const loadData = useCallback(async (showLoading = true) => {
    if (!id) return;
    if (showLoading) setLoading(true);
    try {
      const response = await eklaimLocalApi.getDetail(Number(id));
      const d: EKlaimLocal = response.data || response;
      const orm: OriginalRM = response.original_rm || {};

      // Merge buttons from response into detail (for workflow action visibility)
      if (response.buttons) {
        d.buttons = response.buttons;
      }

      // Patch rm_duplicate from original RM if fields are empty
      if (d.rm_duplicate && !d.rm_duplicate.chief_complaint && !d.rm_duplicate.history_of_present_illness) {
        const a = orm.anamnesis;
        const pe = orm.physical_examination;
        const ap = orm.assessment_plan;
        const di = orm.disposition;
        if (a) {
          d.rm_duplicate.chief_complaint = a.chief_complaint || '';
          d.rm_duplicate.history_of_present_illness = a.history_of_present_illness || '';
          d.rm_duplicate.past_medical_history = a.past_medical_history || '';
          d.rm_duplicate.family_history = a.family_history || '';
          d.rm_duplicate.allergies = a.allergies || '';
          d.rm_duplicate.current_medications = a.current_medications || '';
        }
        if (pe) {
          d.rm_duplicate.general_condition = pe.general_condition || '';
          d.rm_duplicate.consciousness = pe.consciousness || '';
          d.rm_duplicate.blood_pressure = pe.blood_pressure || '';
          d.rm_duplicate.systolic = pe.systolic || 0;
          d.rm_duplicate.diastolic = pe.diastolic || 0;
          d.rm_duplicate.heart_rate = pe.heart_rate || '';
          d.rm_duplicate.respiratory_rate = pe.respiratory_rate || '';
          d.rm_duplicate.temperature = pe.temperature || '';
          d.rm_duplicate.oxygen_saturation = pe.oxygen_saturation || '';
          d.rm_duplicate.weight = pe.weight || '';
          d.rm_duplicate.height = pe.height || '';
          d.rm_duplicate.bmi = pe.bmi || 0;
          d.rm_duplicate.head_neck = pe.head_neck || '';
          d.rm_duplicate.eyes = pe.eyes || '';
          d.rm_duplicate.ent = pe.ent || '';
          d.rm_duplicate.thorax = pe.thorax || '';
          d.rm_duplicate.cardiac = pe.cardiac || '';
          d.rm_duplicate.pulmonary = pe.pulmonary || '';
          d.rm_duplicate.abdomen = pe.abdomen || '';
          d.rm_duplicate.extremities = pe.extremities || '';
          d.rm_duplicate.neurological = pe.neurological || '';
          d.rm_duplicate.skin = pe.skin || '';
        }
        if (ap) {
          d.rm_duplicate.clinical_assessment = ap.clinical_assessment || '';
          d.rm_duplicate.prognosis = ap.prognosis || '';
          d.rm_duplicate.treatment_plan = ap.treatment_plan || '';
          d.rm_duplicate.medication_plan = ap.medication_plan || '';
        }
        if (di) {
          d.rm_duplicate.disposition_type = di.disposition_type || '';
          d.rm_duplicate.rm_discharge_status = di.discharge_status || '';
          d.rm_duplicate.discharge_condition = di.discharge_condition || '';
          d.rm_duplicate.discharge_instruction = di.discharge_instruction || '';
          d.rm_duplicate.follow_up_instruction = di.follow_up_instruction || '';
        }
        // Patch diagnoses from original if empty
        if ((!d.rm_duplicate.diagnoses || d.rm_duplicate.diagnoses.length === 0) && orm.diagnoses && orm.diagnoses.length > 0) {
          d.rm_duplicate.diagnoses = orm.diagnoses.map((diag, i) => ({
            icd10_code: diag.icd10_code,
            icd10_name: diag.icd10_name,
            type: diag.type as 'primary' | 'secondary' | 'complication',
            sequence: i + 1,
          }));
        }
      }

      setDetail(d);
      setOriginalRM(orm);
    } catch {
      toast({ variant: 'destructive', title: 'Error!', description: 'Gagal memuat detail E-Klaim.' });
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    setPageTitle('Detail E-Klaim');
    loadData();
  }, [loadData]);

  useEffect(() => {
    // Reset one-time sync flag when navigating to another SEP detail
    hasSyncedClaimDataOnLoadRef.current = false;
  }, [id]);



  // Guard: if stored tab is no longer valid, fall back
  useEffect(() => {
    if (!detail) return;
    if (activeTab === 'inacbg' && !detail.idrg_final_success) {
      setActiveTab('idrg');
    }
  }, [detail, activeTab, setActiveTab]);

  // Refresh without loading spinner (for child tab callbacks)
  const refreshData = useCallback(() => loadData(false), [loadData]);

  useEffect(() => {
    // One-time auto sync from E-Klaim when page is first loaded.
    // Requirement: check workflow button eligibility first, then sync once without loop.
    const runAutoSync = async () => {
      if (!id || !detail || hasSyncedClaimDataOnLoadRef.current) return;

      const hasAnyWorkflowButton = Object.values(detail.buttons || {}).some(Boolean);
      const shouldSyncFromEKlaim = hasAnyWorkflowButton || !!detail.claim_final_success || !!detail.claim_send_success;
      hasSyncedClaimDataOnLoadRef.current = true;

      if (!shouldSyncFromEKlaim) return;

      try {
        await eklaimLocalApi.syncClaimDataFromEKlaim(Number(id));
        await loadData(false);
      } catch {
        // Silent fail to avoid interrupting page load UX.
      }
    };

    runAutoSync();
  }, [id, detail, loadData]);

  // ========= E-Klaim Actions =========
  const handleAction = async (action: string, actionData?: any) => {
    if (!id) return;
    setSubmitting(true);
    try {
      let response: any;
      switch (action) {
        case 'new_claim':
          response = await eklaimLocalApi.sendNewClaim(Number(id));
          break;
        case 'update_patient':
          response = await eklaimLocalApi.sendUpdatePatient(Number(id), actionData);
          setUpdatePatientOpen(false);
          break;
        case 'set_claim_data': {
          const payload = claimPayloadBuilderRef.current ? claimPayloadBuilderRef.current() : {};
          response = await eklaimLocalApi.sendSetClaimData(Number(id), payload);
          break;
        }
        case 'grouper':
          response = await eklaimLocalApi.sendGrouper(Number(id));
          break;
        case 'final':
          response = await eklaimLocalApi.sendFinal(Number(id));
          break;
        case 'claim_send':
          response = await eklaimLocalApi.sendClaimSend(Number(id));
          break;
        case 'claim_reedit':
          response = await eklaimLocalApi.sendClaimReedit(Number(id));
          break;
        case 'cancel':
          response = await eklaimLocalApi.sendCancel(Number(id), actionData?.reason);
          setCancelDialogOpen(false);
          setCancelReason('');
          break;
        case 'delete':
          response = await eklaimLocalApi.deleteClaim(Number(id));
          setDeleteDialogOpen(false);
          break;
        default:
          return;
      }
      toast({ variant: 'success', title: 'Berhasil!', description: response?.message || `Aksi ${action} berhasil.` });
      refreshData();
    } catch (err: any) {
      const errData = err?.response?.data;
      toast({ variant: 'destructive', title: 'Error!', description: errData?.error || `Gagal menjalankan ${action}.` });
      // If error response includes saved eklaim_local (e.g. form data saved but E-Klaim server failed),
      // update detail immediately so form shows the saved values
      if (errData?.eklaim_local) {
        setDetail(errData.eklaim_local);
      }
      refreshData();
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrintClaim = async () => {
    if (!id || !detail) return;

    setSubmitting(true);
    try {
      const res = await eklaimLocalApi.getClaimPrint(Number(id));
      const rawData = res?.response?.data;
      if (!rawData || typeof rawData !== 'string') {
        throw new Error('Data PDF tidak ditemukan dari response claim_print.');
      }

      const cleanBase64 = rawData
        .replace(/^data:application\/pdf;base64,/, '')
        .replace(/\s+/g, '');

      const binary = atob(cleanBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `klaim-${detail.no_sep || id}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({ variant: 'success', title: 'Berhasil!', description: 'Berkas klaim berhasil diunduh.' });
    } catch (err: any) {
      const errMsg = err?.response?.data?.error || err?.message || 'Gagal mengambil berkas klaim.';
      toast({ variant: 'destructive', title: 'Error!', description: errMsg });
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd MMM yyyy HH:mm', { locale: localeId });
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (value?: number) => {
    if (value === undefined || value === null) return '-';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex flex-1 flex-col px-4">
        <p className="text-muted-foreground">Data E-Klaim tidak ditemukan.</p>
        <Button variant="outline" onClick={() => window.history.back()}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Kembali
        </Button>
      </div>
    );
  }

  const status = detail.status as EKlaimLocalStatus;

  return (
    <PageShell>
      {/* Tabs */}
      <Tabs variant="inline" value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 w-full flex-1 flex-col">
        {!mode && (
          <div ref={mainStickyHeaderRef} className="bg-[var(--canvas)]">
            {/* Header */}
            <PageHeader
              icon={FileText}
              title="Detail E-Klaim"
              description={`${detail.nama_pasien} · ${detail.no_sep}`}
              onBack={() => navigate('/eklaim/data-klaim')}
              badges={
                <Badge className={`rounded-[4px] px-2 py-0.5 text-[10px] font-semibold ${eklaimLocalStatusColors[status] || ''}`}>
                  {eklaimLocalStatusLabels[status] || status}
                </Badge>
              }
              actions={
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <SimpleTooltip content={showHeaderPanels ? 'Sembunyikan Ringkasan Progres' : 'Tampilkan Ringkasan Progres'}>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 rounded-[5px]"
                      onClick={() => setShowHeaderPanels((prev) => !prev)}
                    >
                      {showHeaderPanels ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-2)]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-2)]" />
                      )}
                    </Button>
                  </SimpleTooltip>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[5px] text-xs"
                    onClick={() => navigate(`/eklaim/data-klaim/${id}/rekam-medis`)}
                  >
                    <FileText className="mr-1.5 h-3.5 w-3.5" />
                    RM Casemix
                  </Button>

                  {/* Workflow action buttons */}
                  {status === 'draft' && (
                    <Button
                      variant="brand"
                      size="sm"
                      className="h-8 rounded-[5px] text-xs"
                      disabled={submitting}
                      onClick={() => handleAction('new_claim')}
                    >
                      {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
                      Buat Klaim
                    </Button>
                  )}
                  {detail.buttons?.final_claim && (
                    <Button
                      variant="brand"
                      size="sm"
                      className="h-8 rounded-[5px] text-xs"
                      disabled={submitting}
                      onClick={() => handleAction('final')}
                    >
                      {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="mr-1.5 h-3.5 w-3.5" />}
                      Finalisasi Klaim
                    </Button>
                  )}
                  {detail.buttons?.send_claim && (
                    <SimpleTooltip content="Cetak Berkas Klaim">
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-8 w-8 rounded-[5px]"
                        disabled={submitting || !detail.claim_final_success}
                        onClick={handlePrintClaim}
                      >
                        {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                      </Button>
                    </SimpleTooltip>
                  )}
                  {detail.buttons?.send_claim && (
                    <Button
                      variant="brand"
                      size="sm"
                      className="h-8 rounded-[5px] text-xs"
                      disabled={submitting}
                      onClick={() => handleAction('claim_send')}
                    >
                      {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                      Kirim Klaim
                    </Button>
                  )}

                  {/* Secondary actions dropdown */}
                  <DropdownMenu>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="icon" className="h-8 w-8 rounded-[5px]">
                            <MoreVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                      </TooltipTrigger>
                      <TooltipContent>Aksi Lainnya</TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align="end" className="w-48 rounded-[6px]">
                      <DropdownMenuItem onClick={() => navigate(`/eklaim/data-klaim/${id}/logs`)}>
                        <ScrollText className="mr-2 h-3.5 w-3.5" />
                        Lihat Log
                      </DropdownMenuItem>
                      {status !== 'draft' && (
                        <DropdownMenuItem
                          onClick={() => {
                            const sep = detail?.sep;
                            const patient = sep?.patient;
                            const tglLahirRaw = sep?.tgl_lahir || patient?.tanggal_lahir || '';
                            const tglLahir = tglLahirRaw.length >= 10 ? tglLahirRaw.substring(0, 10) : tglLahirRaw;
                            const jk = sep?.jenis_kelamin || patient?.jenis_kelamin || '';
                            setUpdatePatientForm({
                              nomor_kartu: sep?.no_kartu || detail?.no_kartu || '',
                              nomor_rm: sep?.no_mr || patient?.no_rm || '',
                              nama_pasien: sep?.nama_pasien || detail?.nama_pasien || patient?.nama_lengkap || '',
                              tgl_lahir: tglLahir,
                              gender: jk === 'L' ? 1 : jk === 'P' ? 2 : 0,
                            });
                            setUpdatePatientOpen(true);
                          }}
                          disabled={submitting}
                        >
                          <UserPen className="mr-2 h-3.5 w-3.5" />
                          Update Pasien
                        </DropdownMenuItem>
                      )}
                      {detail.buttons?.reedit_claim && (
                        <DropdownMenuItem onClick={() => handleAction('claim_reedit')} disabled={submitting}>
                          <RotateCcw className="mr-2 h-3.5 w-3.5" />
                          Edit Ulang Klaim
                        </DropdownMenuItem>
                      )}
                      {status !== 'draft' && (
                        <DropdownMenuItem onClick={() => setCancelDialogOpen(true)} disabled={submitting}>
                          <XCircle className="mr-2 h-3.5 w-3.5" />
                          Batal Klaim
                        </DropdownMenuItem>
                      )}
                      {status !== 'draft' && (
                        <DropdownMenuItem
                          onClick={() => setDeleteDialogOpen(true)}
                          disabled={submitting}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-3.5 w-3.5" />
                          Hapus Klaim
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              }
            />

            {/* Collapsible Progress & Grouper Summary Band (no card-in-card) */}
            {showHeaderPanels && (
              <div className="border-b border-[var(--line)] bg-[var(--subtle)] divide-y divide-[var(--line)]">
                {detail.last_error && (
                  <div className="flex items-start gap-2.5 bg-rose-50/70 px-5 py-2.5 text-xs text-rose-800 dark:bg-rose-950/20 dark:text-rose-200">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-600" />
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">Error terakhir: </span>
                      <span>{detail.last_error}</span>
                      {detail.last_error_at && (
                        <span className="ml-2 font-mono text-[10.5px] opacity-75">({formatDate(detail.last_error_at)})</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-4">
                  {/* Compact 6-stage pipeline */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'New Claim', done: detail.new_claim_success },
                      { label: 'Data Klaim', done: detail.set_claim_data_success },
                      { label: 'iDRG Final', done: detail.idrg_final_success },
                      { label: 'INA-CBG Final', done: detail.inacbg_final_success },
                      { label: 'Klaim Final', done: detail.claim_final_success },
                      { label: 'Terkirim', done: detail.claim_send_success },
                    ].map((step, idx) => (
                      <div key={step.label} className="inline-flex items-center gap-1.5">
                        {idx > 0 && <span className="text-[10px] text-[var(--ink-3)]">/</span>}
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[11px] font-medium',
                            step.done
                              ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                              : 'border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-3)]'
                          )}
                        >
                          {step.done ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3 opacity-60" />}
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Inline KPI Strip */}
                  {(detail.idrg_code || detail.inacbg_cbg_code || detail.cbg_code) && (
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      {detail.idrg_code && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">iDRG</span>
                          <span className="font-mono font-bold text-[var(--ink)]">{detail.idrg_code}</span>
                          {detail.idrg_cost_weight && (
                            <span className="font-mono text-[11px] text-[var(--ink-3)]">(CW {detail.idrg_cost_weight})</span>
                          )}
                        </div>
                      )}
                      {detail.inacbg_cbg_code && (
                        <div className="flex items-center gap-2 border-l border-[var(--line)] pl-4">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">INA-CBG</span>
                          <span className="font-mono font-bold text-[var(--ink)]">{detail.inacbg_cbg_code}</span>
                          <span className="font-mono font-semibold text-[var(--wa)]">
                            {formatCurrency(parseFloat(detail.inacbg_tariff) || 0)}
                          </span>
                        </div>
                      )}
                      {detail.cbg_code && !detail.idrg_code && !detail.inacbg_cbg_code && (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">CBG</span>
                          <span className="font-mono font-bold text-[var(--ink)]">{detail.cbg_code}</span>
                          <span className="font-mono font-semibold text-[var(--wa)]">{formatCurrency(detail.cbg_tariff)}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Underlined Warm Paper Tabs (single flush hairline — zero double border) */}
            <TabsList className="gap-6 overflow-x-auto bg-[var(--canvas)] px-5">
              <TabsTrigger
                value="claim-data"
                className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  Data Klaim
                  {detail.set_claim_data_success && <span className="size-1.5 rounded-full bg-[var(--wa)]" />}
                </span>
              </TabsTrigger>
              <TabsTrigger
                value="idrg"
                className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  Coding iDRG
                  {detail.idrg_final_success && <span className="size-1.5 rounded-full bg-[var(--wa)]" />}
                </span>
              </TabsTrigger>
              {detail.idrg_final_success && (
                <TabsTrigger
                  value="inacbg"
                  className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    Coding INA-CBG
                    {detail.inacbg_final_success && <span className="size-1.5 rounded-full bg-[var(--wa)]" />}
                  </span>
                </TabsTrigger>
              )}
              <TabsTrigger
                value="cetakan"
                className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]"
              >
                Cetakan Berkas
              </TabsTrigger>
              <TabsTrigger
                value="status"
                className="px-0 py-2.5 text-[var(--ink-2)] data-[state=active]:text-[var(--wa)]"
              >
                Status &amp; Riwayat
              </TabsTrigger>
            </TabsList>
          </div>
        )}

        {/* Standalone Mode: Cetakan */}
        {mode === 'cetakan' && (
          <div className="p-5">
            <CetakanTab detail={detail} originalRM={originalRM} />
          </div>
        )}

        {/* Tab: Claim Data (flush Warm Paper bands — zero card-in-card) */}
        <TabsContent value="claim-data" className="mt-0 p-0">
          <ClaimDataTab
            detail={detail}
            originalRM={originalRM}
            onBuildPayload={(builder) => { claimPayloadBuilderRef.current = builder; }}
            onRefresh={refreshData}
            disabled={detail.idrg_final_success}
            onSubmitClaimData={() => handleAction('set_claim_data')}
            submitting={submitting}
          />
        </TabsContent>

        {/* Tab: Coding iDRG (flush workbench) */}
        <TabsContent value="idrg" className="mt-0 p-0">
          <IDRGCodingTab detail={detail} onRefresh={refreshData} />
        </TabsContent>

        {/* Tab: Coding INACBG (flush workbench) */}
        {detail.idrg_final_success && (
          <TabsContent value="inacbg" className="mt-0 p-0">
            <INACBGCodingTab detail={detail} onRefresh={refreshData} />
          </TabsContent>
        )}

        {/* Tab: Cetakan */}
        <TabsContent value="cetakan" className="mt-0 p-5">
          <CetakanTab detail={detail} originalRM={originalRM} />
        </TabsContent>

        {/* Tab: Status & Riwayat (flush hairline ledger) */}
        <TabsContent value="status" className="mt-0 p-0">
          <div className="divide-y divide-[var(--line)]">
            <div className="bg-[var(--subtle)] px-5 py-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">Tahapan Proses Klaim</h3>
                <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                  New Claim → Set Claim Data → Coding iDRG → Coding INA-CBG → Claim Final → Kirim Klaim
                </p>
              </div>
              {detail.idrg_final_success && (
                <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-2 py-0.5 text-[11px] text-[var(--ink-2)]">
                  <Lock className="h-3 w-3 text-amber-600" />
                  iDRG Final
                </span>
              )}
            </div>

            {[
              {
                step: '01',
                title: 'New Claim',
                done: detail.new_claim_success,
                meta: detail.new_claim_sent_at ? `Dikirim ${formatDate(detail.new_claim_sent_at)}` : 'Belum dikirim',
              },
              {
                step: '02',
                title: 'Set Claim Data',
                done: detail.set_claim_data_success,
                meta: detail.set_claim_data_sent_at ? `Dikirim ${formatDate(detail.set_claim_data_sent_at)}` : 'Belum dikirim',
              },
              {
                step: '03',
                title: 'Coding & Grouper iDRG',
                done: detail.idrg_final_success,
                meta: detail.idrg_code
                  ? `${detail.idrg_code}${detail.idrg_cost_weight ? ` · CW ${detail.idrg_cost_weight}` : ''}${detail.idrg_final_success ? ' · Final' : ' · Draft'}`
                  : 'Belum dilakukan grouping iDRG',
              },
              {
                step: '04',
                title: 'Coding & Grouper INA-CBG',
                done: detail.inacbg_final_success,
                meta: detail.inacbg_cbg_code
                  ? `${detail.inacbg_cbg_code} · ${formatCurrency(parseFloat(detail.inacbg_tariff) || 0)}${detail.inacbg_final_success ? ' · Final' : ' · Draft'}`
                  : 'Belum dilakukan grouping INA-CBG',
              },
              {
                step: '05',
                title: 'Claim Final',
                done: detail.claim_final_success,
                meta: detail.claim_final_sent_at ? `Difinalisasi ${formatDate(detail.claim_final_sent_at)}` : 'Belum difinalisasi',
              },
              {
                step: '06',
                title: 'Kirim Klaim',
                done: detail.claim_send_success,
                meta: detail.claim_send_sent_at
                  ? `Dikirim ${formatDate(detail.claim_send_sent_at)}${detail.claim_data_last_sync_at ? ` · Sinkron ${formatDate(detail.claim_data_last_sync_at)}` : ''}`
                  : 'Belum dikirim',
              },
            ].map((row) => (
              <div key={row.step} className="flex items-center justify-between gap-4 bg-[var(--canvas)] px-5 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-[var(--ink-3)] w-6 shrink-0">{row.step}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ink)]">{row.title}</p>
                    <p className="text-[11px] font-mono text-[var(--ink-3)] truncate">{row.meta}</p>
                  </div>
                </div>
                {row.done ? (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--wa-tint)] px-2 py-0.5 text-[11px] font-medium text-[var(--wa)] shrink-0">
                    <CheckCircle className="h-3 w-3" />
                    Selesai
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-3)] shrink-0">
                    Menunggu
                  </span>
                )}
              </div>
            ))}

            {(detail.new_claim_response || detail.set_claim_data_response || detail.claim_final_response || detail.claim_send_response || detail.claim_reedit_response) && (
              <div className="bg-[var(--subtle)] px-5 py-4 space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">Response Server Terakhir</h4>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {[
                    { label: 'New Claim', value: detail.new_claim_response },
                    { label: 'Set Claim Data', value: detail.set_claim_data_response },
                    { label: 'Claim Final', value: detail.claim_final_response },
                    { label: 'Kirim Klaim', value: detail.claim_send_response },
                    { label: 'Reedit Klaim', value: detail.claim_reedit_response },
                  ]
                    .filter((item) => Boolean(item.value))
                    .map((item) => (
                      <div key={item.label} className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] overflow-hidden">
                        <div className="border-b border-[var(--line)] bg-[var(--rail)] px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                          {item.label}
                        </div>
                        <pre className="p-3 font-mono text-[11px] text-[var(--ink-2)] overflow-x-auto max-h-36">
                          {item.value}
                        </pre>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Cancel Dialog */}
      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent className="max-w-md p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Batal Klaim
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Masukkan alasan pembatalan untuk dikirim ke server E-Klaim.
            </DialogDescription>
          </DialogHeader>
          <div className="bg-[var(--subtle)] px-5 py-4">
            <Textarea
              placeholder="Alasan pembatalan klaim..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="min-h-[84px] rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setCancelDialogOpen(false)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-8 rounded-[5px] px-3.5 text-xs"
              disabled={!cancelReason || submitting}
              onClick={() => handleAction('cancel', { reason: cancelReason })}
            >
              {submitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Kirim Pembatalan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Update Patient Dialog */}
      <Dialog open={updatePatientOpen} onOpenChange={setUpdatePatientOpen}>
        <DialogContent className="max-w-md p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Update Data Pasien
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Perbarui identitas pasien pada server E-Klaim sebelum finalisasi.
            </DialogDescription>
          </DialogHeader>
          <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]">
            <div className="grid gap-3 px-5 py-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="up-nomor-kartu" className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Nomor Kartu</Label>
                <Input
                  id="up-nomor-kartu"
                  value={updatePatientForm.nomor_kartu}
                  onChange={(e) => setUpdatePatientForm((f) => ({ ...f, nomor_kartu: e.target.value }))}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="up-nomor-rm" className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Nomor RM</Label>
                <Input
                  id="up-nomor-rm"
                  value={updatePatientForm.nomor_rm}
                  onChange={(e) => setUpdatePatientForm((f) => ({ ...f, nomor_rm: e.target.value }))}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
            </div>
            <div className="px-5 py-3 space-y-1">
              <Label htmlFor="up-nama" className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Nama Pasien</Label>
              <Input
                id="up-nama"
                value={updatePatientForm.nama_pasien}
                onChange={(e) => setUpdatePatientForm((f) => ({ ...f, nama_pasien: e.target.value }))}
                className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
              />
            </div>
            <div className="grid gap-3 px-5 py-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="up-tgl-lahir" className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Tanggal Lahir</Label>
                <Input
                  id="up-tgl-lahir"
                  type="date"
                  value={updatePatientForm.tgl_lahir}
                  onChange={(e) => setUpdatePatientForm((f) => ({ ...f, tgl_lahir: e.target.value }))}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Jenis Kelamin</Label>
                <Select
                  value={String(updatePatientForm.gender)}
                  onValueChange={(v) => setUpdatePatientForm((f) => ({ ...f, gender: Number(v) }))}
                >
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Pilih" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Laki-laki</SelectItem>
                    <SelectItem value="2">Perempuan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setUpdatePatientOpen(false)}>
              Batal
            </Button>
            <Button
              variant="brand"
              size="sm"
              className="h-8 rounded-[5px] px-3.5 text-xs"
              disabled={submitting || !updatePatientForm.nama_pasien}
              onClick={() => handleAction('update_patient', updatePatientForm)}
            >
              {submitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Kirim Update
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Hapus Klaim
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Klaim akan dihapus permanen dari server E-Klaim lokal.
            </DialogDescription>
          </DialogHeader>
          <div className="bg-[var(--subtle)] px-5 py-4 text-xs text-[var(--ink-2)]">
            Apakah Anda yakin ingin menghapus klaim <span className="font-mono font-semibold text-[var(--ink)]">{detail.no_sep}</span>? Tindakan ini tidak dapat dibatalkan.
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setDeleteDialogOpen(false)}>
              Batal
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="h-8 rounded-[5px] px-3.5 text-xs"
              disabled={submitting}
              onClick={() => handleAction('delete')}
            >
              {submitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Hapus Permanen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}


