import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { queueApi, queueTypeLabels } from "@/lib/api/queue";
import { counterApi, type Counter } from "@/lib/api/counters";
import { roomsApi, type Room } from "@/lib/api/rooms";
import { Loader2, Ticket } from "lucide-react";

const formSchema = z.object({
  queue_type: z.enum(["general", "bpjs"]),
  counter_id: z.number().min(1, "Loket wajib dipilih"),
  room_id: z.number().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function QueueCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [counters, setCounters] = useState<Counter[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      queue_type: "general",
      counter_id: 0,
      room_id: undefined,
      notes: "",
    },
  });

  useEffect(() => {
    setPageTitle("Ambil Nomor Antrean");
    
    const loadInitialData = async () => {
      try {
        const [countersData, roomsRes] = await Promise.all([
          counterApi.getActiveCounters(),
          roomsApi.getAll({ is_active: "true", limit: 200 }),
        ]);
        setCounters(countersData);
        if (countersData.length > 0) {
          form.setValue("counter_id", countersData[0].id);
        }
        const roomList = (roomsRes.data.data || []).filter(
          (r) => !["rawat_inap", "gawat_darurat", "farmasi"].includes(r.service_type),
        );
        setRooms(roomList);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Gagal!",
          description: "Gagal memuat data loket & ruangan.",
        });
      } finally {
        setLoading(false);
      }
    };
    loadInitialData();
  }, [toast, form]);

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      const response = await queueApi.create({
        queue_type: values.queue_type,
        counter_id: values.counter_id,
        room_id: values.room_id,
        notes: values.notes,
      });

      const counterName = counters.find(c => c.id === values.counter_id)?.name || "";
      toast({
        title: "Berhasil!",
        description: `Nomor antrean ${response.data.data.queue_number} untuk ${counterName} berhasil diambil.`,
      });

      // Navigate back to queue list
      navigate("/queues");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error.response?.data?.error || "Gagal mengambil nomor antrean.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        icon={Ticket}
        title="Ambil Nomor Antrean"
        description="Pilih jenis layanan dan loket pendaftaran"
        onBack={() => navigate("/queues")}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="divide-y divide-[var(--line)]">
            <section className="bg-[var(--canvas)] p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Pengaturan Antrean
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Pilih jenis layanan, loket pendaftaran, dan poli tujuan bila memerlukan prefix khusus.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <FormField
                  control={form.control}
                  name="queue_type"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Jenis Layanan</FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                      >
                        <FormControl>
                          <SelectTrigger className="h-8 rounded-[5px] text-xs">
                            <SelectValue placeholder="Pilih jenis layanan" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="general" className="text-xs">
                            {queueTypeLabels.general} (A)
                          </SelectItem>
                          <SelectItem value="bpjs" className="text-xs">
                            {queueTypeLabels.bpjs} (B)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="counter_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Loket Pendaftaran</FormLabel>
                      {loading ? (
                        <div className="flex items-center justify-center h-8 rounded-[5px] border border-[var(--line)] bg-[var(--subtle)]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5 text-[var(--ink-3)]" />
                          <span className="text-xs text-[var(--ink-3)]">Memuat loket...</span>
                        </div>
                      ) : (
                        <Select
                          onValueChange={(val) => field.onChange(parseInt(val))}
                          value={field.value.toString()}
                        >
                          <FormControl>
                            <SelectTrigger className="h-8 rounded-[5px] text-xs">
                              <SelectValue placeholder="Pilih loket" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {counters.map((counter) => (
                              <SelectItem
                                key={counter.id}
                                value={counter.id.toString()}
                                className="text-xs"
                              >
                                {counter.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="room_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Poli / Ruangan Tujuan (Prefix)</FormLabel>
                      <Select
                        onValueChange={(val) => field.onChange(val === "none" ? undefined : parseInt(val))}
                        value={field.value ? field.value.toString() : "none"}
                      >
                        <FormControl>
                          <SelectTrigger className="h-8 rounded-[5px] text-xs">
                            <SelectValue placeholder="Pilih ruangan (opsional)" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none" className="text-xs">
                            Default Prefix Layanan (A / B)
                          </SelectItem>
                          {rooms.map((room) => (
                            <SelectItem key={room.id} value={room.id.toString()} className="text-xs">
                              {room.name} ({room.queue_code || "Q"})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[11px] font-medium text-[var(--ink-2)]">Catatan (Opsional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Catatan tambahan..."
                        className="resize-none rounded-[5px] text-xs"
                        rows={2}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </section>

            <div className="flex items-center justify-between gap-2 bg-[var(--canvas)] px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                className="h-8 rounded-[5px] px-4 text-xs font-medium"
                onClick={() => navigate("/queues")}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button type="submit" variant="brand" disabled={submitting} className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5">
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Ticket className="h-3.5 w-3.5" />
                )}
                Ambil Nomor Antrean
              </Button>
            </div>
          </form>
        </Form>
      </PageContent>
    </PageShell>
  );
}
