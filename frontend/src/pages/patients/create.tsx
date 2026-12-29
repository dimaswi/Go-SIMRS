import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import { DatePickerDropdown } from "@/components/ui/date-picker-dropdown";
import { Checkbox } from "@/components/ui/checkbox";
import { masterDataApi, regionsApi, patientsApi } from "@/lib/api";
import { vclaimApi, type VClaimPeserta } from "@/lib/api/vclaim";
import type {
  PatientRequest,
  MasterData,
  Province,
  Regency,
  District,
  Village,
  BloodType,
  RhesusType,
} from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  Save,
  User,
  Keyboard,
  X,
  CheckCircle2,
  XCircle,
  Search,
} from "lucide-react";

const initialFormData: PatientRequest = {
  nama_lengkap: "",
  jenis_kelamin: "L",
  jenis_jaminan: "Umum",
  kewarganegaraan: "WNI",
};

export default function PatientCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [formData, setFormData] = useState<PatientRequest>(initialFormData);
  const [loading, setLoading] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [sameAddress, setSameAddress] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  // BPJS lookup state
  const [bpjsLoading, setBpjsLoading] = useState(false);
  const [bpjsData, setBpjsData] = useState<VClaimPeserta | null>(null);
  const [bpjsError, setBpjsError] = useState<string | null>(null);
  const [bpjsApplied, setBpjsApplied] = useState(false);

  // Age input state
  const [ageYears, setAgeYears] = useState<string>("");
  const [ageMonths, setAgeMonths] = useState<string>("");
  const [ageDays, setAgeDays] = useState<string>("");

  // Master data state
  const [masterData, setMasterData] = useState<Record<string, MasterData[]>>(
    {},
  );

  // Region data state
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [regencies, setRegencies] = useState<Regency[]>([]);
  const [regenciesKTP, setRegenciesKTP] = useState<Regency[]>([]);
  const [districtsKTP, setDistrictsKTP] = useState<District[]>([]);
  const [villagesKTP, setVillagesKTP] = useState<Village[]>([]);
  const [regenciesDomisili, setRegenciesDomisili] = useState<Regency[]>([]);
  const [districtsDomisili, setDistrictsDomisili] = useState<District[]>([]);
  const [villagesDomisili, setVillagesDomisili] = useState<Village[]>([]);

  useEffect(() => {
    setPageTitle("Registrasi Pasien Baru");
    loadReferenceData();
  }, []);

  // Calculate date of birth from age
  const calculateDOBFromAge = useCallback(
    (years: string, months: string, days: string) => {
      const y = parseInt(years) || 0;
      const m = parseInt(months) || 0;
      const d = parseInt(days) || 0;

      if (y === 0 && m === 0 && d === 0) return;

      const today = new Date();
      const dob = new Date(
        today.getFullYear() - y,
        today.getMonth() - m,
        today.getDate() - d,
      );

      // Format as YYYY-MM-DD
      const dobString = dob.toISOString().split("T")[0];
      setFormData((prev) => ({ ...prev, tanggal_lahir: dobString }));
    },
    [],
  );

  // Calculate age from date of birth
  const calculateAgeFromDOB = useCallback((dob: string | undefined) => {
    if (!dob) {
      setAgeYears("");
      setAgeMonths("");
      setAgeDays("");
      return;
    }

    const birthDate = new Date(dob);
    const today = new Date();

    let years = today.getFullYear() - birthDate.getFullYear();
    let months = today.getMonth() - birthDate.getMonth();
    let days = today.getDate() - birthDate.getDate();

    if (days < 0) {
      months--;
      const lastMonth = new Date(today.getFullYear(), today.getMonth(), 0);
      days += lastMonth.getDate();
    }

    if (months < 0) {
      years--;
      months += 12;
    }

    setAgeYears(years.toString());
    setAgeMonths(months.toString());
    setAgeDays(days.toString());
  }, []);

  // Handle age input change
  const handleAgeChange = (
    type: "years" | "months" | "days",
    value: string,
  ) => {
    const numValue = value.replace(/\D/g, "");

    if (type === "years") {
      setAgeYears(numValue);
      calculateDOBFromAge(numValue, ageMonths, ageDays);
    } else if (type === "months") {
      setAgeMonths(numValue);
      calculateDOBFromAge(ageYears, numValue, ageDays);
    } else {
      setAgeDays(numValue);
      calculateDOBFromAge(ageYears, ageMonths, numValue);
    }
  };

  // Handle DOB change
  const handleDOBChange = (value: string | undefined) => {
    setFormData((prev) => ({ ...prev, tanggal_lahir: value }));
    calculateAgeFromDOB(value);
  };

  // Parse 16-digit NIK locally (gender, DOB, birthplace) without auto-calling BPJS endpoint
  useEffect(() => {
    const nik = formData.nik?.replace(/\D/g, "") || "";
    setBpjsData(null);
    setBpjsError(null);
    setBpjsApplied(false);

    if (nik.length !== 16) {
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const regencyCode = nik.substring(0, 4);
        const dateStr = nik.substring(6, 8);
        const monthStr = nik.substring(8, 10);
        const yearStr = nik.substring(10, 12);
        
        let dateNum = parseInt(dateStr, 10);
        const gender = dateNum > 40 ? "P" : "L";
        if (dateNum > 40) dateNum -= 40;
        
        let yearNum = parseInt(yearStr, 10);
        const currentYear = new Date().getFullYear();
        if (yearNum > (currentYear % 100)) {
          yearNum += 1900;
        } else {
          yearNum += 2000;
        }
        
        const dob = `${yearNum}-${monthStr.padStart(2, '0')}-${String(dateNum).padStart(2, '0')}`;

        // Get Tempat Lahir from API
        let tempatLahir = "";
        try {
          const regencyRes = await regionsApi.getRegency(regencyCode);
          if (regencyRes.data?.data?.name) {
            tempatLahir = regencyRes.data.data.name; // MUST match exact DB string
          }
        } catch (e) {
          // Ignore regency fetch error
        }

        setFormData((prev) => ({
          ...prev,
          jenis_kelamin: gender as any,
          tanggal_lahir: dob,
          tempat_lahir: tempatLahir || prev.tempat_lahir,
        }));
        
        calculateAgeFromDOB(dob);
      } catch (e) {
        console.error("Failed to parse NIK:", e);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [formData.nik]);

  // Manual BPJS lookup when NIK search button is clicked
  const handleLookupBpjsByNik = useCallback(async () => {
    const nik = formData.nik?.replace(/\D/g, "") || "";
    if (nik.length !== 16) {
      toast({
        variant: "destructive",
        title: "NIK Tidak Valid",
        description: "Masukkan 16 digit NIK terlebih dahulu untuk mencari data BPJS",
      });
      return;
    }

    setBpjsLoading(true);
    setBpjsError(null);
    setBpjsData(null);
    setBpjsApplied(false);

    try {
      const today = new Date().toISOString().split("T")[0];
      const res = await vclaimApi.getPesertaByNIK(nik, today);
      const peserta = res.data.data;
      if (peserta) {
        setBpjsData(peserta);
      } else {
        setBpjsError("Data peserta tidak ditemukan di BPJS");
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || "Gagal mengambil data BPJS";
      setBpjsError(msg);
    } finally {
      setBpjsLoading(false);
    }
  }, [formData.nik, toast]);

  // Apply BPJS data to form
  const applyBpjsData = useCallback(() => {
    if (!bpjsData) return;

    const kelasMap: Record<string, string> = { "1": "Kelas 1", "2": "Kelas 2", "3": "Kelas 3" };

    setFormData((prev) => ({
      ...prev,
      nama_lengkap: bpjsData.nama || prev.nama_lengkap || "",
      jenis_kelamin: bpjsData.sex === "P" ? "P" : "L",
      tanggal_lahir: bpjsData.tglLahir || prev.tanggal_lahir || "",
      jenis_jaminan: "BPJS" as any,
      no_bpjs: bpjsData.noKartu || "",
      kelas_bpjs: kelasMap[bpjsData.hakKelas?.kode] || bpjsData.hakKelas?.keterangan || "",
      faskes_tingkat_1: bpjsData.provUmum?.nmProvider || "",
      no_telepon: bpjsData.mr?.noTelepon || prev.no_telepon || "",
    }));

    // Sync age display
    if (bpjsData.tglLahir) {
      calculateAgeFromDOB(bpjsData.tglLahir);
    }

    setBpjsApplied(true);
    toast({
      variant: "success",
      title: "Data BPJS diterapkan",
      description: `Data peserta ${bpjsData.nama} berhasil diisi ke form`,
    });
  }, [bpjsData, formData.tanggal_lahir, calculateAgeFromDOB, toast]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key.toLowerCase()) {
          case "s":
            e.preventDefault();
            handleSubmit();
            break;
          case "b":
            e.preventDefault();
            navigate("/patients");
            break;
          case "/":
            e.preventDefault();
            setShowShortcuts((prev) => !prev);
            break;
        }
      }

      if (e.key === "Escape") {
        if (showShortcuts) {
          setShowShortcuts(false);
        } else {
          navigate("/patients");
        }
      }

      // F1 for help
      if (e.key === "F1") {
        e.preventDefault();
        setShowShortcuts(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, showShortcuts]);

  const loadReferenceData = async () => {
    setLoadingMaster(true);
    try {
      const [masterDataRes, provincesRes, allRegenciesRes] = await Promise.all([
        masterDataApi.getMultiple([
          "gender",
          "religion",
          "marital_status",
          "education_level",
          "occupation",
          "relationship",
          "blood_type",
          "rhesus_type",
          "insurance_type",
          "bpjs_class",
        ]),
        regionsApi.getProvinces(),
        regionsApi.getAllRegencies(),
      ]);

      const loadedProvinces = provincesRes.data.data || [];
      const loadedRegencies = allRegenciesRes.data.data || [];
      const md = masterDataRes.data.data || {};
      setMasterData(md);
      setProvinces(loadedProvinces);
      setRegencies(loadedRegencies);

      // Auto-fill defaults for Jawa Timur & Bojonegoro
      const defaultProvince = loadedProvinces.find((p: any) => p.name === "JAWA TIMUR");
      let defaultProvName = "";
      let defaultKotaName = "";
      
      if (defaultProvince) {
        defaultProvName = defaultProvince.name;
        try {
          const resRegencies = await regionsApi.getRegencies(defaultProvince.id);
          const ktpRegencies = resRegencies.data.data || [];
          setRegenciesKTP(ktpRegencies);
          
          const defaultRegency = ktpRegencies.find((r: any) => r.name === "KABUPATEN BOJONEGORO" || r.name === "KAB. BOJONEGORO");
          if (defaultRegency) {
            defaultKotaName = defaultRegency.name;
            const resDistricts = await regionsApi.getDistricts(defaultRegency.id);
            setDistrictsKTP(resDistricts.data.data || []);
          }
        } catch (err) {
          console.error("Failed to load default regions:", err);
        }
      }
      
      const defaultBlood = (md.blood_type?.find((b: any) => b.name.toLowerCase() === "tidak diketahui")?.name || "Tidak Diketahui") as BloodType;
      const defaultRhesus = (md.rhesus_type?.find((r: any) => r.name.toLowerCase() === "tidak diketahui")?.name || "Tidak Diketahui") as RhesusType;

      setFormData(prev => ({
        ...prev,
        provinsi_ktp: prev.provinsi_ktp || defaultProvName,
        kota_ktp: prev.kota_ktp || defaultKotaName,
        golongan_darah: prev.golongan_darah || defaultBlood,
        rhesus: prev.rhesus || defaultRhesus,
      }));
    } catch (error) {
      console.error("Failed to load reference data:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data referensi",
      });
    } finally {
      setLoadingMaster(false);
    }
  };

  // Convert master data to combobox options
  const toOptions = (data: MasterData[] | undefined) => {
    if (!data) return [];
    return data.map((item) => ({
      value: item.name,
      label: item.name,
    }));
  };

  // Convert regions to combobox options (store region name, not numeric BPS ID)
  const toRegionOptions = (
    data: { id: string; name: string }[] | undefined,
  ) => {
    if (!data) return [];
    return data.map((item) => ({
      value: item.name,
      label: item.name,
    }));
  };

  // Handle province change for KTP
  const handleProvinceKTPChange = async (value: string) => {
    setFormData({
      ...formData,
      provinsi_ktp: value,
      kota_ktp: "",
      kecamatan_ktp: "",
      kelurahan_ktp: "",
    });
    setDistrictsKTP([]);
    setVillagesKTP([]);
    const province = provinces.find((p) => p.name === value || p.id === value);
    if (province) {
      try {
        const res = await regionsApi.getRegencies(province.id);
        setRegenciesKTP(res.data.data || []);
      } catch (error) {
        console.error("Failed to load regencies:", error);
      }
    }
  };

  // Handle regency change for KTP
  const handleRegencyKTPChange = async (value: string) => {
    setFormData({
      ...formData,
      kota_ktp: value,
      kecamatan_ktp: "",
      kelurahan_ktp: "",
    });
    setVillagesKTP([]);
    const regency = regenciesKTP.find((r) => r.name === value || r.id === value);
    if (regency) {
      try {
        const res = await regionsApi.getDistricts(regency.id);
        setDistrictsKTP(res.data.data || []);
      } catch (error) {
        console.error("Failed to load districts:", error);
      }
    }
  };

  // Handle district change for KTP
  const handleDistrictKTPChange = async (value: string) => {
    setFormData({ ...formData, kecamatan_ktp: value, kelurahan_ktp: "" });
    const district = districtsKTP.find((d) => d.name === value || d.id === value);
    if (district) {
      try {
        const res = await regionsApi.getVillages(district.id);
        setVillagesKTP(res.data.data || []);
      } catch (error) {
        console.error("Failed to load villages:", error);
      }
    }
  };

  // Handle province change for Domisili
  const handleProvinceDomisiliChange = async (value: string) => {
    setFormData({
      ...formData,
      provinsi_domisili: value,
      kota_domisili: "",
      kecamatan_domisili: "",
      kelurahan_domisili: "",
    });
    setDistrictsDomisili([]);
    setVillagesDomisili([]);
    const province = provinces.find((p) => p.name === value || p.id === value);
    if (province) {
      try {
        const res = await regionsApi.getRegencies(province.id);
        setRegenciesDomisili(res.data.data || []);
      } catch (error) {
        console.error("Failed to load regencies:", error);
      }
    }
  };

  // Handle regency change for Domisili
  const handleRegencyDomisiliChange = async (value: string) => {
    setFormData({
      ...formData,
      kota_domisili: value,
      kecamatan_domisili: "",
      kelurahan_domisili: "",
    });
    setVillagesDomisili([]);
    const regency = regenciesDomisili.find((r) => r.name === value || r.id === value);
    if (regency) {
      try {
        const res = await regionsApi.getDistricts(regency.id);
        setDistrictsDomisili(res.data.data || []);
      } catch (error) {
        console.error("Failed to load districts:", error);
      }
    }
  };

  // Handle district change for Domisili
  const handleDistrictDomisiliChange = async (value: string) => {
    setFormData({
      ...formData,
      kecamatan_domisili: value,
      kelurahan_domisili: "",
    });
    const district = districtsDomisili.find((d) => d.name === value || d.id === value);
    if (district) {
      try {
        const res = await regionsApi.getVillages(district.id);
        setVillagesDomisili(res.data.data || []);
      } catch (error) {
        console.error("Failed to load villages:", error);
      }
    }
  };

  // Copy KTP address to Domisili
  useEffect(() => {
    if (sameAddress) {
      setFormData((prev) => ({
        ...prev,
        alamat_domisili: prev.alamat_ktp,
        rt_domisili: prev.rt_ktp,
        rw_domisili: prev.rw_ktp,
        kelurahan_domisili: prev.kelurahan_ktp,
        kecamatan_domisili: prev.kecamatan_ktp,
        kota_domisili: prev.kota_ktp,
        provinsi_domisili: prev.provinsi_ktp,
        kode_pos_domisili: prev.kode_pos_ktp,
      }));
      setRegenciesDomisili(regenciesKTP);
      setDistrictsDomisili(districtsKTP);
      setVillagesDomisili(villagesKTP);
    }
  }, [sameAddress, regenciesKTP, districtsKTP, villagesKTP]);

  const handleSubmit = async () => {
    if (!formData.nama_lengkap) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Nama lengkap wajib diisi",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await patientsApi.create(formData);
      toast({
        variant: "success",
        title: "Berhasil",
        description: "Pasien berhasil didaftarkan",
      });
      const newPatientId = (response as any)?.data?.id || (response as any)?.id;
      if (newPatientId) {
        navigate(`/patient-search/${newPatientId}`);
      } else {
        navigate("/patient-search");
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.error || "Gagal mendaftarkan pasien",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Options from master data
  const genderOptions = toOptions(masterData.gender);
  const bloodTypeOptions = toOptions(masterData.blood_type);
  const rhesusOptions = toOptions(masterData.rhesus_type);
  const religionOptions = toOptions(masterData.religion);
  const maritalOptions = toOptions(masterData.marital_status);
  const educationOptions = toOptions(masterData.education_level);
  const occupationOptions = toOptions(masterData.occupation);
  const relationshipOptions = toOptions(masterData.relationship);
  const insuranceOptions = toOptions(masterData.insurance_type);
  const bpjsClassOptions = toOptions(masterData.bpjs_class);

  // Region options
  const provinceOptions = toRegionOptions(provinces);
  const regenciesOptions = toRegionOptions(regencies);
  const regencyKTPOptions = toRegionOptions(regenciesKTP);
  const districtKTPOptions = toRegionOptions(districtsKTP);
  const villageKTPOptions = toRegionOptions(villagesKTP);
  const regencyDomisiliOptions = toRegionOptions(regenciesDomisili);
  const districtDomisiliOptions = toRegionOptions(districtsDomisili);
  const villageDomisiliOptions = toRegionOptions(villagesDomisili);

  if (loadingMaster) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="bg-[var(--canvas)] rounded-[8px] border border-[var(--line)] shadow-xl p-5 max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Keyboard className="h-5 w-5 text-primary" />
                <h3 className="text-lg font-semibold">Keyboard Shortcuts</h3>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowShortcuts(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 border-b">
                <span className="text-sm">Simpan Data Pasien</span>
                <div className="flex gap-1">
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    Ctrl
                  </kbd>
                  <span className="text-muted-foreground">+</span>
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    S
                  </kbd>
                </div>
              </div>
              <div className="flex items-center justify-between py-2 border-b">
                <span className="text-sm">Kembali ke Daftar</span>
                <div className="flex gap-1">
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    Ctrl
                  </kbd>
                  <span className="text-muted-foreground">+</span>
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    B
                  </kbd>
                </div>
              </div>
              <div className="flex items-center justify-between py-2 border-b">
                <span className="text-sm">Batal / Tutup</span>
                <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                  Esc
                </kbd>
              </div>
              <div className="flex items-center justify-between py-2 border-b">
                <span className="text-sm">Tampilkan Shortcuts</span>
                <div className="flex gap-1">
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    F1
                  </kbd>
                  <span className="text-muted-foreground">atau</span>
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    Ctrl
                  </kbd>
                  <span className="text-muted-foreground">+</span>
                  <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                    /
                  </kbd>
                </div>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-sm">Pindah Field</span>
                <kbd className="px-2 py-1 bg-muted rounded text-xs font-mono">
                  Tab
                </kbd>
              </div>
            </div>
          </div>
        </div>
      )}

          <PageHeader
            title="Registrasi Pasien Baru"
            description="Isi data pasien sesuai dengan standar Kemenkes RI"
            icon={User}
            onBack={() => window.history.back()}
            actions={
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowShortcuts(true)}
                  className="h-8 rounded-[5px] px-3 text-xs text-[var(--ink-3)]"
                  tabIndex={-1}
                >
                  <Keyboard className="h-3.5 w-3.5 mr-1.5" />
                  <span className="hidden sm:inline">Shortcuts</span>
                  <kbd className="ml-2 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 text-[10px] font-mono hidden sm:inline">
                    F1
                  </kbd>
                </Button>
              </div>
            }
          />

          <PageContent noPadding className="flex-none min-w-0">
            <form
              ref={formRef}
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmit();
              }}
            >
              <div className="divide-y divide-[var(--line)]">
                {/* Section: Identitas */}
                <section className="p-5 space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Data Identitas
                    </h2>
                    <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                      Identitas kependudukan utama pasien sesuai KTP / KK dan integrasi pengecekan kepesertaan BPJS.
                    </p>
                  </div>
                  <div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="space-y-1">
                        <Label htmlFor="nik">
                          NIK
                        </Label>
                        <div className="flex items-stretch">
                          <Input
                            id="nik"
                            placeholder="16 digit NIK"
                            maxLength={16}
                            value={formData.nik || ""}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                nik: e.target.value.replace(/\D/g, ""),
                              })
                            }
                            className="h-8 flex-1 font-mono text-xs rounded-l-[5px] rounded-r-none border-r-0"
                            tabIndex={1}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={handleLookupBpjsByNik}
                            disabled={bpjsLoading || (formData.nik?.replace(/\D/g, "").length || 0) !== 16}
                            title="Cari data peserta BPJS berdasarkan NIK"
                            className="h-8 w-8 shrink-0 rounded-l-none rounded-r-[5px] bg-[var(--canvas)]"
                          >
                            {bpjsLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Search className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>

                        {/* BPJS Lookup Result */}
                        {bpjsData && !bpjsApplied && (
                          <div className="mt-2 rounded-[6px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] p-3 space-y-2">
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-2">
                                <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-sm font-semibold text-green-800">Peserta BPJS Ditemukan</p>
                                  <p className="text-xs text-green-700 mt-0.5">
                                    {bpjsData.nama} &middot; {bpjsData.noKartu} &middot; {bpjsData.statusPeserta?.keterangan}
                                  </p>
                                  <p className="text-xs text-green-600 mt-0.5">
                                    Kelas {bpjsData.hakKelas?.keterangan} &middot; {bpjsData.jenisPeserta?.keterangan} &middot; {bpjsData.provUmum?.nmProvider || "-"}
                                  </p>
                                </div>
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className="w-full h-8 text-xs bg-green-600 hover:bg-green-700"
                              onClick={applyBpjsData}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                              Terapkan Data BPJS ke Form
                            </Button>
                          </div>
                        )}
                        {bpjsApplied && bpjsData && (
                          <div className="mt-2 flex items-center gap-1.5 text-xs text-green-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Data BPJS {bpjsData.nama} telah diterapkan
                          </div>
                        )}
                        {bpjsError && (formData.nik?.length === 16) && (
                          <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-600">
                            <XCircle className="h-3.5 w-3.5" />
                            {bpjsError}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="nama_lengkap" className="text-xs font-medium">
                          Nama Lengkap *
                        </Label>
                        <Input
                          id="nama_lengkap"
                          placeholder="Nama sesuai KTP/Akta"
                          value={formData.nama_lengkap}
                          onChange={(e) =>
                            setFormData({ ...formData, nama_lengkap: e.target.value })
                          }
                          required
                          className="h-9 text-sm border-destructive"
                          tabIndex={2}
                          autoFocus
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="nama_panggilan"
                          className="text-xs font-medium"
                        >
                          Nama Panggilan
                        </Label>
                        <Input
                          id="nama_panggilan"
                          placeholder="Nama panggilan"
                          value={formData.nama_panggilan || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              nama_panggilan: e.target.value,
                            })
                          }
                          className="h-9 text-sm"
                          tabIndex={3}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Jenis Kelamin *</Label>
                        <Combobox
                          options={genderOptions}
                          value={
                            formData.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"
                          }
                          onValueChange={(value) =>
                            setFormData({
                              ...formData,
                              jenis_kelamin: value === "Laki-laki" ? "L" : "P",
                            })
                          }
                          placeholder="Pilih jenis kelamin"
                          className="h-9 [&>button]:border-destructive"
                          tabIndex={4}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Tempat Lahir *</Label>
                        <Combobox
                          options={regenciesOptions}
                          value={formData.tempat_lahir || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, tempat_lahir: value })
                          }
                          placeholder="Pilih kabupaten/kota"
                          searchPlaceholder="Cari kabupaten/kota..."
                          className="h-9 [&>button]:border-destructive"
                          tabIndex={5}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Tanggal Lahir *</Label>
                        <Input
                          type="date"
                          max={new Date().toISOString().split("T")[0]}
                          value={formData.tanggal_lahir ? formData.tanggal_lahir.split("T")[0] : ""}
                          onChange={(e) => handleDOBChange(e.target.value)}
                          className="h-9 text-sm border-destructive"
                          tabIndex={6}
                        />
                      </div>

                      {/* Age Input Fields */}
                      <div className="space-y-2 lg:col-span-1">
                        <Label className="text-xs font-medium">
                          Umur (auto-hitung tanggal lahir)
                        </Label>
                        <div className="flex gap-2">
                          <div className="flex-1">
                            <div className="relative">
                              <Input
                                placeholder="0"
                                value={ageYears}
                                onChange={(e) =>
                                  handleAgeChange("years", e.target.value)
                                }
                                className="h-9 text-sm pr-12"
                                tabIndex={9}
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                Thn
                              </span>
                            </div>
                          </div>
                          <div className="flex-1">
                            <div className="relative">
                              <Input
                                placeholder="0"
                                value={ageMonths}
                                onChange={(e) =>
                                  handleAgeChange("months", e.target.value)
                                }
                                className="h-9 text-sm pr-10"
                                tabIndex={10}
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                Bln
                              </span>
                            </div>
                          </div>
                          <div className="flex-1">
                            <div className="relative">
                              <Input
                                placeholder="0"
                                value={ageDays}
                                onChange={(e) =>
                                  handleAgeChange("days", e.target.value)
                                }
                                className="h-9 text-sm pr-10"
                                tabIndex={11}
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                Hari
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Golongan Darah</Label>
                        <Combobox
                          options={bloodTypeOptions}
                          value={formData.golongan_darah || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, golongan_darah: value as any })
                          }
                          placeholder="Pilih golongan darah"
                          className="h-9 [&>button]:border-blue-500 [&>button]:text-blue-700"
                          tabIndex={12}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Rhesus</Label>
                        <Combobox
                          options={rhesusOptions}
                          value={formData.rhesus || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, rhesus: value as any })
                          }
                          placeholder="Pilih rhesus"
                          className="h-9 [&>button]:border-blue-500 [&>button]:text-blue-700"
                          tabIndex={13}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Agama *</Label>
                        <Combobox
                          options={religionOptions}
                          value={formData.agama || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, agama: value })
                          }
                          placeholder="Pilih agama"
                          className="h-9 [&>button]:border-destructive"
                          tabIndex={14}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Status Perkawinan
                        </Label>
                        <Combobox
                          options={maritalOptions}
                          value={formData.status_perkawinan || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, status_perkawinan: value })
                          }
                          placeholder="Pilih status"
                          className="h-9"
                          tabIndex={15}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Pendidikan Terakhir
                        </Label>
                        <Combobox
                          options={educationOptions}
                          value={formData.pendidikan_terakhir || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, pendidikan_terakhir: value })
                          }
                          placeholder="Pilih pendidikan"
                          className="h-9"
                          tabIndex={16}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Pekerjaan</Label>
                        <Combobox
                          options={occupationOptions}
                          value={formData.pekerjaan || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, pekerjaan: value })
                          }
                          placeholder="Pilih pekerjaan"
                          className="h-9"
                          tabIndex={17}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="kewarganegaraan"
                          className="text-xs font-medium"
                        >
                          Kewarganegaraan
                        </Label>
                        <Input
                          id="kewarganegaraan"
                          placeholder="WNI / WNA"
                          value={formData.kewarganegaraan || "WNI"}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              kewarganegaraan: e.target.value,
                            })
                          }
                          className="h-9 text-sm"
                          tabIndex={18}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="suku" className="text-xs font-medium">
                          Suku / Etnis
                        </Label>
                        <Input
                          id="suku"
                          placeholder="Suku / Etnis"
                          value={formData.suku || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, suku: e.target.value })
                          }
                          className="h-9 text-sm"
                          tabIndex={19}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="bahasa" className="text-xs font-medium">
                          Bahasa yang Dikuasai
                        </Label>
                        <Input
                          id="bahasa"
                          placeholder="Indonesia, Jawa, dll"
                          value={formData.bahasa || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, bahasa: e.target.value })
                          }
                          className="h-9 text-sm"
                          tabIndex={20}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section: Alamat KTP */}
                <section className="p-5 space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Alamat KTP
                    </h2>
                    <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                      Alamat resmi sesuai Kartu Tanda Penduduk beserta wilayah administratif (Provinsi hingga Kelurahan).
                    </p>
                  </div>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label htmlFor="alamat_ktp" className="text-xs font-medium">
                        Alamat Lengkap *
                      </Label>
                      <Textarea
                        id="alamat_ktp"
                        placeholder="Jalan, Nomor Rumah, Gang, dll"
                        value={formData.alamat_ktp || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, alamat_ktp: e.target.value })
                        }
                        className="text-sm border-destructive"
                        tabIndex={21}
                      />
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="space-y-1">
                        <Label htmlFor="rt_ktp" className="text-xs font-medium">
                          RT *
                        </Label>
                        <Input
                          id="rt_ktp"
                          placeholder="Contoh: 001"
                          maxLength={5}
                          value={formData.rt_ktp || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, rt_ktp: e.target.value })
                          }
                          className="h-9 text-sm border-destructive"
                          tabIndex={22}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="rw_ktp" className="text-xs font-medium">
                          RW *
                        </Label>
                        <Input
                          id="rw_ktp"
                          placeholder="Contoh: 001"
                          maxLength={5}
                          value={formData.rw_ktp || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, rw_ktp: e.target.value })
                          }
                          className="h-9 text-sm border-destructive"
                          tabIndex={23}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Provinsi *</Label>
                        <Combobox
                          options={provinceOptions}
                          value={formData.provinsi_ktp || ""}
                          onValueChange={handleProvinceKTPChange}
                          placeholder="Pilih provinsi"
                          searchPlaceholder="Cari provinsi..."
                          className="h-9 [&>button]:border-blue-500 [&>button]:text-blue-700"
                          tabIndex={24}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Kota/Kabupaten *
                        </Label>
                        <Combobox
                          options={regencyKTPOptions}
                          value={formData.kota_ktp || ""}
                          onValueChange={handleRegencyKTPChange}
                          placeholder="Pilih kota/kabupaten"
                          searchPlaceholder="Cari kota..."
                          className="h-9 [&>button]:border-blue-500 [&>button]:text-blue-700"
                          tabIndex={25}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Kecamatan *</Label>
                        <Combobox
                          options={districtKTPOptions}
                          value={formData.kecamatan_ktp || ""}
                          onValueChange={handleDistrictKTPChange}
                          placeholder="Pilih kecamatan"
                          searchPlaceholder="Cari kecamatan..."
                          disabled={!formData.kota_ktp}
                          className="h-9 [&>button]:border-destructive"
                          tabIndex={26}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Kelurahan/Desa *
                        </Label>
                        <Combobox
                          options={villageKTPOptions}
                          value={formData.kelurahan_ktp || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, kelurahan_ktp: value })
                          }
                          placeholder="Pilih kelurahan"
                          searchPlaceholder="Cari kelurahan..."
                          disabled={!formData.kecamatan_ktp}
                          className="h-9 [&>button]:border-destructive"
                          tabIndex={27}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="kode_pos_ktp"
                          className="text-xs font-medium"
                        >
                          Kode Pos *
                        </Label>
                        <Input
                          id="kode_pos_ktp"
                          placeholder="Contoh: 62119"
                          maxLength={10}
                          value={formData.kode_pos_ktp || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              kode_pos_ktp: e.target.value,
                            })
                          }
                          className="h-9 text-sm border-destructive"
                          tabIndex={28}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section: Alamat Domisili */}
                <section className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                        Alamat Domisili
                      </h2>
                      <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                        Alamat tempat tinggal saat ini untuk keperluan korespondensi dan tindak lanjut medis.
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="same_address"
                        checked={sameAddress}
                        onCheckedChange={(checked) =>
                          setSameAddress(checked === true)
                        }
                      />
                      <Label
                        htmlFor="same_address"
                        className="text-[10px] uppercase tracking-[0.1em] cursor-pointer"
                      >
                        Sama dengan KTP
                      </Label>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label
                        htmlFor="alamat_domisili"
                        className="text-xs font-medium"
                      >
                        Alamat Lengkap
                      </Label>
                      <Textarea
                        id="alamat_domisili"
                        placeholder="Jalan, Nomor Rumah, Gang, dll"
                        value={formData.alamat_domisili || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            alamat_domisili: e.target.value,
                          })
                        }
                        disabled={sameAddress}
                        className="text-sm"
                        tabIndex={29}
                      />
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="space-y-1">
                        <Label
                          htmlFor="rt_domisili"
                          className="text-xs font-medium"
                        >
                          RT
                        </Label>
                        <Input
                          id="rt_domisili"
                          placeholder="001"
                          maxLength={5}
                          value={formData.rt_domisili || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              rt_domisili: e.target.value,
                            })
                          }
                          disabled={sameAddress}
                          className="h-9 text-sm"
                          tabIndex={30}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="rw_domisili"
                          className="text-xs font-medium"
                        >
                          RW
                        </Label>
                        <Input
                          id="rw_domisili"
                          placeholder="001"
                          maxLength={5}
                          value={formData.rw_domisili || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              rw_domisili: e.target.value,
                            })
                          }
                          disabled={sameAddress}
                          className="h-9 text-sm"
                          tabIndex={31}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Provinsi</Label>
                        <Combobox
                          options={provinceOptions}
                          value={formData.provinsi_domisili || ""}
                          onValueChange={handleProvinceDomisiliChange}
                          placeholder="Pilih provinsi"
                          searchPlaceholder="Cari provinsi..."
                          disabled={sameAddress}
                          className="h-9"
                          tabIndex={32}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Kota/Kabupaten
                        </Label>
                        <Combobox
                          options={regencyDomisiliOptions}
                          value={formData.kota_domisili || ""}
                          onValueChange={handleRegencyDomisiliChange}
                          placeholder="Pilih kota/kabupaten"
                          searchPlaceholder="Cari kota..."
                          disabled={sameAddress || !formData.provinsi_domisili}
                          className="h-9"
                          tabIndex={33}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Kecamatan</Label>
                        <Combobox
                          options={districtDomisiliOptions}
                          value={formData.kecamatan_domisili || ""}
                          onValueChange={handleDistrictDomisiliChange}
                          placeholder="Pilih kecamatan"
                          searchPlaceholder="Cari kecamatan..."
                          disabled={sameAddress || !formData.kota_domisili}
                          className="h-9"
                          tabIndex={34}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Kelurahan/Desa
                        </Label>
                        <Combobox
                          options={villageDomisiliOptions}
                          value={formData.kelurahan_domisili || ""}
                          onValueChange={(value) =>
                            setFormData({ ...formData, kelurahan_domisili: value })
                          }
                          placeholder="Pilih kelurahan"
                          searchPlaceholder="Cari kelurahan..."
                          disabled={sameAddress || !formData.kecamatan_domisili}
                          className="h-9"
                          tabIndex={35}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="kode_pos_domisili"
                          className="text-xs font-medium"
                        >
                          Kode Pos
                        </Label>
                        <Input
                          id="kode_pos_domisili"
                          placeholder="12345"
                          maxLength={10}
                          value={formData.kode_pos_domisili || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              kode_pos_domisili: e.target.value,
                            })
                          }
                          disabled={sameAddress}
                          className="h-9 text-sm"
                          tabIndex={36}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section: Kontak */}
                <section className="p-5 space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Data Kontak
                    </h2>
                    <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                      Nomor telepon aktif, HP / WhatsApp, dan email pasien yang dapat dihubungi.
                    </p>
                  </div>
                  <div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="space-y-1">
                        <Label htmlFor="no_telepon" className="text-xs font-medium">
                          Nomor Telepon Rumah
                        </Label>
                        <Input
                          id="no_telepon"
                          placeholder="021-xxxxxxx"
                          value={formData.no_telepon || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, no_telepon: e.target.value })
                          }
                          className="h-9 text-sm"
                          tabIndex={37}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="no_hp" className="text-xs font-medium">
                          Nomor HP *
                        </Label>
                        <Input
                          id="no_hp"
                          placeholder="08xxxxxxxxxx"
                          value={formData.no_hp || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, no_hp: e.target.value })
                          }
                          className="h-9 text-sm border-destructive"
                          tabIndex={38}
                        />
                        <p className="text-[10px] text-destructive mt-1">Wajib diisi minimal 1</p>
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="no_hp_alternatif"
                          className="text-xs font-medium"
                        >
                          Nomor HP Alternatif
                        </Label>
                        <Input
                          id="no_hp_alternatif"
                          placeholder="08xxxxxxxxxx"
                          value={formData.no_hp_alternatif || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              no_hp_alternatif: e.target.value,
                            })
                          }
                          className="h-9 text-sm"
                          tabIndex={39}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="email" className="text-xs font-medium">
                          Email
                        </Label>
                        <Input
                          id="email"
                          type="email"
                          placeholder="email@example.com"
                          value={formData.email || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, email: e.target.value })
                          }
                          className="h-9 text-sm"
                          tabIndex={40}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section: Keluarga */}
                <section className="p-5 space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Data Penanggung Jawab
                    </h2>
                    <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                      Identitas keluarga atau penanggung jawab pasien untuk kontak darurat dan administrasi rawat inap.
                    </p>
                  </div>
                  <div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      <div className="space-y-1">
                        <Label
                          htmlFor="nama_penanggung_jawab"
                          className="text-xs font-medium"
                        >
                          Nama Penanggung Jawab *
                        </Label>
                        <Input
                          id="nama_penanggung_jawab"
                          placeholder="Nama lengkap"
                          value={formData.nama_penanggung_jawab || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              nama_penanggung_jawab: e.target.value,
                            })
                          }
                          className="h-9 text-sm border-destructive"
                          tabIndex={41}
                        />
                        <p className="text-[10px] text-destructive mt-1">Wajib diisi</p>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Hubungan dengan Pasien *
                        </Label>
                        <Combobox
                          options={relationshipOptions}
                          value={formData.hubungan_penanggung_jawab || ""}
                          onValueChange={(value) =>
                            setFormData({
                              ...formData,
                              hubungan_penanggung_jawab: value,
                            })
                          }
                          placeholder="Pilih hubungan"
                          className="h-9 [&>button]:border-destructive"
                          tabIndex={42}
                        />
                        <p className="text-[10px] text-destructive mt-1">Wajib diisi</p>
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="nik_penanggung_jawab"
                          className="text-xs font-medium"
                        >
                          NIK Penanggung Jawab
                        </Label>
                        <Input
                          id="nik_penanggung_jawab"
                          placeholder="16 digit NIK"
                          maxLength={16}
                          value={formData.nik_penanggung_jawab || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              nik_penanggung_jawab: e.target.value.replace(/\D/g, ""),
                            })
                          }
                          className="h-9 text-sm"
                          tabIndex={43}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="telepon_penanggung_jawab"
                          className="text-xs font-medium"
                        >
                          Telepon Penanggung Jawab
                        </Label>
                        <Input
                          id="telepon_penanggung_jawab"
                          placeholder="08xxxxxxxxxx"
                          value={formData.telepon_penanggung_jawab || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              telepon_penanggung_jawab: e.target.value,
                            })
                          }
                          className="h-9 text-sm"
                          tabIndex={44}
                        />
                      </div>

                      <div className="md:col-span-2 space-y-2">
                        <Label
                          htmlFor="alamat_penanggung_jawab"
                          className="text-xs font-medium"
                        >
                          Alamat Penanggung Jawab
                        </Label>
                        <Textarea
                          id="alamat_penanggung_jawab"
                          placeholder="Alamat lengkap"
                          value={formData.alamat_penanggung_jawab || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              alamat_penanggung_jawab: e.target.value,
                            })
                          }
                          className="text-sm"
                          tabIndex={45}
                        />
                      </div>
                    </div>

                    {/* Data Orang Tua */}
                    <div className="mt-6">
                      <h4 className="text-xs font-semibold text-muted-foreground mb-4">
                        DATA ORANG TUA (UNTUK PASIEN ANAK)
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-3">
                          <h5 className="text-xs font-semibold">Data Ayah</h5>
                          <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1">
                              <Label
                                htmlFor="nama_ayah"
                                className="text-xs font-medium"
                              >
                                Nama Ayah
                              </Label>
                              <Input
                                id="nama_ayah"
                                placeholder="Nama lengkap ayah"
                                value={formData.nama_ayah || ""}
                                onChange={(e) =>
                                  setFormData({
                                    ...formData,
                                    nama_ayah: e.target.value,
                                  })
                                }
                                className="h-9 text-sm"
                                tabIndex={46}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label
                                htmlFor="nik_ayah"
                                className="text-xs font-medium"
                              >
                                NIK Ayah
                              </Label>
                              <Input
                                id="nik_ayah"
                                placeholder="16 digit NIK"
                                maxLength={16}
                                value={formData.nik_ayah || ""}
                                onChange={(e) =>
                                  setFormData({
                                    ...formData,
                                    nik_ayah: e.target.value.replace(/\D/g, ""),
                                  })
                                }
                                className="h-9 text-sm"
                                tabIndex={47}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs font-medium">
                                Pekerjaan Ayah
                              </Label>
                              <Combobox
                                options={occupationOptions}
                                value={formData.pekerjaan_ayah || ""}
                                onValueChange={(value) =>
                                  setFormData({ ...formData, pekerjaan_ayah: value })
                                }
                                placeholder="Pilih pekerjaan"
                                className="h-9"
                                tabIndex={48}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <h5 className="text-xs font-semibold">Data Ibu</h5>
                          <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1">
                              <Label
                                htmlFor="nama_ibu"
                                className="text-xs font-medium"
                              >
                                Nama Ibu
                              </Label>
                              <Input
                                id="nama_ibu"
                                placeholder="Nama lengkap ibu"
                                value={formData.nama_ibu || ""}
                                onChange={(e) =>
                                  setFormData({
                                    ...formData,
                                    nama_ibu: e.target.value,
                                  })
                                }
                                className="h-9 text-sm"
                                tabIndex={49}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label
                                htmlFor="nik_ibu"
                                className="text-xs font-medium"
                              >
                                NIK Ibu
                              </Label>
                              <Input
                                id="nik_ibu"
                                placeholder="16 digit NIK"
                                maxLength={16}
                                value={formData.nik_ibu || ""}
                                onChange={(e) =>
                                  setFormData({
                                    ...formData,
                                    nik_ibu: e.target.value.replace(/\D/g, ""),
                                  })
                                }
                                className="h-9 text-sm"
                                tabIndex={50}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs font-medium">
                                Pekerjaan Ibu
                              </Label>
                              <Combobox
                                options={occupationOptions}
                                value={formData.pekerjaan_ibu || ""}
                                onValueChange={(value) =>
                                  setFormData({ ...formData, pekerjaan_ibu: value })
                                }
                                placeholder="Pilih pekerjaan"
                                className="h-9"
                                tabIndex={51}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Section: Jaminan */}
                <section className="p-5 space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Data Jaminan / Pembayaran
                    </h2>
                    <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                      Jenis penjamin utama pasien (Umum, BPJS / JKN, atau Asuransi Swasta) beserta nomor kepesertaan.
                    </p>
                  </div>
                  <div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Jenis Jaminan/Pembayaran
                        </Label>
                        <Combobox
                          options={insuranceOptions}
                          value={formData.jenis_jaminan || "Umum"}
                          onValueChange={(value) =>
                            setFormData({ ...formData, jenis_jaminan: value as any })
                          }
                          placeholder="Pilih jenis jaminan"
                          className="h-9"
                          tabIndex={52}
                        />
                      </div>

                      {(formData.jenis_jaminan === "BPJS" ||
                        formData.jenis_jaminan === "JKN") && (
                          <>
                            <div className="space-y-1">
                              <Label htmlFor="no_bpjs" className="text-xs font-medium">
                                Nomor BPJS
                              </Label>
                              <Input
                                id="no_bpjs"
                                placeholder="13 digit nomor BPJS"
                                maxLength={20}
                                value={formData.no_bpjs || ""}
                                onChange={(e) =>
                                  setFormData({ ...formData, no_bpjs: e.target.value })
                                }
                                className="h-9 text-sm"
                                tabIndex={53}
                              />
                            </div>

                            <div className="space-y-1">
                              <Label className="text-xs font-medium">Kelas BPJS</Label>
                              <Combobox
                                options={bpjsClassOptions}
                                value={formData.kelas_bpjs || ""}
                                onValueChange={(value) =>
                                  setFormData({ ...formData, kelas_bpjs: value })
                                }
                                placeholder="Pilih kelas"
                                className="h-9"
                                tabIndex={54}
                              />
                            </div>

                            <div className="space-y-1">
                              <Label
                                htmlFor="faskes_tingkat_1"
                                className="text-xs font-medium"
                              >
                                Faskes Tingkat 1
                              </Label>
                              <Input
                                id="faskes_tingkat_1"
                                placeholder="Nama Puskesmas/Klinik"
                                value={formData.faskes_tingkat_1 || ""}
                                onChange={(e) =>
                                  setFormData({
                                    ...formData,
                                    faskes_tingkat_1: e.target.value,
                                  })
                                }
                                className="h-9 text-sm"
                                tabIndex={55}
                              />
                            </div>
                          </>
                        )}

                      {formData.jenis_jaminan === "Asuransi Swasta" && (
                        <>
                          <div className="space-y-1">
                            <Label
                              htmlFor="nama_asuransi"
                              className="text-xs font-medium"
                            >
                              Nama Asuransi
                            </Label>
                            <Input
                              id="nama_asuransi"
                              placeholder="Nama perusahaan asuransi"
                              value={formData.nama_asuransi || ""}
                              onChange={(e) =>
                                setFormData({
                                  ...formData,
                                  nama_asuransi: e.target.value,
                                })
                              }
                              className="h-9 text-sm"
                              tabIndex={53}
                            />
                          </div>

                          <div className="space-y-1">
                            <Label
                              htmlFor="no_polis_asuransi"
                              className="text-xs font-medium"
                            >
                              Nomor Polis
                            </Label>
                            <Input
                              id="no_polis_asuransi"
                              placeholder="Nomor polis asuransi"
                              value={formData.no_polis_asuransi || ""}
                              onChange={(e) =>
                                setFormData({
                                  ...formData,
                                  no_polis_asuransi: e.target.value,
                                })
                              }
                              className="h-9 text-sm"
                              tabIndex={54}
                            />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs font-medium">
                              Masa Berlaku
                            </Label>
                            <DatePickerDropdown
                              value={formData.masa_berlaku_asuransi}
                              onChange={(v) =>
                                setFormData({ ...formData, masa_berlaku_asuransi: v })
                              }
                              minYear={new Date().getFullYear()}
                              maxYear={new Date().getFullYear() + 20}
                              tabIndex={55}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </section>

                {/* Section: Medis */}
                <section className="p-5 space-y-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Riwayat Medis
                    </h2>
                    <p className="text-[11px] text-[var(--ink-3)] mt-0.5">
                      Catatan alergi obat/makanan, penyakit kronis, atau kondisi khusus sebagai peringatan klinis awal.
                    </p>
                  </div>
                  <div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <Label htmlFor="alergi_obat" className="text-xs font-medium">
                          Alergi Obat
                        </Label>
                        <Textarea
                          id="alergi_obat"
                          placeholder="Daftar obat yang menyebabkan alergi"
                          value={formData.alergi_obat || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, alergi_obat: e.target.value })
                          }
                          className="text-sm"
                          tabIndex={56}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="alergi_makanan"
                          className="text-xs font-medium"
                        >
                          Alergi Makanan
                        </Label>
                        <Textarea
                          id="alergi_makanan"
                          placeholder="Daftar makanan yang menyebabkan alergi"
                          value={formData.alergi_makanan || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              alergi_makanan: e.target.value,
                            })
                          }
                          className="text-sm"
                          tabIndex={57}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="alergi_lainnya"
                          className="text-xs font-medium"
                        >
                          Alergi Lainnya
                        </Label>
                        <Textarea
                          id="alergi_lainnya"
                          placeholder="Alergi lainnya (debu, serbuk sari, dll)"
                          value={formData.alergi_lainnya || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              alergi_lainnya: e.target.value,
                            })
                          }
                          className="text-sm"
                          tabIndex={58}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="penyakit_kronis"
                          className="text-xs font-medium"
                        >
                          Penyakit Kronis
                        </Label>
                        <Textarea
                          id="penyakit_kronis"
                          placeholder="Diabetes, Hipertensi, Asma, dll"
                          value={formData.penyakit_kronis || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              penyakit_kronis: e.target.value,
                            })
                          }
                          className="text-sm"
                          tabIndex={59}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="riwayat_operasi"
                          className="text-xs font-medium"
                        >
                          Riwayat Operasi
                        </Label>
                        <Textarea
                          id="riwayat_operasi"
                          placeholder="Operasi yang pernah dilakukan"
                          value={formData.riwayat_operasi || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              riwayat_operasi: e.target.value,
                            })
                          }
                          className="text-sm"
                          tabIndex={60}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="obat_rutin" className="text-xs font-medium">
                          Obat yang Sedang Dikonsumsi
                        </Label>
                        <Textarea
                          id="obat_rutin"
                          placeholder="Obat-obatan yang rutin dikonsumsi"
                          value={formData.obat_rutin || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, obat_rutin: e.target.value })
                          }
                          className="text-sm"
                          tabIndex={61}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="disabilitas" className="text-xs font-medium">
                          Disabilitas
                        </Label>
                        <Input
                          id="disabilitas"
                          placeholder="Jenis disabilitas (jika ada)"
                          value={formData.disabilitas || ""}
                          onChange={(e) =>
                            setFormData({ ...formData, disabilitas: e.target.value })
                          }
                          className="h-9 text-sm"
                          tabIndex={62}
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="catatan_khusus"
                          className="text-xs font-medium"
                        >
                          Catatan Khusus
                        </Label>
                        <Textarea
                          id="catatan_khusus"
                          placeholder="Catatan khusus lainnya"
                          value={formData.catatan_khusus || ""}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              catatan_khusus: e.target.value,
                            })
                          }
                          className="text-sm"
                          tabIndex={63}
                        />
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              <div className="px-5 py-3.5 bg-[var(--canvas)] border-t border-[var(--line)] flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate("/patients")}
                  className="rounded-[5px] h-8 px-3.5 text-xs shadow-none"
                  tabIndex={-1}
                >
                  Batal (ESC)
                </Button>

                <Button
                  type="submit"
                  variant="brand"
                  disabled={loading}
                  className="rounded-[5px] h-8 px-4 text-xs shadow-none"
                  tabIndex={64}
                >
                  {loading ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Simpan Pasien
                </Button>
              </div>
            </form>
          </PageContent>
        </PageShell>
      );
}
