import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { Loader2, Monitor, Save } from "lucide-react";

const counterSchema = z.object({
  name: z.string().min(1, "Nama loket wajib diisi"),
  description: z.string().optional().or(z.literal("")),
  location: z.string().optional().or(z.literal("")),
  display_order: z.number().min(0, "Urutan harus >= 0"),
  is_active: z.boolean(),
});

type CounterFormData = z.infer<typeof counterSchema>;

export default function CounterCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);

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
    setPageTitle("Tambah Loket");
  }, []);

  const onSubmit = async (values: CounterFormData) => {
    setSubmitting(true);
    try {
      await counterApi.createCounter(values);
      toast({
        title: "Berhasil!",
        description: "Loket baru berhasil ditambahkan.",
      });
      navigate("/counters");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan loket.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Loket"
        description="Masukkan detail informasi loket baru"
        icon={Monitor}
        onBack={() => navigate("/counters")}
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
                    Atur nama, lokasi, urutan tampilan, dan deskripsi loket antrean.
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
                    Tentukan apakah loket langsung aktif pada layar antrean.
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
                {submitting ? "Menyimpan..." : "Simpan Loket"}
              </Button>
            </div>
          </form>
        </Form>
      </PageContent>
    </PageShell>
  );
}
