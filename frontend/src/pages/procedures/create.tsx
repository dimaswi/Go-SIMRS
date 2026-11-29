import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { setPageTitle } from "@/lib/page-title";
import { proceduresApi } from "@/lib/api/procedures";
import { masterDataApi } from "@/lib/api/master-data";
import type { CreateProcedureRequest, PatientClass, TariffRequest } from "@/lib/api/procedures";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { ProcedureForm, type ProcedureMasterDataState } from "./components/procedure-form";
import { useToast } from "@/hooks/use-toast";
import { Activity } from "lucide-react";

export default function ProcedureCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [masterDataLoading, setMasterDataLoading] = useState(true);
  const [masterData, setMasterData] = useState<ProcedureMasterDataState>({
    procedure_service_type: [],
    procedure_group: [],
    procedure_specialty: [],
    patient_class: [],
    anesthesia_type: [],
  });
  const generateProcedureCode = () => `TDK${Date.now().toString().slice(-6)}`;

  const [formData, setFormData] = useState<CreateProcedureRequest>({
    code: generateProcedureCode(),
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
    setPageTitle("Tambah Tindakan");
    fetchMasterData();
  }, []);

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
      const data = response.data.data as unknown as ProcedureMasterDataState;
      setMasterData(data);

      // Initialize tariffs based on patient_class master data
      if (data.patient_class && data.patient_class.length > 0) {
        const initialTariffs: TariffRequest[] = data.patient_class.map((pc) => ({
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
        }));
        setFormData((prev) => ({ ...prev, tariffs: initialTariffs }));
      }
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await proceduresApi.create(formData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Tindakan berhasil ditambahkan.",
      });
      navigate("/procedures");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan tindakan.",
      });
    } finally {
      setLoading(false);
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

  return (
    <PageShell>
      <PageHeader
        title="Tambah Tindakan"
        description="Tambah tindakan medis baru beserta tarif per kelas pasien"
        icon={Activity}
        onBack={() => navigate("/procedures")}
      />
      <PageContent noPadding className="flex-none">
        <ProcedureForm
          formData={formData}
          masterData={masterData}
          masterDataLoading={masterDataLoading}
          saving={loading}
          submitLabel="Simpan Tindakan"
          onGenerateCode={() => updateField("code", generateProcedureCode())}
          onUpdateField={updateField}
          onUpdateTariff={updateTariff}
          onSubmit={handleSubmit}
        />
      </PageContent>
    </PageShell>
  );
}
