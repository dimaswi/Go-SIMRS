import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { roomsApi, masterDataApi, employeesApi, type MasterData, type Employee, type RoomTariffRequest } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { Building2 } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { RoomForm, type RoomFormValues } from "./components/room-form";

export default function RoomEdit() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [masterData, setMasterData] = useState<Record<string, MasterData[]>>({});
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roomClass, setRoomClass] = useState("");

  const [formData, setFormData] = useState<RoomFormValues>({
    code: "",
    name: "",
    queue_code: "",
    service_type: "",
    room_type: "",
    total_floors: 1,
    tariff_per_day: 0,
    registration_fee: 0,
    facilities: "",
    description: "",
    has_bed: false,
    has_schedule: false,
    is_active: true,
    pic_employee_id: null,
    tariffs: [],
  });

  useEffect(() => {
    setPageTitle("Edit Ruangan");
    loadData();
  }, [id]);

  const loadData = async () => {
    if (!id) return;

    try {
      const [roomRes, masterDataRes, employeesRes] = await Promise.all([
        roomsApi.getById(parseInt(id)),
        masterDataApi.getMultiple(['service_type', 'room_type', 'patient_class']),
        employeesApi.getAll({ limit: 1000 }),
      ]);

      const room = roomRes.data.data;
      setRoomClass(room.room_class || "");
      setFormData({
        code: room.code,
        name: room.name,
        queue_code: room.queue_code || "",
        service_type: room.service_type || "",
        room_type: room.room_type || "",
        total_floors: room.total_floors || 1,
        tariff_per_day: room.tariff_per_day || 0,
        registration_fee: room.registration_fee || 0,
        facilities: room.facilities || "",
        description: room.description || "",
        has_bed: room.has_bed || false,
        has_schedule: room.has_schedule || false,
        is_active: room.is_active,
        pic_employee_id: room.pic_employee_id || null,
        tariffs: room.tariffs?.map((t: any) => ({
          patient_class: t.patient_class,
          akomodasi: t.akomodasi,
          makan: t.makan,
          perawatan: t.perawatan,
          administrasi: t.administrasi,
          lainnya: t.lainnya,
          is_active: t.is_active,
        })) || [],
      });
      const data = masterDataRes.data.data || {};
      setMasterData(data);
      setEmployees(employeesRes.data.data || []);

      if (data.patient_class && data.patient_class.length > 0) {
        const existingTariffs = room.tariffs || [];
        const mergedTariffs: RoomTariffRequest[] = data.patient_class.map((pc: any) => {
          const existing = existingTariffs.find((t: any) => t.patient_class === pc.code);
          return existing ? {
            patient_class: existing.patient_class,
            akomodasi: existing.akomodasi,
            makan: existing.makan,
            perawatan: existing.perawatan,
            administrasi: existing.administrasi,
            lainnya: existing.lainnya,
            is_active: existing.is_active,
          } : {
            patient_class: pc.code,
            akomodasi: 0,
            makan: 0,
            perawatan: 0,
            administrasi: 0,
            lainnya: 0,
            is_active: true,
          };
        });
        setFormData(prev => ({ ...prev, tariffs: mergedTariffs }));
      }
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data ruangan.",
      });
      navigate("/rooms");
    } finally {
      setLoadingData(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setLoading(true);

    try {
      await roomsApi.update(parseInt(id), {
        name: formData.name,
        queue_code: formData.queue_code,
        service_type: formData.service_type,
        room_type: formData.room_type,
        room_class: roomClass || undefined,
        total_floors: formData.total_floors,
        tariff_per_day: formData.tariff_per_day,
        registration_fee: formData.registration_fee,
        facilities: formData.facilities,
        description: formData.description,
        has_bed: formData.has_bed,
        has_schedule: formData.has_schedule,
        is_active: formData.is_active,
        pic_employee_id: formData.pic_employee_id,
        tariffs: formData.tariffs,
      });

      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Ruangan berhasil diperbarui.",
      });
      navigate("/rooms");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui ruangan.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loadingData) {
    return (
      <PageShell>
        <PageHeader title="Edit Ruangan" description="Memuat data ruangan..." icon={Building2} onBack={() => navigate("/rooms")} />
        <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <div className="p-4 sm:p-5 space-y-3">
            <Skeleton className="h-4 w-40 rounded-none" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Skeleton className="h-9 w-full rounded-none" />
              <Skeleton className="h-9 w-full rounded-none" />
              <Skeleton className="h-9 w-full rounded-none" />
            </div>
          </div>
          <div className="p-4 sm:p-5 space-y-3">
            <Skeleton className="h-4 w-44 rounded-none" />
            <Skeleton className="h-40 w-full rounded-none" />
          </div>
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Edit Ruangan"
        description={formData.name ? `${formData.name} • Kode: ${formData.code}` : "Perbarui detail informasi ruangan"}
        icon={Building2}
        onBack={() => navigate("/rooms")}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <RoomForm
          mode="edit"
          formData={formData}
          masterData={masterData}
          employees={employees}
          saving={loading}
          onChange={setFormData}
          onSubmit={handleSubmit}
        />
      </PageContent>
    </PageShell>
  );
}
