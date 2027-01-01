import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { SimpleTooltip } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/ui/data-table';
import { type ColumnDef } from '@/components/ui/data-table-utils';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { patientsApi, type Patient } from '@/lib/api';
import { setPageTitle } from '@/lib/page-title';
import {
  User,
  Loader2,
  Eye,
  Filter,
  X,
  Search,
  ChevronDown,
  ChevronUp,
  Calendar,
} from 'lucide-react';
import { format, intervalToDuration, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { formatPatientName } from '@/lib/print-utils';

export default function PatientSearchIndex() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const query = searchParams.get('q') || '';

  const [results, setResults] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [birthDateFocused, setBirthDateFocused] = useState(false);
  const [filters, setFilters] = useState({
    address: '',
    birthDate: '',
    parentName: '',
  });

  useEffect(() => {
    setPageTitle('Pencarian Pasien');
  }, []);

  const performSearch = useCallback(
    async (
      searchQuery: string,
      activeFilters: { address: string; birthDate: string; parentName: string }
    ) => {
      if (!searchQuery.trim()) return;

      setLoading(true);
      try {
        const hasFilters = Boolean(
          activeFilters.address || activeFilters.birthDate || activeFilters.parentName
        );
        const response = await patientsApi.search(
          searchQuery.trim(),
          100,
          hasFilters
            ? {
                address: activeFilters.address || undefined,
                birthDate: activeFilters.birthDate || undefined,
                parentName: activeFilters.parentName || undefined,
              }
            : undefined
        );
        const patients: Patient[] = response.data || [];
        setResults(patients);

        if (patients.length === 1 && !hasFilters) {
          navigate(`/patient-search/${patients[0].id}?q=${encodeURIComponent(searchQuery)}`, { replace: true });
        }
      } catch (error) {
        console.error('Error searching patients:', error);
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    if (query) {
      const emptyFilters = { address: '', birthDate: '', parentName: '' };
      setFilters(emptyFilters);
      performSearch(query, emptyFilters);
    }
  }, [query, performSearch]);

  const handleApplyFilters = () => {
    if (query) {
      performSearch(query, filters);
    }
  };

  const handleResetFilters = () => {
    const emptyFilters = { address: '', birthDate: '', parentName: '' };
    setFilters(emptyFilters);
    if (query) {
      performSearch(query, emptyFilters);
    }
  };

  const activeFilterCount = [
    filters.address,
    filters.birthDate,
    filters.parentName,
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;

  const handleViewPatient = (patient: Patient) => {
    navigate(`/patient-search/${patient.id}?q=${encodeURIComponent(query)}`);
  };

  const formatBirthDate = (birthDate?: string) => {
    if (!birthDate) return '-';
    try {
      return format(parseISO(birthDate), 'dd MMM yyyy', { locale: idLocale });
    } catch {
      return '-';
    }
  };

  const calculateDetailedAge = (birthDate?: string) => {
    if (!birthDate) return '-';
    try {
      const start = parseISO(birthDate);
      const end = new Date();
      if (start > end) return '0 thn 0 bln 0 hr';
      const dur = intervalToDuration({ start, end });
      return `${dur.years || 0} thn ${dur.months || 0} bln ${dur.days || 0} hr`;
    } catch {
      return '-';
    }
  };

  const formatAddressSummary = (p: Patient) => {
    const street = p.alamat_domisili || p.alamat_ktp || '';
    const rt = p.rt_domisili || p.rt_ktp || '';
    const rw = p.rw_domisili || p.rw_ktp || '';
    const rtRw = rt || rw ? `RT ${rt || '-'}/RW ${rw || '-'}` : '';
    const kel = p.kelurahan_domisili || p.kelurahan_ktp || '';
    const kec = p.kecamatan_domisili || p.kecamatan_ktp || '';
    const kota = p.kota_domisili || p.kota_ktp || '';
    return [street, rtRw, kel, kec, kota].filter(Boolean).join(', ') || '-';
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'Aktif':
        return 'default';
      case 'Tidak Aktif':
        return 'secondary';
      case 'Meninggal':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  const columns = useMemo<ColumnDef<Patient>[]>(() => [
    {
      accessorKey: 'no_rm',
      header: 'No. RM',
      cell: ({ row }) => (
        <span className="font-mono font-medium text-xs">{row.original.no_rm}</span>
      ),
    },
    {
      accessorKey: 'nama_lengkap',
      header: 'Nama Pasien',
      cell: ({ row }) => {
        const patient = row.original;
        return (
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <User className="h-3.5 w-3.5 text-primary" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-medium text-xs truncate">
                {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {patient.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      id: 'ttl_age',
      header: 'TTL & Umur',
      cell: ({ row }) => {
        const p = row.original;
        const birthPlace = p.tempat_lahir?.trim();
        const birthDateStr = formatBirthDate(p.tanggal_lahir);
        const ttl = birthPlace ? `${birthPlace}, ${birthDateStr}` : birthDateStr;
        return (
          <div className="flex flex-col min-w-[145px]">
            <span className="text-xs font-medium text-foreground">{ttl}</span>
            <span className="text-[11px] text-muted-foreground">
              {calculateDetailedAge(p.tanggal_lahir)}
            </span>
          </div>
        );
      },
    },
    {
      id: 'address',
      header: 'Alamat',
      cell: ({ row }) => {
        const addr = formatAddressSummary(row.original);
        return (
          <span
            className="text-xs text-foreground line-clamp-2 max-w-[230px]"
            title={addr}
          >
            {addr}
          </span>
        );
      },
    },
    {
      id: 'parent_pj',
      header: 'Orang Tua / PJ',
      cell: ({ row }) => {
        const p = row.original;
        const pj = p.nama_pj || p.nama_penanggung_jawab || '';
        const parents = [
          p.nama_ayah ? `Ayah: ${p.nama_ayah}` : '',
          p.nama_ibu ? `Ibu: ${p.nama_ibu}` : '',
        ].filter(Boolean);

        if (!pj && parents.length === 0) {
          return <span className="text-xs text-muted-foreground">-</span>;
        }

        return (
          <div className="flex flex-col min-w-[140px] max-w-[200px]">
            {pj && (
              <span className="text-xs font-medium truncate" title={`PJ: ${pj}`}>
                PJ: {pj}
              </span>
            )}
            {parents.length > 0 && (
              <span
                className="text-[11px] text-muted-foreground truncate"
                title={parents.join(' • ')}
              >
                {parents.join(' • ')}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'jenis_jaminan',
      header: 'Jaminan / Status',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <Badge variant="outline" className="text-[10px] font-normal rounded-none">
            {row.original.jenis_jaminan || 'Umum'}
          </Badge>
          <Badge variant={getStatusVariant(row.original.status)} className="text-[10px] rounded-none">
            {row.original.status}
          </Badge>
        </div>
      ),
    },
    {
      id: 'actions',
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1.5">
          <SimpleTooltip content="Lihat Detail">
            <Button
              variant="outline"
              size="icon"
              className="size-7 rounded-[5px] border border-blue-200 text-blue-500 bg-blue-50/20 hover:bg-blue-100/50 hover:text-blue-600 p-0 shadow-none"
              onClick={(e) => {
                e.stopPropagation();
                handleViewPatient(row.original);
              }}
            >
              <Eye className="size-3.5" />
            </Button>
          </SimpleTooltip>
        </div>
      ),
    },
  ], [query]);

  const filterToggleButton = (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        variant={showFilters || hasActiveFilters ? 'default' : 'outline'}
        size="sm"
        onClick={() => setShowFilters((prev) => !prev)}
        className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
      >
        <Filter className="h-3.5 w-3.5 mr-1.5" />
        Filter
        {hasActiveFilters && (
          <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-none bg-background px-1 text-[10px] font-bold text-foreground">
            {activeFilterCount}
          </span>
        )}
        {showFilters ? (
          <ChevronUp className="h-3.5 w-3.5 ml-1.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 ml-1.5" />
        )}
      </Button>
      {hasActiveFilters && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleResetFilters}
          className="rounded-none h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
          title="Reset semua filter"
        >
          <X className="h-3.5 w-3.5 mr-1" />
          Reset
        </Button>
      )}
    </div>
  );

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApplyFilters();
    }
  };

  const inlineFilterFields = showFilters ? (
    <>
      <span className="hidden sm:block h-5 w-px bg-neutral-200 dark:bg-neutral-800 mx-0.5 shrink-0" />
      <Input
        id="filter-address"
        placeholder="Alamat (RT/RW, desa, kec, kab/kota, prov)..."
        value={filters.address}
        onChange={(e) => setFilters(prev => ({ ...prev, address: e.target.value }))}
        onKeyDown={handleFilterKeyDown}
        className="h-8 flex-[2] min-w-[200px] rounded-none border-neutral-200 dark:border-neutral-800 bg-background text-xs shadow-none"
      />
      <div className="relative flex-1 min-w-[150px]">
        {!birthDateFocused && !filters.birthDate && (
          <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
        )}
        <Input
          id="filter-birthdate"
          type={birthDateFocused || filters.birthDate ? 'date' : 'text'}
          placeholder="Tanggal lahir..."
          title="Tanggal Lahir"
          value={filters.birthDate}
          onFocus={() => setBirthDateFocused(true)}
          onBlur={() => setBirthDateFocused(false)}
          onChange={(e) => setFilters(prev => ({ ...prev, birthDate: e.target.value }))}
          onKeyDown={handleFilterKeyDown}
          className={`h-8 w-full rounded-none border-neutral-200 dark:border-neutral-800 bg-background text-xs shadow-none ${
            !birthDateFocused && !filters.birthDate ? 'pl-8' : ''
          }`}
        />
      </div>
      <Input
        id="filter-parent"
        placeholder="Nama orang tua / PJ..."
        value={filters.parentName}
        onChange={(e) => setFilters(prev => ({ ...prev, parentName: e.target.value }))}
        onKeyDown={handleFilterKeyDown}
        className="h-8 flex-1 min-w-[150px] rounded-none border-neutral-200 dark:border-neutral-800 bg-background text-xs shadow-none"
      />
    </>
  ) : undefined;

  const inlineFilterActions = showFilters ? (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        onClick={handleApplyFilters}
        className="h-8 rounded-none text-xs px-3 shadow-none"
      >
        Terapkan
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleResetFilters}
        className="h-8 rounded-none text-xs px-2.5 bg-background shadow-none"
      >
        Reset
      </Button>
    </div>
  ) : undefined;

  return (
    <PageShell>
      <PageHeader
        icon={Search}
        title={query ? "Hasil Pencarian Pasien" : "Cari Pasien"}
        description={query
          ? `Menampilkan hasil untuk "${query}"`
          : "Gunakan fitur pencarian di header untuk mencari data pasien"
        }
        count={results.length}
        actions={filterToggleButton}
      />

      <PageContent noPadding={!!query}>
        <div className="relative">
          {!query ? (
            <div className="flex flex-col items-center justify-center py-24 bg-muted/10 rounded-lg border border-dashed">
              <div className="h-16 w-16 rounded-full bg-primary/5 flex items-center justify-center mb-4">
                <Search className="h-8 w-8 text-primary/40" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-1">Pencarian Pasien</h3>
              <p className="text-sm text-muted-foreground text-center max-w-sm">
                Gunakan kotak pencarian di bagian atas untuk menemukan data pasien berdasarkan nama, No. RM, atau NIK.
              </p>
            </div>
          ) : (
            <div className="relative">
              {loading && (
                <div className="absolute inset-0 bg-background/60 backdrop-blur-[1px] z-10 flex items-center justify-center">
                  <div className="flex items-center gap-2 bg-background border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-xs font-medium text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    Mencari data pasien...
                  </div>
                </div>
              )}
              <DataTable
                columns={columns}
                data={results}
                searchPlaceholder="Filter hasil..."
                pageSize={10}
                tableId="patient-search-results"
                searchSlot={inlineFilterFields}
                toolbarRight={inlineFilterActions}
                hideRowCount={showFilters}
              />
            </div>
          )}
        </div>
      </PageContent>
    </PageShell>
  );
}
