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
      <PageContent noPadding className="flex-none">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
            <fieldset
              disabled={submitting}
              className="divide-y divide-neutral-200 dark:divide-neutral-800 [&_input]:h-9 [&_input]:rounded-none [&_input]:text-xs [&_textarea]:rounded-none [&_textarea]:text-xs"
            >
              <section className="p-4 sm:p-5 space-y-4">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Data Loket
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">
                          Nama Loket <span className="text-destructive">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input placeholder="Loket Pendaftaran" {...field} />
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
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">Lokasi</FormLabel>
                        <FormControl>
                          <Input placeholder="Lantai 1" {...field} />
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
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">Urutan Tampilan</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            placeholder="1"
                            className="font-mono"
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
                      <FormLabel className="text-[11px] font-medium text-muted-foreground">Deskripsi</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Deskripsi loket (opsional)" rows={2} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="is_active"
                  render={({ field }) => (
                    <FormItem className="border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 flex items-center justify-between space-y-0">
                      <div className="space-y-0.5">
                        <FormLabel className="text-xs font-medium cursor-pointer">Status Aktif</FormLabel>
                        <p className="text-[11px] text-muted-foreground">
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

            <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate("/counters")}
                disabled={submitting}
                className="rounded-none h-8 px-4 text-xs font-medium shadow-none"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold shadow-none gap-1.5"
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {submitting ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </Form>
      </PageContent>
    </PageShell>
  );
}
