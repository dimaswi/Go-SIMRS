import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SimpleTooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { eklaimLocalApi } from '@/lib/api/eklaim-local';
import type { EKlaimLocal } from '@/lib/api/eklaim-local';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2,
  Search,
  CheckCircle,
  XCircle,
  BarChart3,
  RotateCcw,
  AlertTriangle,
  Plus,
  Download,
  Code2,
  ArrowUp,
  Trash2,
  Save,
  X,
  Lock,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

interface CodeEntry {
  code: string;
  multiplicity: number;
}

const parseCodeEntries = (raw?: string): CodeEntry[] => {
  if (!raw) return [];
  return raw
    .split('#')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const [c, m] = entry.split('+');
      return {
        code: (c || '').trim().toUpperCase(),
        multiplicity: m ? Math.max(1, parseInt(m, 10) || 1) : 1,
      };
    })
    .filter((e) => e.code !== '');
};

const formatCodeEntries = (entries: CodeEntry[]): string => {
  if (entries.length === 0) return '#';
  return entries
    .map((e) => (e.multiplicity > 1 ? `${e.code}+${e.multiplicity}` : e.code))
    .join('#');
};

const parseManualCodeInput = (raw: string): { code: string; multiplicity: number } => {
  const [c, m] = raw.trim().split('+');
  return {
    code: (c || '').trim().toUpperCase(),
    multiplicity: m ? Math.max(1, Math.min(99, parseInt(m, 10) || 1)) : 1,
  };
};

const normalizeExpanded = (val: unknown): ExpandedItem[] => {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter((it): it is ExpandedItem => !!it && typeof it === 'object' && typeof (it as any).code === 'string');
  if (typeof val === 'object') {
    return Object.values(val as Record<string, unknown>).filter(
      (it): it is ExpandedItem => !!it && typeof it === 'object' && typeof (it as any).code === 'string'
    );
  }
  return [];
};

const extractINACBGExpanded = (
  directRaw: string | undefined,
  importRaw: string | undefined,
  kind: 'diagnosa' | 'procedure'
): ExpandedItem[] => {
  if (directRaw) {
    try {
      const parsed = JSON.parse(directRaw);
      const list = normalizeExpanded(
        parsed?.data?.expanded ?? parsed?.response?.data?.expanded ?? parsed?.expanded
      );
      if (list.length > 0) return list;
    } catch {
      /* fallback to import response */
    }
  }
  if (importRaw) {
    try {
      const parsed = JSON.parse(importRaw);
      const section =
        parsed?.data?.[kind] ?? parsed?.response?.data?.[kind] ?? parsed?.[kind];
      return normalizeExpanded(section?.expanded);
    } catch {
      return [];
    }
  }
  return [];
};

interface INACBGCodingTabProps {
  detail: EKlaimLocal;
  onRefresh: () => void;
}

interface SearchResultItem {
  code: string;
  description: string;
  im?: boolean;
}

interface ExpandedItem {
  code: string;
  display: string;
  no: string;
  validcode: string;
  metadata?: { code: string; message: string; error_no?: string };
}

interface SpecialCMGOptionItem {
  code: string;
  description: string;
  type: string;
}

