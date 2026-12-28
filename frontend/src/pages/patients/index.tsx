import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

import { DataTable } from '@/components/ui/data-table';
import { createPatientColumns } from './columns';
import { patientsApi } from '@/lib/api';
import type { Patient } from '@/lib/api';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Plus, Users, Filter, X, ChevronDown, ChevronUp, Calendar } from 'lucide-react';

export default function PatientsPage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { toast } = useToast();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [patientToDelete, setPatientToDelete] = useState<Patient | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [birthDateFocused, setBirthDateFocused] = useState(false);
  const [filters, setFilters] = useState({
    address: '',
    birthDate: '',
    parentName: '',
  });
  const [appliedFilters, setAppliedFilters] = useState({
    address: '',
    birthDate: '',
    parentName: '',
  });

  const loadData = useCallback(
    async (
      activeFilters: { address: string; birthDate: string; parentName: string },
      page = pageIndex,
      size = pageSize,
      search = searchQuery,
    ) => {
      setFetching(true);
      try {
        const response = await patientsApi.getAll({
          page: page + 1,
          limit: size,
          search: search || undefined,
          address: activeFilters.address || undefined,
          birth_date: activeFilters.birthDate || undefined,
          parent_name: activeFilters.parentName || undefined,
        });
        const list = response.data || [];
        setPatients(list);
        setTotalRows(response.meta?.total ?? list.length);
      } catch {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data pasien.",
        });
      } finally {
        setInitialLoading(false);
        setFetching(false);
      }
    },
    [pageIndex, pageSize, searchQuery, toast]
  );

  useEffect(() => {
    setPageTitle('Pasien');
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPageIndex(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    loadData(appliedFilters, pageIndex, pageSize, searchQuery);
  }, [appliedFilters, pageIndex, pageSize, searchQuery, loadData]);

  const handleApplyFilters = () => {
    setPageIndex(0);
    setAppliedFilters({ ...filters });
  };

  const handleResetFilters = () => {
    const emptyFilters = { address: '', birthDate: '', parentName: '' };
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setPageIndex(0);
  };

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApplyFilters();
    }
  };

  const activeFilterCount = [
    filters.address,
    filters.birthDate,
    filters.parentName,
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;

  const confirmDelete = async () => {
    if (!patientToDelete) return;
    
    try {
      await patientsApi.delete(patientToDelete.id);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Data pasien berhasil dihapus.",
      });
      loadData(appliedFilters, pageIndex, pageSize, searchQuery);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal menghapus data pasien.",
      });
    } finally {
      setDeleteDialogOpen(false);
      setPatientToDelete(null);
    }
  };

  const handleView = (patient: Patient) => {
    navigate(`/patients/${patient.id}`);
  };

  const handleEdit = (patient: Patient) => {
    navigate(`/patients/${patient.id}/edit`);
  };

  const handleDelete = (patient: Patient) => {
    setPatientToDelete(patient);
    setDeleteDialogOpen(true);
  };

  // Create columns
  const columns = createPatientColumns({
    onView: handleView,
    onEdit: handleEdit,
    onDelete: handleDelete,
    canEdit: hasPermission('patients.update'),
    canDelete: hasPermission('patients.delete'),
  });

  if (initialLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const inlineFilterFields = showFilters ? (
    <>
      <span className="hidden sm:block h-5 w-px bg-[var(--line)] mx-0.5 shrink-0" />
      <Input
        id="master-filter-address"
        placeholder="Alamat (RT/RW, desa, kec, kab/kota, prov)..."
        value={filters.address}
        onChange={(e) => setFilters((prev) => ({ ...prev, address: e.target.value }))}
        onKeyDown={handleFilterKeyDown}
        className="h-8 flex-[2] min-w-[200px] rounded-[5px] border-[var(--line)] bg-[var(--canvas)] text-xs shadow-none"
      />
      <div className="relative flex-1 min-w-[150px]">
        {!birthDateFocused && !filters.birthDate && (
          <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
        )}
        <Input
          id="master-filter-birthdate"
          type={birthDateFocused || filters.birthDate ? 'date' : 'text'}
          placeholder="Tanggal lahir..."
          title="Tanggal Lahir"
          value={filters.birthDate}
          onFocus={() => setBirthDateFocused(true)}
          onBlur={() => setBirthDateFocused(false)}
          onChange={(e) => setFilters((prev) => ({ ...prev, birthDate: e.target.value }))}
          onKeyDown={handleFilterKeyDown}
          className={`h-8 w-full rounded-[5px] border-[var(--line)] bg-[var(--canvas)] text-xs shadow-none ${
            !birthDateFocused && !filters.birthDate ? 'pl-8' : ''
          }`}
        />
      </div>
      <Input
        id="master-filter-parent"
        placeholder="Nama orang tua / PJ..."
        value={filters.parentName}
        onChange={(e) => setFilters((prev) => ({ ...prev, parentName: e.target.value }))}
        onKeyDown={handleFilterKeyDown}
        className="h-8 flex-1 min-w-[150px] rounded-[5px] border-[var(--line)] bg-[var(--canvas)] text-xs shadow-none"
      />
    </>
  ) : undefined;

  const inlineFilterActions = showFilters ? (
    <div className="flex items-center gap-1.5">
      <Button
        type="button"
        variant="brand"
        size="sm"
        onClick={handleApplyFilters}
        className="h-8 rounded-[5px] text-xs px-3 shadow-none"
      >
        Terapkan
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleResetFilters}
        className="h-8 rounded-[5px] text-xs px-2.5 bg-[var(--canvas)] shadow-none"
      >
        Reset
      </Button>
    </div>
  ) : undefined;

  return (
    <PageShell>
      <PageHeader
        icon={Users}
        title="Master Pasien"
        description="Kelola data pasien rumah sakit"
        count={totalRows}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowFilters((prev) => !prev)}
              className={`rounded-[5px] h-8 px-3 text-xs font-medium shadow-none ${
                showFilters || hasActiveFilters ? 'border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)]' : ''
              }`}
            >
              <Filter className="h-3.5 w-3.5 mr-1.5" />
              Filter
              {hasActiveFilters && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-[var(--wa)] px-1 font-mono text-[10px] font-bold text-white">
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
                className="rounded-[5px] h-8 px-2 text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
                title="Reset semua filter"
              >
                <X className="h-3.5 w-3.5 mr-1" />
                Reset
              </Button>
            )}
            {hasPermission('patients.create') && (
              <Button
                variant="brand"
                onClick={() => navigate('/patients/create')}
                size="sm"
                className="rounded-[5px] h-8 px-3 text-xs font-medium gap-1.5 shadow-none"
              >
                <Plus className="h-3.5 w-3.5" />
                Registrasi Pasien
              </Button>
            )}
          </div>
        }
      />
      <PageContent noPadding>
        <div className="relative">
          {fetching && (
            <div className="absolute inset-0 bg-background/60 backdrop-blur-[1px] z-10 flex items-center justify-center">
              <div className="flex items-center gap-2 bg-background border border-neutral-200 dark:border-neutral-800 px-3 py-2 text-xs font-medium text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Memuat data pasien...
              </div>
            </div>
          )}
          <DataTable
            columns={columns}
            data={patients}
            searchPlaceholder="Cari nama, No. RM, NIK, atau No. BPJS..."
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            pageIndex={pageIndex}
            onPageIndexChange={setPageIndex}
            manualPagination
            totalRows={totalRows}
            globalFilterValue={searchInput}
            onGlobalFilterValueChange={setSearchInput}
            tableId="patients"
            meta={{ onView: handleView }}
            searchSlot={inlineFilterFields}
            toolbarRight={inlineFilterActions}
            hideRowCount={showFilters}
          />
        </div>
      </PageContent>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        title="Hapus Data Pasien"
        description={`Apakah Anda yakin ingin menghapus data pasien "${patientToDelete?.nama_lengkap}" (${patientToDelete?.no_rm})? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />
    </PageShell>
  );
}
