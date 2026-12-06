import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { patientsApi } from '@/lib/api';
import type { Patient } from '@/lib/api';
import { PatientIntegrationActions } from '@/components/patient/patient-integration-actions';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { setPageTitle } from '@/lib/page-title';
import {
  Loader2,
  Pencil,
  User,
  CheckCircle,
  XCircle,
  Smartphone,
  Power,
} from 'lucide-react';
import { format, parseISO, differenceInYears } from 'date-fns';
import { id } from 'date-fns/locale';
import { formatPatientName } from '@/lib/print-utils';

export default function PatientShow() {
  const navigate = useNavigate();
  const { id: patientId } = useParams();
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [unfinalizing, setUnfinalizing] = useState(false);

  useEffect(() => {
    setPageTitle('Detail Pasien');
    loadPatient();
  }, [patientId]);

  const loadPatient = async () => {
    try {
      const response = await patientsApi.getById(Number(patientId));
      const data: Patient = response.data;
      setPatient(data);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data pasien.",
      });
      navigate('/patients');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = () => {
    setStatusDialogOpen(true);
  };

  const handleFinalize = async () => {
    if (!patientId) return;
    setFinalizing(true);
    try {
      await patientsApi.finalize(Number(patientId));
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Data pasien berhasil difinalisasi.",
      });
      loadPatient();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memfinalisasi data pasien.",
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleUnfinalize = async () => {
    if (!patientId) return;
    setUnfinalizing(true);
    try {
      await patientsApi.unfinalize(Number(patientId));
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Finalisasi data pasien berhasil dibuka.",
      });
      loadPatient();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuka finalisasi data pasien.",
      });
    } finally {
      setUnfinalizing(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!patient) return;
    const isCurrentlyInactive = patient.status === 'Tidak Aktif';
    const nextStatus = isCurrentlyInactive ? 'Aktif' : 'Tidak Aktif';

    setStatusUpdating(true);
    setStatusDialogOpen(false);
    try {
      await patientsApi.updateStatus(patient.id, nextStatus);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `Pasien berhasil ${isCurrentlyInactive ? 'diaktifkan kembali' : 'dinonaktifkan'}.`,
      });
      await loadPatient();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui status pasien.",
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(parseISO(dateString), 'dd MMMM yyyy', { locale: id });
    } catch {
      return '-';
    }
  };

  const formatDateTime = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(parseISO(dateString), 'dd MMMM yyyy HH:mm', { locale: id });
    } catch {
      return '-';
    }
  };

  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return '-';
    try {
      const age = differenceInYears(new Date(), parseISO(birthDate));
      return `${age} tahun`;
    } catch {
      return '-';
    }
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-lg font-semibold">Pasien tidak ditemukan</p>
          <Button onClick={() => navigate('/patients')} className="mt-4">
            Kembali ke Daftar Pasien
          </Button>
        </div>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)}
        description={`No. RM: ${patient.no_rm} • ${patient.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} • ${calculateAge(patient.tanggal_lahir)}`}
        icon={User}
        onBack={() => window.history.back()}
        badges={
          <>
            {patient.registration_source === 'mjkn' && (
              <Badge variant="outline" className="rounded-none bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800 gap-1">
                <Smartphone className="h-3 w-3" />
                Mobile JKN
              </Badge>
            )}
            {patient.is_final ? (
              <Badge variant="default" className="rounded-none bg-green-600">
                <CheckCircle className="mr-1 h-3 w-3" />
                Final
              </Badge>
            ) : (
              <Badge variant="secondary" className="rounded-none">
                <XCircle className="mr-1 h-3 w-3" />
                Belum Final
              </Badge>
            )}
            {patient.satusehat_id && (
              <Badge variant="outline" className="rounded-none bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800 font-mono text-[10px]">
                IHS: {patient.satusehat_id}
              </Badge>
            )}
            <Badge variant={getStatusVariant(patient.status)} className="rounded-none">
              {patient.status}
            </Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <PatientIntegrationActions patient={patient} onPatientUpdated={loadPatient} />
            {hasPermission('patients.update') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/patients/${patientId}/edit`)}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            {hasPermission('patients.update') && patient.status !== 'Meninggal' && (
              <Button
                variant={patient.status === 'Tidak Aktif' ? 'default' : 'destructive'}
                size="sm"
                onClick={handleToggleStatus}
                disabled={statusUpdating}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {statusUpdating ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Power className="mr-1.5 h-3.5 w-3.5" />
                )}
                {patient.status === 'Tidak Aktif' ? 'Aktifkan' : 'Nonaktifkan'}
              </Button>
            )}
            {/* Tombol Finalisasi */}
            {!patient.is_final && hasPermission('patients.finalize') && (
              <Button
                variant="default"
                size="sm"
                onClick={handleFinalize}
                disabled={finalizing}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {finalizing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle className="mr-1.5 h-3.5 w-3.5" />
                )}
                Finalisasi
              </Button>
            )}
            {/* Tombol Buka Finalisasi */}
            {patient.is_final && hasPermission('patients.finalize') && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleUnfinalize}
                disabled={unfinalizing}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {unfinalizing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <XCircle className="mr-1.5 h-3.5 w-3.5" />
                )}
                Buka Finalisasi
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {/* Identitas Pasien */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Identitas Pasien
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.nik || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Lengkap</div>
                <div className="mt-1 text-xs font-semibold text-foreground">
                  {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)}
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Panggilan</div>
                <div className="mt-1 text-xs text-foreground">{patient.nama_panggilan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Kelamin</div>
                <div className="mt-1 text-xs text-foreground">{patient.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tempat, Tanggal Lahir</div>
                <div className="mt-1 text-xs text-foreground">{patient.tempat_lahir || "-"}, {formatDate(patient.tanggal_lahir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Umur</div>
                <div className="mt-1 text-xs text-foreground">{calculateAge(patient.tanggal_lahir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Golongan Darah</div>
                <div className="mt-1 text-xs text-foreground">{patient.golongan_darah || "-"} {patient.rhesus ? `(${patient.rhesus})` : ""}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Agama</div>
                <div className="mt-1 text-xs text-foreground">{patient.agama || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status Perkawinan</div>
                <div className="mt-1 text-xs text-foreground">{patient.status_perkawinan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pendidikan</div>
                <div className="mt-1 text-xs text-foreground">{patient.pendidikan_terakhir || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pekerjaan</div>
                <div className="mt-1 text-xs text-foreground">{patient.pekerjaan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 lg:col-span-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kewarganegaraan</div>
                <div className="mt-1 text-xs text-foreground">{patient.kewarganegaraan || "WNI"}</div>
              </div>
            </div>
          </section>

          {/* Alamat */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Alamat
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5 space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat KTP</div>
                <div className="text-xs font-medium text-foreground">{patient.alamat_ktp || "-"}</div>
                <div className="text-xs text-muted-foreground">
                  RT/RW: {patient.rt_ktp || "-"}/{patient.rw_ktp || "-"}, Kel. {patient.kelurahan_ktp || "-"}, Kec. {patient.kecamatan_ktp || "-"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {patient.kota_ktp || "-"}, {patient.provinsi_ktp || "-"} {patient.kode_pos_ktp || ""}
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5 space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat Domisili</div>
                <div className="text-xs font-medium text-foreground">{patient.alamat_domisili || patient.alamat_ktp || "-"}</div>
                <div className="text-xs text-muted-foreground">
                  RT/RW: {patient.rt_domisili || patient.rt_ktp || "-"}/{patient.rw_domisili || patient.rw_ktp || "-"}, Kel. {patient.kelurahan_domisili || patient.kelurahan_ktp || "-"}, Kec. {patient.kecamatan_domisili || patient.kecamatan_ktp || "-"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {patient.kota_domisili || patient.kota_ktp || "-"}, {patient.provinsi_domisili || patient.provinsi_ktp || "-"} {patient.kode_pos_domisili || patient.kode_pos_ktp || ""}
                </div>
              </div>
            </div>
          </section>

          {/* Kontak */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Kontak
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.no_telepon || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. HP</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.no_hp || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. HP Alternatif</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.no_hp_alternatif || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Email</div>
                <div className="mt-1 text-xs text-foreground">{patient.email || "-"}</div>
              </div>
            </div>
          </section>

          {/* Penanggung Jawab */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Penanggung Jawab
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama</div>
                <div className="mt-1 text-xs text-foreground">{patient.nama_penanggung_jawab || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Hubungan</div>
                <div className="mt-1 text-xs text-foreground">{patient.hubungan_penanggung_jawab || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.nik_penanggung_jawab || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.telepon_penanggung_jawab || "-"}</div>
              </div>
            </div>
          </section>

          {/* Jaminan */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Jaminan Kesehatan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Jaminan</div>
                <div className="mt-1">
                  <Badge variant="outline" className="rounded-none text-[10px] font-semibold px-1.5 py-0.5">
                    {patient.jenis_jaminan}
                  </Badge>
                </div>
              </div>
              {(patient.jenis_jaminan === "BPJS" || patient.jenis_jaminan === "JKN") && (
                <>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. BPJS</div>
                    <div className="mt-1 text-xs font-mono text-foreground">{patient.no_bpjs || "-"}</div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kelas BPJS</div>
                    <div className="mt-1 text-xs text-foreground">
                      {patient.kelas_bpjs
                        ? (patient.kelas_bpjs.toLowerCase().startsWith('kelas') ? patient.kelas_bpjs : `Kelas ${patient.kelas_bpjs}`)
                        : "-"}
                    </div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Faskes Tingkat 1</div>
                    <div className="mt-1 text-xs text-foreground">{patient.faskes_tingkat_1 || "-"}</div>
                  </div>
                </>
              )}
              {patient.jenis_jaminan === "Asuransi Swasta" && (
                <>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Asuransi</div>
                    <div className="mt-1 text-xs text-foreground">{patient.nama_asuransi || "-"}</div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Polis</div>
                    <div className="mt-1 text-xs font-mono text-foreground">{patient.no_polis_asuransi || "-"}</div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Masa Berlaku</div>
                    <div className="mt-1 text-xs text-foreground">{formatDate(patient.masa_berlaku_asuransi)}</div>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Riwayat Medis */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Riwayat Medis Penting
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alergi Obat</div>
                <div className="mt-1 text-xs text-foreground">{patient.alergi_obat || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alergi Makanan</div>
                <div className="mt-1 text-xs text-foreground">{patient.alergi_makanan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alergi Lainnya</div>
                <div className="mt-1 text-xs text-foreground">{patient.alergi_lainnya || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Penyakit Kronis</div>
                <div className="mt-1 text-xs text-foreground">{patient.penyakit_kronis || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Riwayat Operasi</div>
                <div className="mt-1 text-xs text-foreground">{patient.riwayat_operasi || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Obat Rutin</div>
                <div className="mt-1 text-xs text-foreground">{patient.obat_rutin || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Disabilitas</div>
                <div className="mt-1 text-xs text-foreground">{patient.disabilitas || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan Khusus</div>
                <div className="mt-1 text-xs text-foreground">{patient.catatan_khusus || "-"}</div>
              </div>
            </div>
          </section>

          {/* Informasi Sistem */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Sistem
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">ID Pasien</div>
                <div className="mt-1 text-xs font-mono text-foreground">#{patient.id}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal Registrasi</div>
                <div className="mt-1 text-xs text-foreground">{formatDateTime(patient.tanggal_registrasi)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kunjungan Terakhir</div>
                <div className="mt-1 text-xs text-foreground">{formatDateTime(patient.tanggal_kunjungan_terakhir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Terakhir Diperbarui</div>
                <div className="mt-1 text-xs text-foreground">{formatDateTime(patient.updated_at)}</div>
              </div>
            </div>
          </section>
        </div>
      </PageContent>

      <ConfirmDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        onConfirm={confirmToggleStatus}
        title={patient.status === 'Tidak Aktif' ? 'Aktifkan Data Pasien' : 'Nonaktifkan Data Pasien'}
        description={
          patient.status === 'Tidak Aktif'
            ? `Apakah Anda yakin ingin mengaktifkan kembali pasien "${patient.nama_lengkap}" (${patient.no_rm})?`
            : `Apakah Anda yakin ingin menonaktifkan pasien "${patient.nama_lengkap}" (${patient.no_rm})? Data pasien tetap tersimpan dan dapat diaktifkan kembali kapan saja.`
        }
        confirmText={patient.status === 'Tidak Aktif' ? 'Aktifkan' : 'Nonaktifkan'}
        cancelText="Batal"
        variant={patient.status === 'Tidak Aktif' ? 'default' : 'destructive'}
      />
    </PageShell>
  );
}


