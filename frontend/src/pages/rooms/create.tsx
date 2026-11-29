import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { roomsApi, masterDataApi, employeesApi, type MasterData, type Employee, type RoomTariffRequest } from "@/lib/api";
import { bpjsApi } from "@/lib/api/bpjs";
import { useToast } from "@/hooks/use-toast";
import { Building2 } from "lucide-react";
import { setPageTitle } from "@/lib/page-title";
import { RoomForm, type RoomFormValues } from "./components/room-form";

export default function RoomCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [masterData, setMasterData] = useState<Record<string, MasterData[]>>({});
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [formData, setFormData] = useState<RoomFormValues>({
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
    setPageTitle("Tambah Ruangan");
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [masterDataRes, employeesRes] = await Promise.all([
        masterDataApi.getMultiple(['service_type', 'room_type', 'patient_class']),
        employeesApi.getAll({ limit: 1000 }),
      ]);
      const data = masterDataRes.data.data || {};
      setMasterData(data);
      setEmployees(employeesRes.data.data || []);

      if (data.patient_class && data.patient_class.length > 0) {
        const initialTariffs: RoomTariffRequest[] = data.patient_class.map((pc: { code: string; name: string }) => ({
          patient_class: pc.code,
          akomodasi: 0,
          makan: 0,
          perawatan: 0,
          administrasi: 0,
          lainnya: 0,
          is_active: true,
        }));
        setFormData(prev => ({ ...prev, tariffs: initialTariffs }));
      }
      try {
        await bpjsApi.aplicareGetRefKelas();
      } catch { /* silent - not critical */ }
    } catch (error) {
      console.error("Failed to load data:", error);
    } finally {
      setLoadingData(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await roomsApi.create({
        name: formData.name,
        queue_code: formData.queue_code,
        service_type: formData.service_type,
        room_type: formData.room_type,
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
        description: "Ruangan berhasil ditambahkan.",
      });
      navigate("/rooms");
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Error!",
        description: err.response?.data?.error || "Gagal menambahkan ruangan.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loadingData) {
    return (
      <PageShell>
        <PageHeader title="Tambah Ruangan" description="Memuat data master..." icon={Building2} onBack={() => navigate("/rooms")} />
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
        title="Tambah Ruangan"
        description="Masukkan detail informasi ruangan baru"
        icon={Building2}
        onBack={() => navigate("/rooms")}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <RoomForm
          mode="create"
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
