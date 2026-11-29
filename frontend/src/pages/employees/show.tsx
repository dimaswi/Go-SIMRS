import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { employeesApi, masterDataApi, type Employee, type MasterData } from '@/lib/api';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { ConfirmDialog } from '@/components/confirm-dialog';
import {
  Loader2,
  Pencil,
  Trash2,
  User,
  Lock,
} from 'lucide-react';
import { setPageTitle } from '@/lib/page-title';
import { CreateUserModal } from './create-user-modal';

function formatDate(dateString?: string) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

// Medical staff types for showing STR/SIP fields
const MEDICAL_STAFF_CODES = ["dokter", "perawat", "bidan", "apoteker", "asisten_apoteker", "radiografer", "analis_kesehatan"];

export default function EmployeeShow() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [masterData, setMasterData] = useState<Record<string, MasterData[]>>({});
  const [userModalOpen, setUserModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [employeeRes, masterDataRes] = await Promise.all([
        employeesApi.getById(Number(id)),
        masterDataApi.getMultiple([
          'gender',
          'religion',
          'marital_status',
          'education_level',
          'employee_type',
          'employment_status',
          'relationship',
          'bank',
        ])
      ]);
      setEmployee(employeeRes.data.data);
      setMasterData(masterDataRes.data.data || {});
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data pegawai.",
      });
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    setPageTitle('Detail Pegawai');
    loadData();
  }, [loadData]);

  const getMasterDataName = (category: string, code?: string): string => {
    if (!code) return '-';
    const items = masterData[category];
    if (!items) return code;
    const item = items.find(i => i.code === code);
    return item?.name || code;
  };

  const handleDelete = async () => {
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteDialogOpen(false);
    try {
      await employeesApi.delete(parseInt(id!));
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Pegawai berhasil dihapus.",
      });
      setTimeout(() => navigate('/employees'), 500);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus pegawai.",
      });
      setDeleting(false);
    }
  };

  const isMedicalStaff = employee && MEDICAL_STAFF_CODES.includes(employee.tipe_karyawan);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-lg font-semibold">Pegawai tidak ditemukan</p>
          <Button onClick={() => navigate('/employees')} className="mt-4">
            Kembali ke Daftar Pegawai
          </Button>
        </div>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={employee.nama_lengkap}
        description={`${employee.nip || employee.nik} • ${getMasterDataName('employee_type', employee.tipe_karyawan)}`}
        icon={User}
        onBack={() => navigate('/employees')}
        badges={
          <Badge variant={employee.is_active ? "default" : "secondary"} className="rounded-none">
            {employee.is_active ? 'Aktif' : 'Tidak Aktif'}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission('users.create') && !employee.user && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setUserModalOpen(true)}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200"
              >
                <Lock className="mr-1.5 h-3.5 w-3.5" />
                Buat Akun
              </Button>
            )}
            {hasPermission('employees.update') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/employees/${id}/edit`)}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            {hasPermission('employees.delete') && (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {deleting ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                Hapus
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {/* Data Pribadi */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Data Pribadi
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Lengkap</div>
                <div className="mt-1 text-xs font-semibold text-foreground">{employee.nama_lengkap}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.nik}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIP</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.nip || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tempat, Tanggal Lahir</div>
                <div className="mt-1 text-xs text-foreground">
                  {employee.tempat_lahir || "-"}, {formatDate(employee.tanggal_lahir)}
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Kelamin</div>
                <div className="mt-1 text-xs text-foreground">{getMasterDataName("gender", employee.jenis_kelamin)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Agama</div>
                <div className="mt-1 text-xs text-foreground">{getMasterDataName("religion", employee.agama)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 md:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status Perkawinan</div>
                <div className="mt-1 text-xs text-foreground">{getMasterDataName("marital_status", employee.status_perkawinan)}</div>
              </div>
            </div>
          </section>

          {/* Kontak & Alamat */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Kontak & Alamat
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.no_telepon || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. HP</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.no_hp || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 lg:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Email</div>
                <div className="mt-1 text-xs text-foreground">{employee.email || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 md:col-span-2 lg:col-span-4">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat</div>
                <div className="mt-1 text-xs text-foreground">
                  {employee.alamat || "-"}
                  {employee.kota && `, ${employee.kota}`}
                  {employee.provinsi && `, ${employee.provinsi}`}
                  {employee.kode_pos && ` ${employee.kode_pos}`}
                </div>
              </div>
            </div>
          </section>

          {/* Data Kepegawaian */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Data Kepegawaian
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tipe Karyawan</div>
                <div className="mt-1 text-xs font-medium text-foreground">{getMasterDataName("employee_type", employee.tipe_karyawan)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status Kepegawaian</div>
                <div className="mt-1">
                  <Badge variant="outline" className="rounded-none text-[10px] font-semibold px-1.5 py-0.5">
                    {getMasterDataName("employment_status", employee.status_kepegawaian)}
                  </Badge>
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Departemen</div>
                <div className="mt-1 text-xs text-foreground">{employee.departemen || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jabatan</div>
                <div className="mt-1 text-xs text-foreground">{employee.jabatan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal Masuk</div>
                <div className="mt-1 text-xs text-foreground">{formatDate(employee.tanggal_masuk)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal Keluar</div>
                <div className="mt-1 text-xs text-foreground">{formatDate(employee.tanggal_keluar)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 md:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Spesialisasi</div>
                <div className="mt-1 text-xs text-foreground">{employee.spesialisasi || "-"}</div>
              </div>
            </div>
          </section>

          {/* Surat Izin Praktik (Medical Staff) */}
          {isMedicalStaff && (
            <section className="p-4 sm:p-5 space-y-4">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Surat Izin Praktik
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. STR</div>
                  <div className="mt-1 text-xs font-mono text-foreground">{employee.no_str || "-"}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal STR</div>
                  <div className="mt-1 text-xs text-foreground">{formatDate(employee.tanggal_str)}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Masa Berlaku STR</div>
                  <div className="mt-1 text-xs text-foreground">{formatDate(employee.masa_berlaku_str)}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. SIP</div>
                  <div className="mt-1 text-xs font-mono text-foreground">{employee.no_sip || "-"}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal SIP</div>
                  <div className="mt-1 text-xs text-foreground">{formatDate(employee.tanggal_sip)}</div>
                </div>
                <div className="bg-background px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Masa Berlaku SIP</div>
                  <div className="mt-1 text-xs text-foreground">{formatDate(employee.masa_berlaku_sip)}</div>
                </div>
              </div>
            </section>
          )}

          {/* Pendidikan */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Pendidikan
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pendidikan Terakhir</div>
                <div className="mt-1 text-xs text-foreground">{getMasterDataName("education_level", employee.pendidikan_terakhir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Institusi</div>
                <div className="mt-1 text-xs text-foreground">{employee.nama_institusi || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tahun Lulus</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.tahun_lulus || "-"}</div>
              </div>
            </div>
          </section>

          {/* Informasi Bank */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Bank
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Bank</div>
                <div className="mt-1 text-xs text-foreground">{getMasterDataName("bank", employee.nama_bank)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Rekening</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.no_rekening || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Atas Nama</div>
                <div className="mt-1 text-xs text-foreground">{employee.atas_nama_rekening || "-"}</div>
              </div>
            </div>
          </section>

          {/* Kontak Darurat */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Kontak Darurat
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama</div>
                <div className="mt-1 text-xs text-foreground">{employee.nama_kontak_darurat || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Hubungan</div>
                <div className="mt-1 text-xs text-foreground">{getMasterDataName("relationship", employee.hubungan_kontak_darurat)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{employee.telepon_kontak_darurat || "-"}</div>
              </div>
            </div>
          </section>

          {/* Informasi Sistem */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Sistem
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dibuat</div>
                <div className="mt-1 text-xs text-foreground">{formatDate(employee.created_at)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Terakhir Diperbarui</div>
                <div className="mt-1 text-xs text-foreground">{formatDate(employee.updated_at)}</div>
              </div>
            </div>
          </section>
        </div>
      </PageContent>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        title="Hapus Pegawai"
        description="Apakah Anda yakin ingin menghapus pegawai ini? Tindakan ini tidak dapat dibatalkan."
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />

      <CreateUserModal
        isOpen={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        employee={employee}
        onSuccess={loadData}
      />
    </PageShell>
  );
}
