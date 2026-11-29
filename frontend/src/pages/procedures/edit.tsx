import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { setPageTitle } from "@/lib/page-title";
import { proceduresApi, tariffsToRequest, normalizeProcedureType } from "@/lib/api/procedures";
import { masterDataApi } from "@/lib/api/master-data";
import type { CreateProcedureRequest, Procedure, PatientClass, TariffRequest } from "@/lib/api/procedures";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { ProcedureForm, type ProcedureMasterDataState } from "./components/procedure-form";
import { useToast } from "@/hooks/use-toast";
import { Activity } from "lucide-react";

export default function ProcedureEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [masterDataLoading, setMasterDataLoading] = useState(true);
  const [masterData, setMasterData] = useState<ProcedureMasterDataState>({
    procedure_service_type: [],
    procedure_group: [],
    procedure_specialty: [],
    patient_class: [],
    anesthesia_type: [],
  });
  const [procedure, setProcedure] = useState<Procedure | null>(null);
  const [formData, setFormData] = useState<CreateProcedureRequest>({
    code: "",
    name: "",
    description: "",
    procedure_type: "medical",
    inacbg_code: "",
    inacbg_name: "",
    procedure_group: "",
    specialty: "",
    body_system: "",
    icd9cm_code: "",
    icd10pcs_code: "",
    duration: 0,
    requires_anesthesia: false,
    anesthesia_type: "",
    is_emergency: false,
    is_surgical: false,
    service_type: "all",
    is_active: true,
    tariffs: [],
  });

  useEffect(() => {
    setPageTitle(procedure ? `Edit ${procedure.name}` : "Edit Tindakan");
  }, [procedure]);

  useEffect(() => {
    fetchMasterData();
    loadProcedure();
  }, [id]);

  const fetchMasterData = async () => {
    try {
      setMasterDataLoading(true);
      const response = await masterDataApi.getMultiple([
        "procedure_service_type",
        "procedure_group",
        "procedure_specialty",
        "patient_class",
        "anesthesia_type",
      ]);
      setMasterData(response.data.data as unknown as ProcedureMasterDataState);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data master.",
      });
    } finally {
      setMasterDataLoading(false);
    }
  };

  const loadProcedure = async () => {
    if (!id) return;

    setLoading(true);
    try {
      const res = await proceduresApi.getById(Number(id));
      const data = res.data.data;
      setProcedure(data);

      const existingTariffs = data.tariffs ? tariffsToRequest(data.tariffs) : [];

      setFormData({
        code: data.code,
        name: data.name,
        description: data.description || "",
        procedure_type: normalizeProcedureType(data.procedure_type) || "medical",
        inacbg_code: data.inacbg_code || "",
        inacbg_name: data.inacbg_name || "",
        procedure_group: data.procedure_group || "",
        specialty: data.specialty || "",
        body_system: data.body_system || "",
        icd9cm_code: data.icd9cm_code || "",
        icd10pcs_code: data.icd10pcs_code || "",
        duration: data.duration || 0,
        requires_anesthesia: data.requires_anesthesia || false,
        anesthesia_type: data.anesthesia_type || "",
        is_emergency: data.is_emergency || false,
        is_surgical: data.is_surgical || false,
        service_type: data.service_type || "all",
        is_active: data.is_active ?? true,
        tariffs: existingTariffs,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memuat data tindakan.",
      });
      navigate("/procedures");
    } finally {
      setLoading(false);
    }
  };

  // Merge tariffs with master data patient classes when master data is loaded
  useEffect(() => {
    if (masterData.patient_class.length > 0 && formData.tariffs) {
      const mergedTariffs: TariffRequest[] = masterData.patient_class.map((pc) => {
        const existing = formData.tariffs?.find((t) => t.patient_class === pc.code);
        if (existing) return existing;
        return {
          patient_class: pc.code as PatientClass,
          administrasi: 0,
          sarana: 0,
          bhp: 0,
          dokter_operator: 0,
          dokter_anastesi: 0,
          dokter_lainnya: 0,
          penata_anastesi: 0,
          paramedis: 0,
          non_medis: 0,
        };
      });

      if (JSON.stringify(mergedTariffs) !== JSON.stringify(formData.tariffs)) {
        setFormData((prev) => ({ ...prev, tariffs: mergedTariffs }));
      }
    }
  }, [masterData.patient_class, procedure]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;

    setSaving(true);
    try {
      await proceduresApi.update(Number(id), formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Tindakan berhasil diperbarui.",
      });
      navigate("/procedures");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui tindakan.",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateField = (field: keyof CreateProcedureRequest, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const updateTariff = (patientClass: PatientClass, component: string, value: number) => {
    setFormData((prev) => ({
      ...prev,
      tariffs: prev.tariffs?.map((t) =>
        t.patient_class === patientClass ? { ...t, [component]: value } : t
      ),
    }));
  };

  if (loading) {
    return (
      <PageShell>
        <PageHeader
          title="Edit Tindakan"
          description="Memuat data tindakan..."
          icon={Activity}
          onBack={() => navigate("/procedures")}
        />
        <PageContent noPadding className="divide-y divide-neutral-200 dark:divide-neutral-800">
          <div className="p-4 sm:p-5 space-y-3">
            <Skeleton className="h-4 w-36 rounded-none" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Skeleton className="h-9 w-full rounded-none" />
              <Skeleton className="h-9 w-full rounded-none" />
            </div>
            <Skeleton className="h-16 w-full rounded-none" />
          </div>
          <div className="p-4 sm:p-5 space-y-3">
            <Skeleton className="h-4 w-44 rounded-none" />
            <Skeleton className="h-48 w-full rounded-none" />
          </div>
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Edit Tindakan"
        description={procedure ? `${procedure.name} • Kode: ${procedure.code}` : "Edit data tindakan"}
        icon={Activity}
        onBack={() => navigate("/procedures")}
      />
      <PageContent noPadding className="flex-none">
        <ProcedureForm
          formData={formData}
          masterData={masterData}
          masterDataLoading={masterDataLoading}
          saving={saving}
          submitLabel="Simpan Perubahan"
          onGenerateCode={() => updateField("code", `TDK${Date.now().toString().slice(-6)}`)}
          onUpdateField={updateField}
          onUpdateTariff={updateTariff}
          onSubmit={handleSubmit}
        />
      </PageContent>
    </PageShell>
  );
}
