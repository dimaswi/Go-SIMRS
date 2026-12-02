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
      <PageContent>
        <div className="rounded-none border border-neutral-200 dark:border-neutral-800 p-6 max-w-2xl mx-auto w-full bg-white dark:bg-neutral-950">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="queue_type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Jenis Layanan</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="text-lg h-12 rounded-none">
                          <SelectValue placeholder="Pilih jenis layanan" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-none">
                        <SelectItem value="general" className="text-lg py-3">
                          {queueTypeLabels.general} (A)
                        </SelectItem>
                        <SelectItem value="bpjs" className="text-lg py-3">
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
                    <FormLabel>Loket Pendaftaran</FormLabel>
                    {loading ? (
                      <div className="flex items-center justify-center h-12 border border-neutral-200 dark:border-neutral-800 rounded-none">
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span className="text-sm text-muted-foreground">Memuat loket...</span>
                      </div>
                    ) : (
                      <Select
                        onValueChange={(val) => field.onChange(parseInt(val))}
                        value={field.value.toString()}
                      >
                        <FormControl>
                          <SelectTrigger className="text-lg h-12 rounded-none">
                            <SelectValue placeholder="Pilih loket" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-none">
                          {counters.map((counter) => (
                            <SelectItem
                              key={counter.id}
                              value={counter.id.toString()}
                              className="text-lg py-3"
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
                    <FormLabel>Poli / Ruangan Tujuan (Prefix Antrean)</FormLabel>
                    <Select
                      onValueChange={(val) => field.onChange(val === "none" ? undefined : parseInt(val))}
                      value={field.value ? field.value.toString() : "none"}
                    >
                      <FormControl>
                        <SelectTrigger className="text-lg h-12 rounded-none">
                          <SelectValue placeholder="Pilih ruangan (opsional)" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-none">
                        <SelectItem value="none" className="py-2.5">
                          Default Prefix Layanan (A / B)
                        </SelectItem>
                        {rooms.map((room) => (
                          <SelectItem key={room.id} value={room.id.toString()} className="py-2.5">
                            {room.name} ({room.queue_code || "Q"})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Catatan (Opsional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Catatan tambahan..."
                        className="resize-none rounded-none"
                        rows={3}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-none"
                  onClick={() => navigate("/queues")}
                  disabled={submitting}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={submitting} size="lg" className="rounded-none">
                  {submitting && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  <Ticket className="mr-2 h-4 w-4" />
                  Ambil Nomor Antrean
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </PageContent>
    </PageShell>
  );
}
