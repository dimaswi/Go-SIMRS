import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { setPageTitle } from "@/lib/page-title";
import {
  proceduresApi,
  formatCurrency,
  getProcedureGroupLabel,
  getSpecialtyLabel,
  getAnesthesiaTypeLabel,
  getServiceTypeLabel,
  getPatientClassLabel,
  getProcedureTypeLabel,
  PATIENT_CLASSES,
  TARIFF_COMPONENTS,
  calculateTotalTariff,
  getTariffByClass,
} from "@/lib/api/procedures";
import type { Procedure, PatientClass } from "@/lib/api/procedures";
import { ParameterManagement } from "./components/parameter-management";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Pencil, Trash2, Clock, Syringe, AlertTriangle, Activity } from "lucide-react";

export default function ProcedureShow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [procedure, setProcedure] = useState<Procedure | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    setPageTitle(procedure ? procedure.name : "Detail Tindakan");
  }, [procedure]);

  useEffect(() => {
    loadProcedure();
  }, [id]);

  const loadProcedure = async () => {
    if (!id) return;

    setLoading(true);
    try {
      const res = await proceduresApi.getById(Number(id));
      setProcedure(res.data.data);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data tindakan.",
      });
      navigate("/procedures");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;

    try {
      await proceduresApi.delete(Number(id));
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Tindakan berhasil dihapus.",
      });
      navigate("/procedures");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus tindakan.",
      });
    }
  };

  const getTariffValue = (patientClass: PatientClass, component: string): number => {
    const tariff = getTariffByClass(procedure?.tariffs, patientClass);
    if (!tariff) return 0;
    return (tariff as any)[component] || 0;
  };

  const getRowTotal = (patientClass: PatientClass): number => {
    const tariff = getTariffByClass(procedure?.tariffs, patientClass);
    if (!tariff) return 0;
    return calculateTotalTariff(tariff);
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader
          title="Detail Tindakan"
          description="Memuat data tindakan..."
          icon={Activity}
          onBack={() => navigate("/procedures")}
        />
        <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <div className="p-4 sm:p-5 space-y-4">
            <Skeleton className="h-4 w-36 rounded-none" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-28 rounded-none" />
              <Skeleton className="h-6 w-20 rounded-none" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Skeleton className="h-12 w-full rounded-none" />
              <Skeleton className="h-12 w-full rounded-none" />
              <Skeleton className="h-12 w-full rounded-none" />
              <Skeleton className="h-12 w-full rounded-none" />
            </div>
          </div>
          <div className="p-4 sm:p-5 space-y-3">
            <Skeleton className="h-4 w-44 rounded-none" />
            <Skeleton className="h-56 w-full rounded-none" />
          </div>
        </PageContent>
      </PageShell>
    );
  }

  if (!procedure) {
    return null;
  }

  return (
    <PageShell>
      <PageHeader
        title={procedure.name}
        description={`Kode: ${procedure.code}`}
        icon={Activity}
        onBack={() => navigate("/procedures")}
        badges={
          <Badge
            variant={procedure.is_active ? "default" : "secondary"}
            className="rounded-none text-[10px] font-mono uppercase tracking-wider h-5 px-2"
          >
            {procedure.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              asChild
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none border-neutral-900 dark:border-white"
            >
              <Link to={`/procedures/${id}/edit`}>
                <Pencil className="size-3.5" />
                Edit
              </Link>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none"
              onClick={() => setShowDelete(true)}
            >
              <Trash2 className="size-3.5" />
              Hapus
            </Button>
          </div>
        }
      />

      <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {/* Detail & Klasifikasi Tindakan */}
        <section className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Detail Tindakan
            </div>
            <div className="flex flex-wrap gap-1.5">
              {procedure.procedure_type && (
                <Badge variant="default" className="rounded-none text-[10px] h-5 px-2">
                  {getProcedureTypeLabel(procedure.procedure_type)}
                </Badge>
              )}
              {procedure.service_type && (
                <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-2">
                  {getServiceTypeLabel(procedure.service_type)}
                </Badge>
              )}
              {procedure.procedure_group && (
                <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-2">
                  {getProcedureGroupLabel(procedure.procedure_group)}
                </Badge>
              )}
              {procedure.specialty && (
                <Badge variant="secondary" className="rounded-none text-[10px] h-5 px-2">
                  {getSpecialtyLabel(procedure.specialty)}
                </Badge>
              )}
              {procedure.is_surgical && (
                <Badge variant="outline" className="rounded-none text-[10px] h-5 px-2 gap-1">
                  <Syringe className="h-3 w-3" />
                  Tindakan Bedah
                </Badge>
              )}
              {procedure.is_emergency && (
                <Badge variant="destructive" className="rounded-none text-[10px] h-5 px-2 gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  Tindakan Darurat
                </Badge>
              )}
              {procedure.duration > 0 && (
                <Badge variant="outline" className="rounded-none text-[10px] font-mono h-5 px-2 gap-1">
                  <Clock className="h-3 w-3" />
                  {procedure.duration} menit
                </Badge>
              )}
            </div>
          </div>

          {procedure.description && (
            <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Deskripsi</p>
              <p className="text-xs text-foreground mt-1 leading-relaxed">{procedure.description}</p>
            </div>
          )}

          {/* Classification INA-CBG & Anesthesia */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode INA-CBG</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">{procedure.inacbg_code || "-"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama INA-CBG</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{procedure.inacbg_name || "-"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode ICD-9-CM</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">{procedure.icd9cm_code || "-"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode ICD-10-PCS</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">{procedure.icd10pcs_code || "-"}</p>
            </div>
          </div>

          {procedure.requires_anesthesia && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Memerlukan Anestesi</p>
                <p className="text-xs font-medium text-foreground mt-0.5">Ya</p>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Anestesi</p>
                <p className="text-xs font-medium text-foreground mt-0.5">
                  {procedure.anesthesia_type ? getAnesthesiaTypeLabel(procedure.anesthesia_type) : "-"}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Tariff Table */}
        <section className="p-4 sm:p-5 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Tarif Per Kelas Pasien
            </div>
            <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-0.5 text-[11px] font-mono text-muted-foreground">
              {PATIENT_CLASSES.length} kelas pasien
            </span>
          </div>

          <div className="border border-neutral-200 dark:border-neutral-800 w-full max-w-full overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-neutral-50 dark:bg-neutral-900 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                  <th className="px-2.5 py-2 text-left w-[125px] border-r border-neutral-200 dark:border-neutral-800">
                    Kelas Pasien
                  </th>
                  {TARIFF_COMPONENTS.map((comp) => (
                    <th key={comp.key} className="px-2 py-2 text-right leading-tight">
                      {comp.label}
                    </th>
                  ))}
                  <th className="px-2.5 py-2 text-right w-[95px] font-bold text-foreground bg-neutral-100/80 dark:bg-neutral-800/80 border-l border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {PATIENT_CLASSES.map((patientClass) => (
                  <tr
                    key={patientClass}
                    className="hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30 transition-colors"
                  >
                    <td className="px-2.5 py-2 font-medium text-foreground border-r border-neutral-200 dark:border-neutral-800 leading-tight">
                      {getPatientClassLabel(patientClass)}
                    </td>
                    {TARIFF_COMPONENTS.map((comp) => (
                      <td
                        key={comp.key}
                        className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-muted-foreground whitespace-nowrap"
                      >
                        {formatCurrency(getTariffValue(patientClass, comp.key))}
                      </td>
                    ))}
                    <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums text-[11px] text-foreground bg-neutral-50/70 dark:bg-neutral-900/40 border-l border-neutral-200 dark:border-neutral-800 whitespace-nowrap">
                      {formatCurrency(getRowTotal(patientClass))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Parameter Management */}
        <ParameterManagement
          procedureId={procedure.id}
          procedureType={procedure.procedure_type}
          procedureName={procedure.name}
        />
      </PageContent>

      <ConfirmDialog
        open={showDelete}
        onOpenChange={setShowDelete}
        title="Hapus Tindakan"
        description={`Apakah Anda yakin ingin menghapus tindakan "${procedure.name}"? Tindakan ini tidak dapat dibatalkan.`}
        onConfirm={handleDelete}
        confirmText="Hapus"
        variant="destructive"
      />
    </PageShell>
  );
}
