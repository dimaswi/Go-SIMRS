import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { nutritionIngredientApi, nutritionIngredientUnitLabels, type NutritionIngredient } from "@/lib/api/nutrition";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Pencil, Utensils } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";

export default function NutritionIngredientShow() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { toast } = useToast();
  const [item, setItem] = useState<NutritionIngredient | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPageTitle("Detail Bahan Gizi");
    loadData();
  }, [id]);

  const loadData = async () => {
    try {
      const res = await nutritionIngredientApi.getById(Number(id));
      setItem(res.data.data);
    } catch {
      toast({ variant: "destructive", title: "Error!", description: "Gagal memuat data bahan." });
      navigate("/nutrition/ingredients");
    } finally {
      setLoading(false);
    }
  };

  if (loading || !item) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={item.name}
        description={`Kode: ${item.code || "-"}`}
        icon={Utensils}
        onBack={() => navigate("/nutrition/ingredients")}
        badges={
          <Badge
            className={
              item.is_active
                ? "rounded-none bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
                : "rounded-none bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400 border-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5"
            }
          >
            {item.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(`/nutrition/ingredients/${id}/edit`)}
            className="rounded-none h-8 px-3 text-xs font-medium gap-1.5"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Bahan Baku
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Bahan</div>
                <div className="mt-1 text-xs font-mono font-semibold text-foreground">{item.code}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Bahan</div>
                <div className="mt-1 text-xs font-semibold text-foreground">{item.name}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kategori</div>
                <div className="mt-1 text-xs text-foreground">{item.category || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Berat / Isi Default</div>
                <div className="mt-1 text-xs font-mono text-foreground">
                  {item.default_weight || 0} {nutritionIngredientUnitLabels[item.default_unit] || item.default_unit}
                </div>
              </div>
            </div>

            {item.notes && (
              <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan</div>
                <p className="mt-1 text-xs text-foreground whitespace-pre-wrap">{item.notes}</p>
              </div>
            )}
          </section>
        </div>
      </PageContent>
    </PageShell>
  );
}
