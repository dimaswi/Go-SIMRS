import { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  medicinesApi,
  type Medicine,
  type MedicineCategory,
  type MedicineType,
  medicineCategoryLabels,
  medicineTypeLabels,
  medicineFormLabels,
} from "@/lib/api/medicines";
import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Loader2, Pencil, Trash2, Pill } from "lucide-react";

const categoryColors: Record<MedicineCategory, string> = {
  generic: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800",
  patent: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-200 dark:border-purple-800",
  herbal: "bg-green-50 text-green-800 border-green-200 dark:bg-green-950/40 dark:text-green-200 dark:border-green-800",
  traditional: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800",
  biological: "bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-950/40 dark:text-pink-200 dark:border-pink-800",
};

const typeColors: Record<MedicineType, string> = {
  otc: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800",
  limited: "bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-200 dark:border-yellow-800",
  hard: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800",
  narcotic: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-200 dark:border-purple-800",
  psychotrope: "bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-950/40 dark:text-pink-200 dark:border-pink-800",
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(value);
}

export default function MedicineShow() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [medicine, setMedicine] = useState<Medicine | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const response = await medicinesApi.getById(Number(id));
      setMedicine(response.data.data);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data obat.",
      });
      navigate("/medicines");
    } finally {
      setLoading(false);
    }
  }, [id, toast, navigate]);

  useEffect(() => {
    setPageTitle("Detail Obat");
    loadData();
  }, [loadData]);

  const handleDelete = async () => {
    if (!medicine) return;
    try {
      await medicinesApi.delete(medicine.id);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Obat berhasil dihapus.",
      });
      navigate("/medicines");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus obat.",
      });
    }
    setDeleteDialogOpen(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!medicine) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-sm text-muted-foreground">Obat tidak ditemukan.</p>
      </div>
    );
  }

  const currentStock = medicine.current_stock ?? 0;

  return (
    <PageShell>
      <PageHeader
        title={medicine.name}
        description={`Kode: ${medicine.code}${medicine.generic_name ? ` · Generik: ${medicine.generic_name}` : ""}`}
        icon={Pill}
        onBack={() => navigate("/medicines")}
        badges={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              className={
                medicine.is_active
                  ? "rounded-none bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
                  : "rounded-none bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
              }
            >
              {medicine.is_active ? "Aktif" : "Nonaktif"}
            </Badge>
            <Badge variant="outline" className={`rounded-none text-[10px] font-semibold px-2 py-0.5 ${categoryColors[medicine.category]}`}>
              {medicineCategoryLabels[medicine.category]}
            </Badge>
            <Badge variant="outline" className={`rounded-none text-[10px] font-semibold px-2 py-0.5 ${typeColors[medicine.type]}`}>
              {medicineTypeLabels[medicine.type]}
            </Badge>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            {hasPermission("medicines.update") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/medicines/${medicine.id}/edit`)}
                className="rounded-none h-8 px-3 text-xs font-medium gap-1.5"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            {hasPermission("medicines.delete") && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setDeleteDialogOpen(true)}
                className="rounded-none h-8 px-3 text-xs font-medium gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {/* Informasi Dasar */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Dasar & Klasifikasi
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Obat</div>
                <div className="mt-1 text-xs font-semibold text-foreground">{medicine.name}</div>
                {medicine.generic_name && (
                  <div className="text-[11px] text-muted-foreground mt-0.5">Generik: {medicine.generic_name}</div>
                )}
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Obat</div>
                <div className="mt-1 text-xs font-mono font-medium text-foreground">{medicine.code}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bentuk Sediaan</div>
                <div className="mt-1 text-xs font-medium text-foreground">{medicineFormLabels[medicine.form]}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kekuatan / Dosis</div>
                <div className="mt-1 text-xs text-foreground">{medicine.strength || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Satuan</div>
                <div className="mt-1 text-xs text-foreground">{medicine.unit}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Butuh Resep</div>
                <div className="mt-1">
                  <Badge variant="outline" className="rounded-none text-[10px] font-semibold px-1.5 py-0.5">
                    {medicine.require_recipe ? "Ya, Wajib Resep" : "Tidak"}
                  </Badge>
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode / Nama DPHO</div>
                <div className="mt-1 text-xs font-mono text-foreground">
                  {medicine.dpho_kode_obat ? `${medicine.dpho_kode_obat} — ${medicine.dpho_nama_obat || ""}` : "Belum dipetakan"}
                </div>
              </div>
            </div>
          </section>

          {/* Harga & Batas Stok */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Harga & Batas Stok
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stok Saat Ini</div>
                <div className="mt-1 text-sm font-bold font-mono text-foreground">{currentStock} {medicine.unit}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stok Minimum</div>
                <div className="mt-1 text-sm font-mono font-medium text-foreground">{medicine.min_stock}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Stok Maksimum</div>
                <div className="mt-1 text-sm font-mono font-medium text-foreground">{medicine.max_stock}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Harga Beli (HNA)</div>
                <div className="mt-1 text-sm font-bold font-mono text-foreground">{formatCurrency(medicine.purchase_price)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 col-span-2 lg:col-span-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Harga Jual (HET)</div>
                <div className="mt-1 text-sm font-bold font-mono text-emerald-600">{formatCurrency(medicine.selling_price)}</div>
              </div>
            </div>
          </section>

          {/* Informasi Medis */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Medis & Klinis
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Indikasi</div>
                <div className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.indication || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kontraindikasi</div>
                <div className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.contraindication || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dosis</div>
                <div className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.dosage || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Efek Samping</div>
                <div className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.side_effects || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Interaksi Obat</div>
                <div className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.interaction || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Penyimpanan</div>
                <div className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.storage_info || "-"}</div>
              </div>
            </div>
          </section>

          {/* Informasi Tambahan */}
          {(medicine.description || medicine.notes) && (
            <section className="p-4 sm:p-5 space-y-4">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Informasi Tambahan
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                {medicine.description && (
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Deskripsi</div>
                    <p className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.description}</p>
                  </div>
                )}
                {medicine.notes && (
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan</div>
                    <p className="mt-1 text-xs text-foreground whitespace-pre-wrap">{medicine.notes}</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </PageContent>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDelete}
        title="Hapus Obat"
        description={`Apakah Anda yakin ingin menghapus obat "${medicine.name}"? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />
    </PageShell>
  );
}
