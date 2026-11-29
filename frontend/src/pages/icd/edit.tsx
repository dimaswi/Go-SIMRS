import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { icd10Api, icd9cmApi, type ICD10, type ICD9CM } from "@/lib/api/icd";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { Save, Loader2, Stethoscope, Syringe } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";

type ICDType = "icd10" | "icd9cm";

interface ICDFormData {
  code: string;
  code2?: string;
  display: string;
  valid_code: boolean;
  acc_pdx: boolean;
  asterisk: boolean;
  im: boolean;
  is_active: boolean;
  chapter?: string;
  chapter_name?: string;
}

const icdFormSchema = z.object({
  code: z.string().min(1, "Kode wajib diisi").max(20, "Kode maksimal 20 karakter"),
  code2: z.string().max(20, "Kode alternatif maksimal 20 karakter").optional(),
  display: z.string().min(1, "Nama/deskripsi wajib diisi").max(500, "Nama maksimal 500 karakter"),
  valid_code: z.boolean(),
  acc_pdx: z.boolean(),
  asterisk: z.boolean(),
  im: z.boolean(),
  is_active: z.boolean(),
  chapter: z.string().max(10, "Chapter maksimal 10 karakter").optional(),
  chapter_name: z.string().max(200, "Nama chapter maksimal 200 karakter").optional(),
});

