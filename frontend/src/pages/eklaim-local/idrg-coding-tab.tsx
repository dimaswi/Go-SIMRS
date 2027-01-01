import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SimpleTooltip } from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { eklaimLocalApi } from '@/lib/api/eklaim-local';
import type { EKlaimLocal } from '@/lib/api/eklaim-local';
import { useToast } from '@/hooks/use-toast';
import {
  Loader2,
  Search,
  CheckCircle,
  BarChart3,
  RotateCcw,
  AlertTriangle,
  Plus,
  Trash2,
  Code2,
  ArrowUp,
  Save,
  X,
  Lock,
} from 'lucide-react';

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

const extractExpandedFromResponse = (raw?: string): ExpandedItem[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return normalizeExpanded(
      parsed?.data?.expanded ?? parsed?.response?.data?.expanded ?? parsed?.expanded
    );
  } catch {
    return [];
  }
};

interface IDRGCodingTabProps {
  detail: EKlaimLocal;
  onRefresh: () => void;
}

interface SearchResultItem {
  code: string;
  description: string;
  im?: boolean;
  validcode?: string;
  accpdx?: string;
}

interface ExpandedItem {
  code: string;
  display: string;
  multiplicity?: number;
  no: string;
  validcode: string;
  metadata?: { code: string; message: string; error_no?: string };
}

interface IDRGGrouperParsed {
  mdc_number?: string;
  mdc_description?: string;
  drg_code?: string;
  drg_description?: string;
  script_version?: string;
  logic_version?: string;
  cost_weight?: string;
  sub_acute_weight?: string;
  chronic_weight?: string;
  total_cost_weight?: string;
  nbr?: string;
  status_cd?: string;
}

const isValidCodeOne = (value: unknown): boolean => {
  if (typeof value === 'number') return value === 1;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === '1' || normalized === 'true' || normalized === 't';
  }
  return true;
};

const isAccPdxPrimaryAllowed = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return value.trim().toUpperCase() === 'Y';
  }
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  return true;
};

