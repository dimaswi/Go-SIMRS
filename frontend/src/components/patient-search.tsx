import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { patientsApi, type Patient } from '@/lib/api';
import { formatPatientName } from '@/lib/print-utils';
import { Search, Loader2, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Kbd } from '@/components/ui/kbd';
import { differenceInYears, parseISO } from 'date-fns';

export function PatientSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Patient[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Global "/" keyboard shortcut to open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      if (e.key === '/' && !isInput && !open) {
        e.preventDefault();
        setOpen(true);
      }

      if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Focus input when dialog opens
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setResults([]);
      setSelectedIndex(0);
    }
  }, [open]);

  // Debounced search
  const performSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const response = await patientsApi.search(searchQuery.trim(), 10);
      const patients: Patient[] = response.data || [];
      setResults(patients);
      setSelectedIndex(0);
    } catch (error) {
      console.error('Error searching patients:', error);
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      performSearch(query);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, performSearch]);

  const handleSelect = (patient: Patient) => {
    setOpen(false);
    navigate(`/patient-search/${patient.id}?q=${encodeURIComponent(query.trim())}`);
  };

  const handleEnter = () => {
    if (results.length === 1) {
      handleSelect(results[0]);
    } else if (results.length > 1 && selectedIndex >= 0) {
      handleSelect(results[selectedIndex]);
    } else if (query.trim()) {
      setOpen(false);
      navigate(`/patient-search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => Math.min(prev + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleEnter();
    }
  };

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current) {
      const selected = listRef.current.querySelector('[data-selected="true"]');
      selected?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return '-';
    try {
      return `${differenceInYears(new Date(), parseISO(birthDate))} th`;
    } catch {
      return '-';
    }
  };

  return (
    <>
      {/* Trigger button */}
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 h-8 px-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] hover:bg-[var(--rail)] text-xs text-[var(--ink-3)] transition-colors w-[210px] lg:w-[260px]"
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />
        <span className="flex-1 text-left truncate">Cari pasien...</span>
        <Kbd>/</Kbd>
      </button>

      {/* Dialog overlay + content */}
      {open && (
        <div className="fixed inset-0 z-50">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-in fade-in-0 duration-150"
            onClick={() => setOpen(false)}
          />

          {/* Search panel */}
          <div className="relative flex justify-center pt-[14vh] px-4 pointer-events-none">
            <div className="w-full max-w-xl pointer-events-auto animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-150">
              <div className="rounded-[8px] border border-[var(--line)] bg-[var(--canvas)] shadow-xl overflow-hidden">
                {/* Search input */}
                <div className="flex items-center gap-2.5 px-4 border-b border-[var(--line)] bg-[var(--canvas)]">
                  {isSearching ? (
                    <Loader2 className="h-4 w-4 shrink-0 text-[var(--wa)] animate-spin" />
                  ) : (
                    <Search className="h-4 w-4 shrink-0 text-[var(--ink-3)]" />
                  )}
                  <input
                    ref={inputRef}
                    type="text"
                    placeholder="Cari No. RM, Nama, NIK, atau No. BPJS..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="flex-1 h-11 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)]"
                  />
                  <kbd
                    onClick={() => setOpen(false)}
                    className="cursor-pointer shrink-0 inline-flex h-5 items-center rounded-[4px] border border-[var(--line)] bg-[var(--rail)] px-1.5 font-mono text-[10px] text-[var(--ink-3)] hover:text-[var(--ink)]"
                  >
                    ESC
                  </kbd>
                </div>

                {/* Results */}
                <div ref={listRef} className="max-h-[380px] overflow-y-auto bg-[var(--subtle)]">
                  {query.trim() === '' ? (
                    <div className="py-9 text-center text-xs text-[var(--ink-3)]">
                      Ketik No. RM, nama pasien, NIK, atau No. BPJS untuk mencari
                    </div>
                  ) : isSearching && results.length === 0 ? (
                    <div className="py-9 text-center text-xs text-[var(--ink-3)]">
                      Mencari pasien...
                    </div>
                  ) : results.length === 0 && query.trim() ? (
                    <div className="py-9 text-center">
                      <User className="h-8 w-8 mx-auto mb-2 text-[var(--ink-3)]/40" />
                      <p className="text-xs font-medium text-[var(--ink-2)]">Tidak ada pasien ditemukan</p>
                      <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                        Tekan Enter untuk membuka halaman pencarian lengkap
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--line)]">
                      {results.map((patient, index) => (
                        <button
                          key={patient.id}
                          data-selected={index === selectedIndex}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                            index === selectedIndex
                              ? 'bg-[var(--wa-tint)]'
                              : 'bg-[var(--canvas)] hover:bg-[var(--subtle)]'
                          }`}
                          onClick={() => handleSelect(patient)}
                          onMouseEnter={() => setSelectedIndex(index)}
                        >
                          <div className={`h-8 w-8 rounded-[6px] flex items-center justify-center shrink-0 border ${
                            index === selectedIndex
                              ? 'bg-[var(--wa)] text-white border-[var(--wa)]'
                              : 'bg-[var(--rail)] text-[var(--ink-3)] border-[var(--line)]'
                          }`}>
                            <User className="h-4 w-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-[var(--ink)] truncate">
                                {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)}
                              </span>
                              <Badge variant="outline" className="shrink-0 h-4 px-1.5 rounded-[4px] text-[10px] font-mono bg-[var(--canvas)]">
                                {patient.no_rm}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-[var(--ink-3)]">
                              <span>{patient.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</span>
                              <span>·</span>
                              <span className="font-mono">{calculateAge(patient.tanggal_lahir)}</span>
                              {patient.alamat_ktp && (
                                <>
                                  <span>·</span>
                                  <span className="truncate">{patient.alamat_ktp}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <Badge variant="secondary" className="shrink-0 h-5 px-2 rounded-[4px] text-[10px] font-medium">
                            {patient.jenis_jaminan}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer hint */}
                {results.length > 0 && (
                  <div className="flex items-center justify-between px-4 py-2 border-t border-[var(--line)] bg-[var(--rail)] text-[11px] text-[var(--ink-3)]">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <kbd className="inline-flex h-4 items-center rounded-[3px] border border-[var(--line)] bg-[var(--canvas)] px-1 font-mono text-[10px]">↑</kbd>
                        <kbd className="inline-flex h-4 items-center rounded-[3px] border border-[var(--line)] bg-[var(--canvas)] px-1 font-mono text-[10px]">↓</kbd>
                        navigasi
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <kbd className="inline-flex h-4 items-center rounded-[3px] border border-[var(--line)] bg-[var(--canvas)] px-1 font-mono text-[10px]">Enter</kbd>
                        pilih
                      </span>
                    </div>
                    <span className="font-mono">{results.length} hasil</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