export default function ICDEditPage() {
  const navigate = useNavigate();
  const { type, id } = useParams<{ type: ICDType; id: string }>();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [originalCode, setOriginalCode] = useState("");

  const isICD10 = type === "icd10";

  const form = useForm<ICDFormData>({
    resolver: zodResolver(icdFormSchema),
    defaultValues: {
      code: "",
      code2: "",
      display: "",
      valid_code: true,
      acc_pdx: true,
      asterisk: false,
      im: false,
      is_active: true,
      chapter: "",
      chapter_name: "",
    },
  });

  useEffect(() => {
    const loadData = async () => {
      if (!type || !id) return;

      try {
        setLoading(true);
        
        let data: ICD10 | ICD9CM;
        const numId = parseInt(id, 10);
        if (isICD10) {
          data = await icd10Api.getById(numId);
        } else {
          data = await icd9cmApi.getById(numId);
        }

        setOriginalCode(data.code);
        setPageTitle(`Edit ${isICD10 ? "ICD-10" : "ICD-9-CM"}: ${data.code}`);

        const icdData = data as ICD10;
        form.reset({
          code: data.code,
          code2: data.code2 || "",
          display: data.display,
          valid_code: data.valid_code,
          acc_pdx: icdData.acc_pdx ?? true,
          asterisk: icdData.asterisk ?? false,
          im: icdData.im ?? false,
          is_active: data.is_active,
          chapter: icdData.chapter || "",
          chapter_name: icdData.chapter_name || "",
        });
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
  }, [type, id, isICD10, form, toast, navigate]);

  const onSubmit = async (data: ICDFormData) => {
    try {
      setSubmitting(true);
      const numId = parseInt(id!, 10);
      
      if (isICD10) {
        await icd10Api.update(numId, {
          code: data.code,
          code2: data.code2 || "",
          display: data.display,
          valid_code: data.valid_code,
          acc_pdx: data.acc_pdx,
          asterisk: data.asterisk,
          im: data.im,
          is_active: data.is_active,
          chapter: data.chapter,
          chapter_name: data.chapter_name,
        });
      } else {
        await icd9cmApi.update(numId, {
          code: data.code,
          code2: data.code2 || "",
          display: data.display,
          valid_code: data.valid_code,
          acc_pdx: data.acc_pdx,
          asterisk: data.asterisk,
          im: data.im,
          is_active: data.is_active,
        });
      }

      toast({
        variant: "success",
        title: "Berhasil!",
        description: `Kode ${isICD10 ? "ICD-10" : "ICD-9-CM"} berhasil diperbarui.`,
      });
      navigate(`/icd?type=${type}`);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui data.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader
          icon={isICD10 ? Stethoscope : Syringe}
          title={`Edit ${isICD10 ? "ICD-10" : "ICD-9-CM"}`}
          description="Memuat data kode..."
          onBack={() => navigate(`/icd?type=${type}`)}
        />
        <PageContent noPadding className="p-8 flex items-center justify-center min-h-[220px]">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        icon={isICD10 ? Stethoscope : Syringe}
        title={`Edit ${isICD10 ? "ICD-10" : "ICD-9-CM"}`}
        badges={
          <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">
            {originalCode}
          </Badge>
        }
        description={`Perbarui informasi kode ${isICD10 ? "diagnosis" : "prosedur"}`}
        onBack={() => navigate(`/icd?type=${type}`)}
      />
      <PageContent noPadding className="flex-none">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
            <fieldset
              disabled={submitting}
              className="divide-y divide-neutral-200 dark:divide-neutral-800 [&_input]:h-9 [&_input]:rounded-none [&_input]:text-xs [&_textarea]:rounded-none [&_textarea]:text-xs"
            >
              {/* Basic Information */}
              <section className="p-4 sm:p-5 space-y-4">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Informasi Dasar
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="code"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">
                          Kode {isICD10 ? "ICD-10" : "ICD-9-CM"} <span className="text-destructive">*</span>
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder={isICD10 ? "Contoh: A00.1" : "Contoh: 00.01"}
                            className="font-mono"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="code2"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">
                          Kode Alternatif (Tanpa Titik)
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder={isICD10 ? "Contoh: A001" : "Contoh: 0001"}
                            className="font-mono"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="display"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-muted-foreground">
                        Nama / Deskripsi <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder={
                            isICD10
                              ? "Contoh: Cholera due to Vibrio cholerae 01, biovar eltor"
                              : "Contoh: Therapeutic ultrasound of vessels of head and neck"
                          }
                          rows={2}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </section>

              {/* Attributes */}
              <section className="p-4 sm:p-5 space-y-4">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Atribut Kode
                </div>
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                  <FormField
                    control={form.control}
                    name="valid_code"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 space-y-0">
                        <div className="space-y-0.5 pr-2">
                          <FormLabel className="text-xs font-medium cursor-pointer">Kode Valid</FormLabel>
                          <p className="text-[11px] text-muted-foreground">Bukan header/kategori</p>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="acc_pdx"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 space-y-0">
                        <div className="space-y-0.5 pr-2">
                          <FormLabel className="text-xs font-medium cursor-pointer">Acc PDx</FormLabel>
                          <p className="text-[11px] text-muted-foreground">Acceptable as Primary Dx</p>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="asterisk"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 space-y-0">
                        <div className="space-y-0.5 pr-2">
                          <FormLabel className="text-xs font-medium cursor-pointer">Asterisk</FormLabel>
                          <p className="text-[11px] text-muted-foreground">Kode manifestasi (*)</p>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="im"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 space-y-0">
                        <div className="space-y-0.5 pr-2">
                          <FormLabel className="text-xs font-medium cursor-pointer">Indonesia Modified</FormLabel>
                          <p className="text-[11px] text-muted-foreground">Modifikasi Indonesia</p>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              </section>

              {/* Classification & Status */}
              <section className="p-4 sm:p-5 space-y-4">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Klasifikasi &amp; Status
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="chapter"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">Chapter</FormLabel>
                        <FormControl>
                          <Input placeholder="Contoh: I, II, III..." {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="chapter_name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-medium text-muted-foreground">Nama Chapter</FormLabel>
                        <FormControl>
                          <Input placeholder="Contoh: Certain infectious and parasitic diseases" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="is_active"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between border border-neutral-200 dark:border-neutral-800 px-3.5 py-2.5 space-y-0">
                      <div className="space-y-0.5">
                        <FormLabel className="text-xs font-medium cursor-pointer">Status Aktif</FormLabel>
                        <p className="text-[11px] text-muted-foreground">
                          Kode yang tidak aktif tidak akan muncul di pencarian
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

            {/* Actions Footer */}
            <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(`/icd?type=${type}`)}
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
                Simpan Perubahan
              </Button>
            </div>
          </form>
        </Form>
      </PageContent>
    </PageShell>
  );
}
