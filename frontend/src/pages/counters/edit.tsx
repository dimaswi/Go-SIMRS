import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { counterApi } from "@/lib/api/counters";
import { setPageTitle } from "@/lib/page-title";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Loader2, Monitor, Save, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { usePermission } from "@/hooks/usePermission";

const counterSchema = z.object({
  name: z.string().min(1, "Nama loket wajib diisi"),
  description: z.string().optional().or(z.literal("")),
  location: z.string().optional().or(z.literal("")),
  display_order: z.number().min(0, "Urutan harus >= 0"),
  is_active: z.boolean(),
});

type CounterFormData = z.infer<typeof counterSchema>;

export default function CounterEdit() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const { hasPermission } = usePermission();

  const form = useForm<CounterFormData>({
    resolver: zodResolver(counterSchema),
    defaultValues: {
      name: "",
      description: "",
      location: "",
      display_order: 0,
      is_active: true,
    },
  });

  useEffect(() => {
    setPageTitle("Edit Loket");
    loadData();
  }, [id]);

  const loadData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await counterApi.getCounter(Number(id));
      form.reset({
        name: data.name,
        description: data.description || "",
        location: data.location || "",
        display_order: data.display_order ?? 0,
        is_active: data.is_active,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memuat data loket.",
      });
      navigate("/counters");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (values: CounterFormData) => {
    if (!id) return;
    setSubmitting(true);
    try {
      await counterApi.updateCounter(Number(id), values);
      toast({
        title: "Berhasil!",
        description: "Data loket berhasil diperbarui.",
      });
      navigate("/counters");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui data loket.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await counterApi.deleteCounter(Number(id));
      toast({
        title: "Berhasil!",
        description: "Loket berhasil dihapus.",
      });
      navigate("/counters");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus loket.",
      });
    } finally {
      setDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="Edit Loket" description="Memuat data loket..." icon={Monitor} onBack={() => navigate("/counters")} />
        <PageContent noPadding className="p-8 flex items-center justify-center min-h-[220px]">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Edit Loket"
        description="Perbarui informasi loket"
        icon={Monitor}
        onBack={() => navigate("/counters")}
        actions={
          hasPermission("counters.delete") ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              className="h-8 rounded-[5px] px-3 text-xs font-semibold gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </Button>
          ) : undefined
        }
      />
      <PageContent noPadding className="flex-none min-w-0">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
            <fieldset
              disabled={submitting}
              className="divide-y divide-[var(--line)]"
            >
              <section className="bg-[var(--canvas)] p-5 space-y-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Informasi Loket
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                    Perbarui nama, lokasi, urutan tampilan, dan deskripsi loket antrean.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">
                          Nama Loket <span className="text-destructive">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="Loket Pendaftaran" className="h-8 rounded-[5px] text-xs" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Lokasi</FormLabel>
                        <FormControl>
                          <Input placeholder="Lantai 1" className="h-8 rounded-[5px] text-xs" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="display_order"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Urutan Tampilan</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="1"
                            className="h-8 rounded-[5px] font-mono text-xs"
                            {...field}
                            onChange={(e) =>
                              field.onChange(e.target.value === "" ? 0 : parseInt(e.target.value) || 0)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Deskripsi</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Deskripsi loket (opsional)" rows={2} className="rounded-[5px] text-xs" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </section>

              <section className="bg-[var(--subtle)] p-5 space-y-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Status Operasional
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                    Aktif atau nonaktifkan loket pada layar pemanggilan antrean.
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="is_active"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between space-y-0 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
                      <div className="space-y-0.5">
                        <FormLabel className="text-xs font-medium text-[var(--ink)] cursor-pointer">Status Aktif</FormLabel>
                        <p className="text-[11px] text-[var(--ink-3)]">
                          Aktifkan jika loket dapat digunakan pada antrean
                        </p>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </section>
            </fieldset>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/counters")}
                disabled={submitting}
                className="h-8 rounded-[5px] px-4 text-xs font-medium"
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="brand"
                disabled={submitting}
                className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {submitting ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </div>
          </form>
        </Form>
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
