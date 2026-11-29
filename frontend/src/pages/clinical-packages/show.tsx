import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { clinicalPackagesApi, type ClinicalPackage } from '@/lib/api/clinical-packages';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Package, Pencil, Pill, Stethoscope } from 'lucide-react';

const PROCEDURE_TYPE_LABELS: Record<string, string> = {
  consultation: 'Konsultasi',
  radiology: 'Radiologi',
  laboratory: 'Laboratorium',
  medical: 'Medis',
};

export default function ClinicalPackagesShow() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { toast } = useToast();
  const [pkg, setPkg] = useState<ClinicalPackage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPageTitle('Detail Paket Tindakan');
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await clinicalPackagesApi.getById(Number(id));
        setPkg(response.data.data);
      } catch {
        toast({ variant: 'destructive', title: 'Error!', description: 'Gagal memuat data paket tindakan.' });
        navigate('/clinical-packages');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id, navigate, toast]);

  if (loading || !pkg) {
    return (
      <PageShell>
        <PageHeader title="Detail Paket Tindakan" description="Memuat data..." icon={Package} onBack={() => navigate('/clinical-packages')} />
        <PageContent noPadding className="p-8 flex items-center justify-center min-h-[220px]">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </PageContent>
      </PageShell>
    );
  }

  const totalMedicineQuantity = (pkg.medicine_items || []).reduce((total, item) => total + (item.quantity || 0), 0);

  return (
    <PageShell>
      <PageHeader
        title={pkg.name}
        description={`Kode: ${pkg.code}`}
        icon={Package}
        onBack={() => navigate('/clinical-packages')}
        badges={
          <Badge
            variant={pkg.is_active ? 'default' : 'secondary'}
            className="rounded-none text-[10px] font-mono uppercase tracking-wider h-5 px-2"
          >
            {pkg.is_active ? 'Aktif' : 'Nonaktif'}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => navigate(`/clinical-packages/${id}/edit`)}
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none"
            >
              <Pencil className="size-3.5" /> Edit
            </Button>
          </div>
        }
      />

      <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {/* Ringkasan */}
        <section className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Ringkasan Paket
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">
                {pkg.procedure_items?.length || 0} tindakan
              </Badge>
              <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">
                {pkg.medicine_items?.length || 0} obat (qty {totalMedicineQuantity})
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Paket</p>
              <p className="text-xs font-mono font-semibold text-foreground mt-0.5">{pkg.code}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Tindakan</p>
              <p className="text-xs font-mono font-semibold text-foreground mt-0.5">{pkg.procedure_items?.length || 0} item</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Obat</p>
              <p className="text-xs font-mono font-semibold text-foreground mt-0.5">{pkg.medicine_items?.length || 0} item</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Qty Obat</p>
              <p className="text-xs font-mono font-semibold text-foreground mt-0.5">{totalMedicineQuantity}</p>
            </div>
          </div>

          {(pkg.description || pkg.notes) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Deskripsi</p>
                <p className="text-xs text-foreground mt-0.5 leading-relaxed">{pkg.description || '-'}</p>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan Paket</p>
                <p className="text-xs text-foreground mt-0.5 leading-relaxed">{pkg.notes || '-'}</p>
              </div>
            </div>
          )}
        </section>

        {/* Tindakan & Obat */}
        <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-neutral-200 dark:divide-neutral-800">
          <section className="p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 flex items-center gap-2">
                <Stethoscope className="h-3.5 w-3.5 text-muted-foreground" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Tindakan Paket
                </h3>
              </div>
              <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                {pkg.procedure_items?.length || 0} item
              </span>
            </div>

            {pkg.procedure_items && pkg.procedure_items.length > 0 ? (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800">
                {pkg.procedure_items.map((item, index) => (
                  <div key={item.id} className="p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="rounded-none font-mono text-[10px] h-5 px-1.5">
                        #{index + 1}
                      </Badge>
                      <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-1.5">
                        {item.procedure?.code || '-'}
                      </Badge>
                      <Badge variant="outline" className="rounded-none text-[10px] h-5 px-1.5">
                        {PROCEDURE_TYPE_LABELS[item.procedure?.procedure_type || ''] || 'Tindakan'}
                      </Badge>
                    </div>
                    <p className="font-medium text-xs text-foreground">
                      {item.procedure?.name || `Tindakan #${item.procedure_id}`}
                    </p>
                    {item.procedure?.description && (
                      <p className="text-[11px] text-muted-foreground">{item.procedure.description}</p>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-muted-foreground">Catatan: {item.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-8 text-center text-xs text-muted-foreground">
                Tidak ada tindakan dalam paket ini.
              </div>
            )}
          </section>

          <section className="p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 flex items-center gap-2">
                <Pill className="h-3.5 w-3.5 text-muted-foreground" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Obat Paket
                </h3>
              </div>
              <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                {pkg.medicine_items?.length || 0} item
              </span>
            </div>

            {pkg.medicine_items && pkg.medicine_items.length > 0 ? (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800">
                {pkg.medicine_items.map((item, index) => (
                  <div key={item.id} className="p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="rounded-none font-mono text-[10px] h-5 px-1.5">
                        #{index + 1}
                      </Badge>
                      <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-1.5">
                        {item.medicine?.code || '-'}
                      </Badge>
                      <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-1.5">
                        Qty {item.quantity} {item.unit || item.medicine?.unit || ''}
                      </Badge>
                    </div>
                    <p className="font-medium text-xs text-foreground">
                      {item.medicine?.name || `Obat #${item.medicine_id}`}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {[item.dosage, item.frequency, item.route, item.duration].filter(Boolean).join(' • ') ||
                        'Tanpa instruksi tambahan'}
                    </p>
                    {item.instructions && (
                      <p className="text-[11px] text-muted-foreground">Instruksi: {item.instructions}</p>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-muted-foreground">Catatan: {item.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-8 text-center text-xs text-muted-foreground">
                Tidak ada obat dalam paket ini.
              </div>
            )}
          </section>
        </div>
      </PageContent>
    </PageShell>
  );
}