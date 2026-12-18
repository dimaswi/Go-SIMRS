import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { DetailFormSkeleton } from "@/components/ui/page-skeleton";
import {
  Building2,
  Save,
  Loader2,
  Upload,
  Image,
  FileImage,
  Hospital,
  ShieldCheck,
  FileEdit,
  ArrowUpRight,
  QrCode,
  Tv,
  Sliders,
} from "lucide-react";
import { settingsApi } from "@/lib/api";
import { QRCodeSVG } from "qrcode.react";

const getBaseUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8080/api";
  return apiUrl.replace(/\/api$/, "");
};
const BASE_URL = getBaseUrl();

type SettingsSection = "general" | "hospital" | "security";

export default function SettingsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState<SettingsSection>("general");

  const [appName, setAppName] = useState("SIMRS");
  const [appSubtitle, setAppSubtitle] = useState("Sistem Informasi Manajemen Rumah Sakit");
  const [appLogo, setAppLogo] = useState("");
  const [appFavicon, setAppFavicon] = useState("");
  const [bpjsLogo, setBpjsLogo] = useState("");

  // Hospital info for print header (kop surat)
  const [hospitalName, setHospitalName] = useState("");
  const [hospitalAddress, setHospitalAddress] = useState("");
  const [hospitalCity, setHospitalCity] = useState("");
  const [hospitalPhone, setHospitalPhone] = useState("");
  const [hospitalFax, setHospitalFax] = useState("");
  const [hospitalEmail, setHospitalEmail] = useState("");
  const [hospitalWebsite, setHospitalWebsite] = useState("");

  const [savingHospital, setSavingHospital] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);
  const [uploadingBpjsLogo, setUploadingBpjsLogo] = useState(false);
  const [fetching, setFetching] = useState(true);

  // Digital Signature settings
  const [signaturePinRequired, setSignaturePinRequired] = useState(true);
  const [savingSignature, setSavingSignature] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const faviconInputRef = useRef<HTMLInputElement>(null);
  const bpjsLogoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedAppName = localStorage.getItem("appName") || "SIMRS";
    document.title = `Pengaturan - ${savedAppName}`;
  }, []);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const response = await settingsApi.getAll();
      const settings = response.data.data;

      if (settings.app_name) {
        setAppName(settings.app_name);
        localStorage.setItem("appName", settings.app_name);
      }
      if (settings.app_subtitle) {
        setAppSubtitle(settings.app_subtitle);
        localStorage.setItem("appSubtitle", settings.app_subtitle);
      }
      if (settings.app_logo) {
        setAppLogo(settings.app_logo);
        localStorage.setItem("appLogo", settings.app_logo);
      }
      if (settings.app_favicon) {
        setAppFavicon(settings.app_favicon);
        localStorage.setItem("appFavicon", settings.app_favicon);
        updateFavicon(settings.app_favicon);
      }
      if (settings.bpjs_logo) {
        setBpjsLogo(settings.bpjs_logo);
      }
      if (settings.hospital_name) setHospitalName(settings.hospital_name);
      if (settings.hospital_address) setHospitalAddress(settings.hospital_address);
      if (settings.hospital_city) setHospitalCity(settings.hospital_city);
      if (settings.hospital_phone) setHospitalPhone(settings.hospital_phone);
      if (settings.hospital_fax) setHospitalFax(settings.hospital_fax);
      if (settings.hospital_email) setHospitalEmail(settings.hospital_email);
      if (settings.hospital_website) setHospitalWebsite(settings.hospital_website);
      if (settings.signature_pin_required !== undefined) {
        setSignaturePinRequired(
          settings.signature_pin_required === "true" || settings.signature_pin_required === true
        );
      }
    } catch (error) {
      console.error("Failed to load settings:", error);
    } finally {
      setFetching(false);
    }
  };

  const updateFavicon = (faviconUrl: string) => {
    const fullUrl = faviconUrl.startsWith("http") ? faviconUrl : `${BASE_URL}${faviconUrl}`;
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = fullUrl;
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingLogo(true);
    try {
      const response = await settingsApi.uploadLogo(file, "logo");
      const url = response.data.url;
      setAppLogo(url);
      localStorage.setItem("appLogo", url);
      window.dispatchEvent(new Event("storage"));

      toast({
        variant: "success",
        title: "Berhasil",
        description: "Logo aplikasi berhasil diperbarui.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal mengunggah logo aplikasi.",
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadFavicon = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingFavicon(true);
    try {
      const response = await settingsApi.uploadLogo(file, "favicon");
      const url = response.data.url;
      setAppFavicon(url);
      localStorage.setItem("appFavicon", url);
      updateFavicon(url);

      toast({
        variant: "success",
        title: "Berhasil",
        description: "Favicon berhasil diperbarui.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal mengunggah favicon.",
      });
    } finally {
      setUploadingFavicon(false);
    }
  };

  const handleUploadBpjsLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingBpjsLogo(true);
    try {
      const response = await settingsApi.uploadLogo(file, "bpjs_logo");
      const url = response.data.url;
      setBpjsLogo(url);

      toast({
        variant: "success",
        title: "Berhasil",
        description: "Logo BPJS berhasil diunggah.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal mengunggah logo BPJS.",
      });
    } finally {
      setUploadingBpjsLogo(false);
    }
  };

  const handleSaveAppSettings = async () => {
    setLoading(true);
    try {
      await settingsApi.update({
        app_name: appName,
        app_subtitle: appSubtitle,
      });

      localStorage.setItem("appName", appName);
      localStorage.setItem("appSubtitle", appSubtitle);
      window.dispatchEvent(new Event("storage"));

      toast({
        variant: "success",
        title: "Berhasil",
        description: "Identitas aplikasi berhasil disimpan.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal menyimpan identitas aplikasi.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveHospitalSettings = async () => {
    setSavingHospital(true);
    try {
      await settingsApi.update({
        hospital_name: hospitalName,
        hospital_address: hospitalAddress,
        hospital_city: hospitalCity,
        hospital_phone: hospitalPhone,
        hospital_fax: hospitalFax,
        hospital_email: hospitalEmail,
        hospital_website: hospitalWebsite,
      });
      toast({
        variant: "success",
        title: "Berhasil",
        description: "Profil faskes dan kop cetakan berhasil disimpan.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal menyimpan profil faskes.",
      });
    } finally {
      setSavingHospital(false);
    }
  };

  const handleSaveSignatureSettings = async (value: boolean) => {
    setSignaturePinRequired(value);
    setSavingSignature(true);
    try {
      await settingsApi.update({
        signature_pin_required: value ? "true" : "false",
      });
      toast({
        variant: value ? "success" : "default",
        title: value ? "PIN TTD Diaktifkan" : "PIN TTD Dinonaktifkan",
        description: value
          ? "Petugas wajib memasukkan 6 digit PIN saat menandatangani dokumen."
          : "PIN tanda tangan tidak diwajibkan.",
      });
    } catch {
      setSignaturePinRequired(!value);
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal menyimpan pengaturan tanda tangan.",
      });
    } finally {
      setSavingSignature(false);
    }
  };

  if (fetching) {
    return <DetailFormSkeleton />;
  }

  const navItems: { id: SettingsSection; label: string; desc: string; icon: typeof Building2 }[] = [
    {
      id: "general",
      label: "Umum & Branding",
      desc: "Nama aplikasi, logo, favicon",
      icon: Building2,
    },
    {
      id: "hospital",
      label: "Profil & Kop Surat",
      desc: "Identitas faskes & cetakan",
      icon: Hospital,
    },
    {
      id: "security",
      label: "Keamanan & TTD",
      desc: "PIN tanda tangan & QR",
      icon: ShieldCheck,
    },
  ];

  return (
    <PageShell>
      <PageHeader
        icon={Sliders}
        title="Pengaturan Sistem"
        description="Konfigurasi identitas aplikasi, kop cetakan faskes, dan keamanan tanda tangan digital"
        onBack={() => navigate(-1)}
      />

      <PageContent noPadding>
        <div className="flex flex-col lg:flex-row min-h-[calc(100vh-12rem)]">
          {/* Left Settings Navigation Rail */}
          <aside className="w-full lg:w-[250px] border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/30 shrink-0 flex flex-col justify-between">
            <div className="py-2">
              <div className="px-4 py-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                  Konfigurasi
                </p>
              </div>
              <nav className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      className={`flex items-start gap-2.5 px-4 py-3 text-left transition-colors border-b-2 lg:border-b-0 lg:border-l-2 shrink-0 ${
                        active
                          ? "border-neutral-900 dark:border-white bg-background text-foreground"
                          : "border-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-100/70 dark:hover:bg-neutral-900/50"
                      }`}
                    >
                      <Icon className="h-4 w-4 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-tight">{item.label}</p>
                        <p className="text-[11px] text-muted-foreground hidden lg:block mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Related Settings Shortcuts */}
            <div className="hidden lg:block border-t border-neutral-200 dark:border-neutral-800 p-3 space-y-1">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500 px-1.5 pb-1">
                Modul Terkait
              </p>
              <Link
                to="/settings/display"
                className="flex items-center justify-between px-2 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Tv className="h-3.5 w-3.5" />
                  Display Antrean
                </span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/settings/audit-log"
                className="flex items-center justify-between px-2 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FileEdit className="h-3.5 w-3.5" />
                  Audit Log Sistem
                </span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </aside>

          {/* Right Settings Canvas */}
          <div className="flex-1 min-w-0 p-6 lg:p-8 max-w-4xl">
            {/* SECTION 1: GENERAL & BRANDING */}
            {activeSection === "general" && (
              <div className="space-y-8">
                {/* Identitas Aplikasi */}
                <section className="border border-neutral-200 dark:border-neutral-800 bg-background">
                  <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Identitas Aplikasi
                      </h2>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Ditampilkan pada sidebar navigasi dan judul tab browser.
                      </p>
                    </div>
                  </div>
                  <div className="p-5 grid gap-5 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="appName" className="text-xs font-semibold">
                        Nama Aplikasi
                      </Label>
                      <Input
                        id="appName"
                        value={appName}
                        onChange={(e) => setAppName(e.target.value)}
                        placeholder="SIMRS"
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="appSubtitle" className="text-xs font-semibold">
                        Sub-judul Aplikasi
                      </Label>
                      <Input
                        id="appSubtitle"
                        value={appSubtitle}
                        onChange={(e) => setAppSubtitle(e.target.value)}
                        placeholder="Klinik / Rumah Sakit"
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                  </div>
                  <div className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 flex justify-end">
                    <Button
                      onClick={handleSaveAppSettings}
                      disabled={loading}
                      size="sm"
                      className="rounded-none h-8 px-4 text-xs font-semibold"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          Menyimpan...
                        </>
                      ) : (
                        <>
                          <Save className="h-3.5 w-3.5 mr-1.5" />
                          Simpan Identitas
                        </>
                      )}
                    </Button>
                  </div>
                </section>

                {/* Aset Visual & Logo */}
                <section className="border border-neutral-200 dark:border-neutral-800 bg-background">
                  <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Aset Visual & Logo
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Logo utama digunakan pada sidebar, kop surat, dan QR verifikasi dokumen.
                    </p>
                  </div>

                  <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-neutral-200 dark:divide-neutral-800">
                    {/* Logo Aplikasi */}
                    <div className="p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                          Logo Aplikasi
                        </p>
                        <div className="h-24 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 flex items-center justify-center p-3">
                          {appLogo ? (
                            <img
                              src={`${BASE_URL}${appLogo}`}
                              alt="Logo"
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <Image className="h-7 w-7 text-neutral-300 dark:text-neutral-700" />
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          PNG, JPG, atau SVG. Maksimal 2MB.
                        </p>
                      </div>
                      <div>
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLogo}
                          className="hidden"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => logoInputRef.current?.click()}
                          disabled={uploadingLogo}
                          className="h-8 w-full rounded-none text-xs font-semibold"
                        >
                          {uploadingLogo ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          ) : (
                            <Upload className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Ganti Logo
                        </Button>
                      </div>
                    </div>

                    {/* Favicon */}
                    <div className="p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                          Favicon Browser
                        </p>
                        <div className="h-24 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 flex items-center justify-center p-3">
                          {appFavicon ? (
                            <img
                              src={`${BASE_URL}${appFavicon}`}
                              alt="Favicon"
                              className="h-10 w-10 object-contain"
                            />
                          ) : (
                            <FileImage className="h-7 w-7 text-neutral-300 dark:text-neutral-700" />
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          ICO atau PNG persegi (32×32 / 64×64).
                        </p>
                      </div>
                      <div>
                        <input
                          ref={faviconInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleUploadFavicon}
                          className="hidden"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => faviconInputRef.current?.click()}
                          disabled={uploadingFavicon}
                          className="h-8 w-full rounded-none text-xs font-semibold"
                        >
                          {uploadingFavicon ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          ) : (
                            <Upload className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Ganti Favicon
                        </Button>
                      </div>
                    </div>

                    {/* Logo BPJS */}
                    <div className="p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                          Logo BPJS (Cetakan SEP)
                        </p>
                        <div className="h-24 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 flex items-center justify-center p-3">
                          {bpjsLogo ? (
                            <img
                              src={`${BASE_URL}${bpjsLogo}`}
                              alt="Logo BPJS"
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <Image className="h-7 w-7 text-neutral-300 dark:text-neutral-700" />
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Tampil pada header cetakan SEP & SPRI.
                        </p>
                      </div>
                      <div>
                        <input
                          ref={bpjsLogoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleUploadBpjsLogo}
                          className="hidden"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => bpjsLogoInputRef.current?.click()}
                          disabled={uploadingBpjsLogo}
                          className="h-8 w-full rounded-none text-xs font-semibold"
                        >
                          {uploadingBpjsLogo ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          ) : (
                            <Upload className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Upload Logo BPJS
                        </Button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* SECTION 2: HOSPITAL PROFILE & KOP SURAT */}
            {activeSection === "hospital" && (
              <div className="space-y-6">
                {/* Live Kop Surat Preview */}
                <section className="border border-neutral-200 dark:border-neutral-800 bg-background">
                  <div className="px-5 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                      Preview Kop Cetakan
                    </span>
                    <span className="font-mono text-[10px] text-neutral-400">Live Preview</span>
                  </div>
                  <div className="p-6 bg-neutral-100/70 dark:bg-neutral-900/50">
                    <div className="bg-white text-neutral-900 border border-neutral-300 max-w-2xl mx-auto p-6 shadow-xs">
                      <div className="flex items-center gap-4">
                        {appLogo && (
                          <div className="w-14 h-14 shrink-0">
                            <img
                              src={`${BASE_URL}${appLogo}`}
                              alt="Logo"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )}
                        <div className="flex-1 text-center">
                          <div className="text-sm font-bold uppercase tracking-wide leading-tight">
                            {hospitalName || "NAMA FASILITAS KESEHATAN"}
                          </div>
                          <div className="text-[11px] text-neutral-700 mt-0.5">
                            {hospitalAddress || "Alamat fasilitas kesehatan"}
                            {hospitalCity ? `, ${hospitalCity}` : ""}
                          </div>
                          <div className="text-[10px] text-neutral-600 mt-0.5">
                            {[
                              hospitalPhone && `Telp: ${hospitalPhone}`,
                              hospitalFax && `Fax: ${hospitalFax}`,
                              hospitalEmail,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "Telp · Email"}
                          </div>
                          {hospitalWebsite && (
                            <div className="text-[10px] text-neutral-600">{hospitalWebsite}</div>
                          )}
                        </div>
                        {appLogo && <div className="w-14 shrink-0" />}
                      </div>
                      <div className="mt-3 border-t-2 border-double border-neutral-900" />
                    </div>
                  </div>
                </section>

                {/* Form Profil Faskes */}
                <section className="border border-neutral-200 dark:border-neutral-800 bg-background">
                  <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Data Profil Faskes
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Digunakan pada kop surat rekam medis, kwitansi kasir, resep, dan hasil lab.
                    </p>
                  </div>
                  <div className="p-5 grid gap-4 md:grid-cols-2">
                    <div className="md:col-span-2 space-y-1.5">
                      <Label htmlFor="h-name" className="text-xs font-semibold">
                        Nama Faskes / Rumah Sakit
                      </Label>
                      <Input
                        id="h-name"
                        value={hospitalName}
                        onChange={(e) => setHospitalName(e.target.value)}
                        placeholder="Klinik / RS ..."
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <Label htmlFor="h-address" className="text-xs font-semibold">
                        Alamat Lengkap
                      </Label>
                      <Input
                        id="h-address"
                        value={hospitalAddress}
                        onChange={(e) => setHospitalAddress(e.target.value)}
                        placeholder="Jl. Raya No. 123"
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="h-city" className="text-xs font-semibold">
                        Kota / Kode Pos
                      </Label>
                      <Input
                        id="h-city"
                        value={hospitalCity}
                        onChange={(e) => setHospitalCity(e.target.value)}
                        placeholder="Bojonegoro, Jawa Timur"
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="h-phone" className="text-xs font-semibold">
                        Telepon
                      </Label>
                      <Input
                        id="h-phone"
                        value={hospitalPhone}
                        onChange={(e) => setHospitalPhone(e.target.value)}
                        placeholder="(0353) ..."
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="h-fax" className="text-xs font-semibold">
                        Fax <span className="font-normal text-muted-foreground">(opsional)</span>
                      </Label>
                      <Input
                        id="h-fax"
                        value={hospitalFax}
                        onChange={(e) => setHospitalFax(e.target.value)}
                        placeholder="(0353) ..."
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="h-email" className="text-xs font-semibold">
                        Email
                      </Label>
                      <Input
                        id="h-email"
                        value={hospitalEmail}
                        onChange={(e) => setHospitalEmail(e.target.value)}
                        placeholder="info@klinik.id"
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <Label htmlFor="h-web" className="text-xs font-semibold">
                        Website
                      </Label>
                      <Input
                        id="h-web"
                        value={hospitalWebsite}
                        onChange={(e) => setHospitalWebsite(e.target.value)}
                        placeholder="https://..."
                        className="h-9 rounded-none text-sm"
                      />
                    </div>
                  </div>
                  <div className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 flex justify-end">
                    <Button
                      onClick={handleSaveHospitalSettings}
                      disabled={savingHospital}
                      size="sm"
                      className="rounded-none h-8 px-4 text-xs font-semibold"
                    >
                      {savingHospital ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Simpan Profil Faskes
                    </Button>
                  </div>
                </section>
              </div>
            )}

            {/* SECTION 3: SECURITY & DIGITAL SIGNATURE */}
            {activeSection === "security" && (
              <div className="space-y-6">
                <section className="border border-neutral-200 dark:border-neutral-800 bg-background divide-y divide-neutral-200 dark:divide-neutral-800">
                  <div className="px-5 py-3.5 bg-neutral-50/60 dark:bg-neutral-900/40">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Tanda Tangan Digital & Verifikasi
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Kebijakan otorisasi tanda tangan elektronik pada dokumen rekam medis.
                    </p>
                  </div>

                  {/* PIN Toggle Row */}
                  <div className="p-5 flex items-center justify-between gap-6">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Label className="text-sm font-semibold">Wajib PIN Tanda Tangan</Label>
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 ${
                            signaturePinRequired
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                          }`}
                        >
                          {signaturePinRequired ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Petugas wajib memasukkan 6 digit PIN setiap kali menandatangani dokumen klinis.
                      </p>
                    </div>
                    <Switch
                      checked={signaturePinRequired}
                      onCheckedChange={handleSaveSignatureSettings}
                      disabled={savingSignature}
                    />
                  </div>

                  {/* QR Verification Preview */}
                  <div className="p-5 flex flex-col sm:flex-row items-start gap-6">
                    <div className="shrink-0 bg-white p-3 border border-neutral-200 dark:border-neutral-800">
                      <QRCodeSVG
                        value={`${window.location.origin}/verify/example-hash`}
                        size={104}
                        level="M"
                        imageSettings={
                          appLogo
                            ? {
                                src: `${BASE_URL}${appLogo}`,
                                height: 22,
                                width: 22,
                                excavate: true,
                              }
                            : undefined
                        }
                      />
                    </div>
                    <div className="space-y-2.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                        <QrCode className="h-3.5 w-3.5 text-neutral-500" />
                        Preview QR Verifikasi Dokumen
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Dicetak otomatis pada dokumen yang sudah ditandatangani. Pemindaian QR
                        mengarah ke halaman verifikasi keaslian dokumen.
                      </p>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 pt-1">
                        <span>· Error Correction: M</span>
                        <span>· Logo: Identitas Aplikasi</span>
                        <span>· Mode: Excavate</span>
                        <span>· Target: /verify/:hash</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Quick Mobile Links */}
                <section className="lg:hidden border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
                  <Link
                    to="/settings/display"
                    className="flex items-center justify-between px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                  >
                    <span className="flex items-center gap-2.5 text-xs font-semibold">
                      <Tv className="h-4 w-4 text-neutral-500" />
                      Pengaturan Display Antrean
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                  <Link
                    to="/settings/audit-log"
                    className="flex items-center justify-between px-4 py-3 hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                  >
                    <span className="flex items-center gap-2.5 text-xs font-semibold">
                      <FileEdit className="h-4 w-4 text-neutral-500" />
                      Audit Log Aktivitas
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                </section>
              </div>
            )}
          </div>
        </div>
      </PageContent>
    </PageShell>
  );
}
