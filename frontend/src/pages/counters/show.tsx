import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { useToast } from "@/hooks/use-toast";
import { counterApi } from "@/lib/api/counters";
import { usePermission } from "@/hooks/usePermission";
import { setPageTitle } from "@/lib/page-title";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Loader2, Monitor, Pencil, Trash2 } from "lucide-react";

export default function CounterShow() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [counter, setCounter] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  useEffect(() => {
    setPageTitle("Detail Loket");
    loadCounter();
  }, [id]);

  const loadCounter = async () => {
    try {
      const data = await counterApi.getCounter(Number(id));
      setCounter(data);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memuat data loket.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteDialogOpen(false);
    try {
      await counterApi.deleteCounter(Number(id!));
      toast({
        title: "Berhasil!",
        description: "Loket berhasil dihapus.",
      });
      setTimeout(() => navigate("/counters"), 500);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus loket.",
      });
      setDeleting(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="Detail Loket" description="Memuat data loket..." icon={Monitor} onBack={() => navigate("/counters")} />
        <PageContent noPadding className="p-8 flex items-center justify-center min-h-[220px]">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </PageContent>
      </PageShell>
    );
  }

  if (!counter) {
    return (
      <PageShell>
        <PageHeader title="Loket Tidak Ditemukan" icon={Monitor} onBack={() => navigate("/counters")} />
        <PageContent noPadding className="p-8 text-center space-y-3">
          <p className="text-sm font-medium text-foreground">Data loket tidak ditemukan</p>
          <Button onClick={() => navigate("/counters")} variant="outline" className="rounded-none h-8 text-xs">
            Kembali ke Daftar Loket
          </Button>
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={`${counter.code} - ${counter.name}`}
        description={counter.description || "Tidak ada deskripsi"}
        icon={Monitor}
        onBack={() => navigate("/counters")}
        badges={
          <Badge
            variant={counter.is_active ? "default" : "secondary"}
            className="rounded-none text-[10px] font-mono uppercase tracking-wider h-5 px-2"
          >
            {counter.is_active ? "Aktif" : "Tidak Aktif"}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission("counters.update") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/counters/${id}/edit`)}
                className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none border-neutral-900 dark:border-white"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            {hasPermission("counters.delete") && (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none"
              >
                {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Hapus
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {/* Informasi Loket */}
        <section className="p-4 sm:p-5 space-y-4">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Informasi Loket
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Loket</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">{counter.code}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Loket</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{counter.name}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</p>
              <div className="mt-1">
                <Badge variant={counter.is_active ? "default" : "secondary"} className="rounded-none text-[10px] h-5 px-1.5">
                  {counter.is_active ? "Aktif" : "Tidak Aktif"}
                </Badge>
              </div>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Lokasi</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{counter.location || "-"}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Urutan Tampilan</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">{counter.display_order ?? 0}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Deskripsi</p>
              <p className="text-xs text-foreground mt-0.5">{counter.description || "-"}</p>
            </div>
          </div>
        </section>

        {/* Informasi Sistem */}
        <section className="p-4 sm:p-5 space-y-4">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Informasi Sistem
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">ID Loket</p>
              <p className="text-xs font-mono font-medium text-foreground mt-0.5">#{counter.id}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dibuat</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{formatDate(counter.created_at)}</p>
            </div>
            <div className="bg-background px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Terakhir Diperbarui</p>
              <p className="text-xs font-medium text-foreground mt-0.5">{formatDate(counter.updated_at)}</p>
            </div>
          </div>
        </section>
      </PageContent>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        title="Hapus Loket"
        description="Apakah Anda yakin ingin menghapus loket ini? Tindakan ini tidak dapat dibatalkan."
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />
    </PageShell>
  );
}