export default function IDRGCodingTab({ detail, onRefresh }: IDRGCodingTabProps) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  // After grouping: hide coding workbench, show grouper result. "Ubah Coding" re-opens workbench.
  const [groupedOverride, setGroupedOverride] = useState(false);
  const grouped = detail.idrg_grouper_success || groupedOverride;
  const [codingEditMode, setCodingEditMode] = useState(false);
  const showCodingForm = !grouped || codingEditMode;

  const grouperParsed = useMemo<IDRGGrouperParsed | null>(() => {
    if (!detail.idrg_grouper_response) return null;
    try {
      const raw = JSON.parse(detail.idrg_grouper_response);
      const candidates = [
        raw?.response_idrg,
        raw?.response?.response_idrg,
        raw?.response,
        raw?.data?.response_idrg,
        raw?.data,
      ];
      for (const c of candidates) {
        if (!c) continue;
        if (typeof c === 'string') {
          try {
            const p = JSON.parse(c);
            if (p?.drg_code || p?.status_cd) return p;
          } catch {
            /* skip */
          }
        }
        if (typeof c === 'object' && (c.drg_code || c.status_cd)) {
          return c as IDRGGrouperParsed;
        }
      }
      if (raw?.drg_code || raw?.status_cd) return raw as IDRGGrouperParsed;
      return null;
    } catch {
      return null;
    }
  }, [detail.idrg_grouper_response]);

  // Diagnosa state (supports secondary duplicates & +N multiplicity, e.g. KODE_UTAMA#KODE_SEKUNDER+3)
  const [diagEntries, setDiagEntries] = useState<CodeEntry[]>(() => parseCodeEntries(detail.idrg_diagnosa));
  const [diagSearchKeyword, setDiagSearchKeyword] = useState('');
  const [diagSearchResults, setDiagSearchResults] = useState<SearchResultItem[]>([]);
  const [diagDropdownOpen, setDiagDropdownOpen] = useState(false);
  const [diagSearching, setDiagSearching] = useState(false);
  const [diagMetaMap, setDiagMetaMap] = useState<Record<string, SearchResultItem>>({});
  const [diagExpanded, setDiagExpanded] = useState<ExpandedItem[]>(() =>
    extractExpandedFromResponse(detail.idrg_diagnosa_response)
  );

  // Procedure state
  const [procEntries, setProcEntries] = useState<CodeEntry[]>(() => parseCodeEntries(detail.idrg_procedure));
  const [procSearchKeyword, setProcSearchKeyword] = useState('');
  const [procSearchResults, setProcSearchResults] = useState<SearchResultItem[]>([]);
  const [procDropdownOpen, setProcDropdownOpen] = useState(false);
  const [procSearching, setProcSearching] = useState(false);
  const [procMetaMap, setProcMetaMap] = useState<Record<string, SearchResultItem>>({});
  const [procExpanded, setProcExpanded] = useState<ExpandedItem[]>(() =>
    extractExpandedFromResponse(detail.idrg_procedure_response)
  );

  const diagBoxRef = useRef<HTMLDivElement>(null);
  const procBoxRef = useRef<HTMLDivElement>(null);

  const disabled = detail.idrg_final_success;
  const buttons = detail.buttons || {};

  // Close inline search dropdowns on outside click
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
    setDiagEntries(parseCodeEntries(detail.idrg_diagnosa));
  }, [detail.idrg_diagnosa]);

  useEffect(() => {
    setDiagExpanded(extractExpandedFromResponse(detail.idrg_diagnosa_response));
  }, [detail.idrg_diagnosa_response]);

  useEffect(() => {
    setProcEntries(parseCodeEntries(detail.idrg_procedure));
  }, [detail.idrg_procedure]);

  useEffect(() => {
    setProcExpanded(extractExpandedFromResponse(detail.idrg_procedure_response));
  }, [detail.idrg_procedure_response]);

  useEffect(() => {
    setGroupedOverride(false);
    if (detail.idrg_grouper_success) setCodingEditMode(false);
  }, [detail.idrg_grouper_success]);

  // ========= Diagnosa Search =========
  const searchDiagnosa = useCallback(
    async (keywordOverride?: string) => {
      const kw = (keywordOverride ?? diagSearchKeyword).trim();
      if (!kw) return;
      setDiagSearching(true);
      setDiagDropdownOpen(true);
      try {
        const res = await eklaimLocalApi.searchDiagnosisIDRG(kw);
        const raw = res?.data;
        const data: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        const mapped: SearchResultItem[] = data.map((item: any) => ({
          code: item.code || item[1] || '',
          description: item.description || item[0] || '',
          validcode: item.validcode ?? item.valid_code ?? '1',
          accpdx: item.accpdx ?? item.acc_pdx ?? 'Y',
        }));
        setDiagSearchResults(mapped);
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal mencari diagnosa.' });
      } finally {
        setDiagSearching(false);
      }
    },
    [diagSearchKeyword, toast]
  );

  // Debounced auto-search when typing >= 2 chars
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
      // Diagnosa pertama menjadi Utama (single), berikutnya selalu ditambahkan sebagai baris sekunder terpisah
      if (prev.length === 0) {
        return [{ code: trimmed, multiplicity: 1 }];
      }
      return [...prev, { code: trimmed, multiplicity: mult }];
    });
    setDiagSearchKeyword('');
    setDiagSearchResults([]);
    setDiagDropdownOpen(false);
  };

  const addDiagFromSearch = (item: SearchResultItem) => {
    if (!isValidCodeOne(item.validcode)) {
      toast({
        variant: 'destructive',
        title: 'Diagnosa tidak valid untuk grouping',
        description: `Kode ${item.code} memiliki VALIDCODE 0.`,
      });
      return;
    }

    const canBePrimary = isAccPdxPrimaryAllowed(item.accpdx);
    if (diagEntries.length === 0 && !canBePrimary) {
      toast({
        variant: 'destructive',
        title: 'Diagnosa utama tidak valid',
        description: `Kode ${item.code} ACCPDX=N, hanya boleh sebagai diagnosa sekunder. Pilih diagnosa utama (ACCPDX=Y) terlebih dahulu.`,
      });
      return;
    }

    addDiagCode(item.code, item);
  };

  const promoteDiagToPrimary = (index: number) => {
    if (index <= 0 || index >= diagEntries.length) return;
    const target = diagEntries[index];
    const meta = diagMetaMap[target.code.trim().toUpperCase()];
    if (meta && !isAccPdxPrimaryAllowed(meta.accpdx)) {
      toast({
        variant: 'destructive',
        title: 'Diagnosa utama tidak valid',
        description: `Kode ${target.code} memiliki ACCPDX=N, tidak boleh dijadikan diagnosa utama.`,
      });
      return;
    }
    setDiagEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      // Jika sebelumnya sekunder memiliki multiplicity > 1, sisanya tetap jadi sekunder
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
        const res = await eklaimLocalApi.searchProceduresIDRG(kw);
        const raw = res?.data;
        const data: any[] = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        const mapped: SearchResultItem[] = data.map((item: any) => ({
          code: item.code || item[1] || '',
          description: item.description || item[0] || '',
          validcode: item.validcode ?? item.valid_code ?? '1',
          accpdx: item.accpdx ?? item.acc_pdx ?? 'Y',
        }));
        setProcSearchResults(mapped);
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

  const addProcEntry = (rawInput: string, multOverride?: number, meta?: SearchResultItem) => {
    const parsed = parseManualCodeInput(rawInput);
    const trimmed = parsed.code;
    const mult = multOverride ? Math.max(1, multOverride) : parsed.multiplicity;
    if (!trimmed) return;
    if (meta) {
      setProcMetaMap((prev) => ({ ...prev, [trimmed]: meta }));
    }
    setProcEntries((prev) => [...prev, { code: trimmed, multiplicity: mult }]);
    setProcSearchKeyword('');
    setProcSearchResults([]);
    setProcDropdownOpen(false);
  };

  const addProcFromSearch = (item: SearchResultItem) => {
    if (!isValidCodeOne(item.validcode)) {
      toast({
        variant: 'destructive',
        title: 'Procedure tidak valid untuk grouping',
        description: `Kode ${item.code} memiliki VALIDCODE 0.`,
      });
      return;
    }
    if (!isAccPdxPrimaryAllowed(item.accpdx)) {
      toast({
        variant: 'destructive',
        title: 'Procedure tidak valid untuk grouping',
        description: `Kode ${item.code} memiliki ACCPDX=N.`,
      });
      return;
    }
    addProcEntry(item.code, 1, item);
  };

  const removeProcEntry = (index: number) => {
    setProcEntries((prev) => prev.filter((_, i) => i !== index));
  };

  const updateProcMultiplicity = (index: number, mult: number) => {
    const clamped = Math.max(1, Math.min(99, mult || 1));
    setProcEntries((prev) => prev.map((e, i) => (i === index ? { ...e, multiplicity: clamped } : e)));
  };

  // ========= API Actions (rules unchanged) =========
  const handleSetDiagnosa = async () => {
    const primaryCode = diagEntries[0]?.code;
    if (primaryCode) {
      const key = primaryCode.trim().toUpperCase();
      const primaryMeta =
        diagMetaMap[key] || diagSearchResults.find((it) => it.code.trim().toUpperCase() === key);
      if (primaryMeta && !isAccPdxPrimaryAllowed(primaryMeta.accpdx)) {
        toast({
          variant: 'destructive',
          title: 'Diagnosa utama tidak valid',
          description: `Kode utama ${primaryCode} memiliki ACCPDX=N. Diagnosa utama wajib ACCPDX=Y.`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      const diagnosa = formatCodeEntries(diagEntries);
      const res = await eklaimLocalApi.sendIDRGDiagnosaSet(detail.id, { diagnosa });
      const expanded = normalizeExpanded(res?.response?.data?.expanded ?? res?.data?.expanded ?? res?.expanded);
      setDiagExpanded(expanded);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Diagnosa iDRG berhasil diset.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal set diagnosa iDRG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetProcedure = async () => {
    setSubmitting(true);
    try {
      const procedure = formatCodeEntries(procEntries);
      const res = await eklaimLocalApi.sendIDRGProcedureSet(detail.id, { procedure });
      const expanded = normalizeExpanded(res?.response?.data?.expanded ?? res?.data?.expanded ?? res?.expanded);
      setProcExpanded(expanded);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Prosedur iDRG berhasil diset.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal set prosedur iDRG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGrouper = async () => {
    const primaryCode = diagEntries[0]?.code;
    if (primaryCode) {
      const key = primaryCode.trim().toUpperCase();
      const primaryMeta =
        diagMetaMap[key] || diagSearchResults.find((it) => it.code.trim().toUpperCase() === key);
      if (primaryMeta && !isAccPdxPrimaryAllowed(primaryMeta.accpdx)) {
        toast({
          variant: 'destructive',
          title: 'Diagnosa utama tidak valid',
          description: `Kode utama ${primaryCode} memiliki ACCPDX=N. Diagnosa utama wajib ACCPDX=Y.`,
        });
        return;
      }
    }

    setSubmitting(true);
    try {
      const diagnosa = formatCodeEntries(diagEntries);
      const diagRes = await eklaimLocalApi.sendIDRGDiagnosaSet(detail.id, { diagnosa });
      setDiagExpanded(normalizeExpanded(diagRes?.response?.data?.expanded ?? diagRes?.data?.expanded ?? diagRes?.expanded));

      const procedure = formatCodeEntries(procEntries);
      const procRes = await eklaimLocalApi.sendIDRGProcedureSet(detail.id, { procedure });
      setProcExpanded(normalizeExpanded(procRes?.response?.data?.expanded ?? procRes?.data?.expanded ?? procRes?.expanded));

      await eklaimLocalApi.sendGrouperIDRG(detail.id);
      setGroupedOverride(true);
      setCodingEditMode(false);
      toast({ variant: 'success', title: 'Berhasil!', description: 'Grouping iDRG berhasil.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal grouping iDRG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinal = async () => {
    setSubmitting(true);
    try {
      await eklaimLocalApi.sendFinalIDRG(detail.id);
      toast({ variant: 'success', title: 'Berhasil!', description: 'iDRG berhasil di-finalisasi.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal finalisasi iDRG.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReedit = async () => {
    setSubmitting(true);
    try {
      await eklaimLocalApi.sendReeditIDRG(detail.id);
      toast({ variant: 'success', title: 'Berhasil!', description: 'iDRG berhasil di-reedit. Status INACBG di-reset.' });
      onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error!', description: err?.response?.data?.error || 'Gagal reedit iDRG.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Lookup maps for unified ledger rows (merges chips + server validation into 1 table)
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

  const currentDiagStr = formatCodeEntries(diagEntries);
  const savedDiagStr = detail.idrg_diagnosa || '#';
  const diagUnsaved = currentDiagStr !== savedDiagStr;

  const currentProcStr = formatCodeEntries(procEntries);
  const savedProcStr = detail.idrg_procedure || '#';
  const procUnsaved = currentProcStr !== savedProcStr;

  return (
    <div className="divide-y divide-[var(--line)]">
      {/* Compact Flush Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--subtle)] px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
            Coding iDRG
          </h3>
          <span className="text-xs text-[var(--ink-3)]">
            INA-Grouper · 25 Kriteria KEMENKES
          </span>
          {disabled && (
            <span className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--wa)]">
              <Lock className="h-3 w-3" /> Final
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {detail.idrg_grouper_response && (
            <Dialog>
              <SimpleTooltip content="Lihat Raw Response JSON iDRG">
                <DialogTrigger asChild>
                  <Button variant="outline" size="icon" className="h-7 w-7 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]">
                    <Code2 className="h-3.5 w-3.5" />
                  </Button>
                </DialogTrigger>
              </SimpleTooltip>
              <DialogContent className="flex max-h-[82vh] max-w-2xl flex-col gap-0 overflow-hidden border-[var(--line)] bg-[var(--canvas)] p-0">
                <DialogHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
                  <DialogTitle className="text-sm font-bold text-[var(--ink)]">Raw Response JSON — iDRG Grouper</DialogTitle>
                  <DialogDescription className="text-xs text-[var(--ink-3)]">
                    Payload balasan asli dari server E-Klaim untuk hasil grouping iDRG.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto p-5">
                  <pre className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3 font-mono text-xs text-[var(--ink)]">
                    {(() => {
                      try {
                        return JSON.stringify(JSON.parse(detail.idrg_grouper_response), null, 2);
                      } catch {
                        return detail.idrg_grouper_response;
                      }
                    })()}
                  </pre>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Warning if Set Claim Data not done yet */}
      {!buttons.idrg_coding && !disabled && (
        <div className="flex items-center gap-2.5 bg-amber-50/75 px-5 py-2.5 text-xs text-amber-900 dark:bg-amber-950/25 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            <strong>Data Klaim belum dikirim.</strong> Kirim &quot;Data Klaim&quot; pada tab Data Klaim terlebih dahulu sebelum melakukan coding iDRG.
          </span>
        </div>
      )}

      {/* ==================== FLUSH 2-COLUMN CODING WORKBENCH ==================== */}
      {showCodingForm && (
        <>
          <div className="grid grid-cols-1 divide-y divide-[var(--line)] bg-[var(--canvas)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* ---------- LEFT: DIAGNOSA (ICD-10 IM) ---------- */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--subtle)]/50 px-5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                    Diagnosa (ICD-10 IM)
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
                  <SimpleTooltip content="Kirim daftar diagnosa ke server iDRG untuk validasi">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSetDiagnosa}
                      disabled={submitting}
                      className={cn(
                        'h-7 gap-1 rounded-[5px] text-[11px]',
                        diagUnsaved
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
                      placeholder="Cari ICD-10 IM (misal: R50, S71, fever) — ketik untuk mencari..."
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

                  {/* Inline Results Popover */}
                  {diagDropdownOpen && diagSearchKeyword.trim().length > 0 && (
                    <div className="absolute inset-x-5 top-[calc(100%-6px)] z-30 max-h-72 overflow-y-auto rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)] shadow-lg">
                      {diagSearching && diagSearchResults.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-5 text-xs text-[var(--ink-3)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mencari kode ICD-10 IM...
                        </div>
                      ) : diagSearchResults.length > 0 ? (
                        <div className="divide-y divide-[var(--line)]">
                          {diagSearchResults.map((item, i) => {
                            const validOk = isValidCodeOne(item.validcode);
                            const pdxOk = isAccPdxPrimaryAllowed(item.accpdx);
                            const matchCount = diagEntries
                              .filter((e) => e.code === item.code.trim().toUpperCase())
                              .reduce((acc, e) => acc + e.multiplicity, 0);
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => addDiagFromSearch(item)}
                                className={cn(
                                  'flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors',
                                  validOk
                                    ? 'hover:bg-[var(--subtle)]'
                                    : 'bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20'
                                )}
                              >
                                <span className="w-16 shrink-0 font-mono font-bold text-[var(--ink)]">{item.code}</span>
                                <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]">{item.description}</span>
                                <div className="flex shrink-0 items-center gap-1">
                                  <span
                                    className={cn(
                                      'rounded-[3px] border px-1 py-0 font-mono text-[9.5px] font-semibold',
                                      validOk
                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                        : 'border-amber-400 bg-amber-50 text-amber-800'
                                    )}
                                  >
                                    V:{validOk ? '1' : '0'}
                                  </span>
                                  <span
                                    className={cn(
                                      'rounded-[3px] border px-1 py-0 font-mono text-[9.5px] font-semibold',
                                      pdxOk
                                        ? 'border-sky-300 bg-sky-50 text-sky-700'
                                        : 'border-rose-300 bg-rose-50 text-rose-700'
                                    )}
                                  >
                                    PDX:{pdxOk ? 'Y' : 'N'}
                                  </span>
                                  {matchCount > 0 && (
                                    <span className="rounded-[3px] bg-[var(--wa-tint)] px-1 font-mono text-[9.5px] font-bold text-[var(--wa)]">
                                      ×{matchCount}
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-3 py-3 text-xs text-[var(--ink-3)]">
                          Tidak ditemukan hasil untuk &quot;{diagSearchKeyword.trim()}&quot;.
                        </div>
                      )}
                      {/* Manual direct-add fallback inside popover */}
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--subtle)] px-3 py-2 text-[11px]">
                        <span className="text-[var(--ink-3)]">V:0 ditolak · PDX:Y boleh utama, PDX:N sekunder</span>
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
                    Belum ada diagnosa. Cari dan pilih kode ICD-10 IM di atas (kode pertama menjadi Diagnosa Utama).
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
                          isValidated && !isValid && 'bg-amber-50/50 dark:bg-amber-950/15'
                        )}
                      >
                        {/* Role badge */}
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

                        {/* Validation status icon */}
                        {isValidated ? (
                          isValid ? (
                            <SimpleTooltip content="Tervalidasi oleh server iDRG">
                              <CheckCircle className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
                            </SimpleTooltip>
                          ) : (
                            <SimpleTooltip content="Perlu dicek — validcode != 1">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            </SimpleTooltip>
                          )
                        ) : (
                          <SimpleTooltip content="Belum divalidasi ke server (klik Set Diagnosa atau Grouping)">
                            <span className="mx-[3px] h-2 w-2 shrink-0 rounded-full bg-[var(--line-strong)]" />
                          </SimpleTooltip>
                        )}

                        {/* Code + description */}
                        <span className="w-20 shrink-0 font-mono font-bold text-[var(--ink)]">
                          {entry.code}
                          {entry.multiplicity > 1 && (
                            <span className="ml-0.5 text-[var(--wa)]">+{entry.multiplicity}</span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]" title={desc || undefined}>
                          {desc || <span className="text-[var(--ink-3)]">Belum divalidasi (klik Set atau Grouping)</span>}
                        </span>

                        {/* Row Actions */}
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

            {/* ---------- RIGHT: PROSEDUR (ICD-9-CM IM) ---------- */}
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--subtle)]/50 px-5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                    Prosedur (ICD-9-CM IM)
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
                  <SimpleTooltip content="Kirim daftar prosedur ke server iDRG untuk validasi">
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
                      placeholder="Cari ICD-9-CM IM (misal: 81.51, appendectomy) — opsional..."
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

                  {/* Inline Results Popover */}
                  {procDropdownOpen && procSearchKeyword.trim().length > 0 && (
                    <div className="absolute inset-x-5 top-[calc(100%-6px)] z-30 max-h-72 overflow-y-auto rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)] shadow-lg">
                      {procSearching && procSearchResults.length === 0 ? (
                        <div className="flex items-center justify-center gap-2 py-5 text-xs text-[var(--ink-3)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mencari kode ICD-9-CM IM...
                        </div>
                      ) : procSearchResults.length > 0 ? (
                        <div className="divide-y divide-[var(--line)]">
                          {procSearchResults.map((item, i) => {
                            const validOk = isValidCodeOne(item.validcode);
                            const pdxOk = isAccPdxPrimaryAllowed(item.accpdx);
                            const matchCount = procEntries
                              .filter((e) => e.code === item.code.trim().toUpperCase())
                              .reduce((acc, e) => acc + e.multiplicity, 0);
                            return (
                              <button
                                key={i}
                                type="button"
                                onClick={() => addProcFromSearch(item)}
                                className={cn(
                                  'flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors',
                                  validOk
                                    ? 'hover:bg-[var(--subtle)]'
                                    : 'bg-amber-50/70 hover:bg-amber-50 dark:bg-amber-950/20'
                                )}
                              >
                                <span className="w-16 shrink-0 font-mono font-bold text-[var(--ink)]">{item.code}</span>
                                <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]">{item.description}</span>
                                <div className="flex shrink-0 items-center gap-1">
                                  <span
                                    className={cn(
                                      'rounded-[3px] border px-1 py-0 font-mono text-[9.5px] font-semibold',
                                      validOk
                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                        : 'border-amber-400 bg-amber-50 text-amber-800'
                                    )}
                                  >
                                    V:{validOk ? '1' : '0'}
                                  </span>
                                  <span
                                    className={cn(
                                      'rounded-[3px] border px-1 py-0 font-mono text-[9.5px] font-semibold',
                                      pdxOk
                                        ? 'border-sky-300 bg-sky-50 text-sky-700'
                                        : 'border-rose-300 bg-rose-50 text-rose-700'
                                    )}
                                  >
                                    PDX:{pdxOk ? 'Y' : 'N'}
                                  </span>
                                  {matchCount > 0 && (
                                    <span className="rounded-[3px] bg-[var(--wa-tint)] px-1 font-mono text-[9.5px] font-bold text-[var(--wa)]">
                                      ×{matchCount}
                                    </span>
                                  )}
                                </div>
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
                        <span className="text-[var(--ink-3)]">V:0 atau PDX:N ditolak saat dipilih</span>
                        <button
                          type="button"
                          onClick={() => addProcEntry(procSearchKeyword)}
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
                    Tidak ada prosedur. Kosongkan bila tindakan tidak memerlukan kode ICD-9-CM IM.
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
                          isValidated && !isValid && 'bg-amber-50/50 dark:bg-amber-950/15'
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
                            <SimpleTooltip content="Tervalidasi oleh server iDRG">
                              <CheckCircle className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
                            </SimpleTooltip>
                          ) : (
                            <SimpleTooltip content="Perlu dicek — validcode != 1">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            </SimpleTooltip>
                          )
                        ) : (
                          <SimpleTooltip content="Belum divalidasi ke server (klik Set Prosedur atau Grouping)">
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

                        {/* Multiplicity + Delete */}
                        <div className="flex shrink-0 items-center gap-1.5">
                          {disabled ? (
                            entry.multiplicity > 1 && (
                              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold">
                                ×{entry.multiplicity}
                              </span>
                            )
                          ) : (
                            <>
                              <SimpleTooltip content="Multiplicity (jumlah pengulangan prosedur)">
                                <div className="inline-flex h-6 items-center rounded-[4px] border border-[var(--line-strong)] bg-[var(--canvas)] px-1">
                                  <span className="mr-0.5 font-mono text-[10px] text-[var(--ink-3)]">×</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={99}
                                    value={entry.multiplicity}
                                    onChange={(e) => updateProcMultiplicity(i, parseInt(e.target.value) || 1)}
                                    className="w-8 bg-transparent text-center font-mono text-[11px] font-semibold text-[var(--ink)] focus:outline-none"
                                  />
                                </div>
                              </SimpleTooltip>
                              <SimpleTooltip content="Hapus prosedur">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-destructive/40 hover:text-destructive"
                                  onClick={() => removeProcEntry(i)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </SimpleTooltip>
                            </>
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
              {grouped && !disabled && detail.idrg_status_cd && !['normal', 'final'].includes(detail.idrg_status_cd.toLowerCase()) ? (
                <span className="font-medium text-destructive">
                  Status &quot;{detail.idrg_status_cd}&quot; — tidak dapat di-finalisasi. Perbaiki coding lalu grouping ulang.
                </span>
              ) : (
                <span>
                  Klik <strong>Grouping iDRG</strong> untuk otomatis menyimpan diagnosa, prosedur, dan menjalankan grouper.
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {codingEditMode && (detail.idrg_code || grouperParsed) && (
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
              {buttons.grouping_idrg && !disabled && (!grouped || codingEditMode) && (
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  className="h-8 gap-1.5 rounded-[5px] text-xs"
                  onClick={handleGrouper}
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                  Grouping iDRG
                </Button>
              )}
              {buttons.reedit_idrg && disabled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                  onClick={handleReedit}
                  disabled={submitting}
                >
                  {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  Edit Ulang iDRG
                </Button>
              )}
            </div>
          </div>
        </>
      )}

      {/* ==================== FLUSH GROUPER RESULT ==================== */}
      {(detail.idrg_code || grouperParsed) && !codingEditMode && (
        (() => {
          const isFinal = !!detail.idrg_final_success;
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
          const mdcDescription = String(grouperParsed?.mdc_description || '').trim();
          const drgDescription = String(detail.idrg_description || grouperParsed?.drg_description || '').trim();
          const drgCodeNorm = String(detail.idrg_code || grouperParsed?.drg_code || '').trim().toUpperCase();
          const idrgStatusNorm = String(detail.idrg_status_cd || '').trim().toLowerCase();
          const isXCodeIDRG = drgCodeNorm === 'X' || drgCodeNorm.startsWith('X-') || drgCodeNorm.endsWith('-X');
          const isUngroupableIDRG =
            isXCodeIDRG ||
            /ungroupable|unrelated|^(gagal|failed)\s*:|empty\s+result/i.test(`${mdcDescription} ${drgDescription}`) ||
            (idrgStatusNorm !== '' && idrgStatusNorm !== 'normal' && idrgStatusNorm !== 'final');
          const infoParts = [
            formatDateTime(detail.idrg_grouper_sent_at || ''),
            grouperParsed?.script_version || '',
            grouperParsed?.logic_version || '',
          ].filter(Boolean);

          const rowClass = 'border-b border-[var(--line)] last:border-b-0';
          const leftCellClass = 'w-44 border-r border-[var(--line)] bg-[var(--subtle)] px-4 py-2 text-right text-xs font-semibold text-[var(--ink-2)]';
          const rightCellClass = 'px-4 py-2 text-xs text-[var(--ink)]';

          return (
            <div className="bg-[var(--canvas)]">
              {/* Compact Coding Summary Bar above result */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Diagnosa</span>
                    <span className="font-mono font-semibold text-[var(--ink)]">{detail.idrg_diagnosa || '-'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Prosedur</span>
                    <span className="font-mono font-semibold text-[var(--ink)]">{detail.idrg_procedure || '#'}</span>
                  </span>
                </div>
                <Badge
                  className={cn(
                    'rounded-[4px] border px-2 py-0.5 text-[10.5px] font-semibold shadow-none',
                    isUngroupableIDRG
                      ? 'border-destructive/35 bg-destructive/10 text-destructive'
                      : isFinal
                        ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                        : 'border-[var(--line-strong)] bg-[var(--subtle)] text-[var(--ink-2)]'
                  )}
                >
                  {isUngroupableIDRG
                    ? 'Grouping iDRG Tidak Valid / Ungroupable'
                    : isFinal
                      ? 'Hasil Grouping iDRG — Final'
                      : 'Hasil Grouping iDRG'}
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
                  <tr className={rowClass}>
                    <td className={leftCellClass}>MDC</td>
                    <td className={rightCellClass}>
                      <div className="flex items-center justify-between gap-3">
                        <span className={isUngroupableIDRG ? 'font-semibold text-destructive' : ''}>
                          {grouperParsed?.mdc_description || '-'}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-[var(--ink)]">{grouperParsed?.mdc_number || '-'}</span>
                      </div>
                    </td>
                  </tr>
                  <tr className={cn(rowClass, isUngroupableIDRG && 'bg-destructive/5')}>
                    <td className={leftCellClass}>DRG</td>
                    <td className={rightCellClass}>
                      <div className="flex items-center justify-between gap-3">
                        <span className={isUngroupableIDRG ? 'font-semibold text-destructive' : 'font-medium'}>
                          {detail.idrg_description || grouperParsed?.drg_description || '-'}
                        </span>
                        <span className={cn('shrink-0 font-mono font-bold', isUngroupableIDRG ? 'text-destructive' : 'text-[var(--wa)]')}>
                          {detail.idrg_code || grouperParsed?.drg_code || '-'}
                        </span>
                      </div>
                    </td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Cost Weight **)</td>
                    <td className={cn(rightCellClass, 'font-mono')}>{detail.idrg_cost_weight || grouperParsed?.total_cost_weight || '-'}</td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>NBR **)</td>
                    <td className={cn(rightCellClass, 'font-mono')}>{grouperParsed?.nbr || '-'}</td>
                  </tr>
                  <tr className={rowClass}>
                    <td className={leftCellClass}>Status</td>
                    <td className={cn(rightCellClass, 'font-mono uppercase')}>
                      {detail.idrg_status_cd || grouperParsed?.status_cd || (isFinal ? 'final' : '-')}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
                <span className="text-[11px] italic text-[var(--ink-3)]">
                  **) Catatan: Nilai belum final, sewaktu-waktu bisa berubah
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {isUngroupableIDRG && !disabled && (
                    <span className="text-xs font-medium text-destructive">
                      Hasil ungroupable/unrelated — Final iDRG dinonaktifkan.
                    </span>
                  )}
                  {buttons.grouping_idrg && !disabled && (!grouped || codingEditMode) && (
                    <Button variant="brand" size="sm" className="h-8 gap-1.5 rounded-[5px] text-xs" onClick={handleGrouper} disabled={submitting}>
                      {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BarChart3 className="h-3.5 w-3.5" />}
                      Grouping iDRG
                    </Button>
                  )}
                  {grouped && !disabled && !codingEditMode && (
                    <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs" onClick={() => setCodingEditMode(true)}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ubah Coding iDRG
                    </Button>
                  )}
                  {grouped && !disabled && !isUngroupableIDRG && (
                    <Button
                      variant="brand"
                      size="sm"
                      className="h-8 gap-1.5 rounded-[5px] text-xs"
                      onClick={handleFinal}
                      disabled={submitting || !buttons.final_idrg}
                    >
                      {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle className="h-3.5 w-3.5" />}
                      Final iDRG
                    </Button>
                  )}
                  {buttons.reedit_idrg && disabled && (
                    <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs" onClick={handleReedit} disabled={submitting}>
                      {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      Edit Ulang iDRG
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
