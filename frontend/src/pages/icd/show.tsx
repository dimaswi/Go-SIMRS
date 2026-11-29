import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { icd10Api, icd9cmApi, type ICD10, type ICD9CM } from "@/lib/api/icd";
import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { Pencil, Trash2, Stethoscope, Syringe } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";

type ICDType = "icd10" | "icd9cm";

export default function ICDShowPage() {
  const navigate = useNavigate();
  const { type, code } = useParams<{ type: ICDType; code: string }>();
  const { hasPermission } = usePermission();
  const { toast } = useToast();
  const [data, setData] = useState<ICD10 | ICD9CM | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      if (!type || !code) return;
      
      try {
        setLoading(true);
        const decodedCode = decodeURIComponent(code);
        
        if (type === "icd10") {
          const result = await icd10Api.getByCode(decodedCode);
          setData(result);
          setPageTitle(`ICD-10: ${result.code}`);
        } else {
          const result = await icd9cmApi.getByCode(decodedCode);
          setData(result);
          setPageTitle(`ICD-9-CM: ${result.code}`);
        }
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error!",
          description: error instanceof Error ? error.message : "Gagal memuat data ICD.",
        });
        navigate(`/icd?type=${type}`);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [type, code, toast, navigate]);

  const handleDelete = async () => {
    if (!data || !type) return;

    try {
      if (type === "icd10") {
        await icd10Api.delete(data.id);
      } else {
        await icd9cmApi.delete(data.id);
      }
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Data ICD berhasil dihapus.",
      });
      navigate(`/icd?type=${type}`);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus data ICD.",
      });
    }
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader
          icon={type === "icd10" ? Stethoscope : Syringe}
          title="Detail Kode ICD"
          description="Memuat data ICD..."
          onBack={() => navigate(`/icd?type=${type}`)}
        />
        <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <div className="p-4 sm:p-5 space-y-4">
            <Skeleton className="h-4 w-36 rounded-none" />
            <Skeleton className="h-20 w-full rounded-none" />
          </div>
        </PageContent>
      </PageShell>
    );
  }

  if (!data) {
    return null;
  }

  const isICD10 = type === "icd10";
  const icdData = data as ICD10;

  return (
    <PageShell>
      <PageHeader
        icon={isICD10 ? Stethoscope : Syringe}
        title={data.display}
        badges={
          <Badge
            variant={data.is_active ? "default" : "secondary"}
            className="rounded-none text-[10px] font-mono uppercase tracking-wider h-5 px-2"
          >
            {data.is_active ? "Aktif" : "Nonaktif"}
          </Badge>
        }
        description={`Kode: ${data.code} (${isICD10 ? "ICD-10" : "ICD-9-CM"})`}
        onBack={() => navigate(`/icd?type=${type}`)}
        actions={
          <div className="flex items-center gap-2">
            {hasPermission("icd.update") && (
              <Button
                variant="outline"
                size="sm"
                asChild
                className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none border-neutral-900 dark:border-white"
              >
                <Link to={`/icd/${type}/${data.id}/edit`}>
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Link>
              </Button>
            )}
            {hasPermission("icd.delete") && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => setShowDelete(true)}
                className="rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
        <section className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Detail Kode {isICD10 ? "ICD-10" : "ICD-9-CM"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={data.valid_code ? "default" : "secondary"} className="rounded-none text-[10px] h-5 px-2">
                {data.valid_code ? "Kode Valid" : "Header/Kategori"}
              </Badge>
              {isICD10 && icdData.im && (
                <Badge variant="outline" className="rounded-none text-[10px] h-5 px-2">Indonesia Modified</Badge>
              )}
              {isICD10 && icdData.acc_pdx && (
                <Badge variant="outline" className="rounded-none text-[10px] h-5 px-2">Acceptable as PDx</Badge>
              )}
              {isICD10 && icdData.asterisk && (
                <Badge variant="outline" className="rounded-none text-[10px] h-5 px-2">Asterisk Code</Badge>
              )}
            </div>
          </div>

          <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 px-3.5 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Deskripsi</p>
            <p className="text-xs text-foreground mt-1 leading-relaxed">{data.display}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode</p>
              <p className="text-xs font-mono font-semibold text-foreground mt-0.5">{data.code}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Alternatif</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">{data.code2 || "-"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tipe</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{isICD10 ? "ICD-10" : "ICD-9-CM"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{data.is_active ? "Aktif" : "Nonaktif"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Chapter</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">
                {isICD10 && icdData.chapter ? icdData.chapter : "-"}
              </p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Chapter</p>
              <p className="text-xs font-medium text-foreground mt-0.5">
                {isICD10 && icdData.chapter_name ? icdData.chapter_name : "-"}
              </p>
            </div>
          </div>
        </section>
      </PageContent>

      <ConfirmDialog
        open={showDelete}
        onOpenChange={setShowDelete}
        title="Hapus Data ICD"
        description={`Apakah Anda yakin ingin menghapus kode ${data.code}? Tindakan ini tidak dapat dibatalkan.`}
        onConfirm={handleDelete}
        confirmText="Hapus"
        variant="destructive"
      />
    </PageShell>
  );
}
