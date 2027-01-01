import { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { DataTable } from '@/components/ui/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SimpleTooltip } from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  eklaimLocalApi,
  eklaimLocalStatusLabels,
  eklaimLocalStatusColors,
} from '@/lib/api/eklaim-local';
import type { EKlaimLocal, EKlaimLocalStatus, SEPWithClaim } from '@/lib/api/eklaim-local';
import { useToast } from '@/hooks/use-toast';
import { usePermission } from '@/hooks/usePermission';
import { setPageTitle } from '@/lib/page-title';
import { cn } from '@/lib/utils';
import {
  Loader2,
  Eye,
  FilterX,
  SlidersHorizontal,
  UserRoundPen,
  RefreshCcw,
  FileCheck,
  FilePlus2,
  Send,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

const ALL = 'all';
type ActiveTab = 'claims' | 'unclaimed';

export default function EklaimListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { hasPermission } = usePermission();

  const canViewClaims = hasPermission('eklaim.klaim.view');
  const canViewSEP = hasPermission('eklaim.sep.view');

  const requestedTab = searchParams.get('tab');
  const activeTab: ActiveTab = useMemo(() => {
    if (requestedTab === 'unclaimed' && canViewSEP) return 'unclaimed';
    if (requestedTab === 'claims' && canViewClaims) return 'claims';
    if (canViewClaims) return 'claims';
    return 'unclaimed';
  }, [requestedTab, canViewClaims, canViewSEP]);

  const setActiveTab = (tab: ActiveTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'claims') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
      next.delete('status');
    }
    setSearchParams(next, { replace: true });
  };

  // === Tab 1: Data Klaim ===
  const [claimsData, setClaimsData] = useState<EKlaimLocal[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(false);
  const [claimsPageIndex, setClaimsPageIndex] = useState(0);
  const [claimsPageSize, setClaimsPageSize] = useState(20);
  const [claimsTotal, setClaimsTotal] = useState(0);
  const [claimsSearchInput, setClaimsSearchInput] = useState('');
  const [claimsSearchQuery, setClaimsSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(() => {
    const urlStatus = searchParams.get('status');
    if (urlStatus) return urlStatus;
    try {
      return localStorage.getItem('eklaim_list_status') || ALL;
    } catch {
      return ALL;
    }
  });
  const [jenisRawatFilter, setJenisRawatFilter] = useState<string>(ALL);
  const [kelasRawatFilter, setKelasRawatFilter] = useState<string>(ALL);
  const [tglFrom, setTglFrom] = useState('');
  const [tglTo, setTglTo] = useState('');

  // === Tab 2: SEP Belum Diklaim ===
  const [sepData, setSepData] = useState<SEPWithClaim[]>([]);
  const [sepLoading, setSepLoading] = useState(false);
  const [sepPageIndex, setSepPageIndex] = useState(0);
  const [sepPageSize, setSepPageSize] = useState(20);
  const [unclaimedTotal, setUnclaimedTotal] = useState(0);
  const [sepSearchInput, setSepSearchInput] = useState('');
  const [sepSearchQuery, setSepSearchQuery] = useState('');
  const [sepStatusFilter, setSepStatusFilter] = useState<string>(ALL);
  const [sepJnsPelayananFilter, setSepJnsPelayananFilter] = useState<string>(ALL);
  const [sepTglFrom, setSepTglFrom] = useState('');
  const [sepTglTo, setSepTglTo] = useState('');

  // === Filter Dialog Draft States ===
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  const [draftStatusFilter, setDraftStatusFilter] = useState<string>(ALL);
  const [draftJenisRawatFilter, setDraftJenisRawatFilter] = useState<string>(ALL);
  const [draftKelasRawatFilter, setDraftKelasRawatFilter] = useState<string>(ALL);
  const [draftTglFrom, setDraftTglFrom] = useState('');
  const [draftTglTo, setDraftTglTo] = useState('');

  const [draftSepStatusFilter, setDraftSepStatusFilter] = useState<string>(ALL);
  const [draftSepJnsPelayananFilter, setDraftSepJnsPelayananFilter] = useState<string>(ALL);
  const [draftSepTglFrom, setDraftSepTglFrom] = useState('');
  const [draftSepTglTo, setDraftSepTglTo] = useState('');

  // === Quick Create Claim Modal (from Belum Diklaim tab) ===
  const [createClaimTarget, setCreateClaimTarget] = useState<SEPWithClaim | null>(null);
  const [claimNomorKartu, setClaimNomorKartu] = useState('');
  const [claimNomorSEP, setClaimNomorSEP] = useState('');
  const [claimNomorRM, setClaimNomorRM] = useState('');
  const [claimNamaPasien, setClaimNamaPasien] = useState('');
  const [claimTglLahir, setClaimTglLahir] = useState('');
  const [claimGender, setClaimGender] = useState('0');
  const [creatingClaim, setCreatingClaim] = useState(false);

  // Sync URL ?status= param into statusFilter
  useEffect(() => {
    const urlStatus = searchParams.get('status');
    if (urlStatus && urlStatus !== statusFilter) {
      setStatusFilter(urlStatus);
      setClaimsPageIndex(0);
    }
  }, [searchParams, statusFilter]);

  useEffect(() => {
    try {
      localStorage.setItem('eklaim_list_status', statusFilter);
    } catch {
      /* ignore */
    }
  }, [statusFilter]);

  // Debounced search inputs
  useEffect(() => {
    const t = window.setTimeout(() => {
      setClaimsSearchQuery(claimsSearchInput.trim());
      setClaimsPageIndex(0);
    }, 300);
    return () => window.clearTimeout(t);
  }, [claimsSearchInput]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSepSearchQuery(sepSearchInput.trim());
      setSepPageIndex(0);
    }, 300);
    return () => window.clearTimeout(t);
  }, [sepSearchInput]);

  useEffect(() => {
    if (!filterDialogOpen) return;
    setDraftStatusFilter(statusFilter);
    setDraftJenisRawatFilter(jenisRawatFilter);
    setDraftKelasRawatFilter(kelasRawatFilter);
    setDraftTglFrom(tglFrom);
    setDraftTglTo(tglTo);
    setDraftSepStatusFilter(sepStatusFilter);
    setDraftSepJnsPelayananFilter(sepJnsPelayananFilter);
    setDraftSepTglFrom(sepTglFrom);
    setDraftSepTglTo(sepTglTo);
  }, [
    filterDialogOpen,
    statusFilter,
    jenisRawatFilter,
    kelasRawatFilter,
    tglFrom,
    tglTo,
    sepStatusFilter,
    sepJnsPelayananFilter,
    sepTglFrom,
    sepTglTo,
  ]);

  const loadClaims = useCallback(async () => {
    if (!canViewClaims) return;
    setClaimsLoading(true);
    try {
      const params: Record<string, any> = {
        page: claimsPageIndex + 1,
        per_page: claimsPageSize,
      };
      if (claimsSearchQuery) params.search = claimsSearchQuery;
      if (statusFilter !== ALL) params.status = statusFilter;
      if (jenisRawatFilter !== ALL) params.jenis_rawat = jenisRawatFilter;
      if (kelasRawatFilter !== ALL) params.kelas_rawat = kelasRawatFilter;
      if (tglFrom) params.tgl_from = tglFrom;
      if (tglTo) params.tgl_to = tglTo;
      const response = await eklaimLocalApi.getList(params);
      setClaimsData(response.data || []);
      setClaimsTotal(response.meta?.total ?? (response.data?.length || 0));
    } catch {
      toast({ variant: 'destructive', title: 'Error!', description: 'Gagal memuat data E-Klaim.' });
    } finally {
      setClaimsLoading(false);
    }
  }, [
    canViewClaims,
    claimsPageIndex,
    claimsPageSize,
    claimsSearchQuery,
    statusFilter,
    jenisRawatFilter,
    kelasRawatFilter,
    tglFrom,
    tglTo,
    toast,
  ]);

  const loadUnclaimedSEPs = useCallback(async () => {
    if (!canViewSEP) return;
    setSepLoading(true);
    try {
      const params: Record<string, any> = {
        page: sepPageIndex + 1,
        per_page: sepPageSize,
        claim_status: 'no_claim',
      };
      if (sepSearchQuery) params.search = sepSearchQuery;
      if (sepStatusFilter !== ALL) params.status = sepStatusFilter;
      if (sepJnsPelayananFilter !== ALL) params.jns_pelayanan = sepJnsPelayananFilter;
      if (sepTglFrom) params.tgl_from = sepTglFrom;
      if (sepTglTo) params.tgl_to = sepTglTo;
      const response = await eklaimLocalApi.getListSEP(params);
      const rawList: SEPWithClaim[] = response.data || [];
      const activeList = rawList.filter((s) => s.status !== 'batal' && s.status !== 'deleted');
      setSepData(activeList);
      if (rawList.length !== activeList.length) {
        // Fallback jika backend belum direstart dan masih mengembalikan SEP batal
        setUnclaimedTotal(activeList.length);
      } else {
        setUnclaimedTotal(response.meta?.total ?? activeList.length);
      }
    } catch {
      toast({ variant: 'destructive', title: 'Error!', description: 'Gagal memuat daftar SEP belum diklaim.' });
    } finally {
      setSepLoading(false);
    }
  }, [
    canViewSEP,
    sepPageIndex,
    sepPageSize,
    sepSearchQuery,
    sepStatusFilter,
    sepJnsPelayananFilter,
    sepTglFrom,
    sepTglTo,
    toast,
  ]);

  // Lightweight badge count fetch for the inactive tab
  const loadTabBadgeCounts = useCallback(async () => {
    try {
      if (activeTab === 'claims' && canViewSEP) {
        const res = await eklaimLocalApi.getListSEP({
          page: 1,
          per_page: 100,
          claim_status: 'no_claim',
        });
        const rawList: SEPWithClaim[] = res.data || [];
        const activeList = rawList.filter((s) => s.status !== 'batal' && s.status !== 'deleted');
        setUnclaimedTotal(rawList.length !== activeList.length ? activeList.length : (res.meta?.total ?? activeList.length));
      } else if (activeTab === 'unclaimed' && canViewClaims) {
        const res = await eklaimLocalApi.getList({ page: 1, per_page: 1 });
        setClaimsTotal(res.meta?.total ?? 0);
      }
    } catch {
      /* silent */
    }
  }, [activeTab, canViewSEP, canViewClaims]);

  useEffect(() => {
    setPageTitle('Data Klaim - E-Klaim');
  }, []);

  useEffect(() => {
    if (activeTab === 'claims') {
      loadClaims();
    } else {
      loadUnclaimedSEPs();
    }
    loadTabBadgeCounts();
  }, [activeTab, loadClaims, loadUnclaimedSEPs, loadTabBadgeCounts]);

  const handleOpenCreateClaim = useCallback((sep: SEPWithClaim) => {
    setCreateClaimTarget(sep);
    setClaimNomorKartu(sep.no_kartu || '');
    setClaimNomorSEP(sep.no_sep || '');
    setClaimNomorRM(sep.no_mr || '');
    setClaimNamaPasien(sep.nama_pasien || '');
    const tgl = sep.tgl_lahir || '';
    setClaimTglLahir(tgl.length === 10 ? `${tgl} 00:00:00` : tgl);
    setClaimGender(sep.jenis_kelamin === 'L' ? '1' : sep.jenis_kelamin === 'P' ? '2' : '0');
  }, []);

  const handleSubmitCreateClaim = async () => {
    if (!createClaimTarget) return;
    setCreatingClaim(true);
    try {
      const response = await eklaimLocalApi.createClaim(createClaimTarget.id, {
        nomor_kartu: claimNomorKartu,
        nomor_sep: claimNomorSEP,
        nomor_rm: claimNomorRM,
        nama_pasien: claimNamaPasien,
        tgl_lahir: claimTglLahir,
        gender: Number(claimGender),
      });
      setCreateClaimTarget(null);
      toast({
        variant: 'success',
        title: 'Klaim Dibuat',
        description: `Klaim untuk SEP ${claimNomorSEP} berhasil dikirim ke server E-Klaim.`,
      });
      if (response.eklaim_local?.id) {
        navigate(`/eklaim/data-klaim/${response.eklaim_local.id}`);
      } else {
        loadUnclaimedSEPs();
        loadClaims();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Gagal membuat klaim baru.';
      toast({ variant: 'destructive', title: 'Error!', description: msg });
      if (err?.response?.status === 409) {
        setCreateClaimTarget(null);
        loadUnclaimedSEPs();
        loadClaims();
      }
    } finally {
      setCreatingClaim(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd MMM yyyy', { locale: localeId });
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (value?: number) => {
    if (value === undefined || value === null) return '-';
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const hasActiveClaimsFilters =
    statusFilter !== ALL ||
    jenisRawatFilter !== ALL ||
    kelasRawatFilter !== ALL ||
    tglFrom !== '' ||
    tglTo !== '';

  const hasActiveSepFilters =
    sepStatusFilter !== ALL ||
    sepJnsPelayananFilter !== ALL ||
    sepTglFrom !== '' ||
    sepTglTo !== '';

  const hasActiveFilters = activeTab === 'claims' ? hasActiveClaimsFilters : hasActiveSepFilters;

  const resetActiveFilters = () => {
    if (activeTab === 'claims') {
      setClaimsSearchInput('');
      setClaimsSearchQuery('');
      setStatusFilter(ALL);
      setJenisRawatFilter(ALL);
      setKelasRawatFilter(ALL);
      setTglFrom('');
      setTglTo('');
      setClaimsPageIndex(0);
      if (searchParams.get('status')) {
        const next = new URLSearchParams(searchParams);
        next.delete('status');
        setSearchParams(next, { replace: true });
      }
    } else {
      setSepSearchInput('');
      setSepSearchQuery('');
      setSepStatusFilter(ALL);
      setSepJnsPelayananFilter(ALL);
      setSepTglFrom('');
      setSepTglTo('');
      setSepPageIndex(0);
    }
  };

  const claimsColumns: ColumnDef<EKlaimLocal>[] = useMemo(
    () => [
      {
        accessorKey: 'no_sep',
        header: 'No. SEP',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-[var(--ink)] whitespace-nowrap">
            {row.original.no_sep || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'nama_pasien',
        header: 'Pasien',
        cell: ({ row }) => (
          <span
            className="block max-w-[200px] truncate text-xs font-medium text-[var(--ink)]"
            title={row.original.no_kartu ? `${row.original.nama_pasien} • BPJS ${row.original.no_kartu}` : row.original.nama_pasien}
          >
            {row.original.nama_pasien || '-'}
          </span>
        ),
      },
      {
        id: 'care_type',
        header: 'Rawat',
        cell: ({ row }) => {
          const jr = row.original.jenis_rawat;
          const kr = row.original.kelas_rawat;
          return (
            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Badge variant="outline" className="h-5 rounded-[4px] px-1.5 text-[10px] font-medium">
                {jr === '1' ? 'Ranap' : jr === '2' ? 'Rajal' : jr || '-'}
              </Badge>
              {kr && <span className="font-mono text-[11px] text-[var(--ink-3)]">Kls {kr}</span>}
            </div>
          );
        },
      },
      {
        id: 'period',
        header: 'Periode',
        cell: ({ row }) => {
          const masuk = formatDate(row.original.tgl_masuk);
          const pulang = formatDate(row.original.tgl_pulang);
          const text = pulang !== '-' && pulang !== masuk ? `${masuk} – ${pulang}` : masuk;
          return (
            <span className="font-mono text-[11px] text-[var(--ink-2)] whitespace-nowrap">
              {text}
            </span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const status = row.original.status as EKlaimLocalStatus;
          return (
            <Badge className={`${eklaimLocalStatusColors[status] || ''} whitespace-nowrap text-[10px]`}>
              {eklaimLocalStatusLabels[status] || status}
            </Badge>
          );
        },
      },
      {
        id: 'grouper_result',
        header: 'Hasil Grouper',
        cell: ({ row }) => {
          const d = row.original;
          const code = d.inacbg_cbg_code || d.idrg_code || d.cbg_code;
          const desc = d.inacbg_cbg_description || d.idrg_description || d.cbg_description;
          const source = d.inacbg_cbg_code ? 'INACBG' : d.idrg_code ? 'iDRG' : d.cbg_code ? 'CBG' : '';
          if (!code) return <span className="text-xs text-[var(--ink-3)]">-</span>;
          return (
            <div className="inline-flex items-center gap-1.5 max-w-[200px]" title={desc || code}>
              <span className="font-mono text-xs font-semibold text-[var(--ink)] truncate">{code}</span>
              {source && (
                <Badge variant="outline" className="h-5 shrink-0 rounded-[4px] px-1.5 text-[10px]">
                  {source}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'tarif_result',
        header: () => <div className="text-right">Tarif</div>,
        cell: ({ row }) => {
          const d = row.original;
          const tarif = d.inacbg_tariff ? parseFloat(d.inacbg_tariff) : d.cbg_tariff || 0;
          const costWeight = d.idrg_cost_weight;
          return (
            <div className="text-right font-mono text-xs whitespace-nowrap">
              {tarif > 0 ? (
                <span className="font-semibold text-[var(--ink)]">{formatCurrency(tarif)}</span>
              ) : costWeight ? (
                <span className="text-[var(--ink-2)]">CW: {costWeight}</span>
              ) : (
                <span className="text-[var(--ink-3)]">-</span>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <SimpleTooltip content="Edit Rekam Medis Casemix">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px] border-amber-200 text-amber-600 hover:bg-amber-50 hover:text-amber-700"
                onClick={() => navigate(`/eklaim/data-klaim/${row.original.id}/rekam-medis`)}
              >
                <UserRoundPen className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="Detail Klaim">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-[5px]"
                onClick={() => navigate(`/eklaim/data-klaim/${row.original.id}`)}
              >
                <Eye className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
          </div>
        ),
      },
    ],
    [navigate]
  );

  const sepColumns: ColumnDef<SEPWithClaim>[] = useMemo(
    () => [
      {
        accessorKey: 'no_sep',
        header: 'No. SEP',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-[var(--ink)] whitespace-nowrap">
            {row.original.no_sep}
          </span>
        ),
      },
      {
        accessorKey: 'tgl_sep',
        header: 'Tgl SEP',
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-[var(--ink-2)] whitespace-nowrap">
            {formatDate(row.original.tgl_sep)}
          </span>
        ),
      },
      {
        accessorKey: 'nama_pasien',
        header: 'Pasien',
        cell: ({ row }) => (
          <span
            className="block max-w-[190px] truncate text-xs font-medium text-[var(--ink)]"
            title={
              row.original.no_mr
                ? `${row.original.nama_pasien} • RM ${row.original.no_mr}`
                : row.original.nama_pasien
            }
          >
            {row.original.nama_pasien || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'jns_pelayanan',
        header: 'Jenis',
        cell: ({ row }) => {
          const jns = row.original.jns_pelayanan;
          return (
            <Badge variant="outline" className="h-5 rounded-[4px] px-1.5 text-[10px] font-medium">
              {jns === '1' ? 'Ranap' : jns === '2' ? 'Rajal' : jns || '-'}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'nama_poli',
        header: 'Poli / DPJP',
        cell: ({ row }) => {
          const poli = row.original.nama_poli || '-';
          const dpjp = row.original.nama_dpjp;
          return (
            <span
              className="block max-w-[220px] truncate text-xs text-[var(--ink-2)]"
              title={dpjp ? `${poli} • ${dpjp}` : poli}
            >
              <span className="font-medium text-[var(--ink)]">{poli}</span>
              {dpjp ? <span className="text-[var(--ink-3)]"> · {dpjp}</span> : null}
            </span>
          );
        },
      },
      {
        accessorKey: 'diag_awal',
        header: 'Diagnosa',
        cell: ({ row }) =>
          row.original.diag_awal ? (
            <span
              className="font-mono text-xs font-medium text-[var(--ink)]"
              title={row.original.nama_diagnosa || row.original.diag_awal}
            >
              {row.original.diag_awal}
            </span>
          ) : (
            <span className="text-xs text-[var(--ink-3)]">-</span>
          ),
      },
      {
        id: 'sep_status',
        header: 'Status',
        cell: ({ row }) => {
          const st = (row.original.status || '').toLowerCase();
          if (st === 'pulang') {
            return (
              <Badge variant="outline" className="h-5 rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)] text-[10px]">
                Pulang · Siap Klaim
              </Badge>
            );
          }
          return (
            <Badge variant="outline" className="h-5 rounded-[4px] border-amber-200 bg-amber-50 text-amber-700 text-[10px]">
              Aktif · Siap Klaim
            </Badge>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => {
          const sep = row.original;
          const isCancelled = sep.status === 'batal' || sep.status === 'deleted';
          return (
            <div className="flex items-center justify-end gap-1">
              {!isCancelled && !sep.eklaim_local && (
                <SimpleTooltip content="Buat Klaim Baru (New Claim)">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-[5px] border-[var(--wa)]/35 text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                    onClick={() => handleOpenCreateClaim(sep)}
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                  </Button>
                </SimpleTooltip>
              )}
              <SimpleTooltip content="Detail SEP">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px]"
                  onClick={() => navigate(`/eklaim/list-sep/${sep.id}`)}
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            </div>
          );
        },
      },
    ],
    [navigate, handleOpenCreateClaim]
  );

  const isLoading = activeTab === 'claims' ? claimsLoading : sepLoading;
  const activeCount = activeTab === 'claims' ? claimsTotal : unclaimedTotal;

  return (
    <PageShell>
      <PageHeader
        icon={FileCheck}
        title="Data Klaim"
        description="Kelola SEP BPJS siap klaim, coding iDRG/INA-CBG, grouper, dan pengiriman klaim"
        count={activeCount}
        actions={
          <div className="flex items-center gap-1.5">
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-[5px] px-2.5 text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
                onClick={resetActiveFilters}
              >
                <FilterX className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            )}
            <Button
              variant={filterDialogOpen ? 'secondary' : 'outline'}
              size="sm"
              className="h-8 rounded-[5px] text-xs"
              onClick={() => setFilterDialogOpen(true)}
            >
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              Filter
              {hasActiveFilters && <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-[var(--wa)]" />}
            </Button>
            <SimpleTooltip content="Muat Ulang Data">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-[5px]"
                onClick={() => {
                  if (activeTab === 'claims') {
                    loadClaims();
                  } else {
                    loadUnclaimedSEPs();
                  }
                  loadTabBadgeCounts();
                }}
              >
                <RefreshCcw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin')} />
              </Button>
            </SimpleTooltip>
          </div>
        }
      />

      {/* Segmented Tab Band */}
      <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex min-w-0 max-w-full overflow-x-auto items-center gap-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
          {canViewClaims && (
            <button
              type="button"
              onClick={() => setActiveTab('claims')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                activeTab === 'claims'
                  ? 'bg-[var(--canvas)] text-[var(--ink)] font-semibold shadow-xs border border-[var(--line)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)] border border-transparent'
              )}
            >
              <span>Data Klaim</span>
              <span
                className={cn(
                  'rounded-[4px] px-1.5 py-0.2 font-mono text-[10px] font-semibold',
                  activeTab === 'claims'
                    ? 'bg-[var(--wa-tint)] text-[var(--wa)]'
                    : 'bg-[var(--subtle)] text-[var(--ink-3)]'
                )}
              >
                {claimsTotal}
              </span>
            </button>
          )}
          {canViewSEP && (
            <button
              type="button"
              onClick={() => setActiveTab('unclaimed')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                activeTab === 'unclaimed'
                  ? 'bg-[var(--canvas)] text-[var(--ink)] font-semibold shadow-xs border border-[var(--line)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)] border border-transparent'
              )}
            >
              <span>Belum Diklaim (SEP)</span>
              <span
                className={cn(
                  'rounded-[4px] px-1.5 py-0.2 font-mono text-[10px] font-semibold',
                  activeTab === 'unclaimed'
                    ? 'bg-[var(--wa-tint)] text-[var(--wa)]'
                    : unclaimedTotal > 0
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-[var(--subtle)] text-[var(--ink-3)]'
                )}
              >
                {unclaimedTotal}
              </span>
            </button>
          )}
        </div>

        {activeTab === 'claims' && statusFilter !== ALL && (
          <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-3)]">
            <span>Status:</span>
            <Badge variant="outline" className="h-5 rounded-[4px] text-[10px] font-medium">
              {eklaimLocalStatusLabels[statusFilter as EKlaimLocalStatus] || statusFilter}
            </Badge>
          </div>
        )}
      </div>

      {/* Unified Filter Modal */}
      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent className="max-w-xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              {activeTab === 'claims' ? 'Filter Data Klaim' : 'Filter SEP Belum Diklaim'}
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              {activeTab === 'claims'
                ? 'Saring data klaim berdasarkan status tahapan, jenis rawat, kelas rawat, dan tanggal masuk.'
                : 'Saring daftar SEP BPJS yang belum dibuat klaim berdasarkan status SEP, jenis pelayanan, dan tanggal.'}
            </DialogDescription>
          </DialogHeader>

          {activeTab === 'claims' ? (
            <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]">
              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Status</p>
                <Select value={draftStatusFilter} onValueChange={setDraftStatusFilter}>
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Semua" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua Status</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="new_claim">New Claim</SelectItem>
                    <SelectItem value="set_claim_data">Data Terisi</SelectItem>
                    <SelectItem value="idrg_grouped">iDRG Grouped</SelectItem>
                    <SelectItem value="inacbg_grouped">INA-CBG Grouped</SelectItem>
                    <SelectItem value="claim_final">Klaim Final</SelectItem>
                    <SelectItem value="claim_sent">Terkirim</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Jenis Rawat</p>
                <Select value={draftJenisRawatFilter} onValueChange={setDraftJenisRawatFilter}>
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Semua" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua</SelectItem>
                    <SelectItem value="1">Rawat Inap</SelectItem>
                    <SelectItem value="2">Rawat Jalan</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Kelas Rawat</p>
                <Select value={draftKelasRawatFilter} onValueChange={setDraftKelasRawatFilter}>
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Semua" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua</SelectItem>
                    <SelectItem value="1">Kelas 1</SelectItem>
                    <SelectItem value="2">Kelas 2</SelectItem>
                    <SelectItem value="3">Kelas 3</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
                <p className="pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Tanggal Masuk</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Dari</Label>
                    <Input
                      type="date"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                      value={draftTglFrom}
                      onChange={(e) => setDraftTglFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Sampai</Label>
                    <Input
                      type="date"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                      value={draftTglTo}
                      onChange={(e) => setDraftTglTo(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]">
              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Status SEP</p>
                <Select value={draftSepStatusFilter} onValueChange={setDraftSepStatusFilter}>
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Semua SEP Aktif" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua SEP Aktif</SelectItem>
                    <SelectItem value="aktif">Masih Dirawat (Aktif)</SelectItem>
                    <SelectItem value="pulang">Sudah Pulang</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-center">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Jenis Pelayanan</p>
                <Select value={draftSepJnsPelayananFilter} onValueChange={setDraftSepJnsPelayananFilter}>
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Semua" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Semua</SelectItem>
                    <SelectItem value="1">Rawat Inap</SelectItem>
                    <SelectItem value="2">Rawat Jalan</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
                <p className="pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Tanggal SEP</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Dari</Label>
                    <Input
                      type="date"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                      value={draftSepTglFrom}
                      onChange={(e) => setDraftSepTglFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Sampai</Label>
                    <Input
                      type="date"
                      className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                      value={draftSepTglTo}
                      onChange={(e) => setDraftSepTglTo(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 rounded-[5px] px-2.5 text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
              onClick={() => {
                if (activeTab === 'claims') {
                  setDraftStatusFilter(ALL);
                  setDraftJenisRawatFilter(ALL);
                  setDraftKelasRawatFilter(ALL);
                  setDraftTglFrom('');
                  setDraftTglTo('');
                } else {
                  setDraftSepStatusFilter(ALL);
                  setDraftSepJnsPelayananFilter(ALL);
                  setDraftSepTglFrom('');
                  setDraftSepTglTo('');
                }
              }}
            >
              Reset Filter
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-3 text-xs"
                onClick={() => setFilterDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                variant="brand"
                size="sm"
                className="h-8 rounded-[5px] px-3.5 text-xs"
                onClick={() => {
                  if (activeTab === 'claims') {
                    setStatusFilter(draftStatusFilter);
                    setJenisRawatFilter(draftJenisRawatFilter);
                    setKelasRawatFilter(draftKelasRawatFilter);
                    setTglFrom(draftTglFrom);
                    setTglTo(draftTglTo);
                    setClaimsPageIndex(0);
                  } else {
                    setSepStatusFilter(draftSepStatusFilter);
                    setSepJnsPelayananFilter(draftSepJnsPelayananFilter);
                    setSepTglFrom(draftSepTglFrom);
                    setSepTglTo(draftSepTglTo);
                    setSepPageIndex(0);
                  }
                  setFilterDialogOpen(false);
                }}
              >
                Terapkan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick Create Claim Modal (new_claim directly from table row) */}
      <Dialog
        open={Boolean(createClaimTarget)}
        onOpenChange={(open) => {
          if (!open && !creatingClaim) setCreateClaimTarget(null);
        }}
      >
        <DialogContent className="max-w-lg p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Buat Klaim Baru (New Claim)
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Pastikan identitas SEP & peserta sudah sesuai sebelum dikirim ke server E-Klaim lokal.
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]">
            <div className="grid gap-3 px-5 py-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  No. SEP
                </Label>
                <Input
                  value={claimNomorSEP}
                  onChange={(e) => setClaimNomorSEP(e.target.value)}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  No. Kartu BPJS
                </Label>
                <Input
                  value={claimNomorKartu}
                  onChange={(e) => setClaimNomorKartu(e.target.value)}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 px-5 py-3 sm:grid-cols-[120px_minmax(0,1fr)]">
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  No. RM
                </Label>
                <Input
                  value={claimNomorRM}
                  onChange={(e) => setClaimNomorRM(e.target.value)}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  Nama Pasien
                </Label>
                <Input
                  value={claimNamaPasien}
                  onChange={(e) => setClaimNamaPasien(e.target.value)}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                />
              </div>
            </div>

            <div className="grid gap-3 px-5 py-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  Tgl Lahir (yyyy-mm-dd hh:mm:ss)
                </Label>
                <Input
                  value={claimTglLahir}
                  onChange={(e) => setClaimTglLahir(e.target.value)}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  Jenis Kelamin
                </Label>
                <Select value={claimGender} onValueChange={setClaimGender}>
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
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] px-3 text-xs"
              disabled={creatingClaim}
              onClick={() => setCreateClaimTarget(null)}
            >
              Batal
            </Button>
            <Button
              variant="brand"
              size="sm"
              className="h-8 rounded-[5px] px-3.5 text-xs"
              disabled={creatingClaim || !claimNomorSEP.trim()}
              onClick={handleSubmitCreateClaim}
            >
              {creatingClaim ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              {creatingClaim ? 'Mengirim...' : 'Buat Klaim'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <PageContent noPadding>
        {activeTab === 'claims' ? (
          <DataTable
            columns={claimsColumns}
            data={claimsData}
            loading={claimsLoading}
            searchPlaceholder="Cari No. SEP, pasien, no. BPJS, kode CBG..."
            pageSize={claimsPageSize}
            onPageSizeChange={(size) => {
              setClaimsPageSize(size);
              setClaimsPageIndex(0);
            }}
            pageIndex={claimsPageIndex}
            onPageIndexChange={setClaimsPageIndex}
            manualPagination
            totalRows={claimsTotal}
            globalFilterValue={claimsSearchInput}
            onGlobalFilterValueChange={setClaimsSearchInput}
            tableId="eklaim-local-list"
            hideRowCount
          />
        ) : (
          <DataTable
            columns={sepColumns}
            data={sepData}
            loading={sepLoading}
            searchPlaceholder="Cari No. SEP, nama pasien, no. BPJS, no. RM..."
            pageSize={sepPageSize}
            onPageSizeChange={(size) => {
              setSepPageSize(size);
              setSepPageIndex(0);
            }}
            pageIndex={sepPageIndex}
            onPageIndexChange={setSepPageIndex}
            manualPagination
            totalRows={unclaimedTotal}
            globalFilterValue={sepSearchInput}
            onGlobalFilterValueChange={setSepSearchInput}
            tableId="eklaim-unclaimed-sep"
            hideRowCount
          />
        )}
      </PageContent>
    </PageShell>
  );
}