export default function INACBGCodingTab({ detail, onRefresh }: INACBGCodingTabProps) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const grouped = detail.inacbg_grouper_stage1_success || detail.inacbg_grouper_stage2_success;
  const cbgCodeNormalized = String(detail.inacbg_cbg_code || '').trim().toUpperCase();
  const cbgDescNormalized = String(detail.inacbg_cbg_description || '').trim();
  const inacbgStatusNorm = String(detail.inacbg_status_cd || '').trim().toLowerCase();
  const isXCodeINACBG =
    cbgCodeNormalized === 'X' ||
    cbgCodeNormalized.startsWith('X-') ||
    cbgCodeNormalized.endsWith('-X');
  const isFailedINACBG =
    isXCodeINACBG ||
    /^(gagal|failed)\s*:|empty\s+result|ungroupable|unrelated/i.test(cbgDescNormalized) ||
    (inacbgStatusNorm !== '' && inacbgStatusNorm !== 'normal' && inacbgStatusNorm !== 'final');
  const [groupedOverride, setGroupedOverride] = useState(false);
  const [stage2LockedOverride, setStage2LockedOverride] = useState(false);
  const [codingEditMode, setCodingEditMode] = useState(false);
  const showCodingForm = !(grouped || groupedOverride) || codingEditMode;

  // Diagnosa state (supports secondary duplicates & +N multiplicity)
  const [diagEntries, setDiagEntries] = useState<CodeEntry[]>(() => parseCodeEntries(detail.inacbg_diagnosa));
  const [diagSearchKeyword, setDiagSearchKeyword] = useState('');
  const [diagSearchResults, setDiagSearchResults] = useState<SearchResultItem[]>([]);
  const [diagDropdownOpen, setDiagDropdownOpen] = useState(false);
  const [diagSearching, setDiagSearching] = useState(false);
  const [diagMetaMap, setDiagMetaMap] = useState<Record<string, SearchResultItem>>({});
  const [diagExpanded, setDiagExpanded] = useState<ExpandedItem[]>(() =>
    extractINACBGExpanded(detail.inacbg_diagnosa_response, detail.inacbg_import_response, 'diagnosa')
  );

  // Procedure state (supports secondary duplicates & +N multiplicity)
  const [procEntries, setProcEntries] = useState<CodeEntry[]>(() => parseCodeEntries(detail.inacbg_procedure));
  const [procSearchKeyword, setProcSearchKeyword] = useState('');
  const [procSearchResults, setProcSearchResults] = useState<SearchResultItem[]>([]);
  const [procDropdownOpen, setProcDropdownOpen] = useState(false);
  const [procSearching, setProcSearching] = useState(false);
  const [procMetaMap, setProcMetaMap] = useState<Record<string, SearchResultItem>>({});
  const [procExpanded, setProcExpanded] = useState<ExpandedItem[]>(() =>
    extractINACBGExpanded(detail.inacbg_procedure_response, detail.inacbg_import_response, 'procedure')
  );

  const diagBoxRef = useRef<HTMLDivElement>(null);
  const procBoxRef = useRef<HTMLDivElement>(null);

  // Special CMG
  const specialCMGOptions: SpecialCMGOptionItem[] = (() => {
    if (detail.special_cmg_options) {
      try {
        return JSON.parse(detail.special_cmg_options) || [];
      } catch {
        return [];
      }
    }
    return [];
  })();
  const [selectedCMG, setSelectedCMG] = useState<string[]>(() =>
    detail.selected_special_cmg ? detail.selected_special_cmg.split('#').filter(Boolean) : []
  );

  const disabled = detail.inacbg_final_success;
  const buttons = detail.buttons || {};
  const hasSpecialCMG = specialCMGOptions.length > 0;
  const specialCMGDisabled = disabled || detail.inacbg_grouper_stage2_success || stage2LockedOverride;

  const getCMGOptionsByType = (typeKey: 'procedure' | 'prosthesis' | 'investigation' | 'drug') => {
    const keywords: Record<'procedure' | 'prosthesis' | 'investigation' | 'drug', string[]> = {
      procedure: ['procedure', 'proc', 'special procedure'],
      prosthesis: ['prosthesis', 'prosthetic'],
      investigation: ['investigation', 'investigasi'],
      drug: ['drug', 'obat'],
    };
    const terms = keywords[typeKey];
    return specialCMGOptions.filter((opt) => {
      const t = String(opt.type || '').toLowerCase();
      return terms.some((term) => t.includes(term));
    });
  };

  const getSelectedCMGByType = (typeKey: 'procedure' | 'prosthesis' | 'investigation' | 'drug') => {
    const opts = getCMGOptionsByType(typeKey);
    const found = opts.find((opt) => selectedCMG.includes(opt.code));
    return found?.code || '';
  };

  const setSelectedCMGByType = (
    typeKey: 'procedure' | 'prosthesis' | 'investigation' | 'drug',
    code: string
  ) => {
    const opts = getCMGOptionsByType(typeKey);
    const optCodes = new Set(opts.map((opt) => opt.code));
    setSelectedCMG((prev) => {
      const withoutCategory = prev.filter((c) => !optCodes.has(c));
      if (!code) return withoutCategory;
      return [...withoutCategory, code];
    });
  };

  // Close inline popovers on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (diagBoxRef.current && !diagBoxRef.current.contains(e.target as Node)) {
        setDiagDropdownOpen(false);
      }
      if (procBoxRef.current && !procBoxRef.current.contains(e.target as Node)) {
        setProcDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Sync local state when detail prop changes
  useEffect(() => {
    setDiagEntries(parseCodeEntries(detail.inacbg_diagnosa));
  }, [detail.inacbg_diagnosa]);

  useEffect(() => {
    setDiagExpanded(
      extractINACBGExpanded(detail.inacbg_diagnosa_response, detail.inacbg_import_response, 'diagnosa')
    );
  }, [detail.inacbg_diagnosa_response, detail.inacbg_import_response]);

  useEffect(() => {
    setProcEntries(parseCodeEntries(detail.inacbg_procedure));
  }, [detail.inacbg_procedure]);

  useEffect(() => {
    setProcExpanded(
      extractINACBGExpanded(detail.inacbg_procedure_response, detail.inacbg_import_response, 'procedure')
    );
  }, [detail.inacbg_procedure_response, detail.inacbg_import_response]);

  useEffect(() => {
    const cmg = detail.selected_special_cmg ? detail.selected_special_cmg.split('#').filter(Boolean) : [];
    setSelectedCMG(cmg);
  }, [detail.selected_special_cmg]);

  useEffect(() => {
    setStage2LockedOverride(!!detail.inacbg_grouper_stage2_success);
  }, [detail.id, detail.inacbg_grouper_stage2_success]);

  useEffect(() => {
    if (detail.inacbg_grouper_stage1_success || detail.inacbg_grouper_stage2_success) {
      setGroupedOverride(false);
      setCodingEditMode(false);
    }
  }, [detail.inacbg_grouper_stage1_success, detail.inacbg_grouper_stage2_success]);

  // ========= Diagnosa Search =========
  const searchDiagnosa = useCallback(
    async (keywordOverride?: string) => {
      const kw = (keywordOverride ?? diagSearchKeyword).trim();
      if (!kw) return;
      setDiagSearching(true);
      setDiagDropdownOpen(true);
      try {
        const res = await eklaimLocalApi.searchDiagnosisINACBG(kw);
        const raw = res?.data;
        const data: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        setDiagSearchResults(
          data.map((item: any) => ({
            code: item.code || item[1] || '',
            description: item.description || item[0] || '',
            im: !!item.im,
          }))
        );
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal mencari diagnosa.' });
      } finally {
        setDiagSearching(false);
      }
    },
    [diagSearchKeyword, toast]
  );

  useEffect(() => {
    const kw = diagSearchKeyword.trim();
    if (kw.length < 2) {
      setDiagSearchResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchDiagnosa(kw);
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagSearchKeyword]);

  const addDiagCode = (rawInput: string, meta?: SearchResultItem) => {
    const { code: trimmed, multiplicity: mult } = parseManualCodeInput(rawInput);
    if (!trimmed) return;
    if (meta) {
      setDiagMetaMap((prev) => ({ ...prev, [trimmed]: meta }));
    }
    setDiagEntries((prev) => {
      if (prev.length === 0) {
        return [{ code: trimmed, multiplicity: 1 }];
      }
      return [...prev, { code: trimmed, multiplicity: mult }];
    });
    setDiagSearchKeyword('');
    setDiagSearchResults([]);
    setDiagDropdownOpen(false);
  };

  const promoteDiagToPrimary = (index: number) => {
    if (index <= 0 || index >= diagEntries.length) return;
    setDiagEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved.multiplicity > 1) {
        next.splice(index - 1, 0, { code: moved.code, multiplicity: moved.multiplicity - 1 });
      }
      next.unshift({ code: moved.code, multiplicity: 1 });
      return next;
    });
  };

  const updateDiagMultiplicity = (index: number, mult: number) => {
    const clamped = Math.max(1, Math.min(99, mult || 1));
    setDiagEntries((prev) => prev.map((e, i) => (i === index ? { ...e, multiplicity: clamped } : e)));
  };

  const removeDiagCode = (index: number) => {
    setDiagEntries((prev) => prev.filter((_, i) => i !== index));
  };

  // ========= Procedure Search =========
  const searchProcedure = useCallback(
    async (keywordOverride?: string) => {
      const kw = (keywordOverride ?? procSearchKeyword).trim();
      if (!kw) return;
      setProcSearching(true);
      setProcDropdownOpen(true);
      try {
        const res = await eklaimLocalApi.searchProceduresINACBG(kw);
        const raw = res?.data;
        const data: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        setProcSearchResults(
          data.map((item: any) => ({
            code: item.code || item[1] || '',
            description: item.description || item[0] || '',
            im: !!item.im,
          }))
        );
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal mencari prosedur.' });
      } finally {
        setProcSearching(false);
      }
    },
    [procSearchKeyword, toast]
  );

  useEffect(() => {
    const kw = procSearchKeyword.trim();
    if (kw.length < 2) {
      setProcSearchResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchProcedure(kw);
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [procSearchKeyword]);

  const addProcCode = (rawInput: string, meta?: SearchResultItem) => {
    const { code: trimmed, multiplicity: mult } = parseManualCodeInput(rawInput);
    if (!trimmed) return;
    if (meta) {
      setProcMetaMap((prev) => ({ ...prev, [trimmed]: meta }));
    }
    setProcEntries((prev) => [...prev, { code: trimmed, multiplicity: mult }]);
    setProcSearchKeyword('');
    setProcSearchResults([]);
    setProcDropdownOpen(false);
  };

  const updateProcMultiplicity = (index: number, mult: number) => {
    const clamped = Math.max(1, Math.min(99, mult || 1));
    setProcEntries((prev) => prev.map((e, i) => (i === index ? { ...e, multiplicity: clamped } : e)));
  };

  const removeProcCode = (index: number) => {
    setProcEntries((prev) => prev.filter((_, i) => i !== index));
  };

  // ========= API Actions (rules unchanged) =========
  const handleImport = async () => {
    setSubmitting(true);
    try {
      const res = await eklaimLocalApi.sendImportINACBG(detail.id);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Import iDRG ke INACBG berhasil.' });
      const importData = res?.response?.data || res?.data || res;
      if (importData?.diagnosa?.string) {
        setDiagEntries(parseCodeEntries(importData.diagnosa.string));
        setDiagExpanded(normalizeExpanded(importData.diagnosa.expanded));
      }
      if (importData?.procedure?.string) {
        setProcEntries(parseCodeEntries(importData.procedure.string));
        setProcExpanded(normalizeExpanded(importData.procedure.expanded));
      }
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal import iDRG ke INACBG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDiagnosa = async () => {
    if (diagEntries.length === 0) {
      toast({ variant: 'destructive', title: 'Error!', description: 'Masukkan minimal 1 kode diagnosa.' });
      return;
    }
    setSubmitting(true);
    try {
      const diagnosa = formatCodeEntries(diagEntries);
      const res = await eklaimLocalApi.sendINACBGDiagnosaSet(detail.id, { diagnosa });
      const expanded = normalizeExpanded(res?.response?.data?.expanded ?? res?.data?.expanded ?? res?.expanded);
      setDiagExpanded(expanded);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Diagnosa INACBG berhasil diset.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal set diagnosa INACBG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetProcedure = async () => {
    setSubmitting(true);
    try {
      const procedure = formatCodeEntries(procEntries);
      const res = await eklaimLocalApi.sendINACBGProcedureSet(detail.id, { procedure });
      const expanded = normalizeExpanded(res?.response?.data?.expanded ?? res?.data?.expanded ?? res?.expanded);
      setProcExpanded(expanded);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Prosedur INACBG berhasil diset.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal set prosedur INACBG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGrouperStage1 = async () => {
    if (diagEntries.length === 0) {
      toast({ variant: 'destructive', title: 'Error!', description: 'Masukkan minimal 1 kode diagnosa.' });
      return;
    }
    setSubmitting(true);
    try {
      const diagnosa = formatCodeEntries(diagEntries);
      const diagRes = await eklaimLocalApi.sendINACBGDiagnosaSet(detail.id, { diagnosa });
      setDiagExpanded(normalizeExpanded(diagRes?.response?.data?.expanded ?? diagRes?.data?.expanded ?? diagRes?.expanded));

      const procedure = formatCodeEntries(procEntries);
      const procRes = await eklaimLocalApi.sendINACBGProcedureSet(detail.id, { procedure });
      setProcExpanded(normalizeExpanded(procRes?.response?.data?.expanded ?? procRes?.data?.expanded ?? procRes?.expanded));

      await eklaimLocalApi.sendGrouperINACBGStage1(detail.id);
      setGroupedOverride(true);
      setCodingEditMode(false);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Grouping INACBG berhasil.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal grouping INACBG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGrouperStage2 = async () => {
    setSubmitting(true);
    try {
      const special_cmg = selectedCMG.join('#');
      await eklaimLocalApi.sendGrouperINACBGStage2(detail.id, { special_cmg });
      setStage2LockedOverride(true);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Grouping INACBG Stage 2 berhasil.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal grouping INACBG stage 2.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinal = async () => {
    setSubmitting(true);
    try {
      await eklaimLocalApi.sendFinalINACBG(detail.id);
      toast({ variant: 'success', title: 'Berhasil!', description: 'INACBG berhasil di-finalisasi.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal finalisasi INACBG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReedit = async () => {
    setSubmitting(true);
    try {
      await eklaimLocalApi.sendReeditINACBG(detail.id);
      toast({ variant: 'success', title: 'Berhasil!', description: 'INACBG berhasil di-reedit.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal reedit INACBG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const diagExpandedMap = useMemo(() => {
    const map = new Map<string, ExpandedItem>();
    for (const item of diagExpanded) {
      map.set(item.code.trim().toUpperCase(), item);
    }
    return map;
  }, [diagExpanded]);

  const procExpandedMap = useMemo(() => {
    const map = new Map<string, ExpandedItem>();
    for (const item of procExpanded) {
      map.set(item.code.trim().toUpperCase(), item);
    }
    return map;
  }, [procExpanded]);

  const hasInvalidDiagIM = diagExpanded.some((item) => item.validcode !== '1');
  const hasInvalidProcIM = procExpanded.some((item) => item.validcode !== '1');

  const currentDiagStr = formatCodeEntries(diagEntries);
  const savedDiagStr = detail.inacbg_diagnosa || '#';
  const diagUnsaved = currentDiagStr !== savedDiagStr;

  const currentProcStr = formatCodeEntries(procEntries);
  const savedProcStr = detail.inacbg_procedure || '#';
  const procUnsaved = currentProcStr !== savedProcStr;

  return (
    <div className="divide-y divide-[var(--line)]">
      {/* Compact Flush Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--subtle)] px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
            Coding INA-CBG
          </h3>
          <span className="text-xs text-[var(--ink-3)]">
            Diagnosa &amp; prosedur untuk grouping dan penetapan tarif klaim
          </span>
          {disabled && (
            <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--wa)]">
              <Lock className="h-3 w-3" /> Final
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showCodingForm && !disabled && (
            <SimpleTooltip
              content={
                detail.inacbg_import_response
                  ? 'Import ulang kode diagnosa & prosedur dari iDRG (sudah pernah import)'
                  : 'Salin kode diagnosa & prosedur dari hasil iDRG'
              }
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                onClick={handleImport}
                disabled={submitting}
              >
                {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
                Import dari iDRG
              </Button>
            </SimpleTooltip>
          )}

          {(detail.inacbg_grouper_stage1_response || detail.inacbg_grouper_stage2_response) && (
            <Dialog>
              <SimpleTooltip content="Lihat Raw Response JSON INA-CBG">
                <DialogTrigger asChild>
                  <Button variant="outline" size="icon" className="h-7 w-7 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]">
                    <Code2 className="h-3.5 w-3.5" />
                  </Button>
                </DialogTrigger>
              </SimpleTooltip>
              <DialogContent className="flex max-h-[82vh] max-w-2xl flex-col gap-0 overflow-hidden border-[var(--line)] bg-[var(--canvas)] p-0">
                <DialogHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
                  <DialogTitle className="text-sm font-bold text-[var(--ink)]">Raw Response JSON — INA-CBG Grouper</DialogTitle>
                  <DialogDescription className="text-xs text-[var(--ink-3)]">
                    Payload balasan asli dari server E-Klaim untuk Grouper Stage 1 dan Stage 2.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex-1 space-y-4 overflow-y-auto p-5">
                  {detail.inacbg_grouper_stage1_response && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Response Grouper Stage 1</p>
                      <pre className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 font-mono text-xs text-[var(--ink)]">
                        {(() => {
                          try {
                            return JSON.stringify(JSON.parse(detail.inacbg_grouper_stage1_response), null, 2);
                          } catch {
                            return detail.inacbg_grouper_stage1_response;
                          }
                        })()}
                      </pre>
                    </div>
                  )}
                  {detail.inacbg_grouper_stage2_response && (
                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Response Grouper Stage 2</p>
                      <pre className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 font-mono text-xs text-[var(--ink)]">
                        {(() => {
                          try {
                            return JSON.stringify(JSON.parse(detail.inacbg_grouper_stage2_response), null, 2);
                          } catch {
                            return detail.inacbg_grouper_stage2_response;
                          }
                        })()}
                      </pre>
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Warning banner if IM invalid codes exist */}
      {showCodingForm && (hasInvalidDiagIM || hasInvalidProcIM) && (
        <div className="flex items-center gap-2.5 bg-destructive/10 px-5 py-2.5 text-xs text-destructive">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            <strong>Kode IM tidak berlaku pada INA-CBG.</strong> Ganti kode bertanda &quot;TIDAK BERLAKU&quot; dengan kode standar INA-CBG agar grouping akurat.
          </span>
        </div>
      )}

      {/* ==================== FLUSH 2-COLUMN CODING WORKBENCH ==================== */}
      {showCodingForm && (
        <>
          <div className="grid grid-cols-1 divide-y divide-[var(--line)] bg-[var(--canvas)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* ---------- LEFT: DIAGNOSA (ICD-10) ---------- */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--subtle)]/50 px-5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                    Diagnosa (ICD-10)
                  </span>
                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-1.5 py-0 font-mono text-[10.5px] font-semibold text-[var(--ink-2)]">
                    {diagEntries.length}
                  </span>
                  {diagEntries.length > 0 && (
                    <span className="hidden truncate font-mono text-[10.5px] text-[var(--ink-3)] xl:inline" title={currentDiagStr}>
                      {currentDiagStr}
                    </span>
                  )}
                  {diagUnsaved && !disabled && (
                    <span className="shrink-0 text-[10.5px] font-medium text-amber-700 dark:text-amber-400">· Belum diset</span>
                  )}
                </div>
                {!disabled && (
                  <SimpleTooltip content="Kirim daftar diagnosa ke server INA-CBG untuk validasi">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSetDiagnosa}
                      disabled={submitting || diagEntries.length === 0}
                      className={cn(
                        'h-7 gap-1 rounded-[5px] text-[11px]',
                        diagUnsaved && diagEntries.length > 0
                          ? 'border-[var(--wa)]/40 bg-[var(--wa-tint)] font-medium text-[var(--wa)] hover:bg-[var(--wa-tint)]/80'
                          : 'border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)]'
                      )}
                    >
                      {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                      Set Diagnosa
                    </Button>
                  </SimpleTooltip>
                )}
              </div>

              {/* Inline Search Combobox */}
              {!disabled && (
                <div ref={diagBoxRef} className="relative border-b border-[var(--line)] px-5 py-3">
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-3)]" />
                    <Input
                      placeholder="Cari ICD-10 INA-CBG — ketik untuk mencari..."
                      value={diagSearchKeyword}
                      onFocus={() => {
                        if (diagSearchKeyword.trim().length > 0) setDiagDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        setDiagSearchKeyword(e.target.value);
                        setDiagDropdownOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void searchDiagnosa();
                        } else if (e.key === 'Escape') {
                          setDiagDropdownOpen(false);
                        }
                      }}
                      className="h-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] pl-8 pr-16 text-xs"
                    />
                    <div className="absolute right-1 flex items-center gap-0.5">
                      {diagSearchKeyword && (
                        <button
                          type="button"
                          onClick={() => {
                            setDiagSearchKeyword('');
                            setDiagSearchResults([]);
                            setDiagDropdownOpen(false);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-3)] hover:text-[var(--ink)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void searchDiagnosa()}
                        disabled={diagSearching || !diagSearchKeyword.trim()}
                        className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] disabled:opacity-40"
                      >
                        {diagSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {diagDropdownOpen && diagSearchKeyword.trim().length > 0 && (
                    <div className="absolute inset-x-5 top-[calc(100%-6px)] z-30 max-h-72 overflow-y-auto rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)] shadow-lg">
                      {diagSearching && diagSearchResults.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-5 text-xs text-[var(--ink-3)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mencari kode ICD-10...
                        </div>
                      ) : diagSearchResults.length > 0 ? (
                        <div className="divide-y divide-[var(--line)]">
                          {diagSearchResults.map((item, i) => {
                            const matchCount = diagEntries
                              .filter((e) => e.code === item.code.trim().toUpperCase())
                              .reduce((acc, e) => acc + e.multiplicity, 0);
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => addDiagCode(item.code, item)}
                                className={cn(
                                  'flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--subtle)]',
                                  item.im && 'bg-rose-50/70 dark:bg-rose-950/20'
                                )}
                              >
                                <span className="w-16 shrink-0 font-mono font-bold text-[var(--ink)]">{item.code}</span>
                                <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]">{item.description}</span>
                                {item.im && (
                                  <Badge variant="destructive" className="h-4 shrink-0 px-1.5 py-0 text-[9.5px]">IM · TIDAK BERLAKU</Badge>
                                )}
                                {matchCount > 0 && (
                                  <span className="rounded-[3px] bg-[var(--wa-tint)] px-1 font-mono text-[9.5px] font-bold text-[var(--wa)]">
                                    ×{matchCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-3 py-3 text-xs text-[var(--ink-3)]">
                          Tidak ditemukan hasil untuk &quot;{diagSearchKeyword.trim()}&quot;.
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--subtle)] px-3 py-2 text-[11px]">
                        <span className="text-[var(--ink-3)]">Hindari kode bertanda IM</span>
                        <button
                          type="button"
                          onClick={() => addDiagCode(diagSearchKeyword)}
                          className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-[var(--wa)] hover:underline"
                        >
                          <Plus className="h-3 w-3" /> Input manual &quot;{diagSearchKeyword.trim().toUpperCase()}&quot;
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Unified Diagnosa Ledger */}
              <div className="flex-1 divide-y divide-[var(--line)]">
                {diagEntries.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-[var(--ink-3)]">
                    Belum ada diagnosa INA-CBG. Gunakan tombol <strong>Import dari iDRG</strong> atau cari kode ICD-10 di atas.
                  </div>
                ) : (
                  diagEntries.map((entry, i) => {
                    const key = entry.code.trim().toUpperCase();
                    const exp = diagExpandedMap.get(key);
                    const meta = diagMetaMap[key];
                    const desc = exp?.display || meta?.description || '';
                    const isPrimary = i === 0;
                    const isValidated = !!exp;
                    const isValid = exp ? exp.validcode === '1' : true;

                    return (
                      <div
                        key={`${entry.code}-${i}`}
                        className={cn(
                          'flex items-center gap-2.5 px-5 py-2.5 text-xs transition-colors hover:bg-[var(--subtle)]/50',
                          isValidated && !isValid && 'bg-destructive/5'
                        )}
                      >
                        <span
                          className={cn(
                            'w-14 shrink-0 rounded-[4px] border px-1.5 py-0.5 text-center text-[10px] font-bold uppercase',
                            isPrimary
                              ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                              : 'border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-3)]'
                          )}
                        >
                          {isPrimary ? 'Utama' : `Sek #${i}`}
                        </span>

                        {isValidated ? (
                          isValid ? (
                            <SimpleTooltip content="Tervalidasi oleh server INA-CBG">
                              <CheckCircle className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
                            </SimpleTooltip>
                          ) : (
                            <SimpleTooltip content="Kode IM — tidak berlaku pada INA-CBG">
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                            </SimpleTooltip>
                          )
                        ) : (
                          <SimpleTooltip content="Belum divalidasi ke server">
                            <span className="mx-[3px] h-2 w-2 shrink-0 rounded-full bg-[var(--line-strong)]" />
                          </SimpleTooltip>
                        )}

                        <span className="w-20 shrink-0 font-mono font-bold text-[var(--ink)]">
                          {entry.code}
                          {entry.multiplicity > 1 && (
                            <span className="ml-0.5 text-[var(--wa)]">+{entry.multiplicity}</span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]" title={desc || undefined}>
                          {desc || <span className="text-[var(--ink-3)]">Belum divalidasi (klik Set atau Grouping)</span>}
                        </span>

                        {isValidated && !isValid && (
                          <Badge variant="destructive" className="h-4 shrink-0 px-1.5 py-0 text-[9.5px]">TIDAK BERLAKU</Badge>
                        )}

                        <div className="flex shrink-0 items-center gap-1">
                          {!isPrimary && (
                            disabled ? (
                              entry.multiplicity > 1 && (
                                <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold">
                                  ×{entry.multiplicity}
                                </span>
                              )
                            ) : (
                              <SimpleTooltip content="Jumlah pengulangan diagnosa sekunder (+N)">
                                <div className="inline-flex h-6 items-center rounded-[4px] border border-[var(--line-strong)] bg-[var(--canvas)] px-1">
                                  <span className="mr-0.5 font-mono text-[10px] text-[var(--ink-3)]">×</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    value={entry.multiplicity}
                                    onChange={(e) => updateDiagMultiplicity(i, parseInt(e.target.value, 10) || 1)}
                                    className="w-8 bg-transparent text-center font-mono text-[11px] font-semibold text-[var(--ink)] focus:outline-none"
                                  />
                                </div>
                              </SimpleTooltip>
                            )
                          )}
                          {!disabled && !isPrimary && (
                            <SimpleTooltip content="Jadikan Diagnosa Utama">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--wa)]"
                                onClick={() => promoteDiagToPrimary(i)}
                              >
                                <ArrowUp className="h-3 w-3" />
                              </Button>
                            </SimpleTooltip>
                          )}
                          {!disabled && (
                            <SimpleTooltip content="Hapus diagnosa">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-destructive/40 hover:text-destructive"
                                onClick={() => removeDiagCode(i)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </SimpleTooltip>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* ---------- RIGHT: PROSEDUR (ICD-9-CM) ---------- */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--subtle)]/50 px-5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                    Prosedur (ICD-9-CM)
                  </span>
                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-1.5 py-0 font-mono text-[10.5px] font-semibold text-[var(--ink-2)]">
                    {procEntries.length}
                  </span>
                  {procEntries.length > 0 && (
                    <span className="hidden truncate font-mono text-[10.5px] text-[var(--ink-3)] xl:inline" title={currentProcStr}>
                      {currentProcStr}
                    </span>
                  )}
                  {procUnsaved && !disabled && (
                    <span className="shrink-0 text-[10.5px] font-medium text-amber-700 dark:text-amber-400">· Belum diset</span>
                  )}
                </div>
                {!disabled && (
                  <SimpleTooltip content="Kirim daftar prosedur ke server INA-CBG untuk validasi">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSetProcedure}
                      disabled={submitting}
                      className={cn(
                        'h-7 gap-1 rounded-[5px] text-[11px]',
                        procUnsaved
                          ? 'border-[var(--wa)]/40 bg-[var(--wa-tint)] font-medium text-[var(--wa)] hover:bg-[var(--wa-tint)]/80'
                          : 'border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)]'
                      )}
                    >
                      {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                      Set Prosedur
                    </Button>
                  </SimpleTooltip>
                )}
              </div>

              {/* Inline Search Combobox */}
              {!disabled && (
                <div ref={procBoxRef} className="relative border-b border-[var(--line)] px-5 py-3">
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--ink-3)]" />
                    <Input
                      placeholder="Cari ICD-9-CM INA-CBG — opsional..."
                      value={procSearchKeyword}
                      onFocus={() => {
                        if (procSearchKeyword.trim().length > 0) setProcDropdownOpen(true);
                      }}
                      onChange={(e) => {
                        setProcSearchKeyword(e.target.value);
                        setProcDropdownOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void searchProcedure();
                        } else if (e.key === 'Escape') {
                          setProcDropdownOpen(false);
                        }
                      }}
                      className="h-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] pl-8 pr-16 text-xs"
                    />
                    <div className="absolute right-1 flex items-center gap-0.5">
                      {procSearchKeyword && (
                        <button
                          type="button"
                          onClick={() => {
                            setProcSearchKeyword('');
                            setProcSearchResults([]);
                            setProcDropdownOpen(false);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-3)] hover:text-[var(--ink)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void searchProcedure()}
                        disabled={procSearching || !procSearchKeyword.trim()}
                        className="flex h-6 w-6 items-center justify-center rounded text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)] disabled:opacity-40"
                      >
                        {procSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {procDropdownOpen && procSearchKeyword.trim().length > 0 && (
                    <div className="absolute inset-x-5 top-[calc(100%-6px)] z-30 max-h-72 overflow-y-auto rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)] shadow-lg">
                      {procSearching && procSearchResults.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-5 text-xs text-[var(--ink-3)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mencari kode ICD-9-CM...
                        </div>
                      ) : procSearchResults.length > 0 ? (
                        <div className="divide-y divide-[var(--line)]">
                          {procSearchResults.map((item, i) => {
                            const matchCount = procEntries
                              .filter((e) => e.code === item.code.trim().toUpperCase())
                              .reduce((acc, e) => acc + e.multiplicity, 0);
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => addProcCode(item.code, item)}
                                className={cn(
                                  'flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--subtle)]',
                                  item.im && 'bg-rose-50/70 dark:bg-rose-950/20'
                                )}
                              >
                                <span className="w-16 shrink-0 font-mono font-bold text-[var(--ink)]">{item.code}</span>
                                <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]">{item.description}</span>
                                {item.im && (
                                  <Badge variant="destructive" className="h-4 shrink-0 px-1.5 py-0 text-[9.5px]">IM · TIDAK BERLAKU</Badge>
                                )}
                                {matchCount > 0 && (
                                  <span className="rounded-[3px] bg-[var(--wa-tint)] px-1 font-mono text-[9.5px] font-bold text-[var(--wa)]">
                                    ×{matchCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-3 py-3 text-xs text-[var(--ink-3)]">
                          Tidak ditemukan hasil untuk &quot;{procSearchKeyword.trim()}&quot;.
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--subtle)] px-3 py-2 text-[11px]">
                        <span className="text-[var(--ink-3)]">Hindari kode bertanda IM</span>
                        <button
                          type="button"
                          onClick={() => addProcCode(procSearchKeyword)}
                          className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-[var(--wa)] hover:underline"
                        >
                          <Plus className="h-3 w-3" /> Input manual &quot;{procSearchKeyword.trim().toUpperCase()}&quot;
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Unified Prosedur Ledger */}
              <div className="flex-1 divide-y divide-[var(--line)]">
                {procEntries.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-[var(--ink-3)]">
                    Tidak ada prosedur INA-CBG.
                  </div>
                ) : (
                  procEntries.map((entry, i) => {
                    const key = entry.code.trim().toUpperCase();
                    const exp = procExpandedMap.get(key);
                    const meta = procMetaMap[key];
                    const desc = exp?.display || meta?.description || '';
                    const isValidated = !!exp;
                    const isValid = exp ? exp.validcode === '1' : true;

                    return (
                      <div
                        key={`${entry.code}-${i}`}
                        className={cn(
                          'flex items-center gap-2.5 px-5 py-2.5 text-xs transition-colors hover:bg-[var(--subtle)]/50',
                          isValidated && !isValid && 'bg-destructive/5'
                        )}
                      >
                        <span
                          className={cn(
                            'w-14 shrink-0 rounded-[4px] border px-1.5 py-0.5 text-center text-[10px] font-bold uppercase',
                            i === 0
                              ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                              : 'border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-3)]'
                          )}
                        >
                          {i === 0 ? 'Utama' : `Sek #${i}`}
                        </span>

                        {isValidated ? (
                          isValid ? (
                            <SimpleTooltip content="Tervalidasi oleh server INA-CBG">
                              <CheckCircle className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
                            </SimpleTooltip>
                          ) : (
                            <SimpleTooltip content="Kode IM — tidak berlaku pada INA-CBG">
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                            </SimpleTooltip>
                          )
                        ) : (
                          <SimpleTooltip content="Belum divalidasi ke server">
                            <span className="mx-[3px] h-2 w-2 shrink-0 rounded-full bg-[var(--line-strong)]" />
                          </SimpleTooltip>
                        )}

                        <span className="w-20 shrink-0 font-mono font-bold text-[var(--ink)]">
                          {entry.code}
                          {entry.multiplicity > 1 && (
                            <span className="ml-0.5 text-[var(--wa)]">+{entry.multiplicity}</span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]" title={desc || undefined}>
                          {desc || <span className="text-[var(--ink-3)]">Belum divalidasi (klik Set atau Grouping)</span>}
                        </span>

                        {isValidated && !isValid && (
                          <Badge variant="destructive" className="h-4 shrink-0 px-1.5 py-0 text-[9.5px]">TIDAK BERLAKU</Badge>
                        )}

                        <div className="flex shrink-0 items-center gap-1">
                          {i > 0 && (
                            disabled ? (
                              entry.multiplicity > 1 && (
                                <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold">
                                  ×{entry.multiplicity}
                                </span>
                              )
                            ) : (
                              <SimpleTooltip content="Jumlah pengulangan prosedur sekunder (+N)">
                                <div className="inline-flex h-6 items-center rounded-[4px] border border-[var(--line-strong)] bg-[var(--canvas)] px-1">
                                  <span className="mr-0.5 font-mono text-[10px] text-[var(--ink-3)]">×</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    value={entry.multiplicity}
                                    onChange={(e) => updateProcMultiplicity(i, parseInt(e.target.value, 10) || 1)}
                                    className="w-8 bg-transparent text-center font-mono text-[11px] font-semibold text-[var(--ink)] focus:outline-none"
                                  />
                                </div>
                              </SimpleTooltip>
                            )
                          )}
                          {!disabled && (
                            <SimpleTooltip content="Hapus prosedur">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-6 w-6 shrink-0 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-destructive/40 hover:text-destructive"
                                onClick={() => removeProcCode(i)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </SimpleTooltip>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Flush Action Footer for Coding Mode */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--subtle)] px-5 py-3">
            <div className="text-xs text-[var(--ink-3)]">
              {grouped && !disabled && detail.inacbg_status_cd && !['normal', 'final'].includes(detail.inacbg_status_cd.toLowerCase()) ? (
                <span className="font-medium text-destructive">
                  Status &quot;{detail.inacbg_status_cd}&quot; — tidak dapat di-finalisasi. Perbaiki coding lalu grouping ulang.
                </span>
              ) : (
                <span>
                  Klik <strong>Grouping</strong> untuk otomatis menyimpan diagnosa, prosedur, dan menghitung tarif INA-CBG.
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {codingEditMode && detail.inacbg_cbg_code && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                  onClick={() => setCodingEditMode(false)}
                >
                  Lihat Hasil Grouper
                </Button>
              )}
              {buttons.grouping_inacbg && !disabled && (!grouped || codingEditMode) && !hasSpecialCMG && (
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  className="h-8 gap-1.5 rounded-[5px] text-xs"
                  onClick={handleGrouperStage1}
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                  Grouping Stage 1
                </Button>
              )}
              {!disabled && hasSpecialCMG && !detail.inacbg_grouper_stage2_success && (
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  className="h-8 gap-1.5 rounded-[5px] text-xs"
                  onClick={handleGrouperStage2}
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                  Grouping Stage 2
                </Button>
              )}
              {buttons.reedit_inacbg && disabled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                  onClick={handleReedit}
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  Edit Ulang INA-CBG
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      {/* ==================== FLUSH GROUPER RESULT ==================== */}
      {detail.inacbg_cbg_code && !codingEditMode && (
        (() => {
          const isFinal = !!detail.inacbg_final_success;
          const formatDateTime = (value?: string) => {
            if (!value) return '';
            const dt = new Date(value);
            if (Number.isNaN(dt.getTime())) return value;
            return new Intl.DateTimeFormat('id-ID', {
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }).format(dt);
          };
          const jenisRawatLabel = (() => {
            const jr = String(detail.jenis_rawat || '').trim();
            if (jr === '1') return '1 - Rawat Inap (RI)';
            if (jr === '2') return '2 - Rawat Jalan (RJ)';
            return jr || '-';
          })();
          const infoParts = [
            formatDateTime(detail.inacbg_grouper_stage1_sent_at || detail.inacbg_grouper_stage2_sent_at || ''),
            detail.kode_tarif || '',
          ].filter(Boolean);

          const rowClass = 'border-b border-[var(--line)] last:border-b-0';
          const leftCellClass = 'w-52 border-r border-[var(--line)] bg-[var(--subtle)] px-4 py-2 text-right text-xs font-semibold text-[var(--ink-2)]';
          const rightCellClass = 'px-4 py-2 text-xs text-[var(--ink)]';
          const selectClass = 'h-7 w-full rounded-[5px] border border-[var(--line-strong)] bg-[var(--canvas)] px-2 text-xs text-[var(--ink)] disabled:opacity-55';
          const currency = (val?: string | number) => {
            const num = typeof val === 'string' ? parseFloat(val) : Number(val || 0);
            if (isNaN(num)) return '0';
            return new Intl.NumberFormat('id-ID').format(num);
          };

          return (
            <div className="bg-[var(--canvas)]">
              {/* Compact Coding Summary Bar above result */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Diagnosa</span>
                    <span className="font-mono font-semibold text-[var(--ink)]">{detail.inacbg_diagnosa || '-'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Prosedur</span>
                    <span className="font-mono font-semibold text-[var(--ink)]">{detail.inacbg_procedure || '#'}</span>
                  </span>
                </div>
                <Badge
                  className={cn(
                    'rounded-[4px] border px-2 py-0.5 text-[10.5px] font-semibold shadow-none',
                    isFailedINACBG
                      ? 'border-destructive/35 bg-destructive/10 text-destructive'
                      : isFinal
                        ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                        : 'border-[var(--line-strong)] bg-[var(--subtle)] text-[var(--ink-2)]'
                  )}
                >
                  {isFailedINACBG
                    ? 'Grouping INA-CBG Gagal / Kode X'
                    : isFinal
                      ? 'Hasil Grouping INA-CBG — Final'
                      : 'Hasil Grouping INA-CBG'}
                </Badge>
              </div>

              <table className="w-full border-collapse">
                <tbody>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Info</td>
                    <td className={cn(rightCellClass, 'font-mono text-[11px] text-[var(--ink-2)]')}>
                      {infoParts.length > 0 ? infoParts.join(' · ') : '-'}
                    </td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Jenis Rawat</td>
                    <td className={rightCellClass}>{jenisRawatLabel}</td>
                  </tr>
                  <tr className={cn(rowClass, isFailedINACBG && 'bg-destructive/5')}>
                    <td className={leftCellClass}>Group</td>
                    <td className={rightCellClass}>
                      <div className="grid grid-cols-[minmax(0,1fr)_120px_28px_120px] items-center gap-2">
                        <span className={isFailedINACBG ? 'font-semibold text-destructive' : 'font-medium'}>
                          {detail.inacbg_cbg_description || '-'}
                        </span>
                        <span className={cn('text-right font-mono font-semibold', isFailedINACBG ? 'text-destructive' : 'text-[var(--wa)]')}>
                          {detail.inacbg_cbg_code || '-'}
                        </span>
                        <span className={cn('text-right', isFailedINACBG ? 'text-destructive/80' : 'text-[var(--ink-3)]')}>Rp</span>
                        <span className={cn('text-right font-mono font-semibold tabular-nums', isFailedINACBG && 'text-destructive')}>
                          {currency(detail.inacbg_tariff)}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Sub Acute</td>
                    <td className={rightCellClass}>
                      <div className="grid grid-cols-[minmax(0,1fr)_120px_28px_120px] items-center gap-2 text-[var(--ink-3)]">
                        <span>-</span>
                        <span className="text-right font-mono">-</span>
                        <span className="text-right">Rp</span>
                        <span className="text-right font-mono tabular-nums">0</span>
                      </div>
                    </td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Chronic</td>
                    <td className={rightCellClass}>
                      <div className="grid grid-cols-[minmax(0,1fr)_120px_28px_120px] items-center gap-2 text-[var(--ink-3)]">
                        <span>-</span>
                        <span className="text-right font-mono">-</span>
                        <span className="text-right">Rp</span>
                        <span className="text-right font-mono tabular-nums">0</span>
                      </div>
                    </td>
                  </tr>
                  {(
                    [
                      ['Special Procedure', 'procedure'],
                      ['Special Prosthesis', 'prosthesis'],
                      ['Special Investigation', 'investigation'],
                      ['Special Drug', 'drug'],
                    ] as const
                  ).map(([label, type]) => (
                    <tr key={type} className={rowClass}>
                      <td className={leftCellClass}>{label}</td>
                      <td className="px-4 py-1.5 text-xs text-[var(--ink)]">
                        <div className="grid grid-cols-[minmax(0,1fr)_120px_28px_120px] items-center gap-2">
                          <select
                            className={selectClass}
                            disabled={specialCMGDisabled || getCMGOptionsByType(type).length === 0}
                            value={getSelectedCMGByType(type)}
                            onChange={(e) => setSelectedCMGByType(type, e.target.value)}
                          >
                            <option value="">None</option>
                            {getCMGOptionsByType(type).map((opt) => (
                              <option key={opt.code} value={opt.code}>{opt.description}</option>
                            ))}
                          </select>
                          <span className="text-right font-mono text-[var(--ink-3)]">-</span>
                          <span className="text-right text-[var(--ink-3)]">Rp</span>
                          <span className="text-right font-mono tabular-nums text-[var(--ink-3)]">0</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  <tr className={cn(rowClass, 'bg-[var(--subtle)]/60')}>
                    <td className={leftCellClass}>Total Klaim</td>
                    <td className={rightCellClass}>
                      <div className="grid grid-cols-[minmax(0,1fr)_120px_28px_120px] items-center gap-2 font-bold text-[var(--ink)]">
                        <span />
                        <span />
                        <span className="text-right text-[var(--ink-2)]">Rp</span>
                        <span className="text-right font-mono text-sm tabular-nums text-[var(--wa)]">
                          {currency(detail.inacbg_tariff)}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Status</td>
                    <td className={cn(rightCellClass, 'font-mono uppercase')}>
                      {detail.inacbg_status_cd || (isFinal ? 'final' : '-')}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
                {isFailedINACBG && !disabled && (
                  <p className="mr-auto flex items-center gap-1.5 text-xs font-medium text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Hasil grouping tidak valid ({detail.inacbg_cbg_code || 'Gagal'}) — Final INA-CBG dinonaktifkan. Perbaiki coding lalu grouping ulang.
                  </p>
                )}

                {buttons.grouping_inacbg && !disabled && (!grouped || codingEditMode) && !hasSpecialCMG && (
                  <Button variant="brand" size="sm" className="h-8 gap-1.5 rounded-[5px] text-xs" onClick={handleGrouperStage1} disabled={submitting}>
                    {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                    Grouping
                  </Button>
                )}

                {grouped && !disabled && !codingEditMode && (
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs" onClick={() => setCodingEditMode(true)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Ubah Coding INA-CBG
                  </Button>
                )}

                {!disabled && hasSpecialCMG && !detail.inacbg_grouper_stage2_success && (
                  <Button variant="brand" size="sm" className="h-8 gap-1.5 rounded-[5px] text-xs" onClick={handleGrouperStage2} disabled={submitting}>
                    {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                    Grouping Stage 2
                  </Button>
                )}

                {grouped && !disabled && !isFailedINACBG && (hasSpecialCMG ? detail.inacbg_grouper_stage2_success : true) && (
                  <Button
                    variant="brand"
                    size="sm"
                    className="h-8 gap-1.5 rounded-[5px] text-xs"
                    onClick={handleFinal}
                    disabled={submitting || !buttons.final_inacbg}
                  >
                    {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                    Final INA-CBG
                  </Button>
                )}

                {buttons.reedit_inacbg && disabled && (
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs" onClick={handleReedit} disabled={submitting}>
                    {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                    Edit Ulang INA-CBG
                  </Button>
                )}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
