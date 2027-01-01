import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Save,
  Loader2,
  Settings,
  CheckCircle,
  Eye,
  EyeOff,
  Plug,
  AlertCircle,
  RefreshCw,
  Stethoscope,
  Building2,
  FileText,
  Wifi,
  WifiOff,
  Fingerprint,
  Globe,
  Copy,
  Check,
} from "lucide-react";
import {
  integrationsApi,
  vclaimApi,
  type IntegrationConfigMap,
  type IntegrationType,
  type OutboundIPTestResult,
  type VClaimRefPropinsi,
  BPJS_SERVICE_TYPES,
  isBPJSType,
  getBPJSServiceName,
} from "@/lib/api";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { DataTable } from "@/components/ui/data-table";
import { type ColumnDef } from "@tanstack/react-table";

interface IntegrationItem {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  isConfigured: boolean;
  isConnected: boolean | null; // null = not tested yet
  lastTested?: string;
  environment?: string;
  category?: string; // For grouping integrations
}

export default function IntegrationsConfigPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [testing, setTesting] = useState<string | null>(null);

  // Integrations list - General table with all integrations as rows
  const [integrations, setIntegrations] = useState<IntegrationItem[]>([
    // BPJS Integrations
    {
      id: "bpjs-antrian",
      name: "Antrian Online",
      description: "Sistem antrian online JKN Mobile",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
    {
      id: "bpjs-vclaim",
      name: "VClaim",
      description: "Verifikasi klaim & SEP BPJS",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
    {
      id: "bpjs-icare",
      name: "I-Care",
      description: "Integrasi data primer BPJS",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
    {
      id: "bpjs-apotek",
      name: "Apotek Online",
      description: "Sistem apotek online BPJS",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
    {
      id: "bpjs-rme",
      name: "RME BPJS",
      description: "Rekam Medis Elektronik BPJS",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
    {
      id: "bpjs-aplicare",
      name: "Aplicare",
      description: "Ketersediaan tempat tidur BPJS",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
    // Kemenkes Integrations
    {
      id: "satusehat",
      name: "SatuSehat",
      description: "Integrasi platform SatuSehat Kemenkes",
      icon: <Building2 className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "Kemenkes",
    },
    // E-Klaim Integration
    {
      id: "eklaim",
      name: "E-Klaim",
      description: "E-Klaim (INA-CBG/iDRG)",
      icon: <Stethoscope className="h-5 w-5" />,
      isConfigured: false,
      isConnected: null,
      category: "BPJS",
    },
  ]);

  // Config Dialog
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [editingIntegration, setEditingIntegration] = useState<string | null>(
    null,
  );

  // BPJS Config State - now per service
  const [bpjsConfigs, setBpjsConfigs] = useState<
    Record<string, IntegrationConfigMap>
  >({});
  const [consId, setConsId] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [userKey, setUserKey] = useState("");
  const [kodePPK, setKodePPK] = useState("");
  const [namaPPK, setNamaPPK] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [baseUrlDev, setBaseUrlDev] = useState(
    "https://apijkn-dev.bpjs-kesehatan.go.id",
  );
  const [baseUrlProd, setBaseUrlProd] = useState(
    "https://apijkn.bpjs-kesehatan.go.id",
  );
  const [syncInterval, setSyncInterval] = useState("5");
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(false);
  // Webhook config (untuk BPJS Antrian Online)
  const [webhookUsername, setWebhookUsername] = useState("");
  const [webhookPassword, setWebhookPassword] = useState("");
  const [showWebhookPassword, setShowWebhookPassword] = useState(false);
  const [fingerprintUsername, setFingerprintUsername] = useState("");
  const [fingerprintPassword, setFingerprintPassword] = useState("");
  const [showFingerprintPassword, setShowFingerprintPassword] = useState(false);

  // SatuSehat Config State
  const [ssConfig, setSsConfig] = useState<IntegrationConfigMap>({});
  const [ssClientId, setSsClientId] = useState("");
  const [ssClientSecret, setSsClientSecret] = useState("");
  const [ssOrgId, setSsOrgId] = useState("");
  const [ssEnvironment, setSsEnvironment] = useState("development");
  const [ssBaseUrlDev, setSsBaseUrlDev] = useState(
    "https://api-satusehat-stg.dto.kemkes.go.id",
  );
  const [ssBaseUrlProd, setSsBaseUrlProd] = useState(
    "https://api-satusehat.kemkes.go.id",
  );
  const [ssAutoSync, setSsAutoSync] = useState(false);
  const [showSsClientSecret, setShowSsClientSecret] = useState(false);

  // E-Klaim Config State
  const [ekConfig, setEkConfig] = useState<IntegrationConfigMap>({});
  const [ekLocalUrl, setEkLocalUrl] = useState("http://localhost/E-Klaim/ws.php");
  const [ekSecretKey, setEkSecretKey] = useState("");
  const [ekCoderNik, setEkCoderNik] = useState("");
  const [ekKodeTarif, setEkKodeTarif] = useState("");
  const [ekSimulationSep, setEkSimulationSep] = useState("0000S0000000V000001");
  const [ekSimulationAutoDelete, setEkSimulationAutoDelete] = useState(false);
  const [showEkSecretKey, setShowEkSecretKey] = useState(false);

  // VClaim Test State
  const [vclaimTesting, setVclaimTesting] = useState(false);
  const [vclaimTestResult, setVclaimTestResult] = useState<
    VClaimRefPropinsi[] | null
  >(null);
  const [vclaimTestError, setVclaimTestError] = useState<string | null>(null);

  // Visibility State for secrets
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [showUserKey, setShowUserKey] = useState(false);

  // Outbound IP & VPN Route Test State
  const [outboundDialogOpen, setOutboundDialogOpen] = useState(false);
  const [outboundTesting, setOutboundTesting] = useState(false);
  const [expectedOutboundIP, setExpectedOutboundIP] = useState("");
  const [outboundInterface, setOutboundInterface] = useState("");
  const [outboundTargetHost, setOutboundTargetHost] = useState("");
  const [outboundResult, setOutboundResult] = useState<OutboundIPTestResult | null>(null);
  const [outboundRawResponse, setOutboundRawResponse] = useState<string>("");
  const [outboundError, setOutboundError] = useState<string | null>(null);
  const [copiedOutboundJson, setCopiedOutboundJson] = useState(false);
  const [copiedPublicIp, setCopiedPublicIp] = useState(false);

  // Set page title
  useEffect(() => {
    const savedAppName = localStorage.getItem("appName") || "SIMRS";
    document.title = `Konfigurasi Integrasi - ${savedAppName}`;
  }, []);

  // Load config on mount
  useEffect(() => {
    loadAllBPJSConfigs();
    loadSatuSehatConfig();
    loadEKlaimConfig();
  }, []);

  const loadAllBPJSConfigs = async () => {
    try {
      setFetching(true);

      // Load config for each BPJS service
      const configPromises = BPJS_SERVICE_TYPES.map(async (serviceType) => {
        try {
          const response = await integrationsApi.getConfig(serviceType);
          return { type: serviceType, data: response.data.data };
        } catch (error: any) {
          // If 404, initialize config
          if (error.response?.status === 404 || !error.response?.data?.data) {
            try {
              await integrationsApi.initConfig(serviceType);
              const response = await integrationsApi.getConfig(serviceType);
              return { type: serviceType, data: response.data.data };
            } catch {
              return { type: serviceType, data: {} };
            }
          }
          return { type: serviceType, data: {} };
        }
      });

      const results = await Promise.all(configPromises);

      // Build configs map
      const newConfigs: Record<string, IntegrationConfigMap> = {};
      results.forEach((result) => {
        newConfigs[result.type] = result.data;
      });
      setBpjsConfigs(newConfigs);

      // Update integration status for each BPJS service
      setIntegrations((prev) =>
        prev.map((i) => {
          if (isBPJSType(i.id)) {
            const serviceConfig = newConfigs[i.id] || {};
            const isConfigured = !!(
              serviceConfig.cons_id?.has_value &&
              serviceConfig.secret_key?.has_value &&
              serviceConfig.user_key?.has_value
            );
            return {
              ...i,
              isConfigured,
              environment: serviceConfig.environment?.value,
            };
          }
          return i;
        }),
      );
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat konfigurasi BPJS",
      });
    } finally {
      setFetching(false);
    }
  };

  // Get current editing config
  const getCurrentBPJSConfig = (): IntegrationConfigMap => {
    if (editingIntegration && isBPJSType(editingIntegration)) {
      return bpjsConfigs[editingIntegration] || {};
    }
    return {};
  };

  const loadSatuSehatConfig = async () => {
    try {
      const response = await integrationsApi.getConfig("satusehat");
      const data = response.data.data;
      setSsConfig(data);

      // Set values from config
      if (data.client_id?.value) setSsClientId(data.client_id.value);
      if (data.organization_id?.value) setSsOrgId(data.organization_id.value);
      if (data.environment?.value) setSsEnvironment(data.environment.value);
      if (data.base_url_dev?.value) setSsBaseUrlDev(data.base_url_dev.value);
      if (data.base_url_prod?.value) setSsBaseUrlProd(data.base_url_prod.value);
      if (data.auto_sync_enabled?.value)
        setSsAutoSync(data.auto_sync_enabled.value === "true");

      // Update SatuSehat integration status
      const isConfigured = !!(
        data.client_id?.has_value && data.client_secret?.has_value
      );
      setIntegrations((prev) =>
        prev.map((i) => {
          if (i.id === "satusehat") {
            return { ...i, isConfigured, environment: data.environment?.value };
          }
          return i;
        }),
      );
    } catch (error: any) {
      // If 404, initialize config
      if (error.response?.status === 404 || !error.response?.data?.data) {
        try {
          await integrationsApi.initConfig("satusehat");
          await loadSatuSehatConfig();
        } catch {
          // Silent fail for SatuSehat init
        }
      }
    }
  };

  const loadEKlaimConfig = async () => {
    try {
      const response = await integrationsApi.getConfig("eklaim");
      const data = response.data.data;
      setEkConfig(data);

      if (data.eklaim_local_url?.value) setEkLocalUrl(data.eklaim_local_url.value);
      if (data.eklaim_coder_nik?.value) setEkCoderNik(data.eklaim_coder_nik.value);
      if (data.eklaim_kode_tarif?.value) setEkKodeTarif(data.eklaim_kode_tarif.value);
      if (data.eklaim_simulation_sep?.value) setEkSimulationSep(data.eklaim_simulation_sep.value);
      setEkSimulationAutoDelete(data.eklaim_simulation_auto_delete?.value === "true");

      const isConfigured = !!(
        data.eklaim_local_url?.has_value && data.eklaim_secret_key?.has_value
      );
      setIntegrations((prev) =>
        prev.map((i) => {
          if (i.id === "eklaim") {
            return { ...i, isConfigured };
          }
          return i;
        }),
      );
    } catch (error: any) {
      if (error.response?.status === 404 || !error.response?.data?.data) {
        try {
          await integrationsApi.initConfig("eklaim");
          await loadEKlaimConfig();
        } catch {
          // Silent fail
        }
      }
    }
  };

  const handleOpenConfig = (integrationId: string) => {
    setEditingIntegration(integrationId);

    // Reset secrets visibility
    setShowSecretKey(false);
    setShowUserKey(false);
    setShowSsClientSecret(false);
    setShowWebhookPassword(false);
    setShowFingerprintPassword(false);

    if (isBPJSType(integrationId)) {
      // Load data from config for this specific BPJS service
      const config = bpjsConfigs[integrationId] || {};
      setConsId(config.cons_id?.value || "");
      setSecretKey(config.secret_key?.value || "");
      setUserKey(config.user_key?.value || "");
      setKodePPK(config.kode_ppk?.value || "");
      setNamaPPK(config.nama_ppk?.value || "");
      setEnvironment(config.environment?.value || "development");

      // Set base URL defaults per service type
      let defaultDevUrl = "https://apijkn-dev.bpjs-kesehatan.go.id";
      let defaultProdUrl = "https://apijkn.bpjs-kesehatan.go.id";
      if (integrationId === "bpjs-vclaim") {
        defaultDevUrl = "https://dvlp.bpjs-kesehatan.go.id/VClaim-Rest-2.0";
      } else if (integrationId === "bpjs-icare") {
        defaultDevUrl = "https://apijkn-dev.bpjs-kesehatan.go.id/ihs_dev/api/rs";
        defaultProdUrl = "https://apijkn.bpjs-kesehatan.go.id/wsihs/api/rs";
      } else if (integrationId === "bpjs-apotek") {
        defaultDevUrl = "https://dvlp.bpjs-kesehatan.go.id/apotek-rest/";
        defaultProdUrl = "https://apijkn.bpjs-kesehatan.go.id/apotek-rest";
      } else if (integrationId === "bpjs-aplicare") {
        defaultDevUrl = "https://dvlp.bpjs-kesehatan.go.id:8888/aplicaresws/rest";
        defaultProdUrl = "";  // Belum dapat URL prod dari BPJS
      }
      setBaseUrlDev(config.base_url_dev?.value || defaultDevUrl);
      setBaseUrlProd(config.base_url_prod?.value || defaultProdUrl);
      setSyncInterval(config.sync_interval_minutes?.value || "5");
      setAutoSyncEnabled(config.auto_sync_enabled?.value === "true");
      // Webhook config (only for bpjs-antrian)
      if (integrationId === "bpjs-antrian") {
        setWebhookUsername(config.webhook_username?.value || "");
        setWebhookPassword(config.webhook_password?.value || "");
      }
      if (integrationId === "bpjs-vclaim") {
        setFingerprintUsername(config.fingerprint_username?.value || "");
        setFingerprintPassword(config.fingerprint_password?.value || "");
      }
    } else if (integrationId === "satusehat") {
      // Load SatuSehat config values
      setSsClientSecret(ssConfig.client_secret?.value || "");
    } else if (integrationId === "eklaim") {
      // Load E-Klaim config values
      setEkLocalUrl(ekConfig.eklaim_local_url?.value || "http://localhost/E-Klaim/ws.php");
      setEkCoderNik(ekConfig.eklaim_coder_nik?.value || "");
      setEkKodeTarif(ekConfig.eklaim_kode_tarif?.value || "");
      setEkSimulationSep(ekConfig.eklaim_simulation_sep?.value || "0000S0000000V000001");
      setEkSimulationAutoDelete(ekConfig.eklaim_simulation_auto_delete?.value === "true");
      setShowEkSecretKey(false);
    }

    setConfigDialogOpen(true);
  };

  const handleSave = async () => {
    // Handle BPJS related integrations (each has its own config now)
    if (editingIntegration && isBPJSType(editingIntegration)) {
      await handleSaveBPJS();
    } else if (editingIntegration === "satusehat") {
      await handleSaveSatuSehat();
    } else if (editingIntegration === "eklaim") {
      await handleSaveEKlaim();
    }
  };

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const handleReset = () => {
    if (!editingIntegration) return;
    setResetConfirmOpen(true);
  };

  const executeReset = async () => {
    if (!editingIntegration) return;

    setLoading(true);
    try {
      await integrationsApi.resetConfig(editingIntegration as IntegrationType);
      toast({
        title: "Berhasil",
        description: "Konfigurasi berhasil direset ke default.",
      });
      setResetConfirmOpen(false);
      setConfigDialogOpen(false);
      // Reload configs
      await loadAllBPJSConfigs();
      loadSatuSehatConfig();
      loadEKlaimConfig();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: "Gagal mereset konfigurasi.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBPJS = async () => {
    if (!editingIntegration) return;

    setLoading(true);
    try {
      const updateData: Record<string, string> = {
        cons_id: consId,
        secret_key: secretKey,
        user_key: userKey,
        kode_ppk: kodePPK,
        nama_ppk: namaPPK,
        environment: environment,
        base_url_dev: baseUrlDev,
        base_url_prod: baseUrlProd,
        sync_interval_minutes: syncInterval,
        auto_sync_enabled: autoSyncEnabled ? "true" : "false",
      };

      // Add webhook config for bpjs-antrian
      if (editingIntegration === "bpjs-antrian") {
        updateData.webhook_username = webhookUsername;
        updateData.webhook_password = webhookPassword;
      }
      if (editingIntegration === "bpjs-vclaim") {
        updateData.fingerprint_username = fingerprintUsername;
        updateData.fingerprint_password = fingerprintPassword;
      }

      // Update config for specific BPJS service
      await integrationsApi.updateConfig(
        editingIntegration as IntegrationType,
        updateData,
      );

      const serviceName = getBPJSServiceName(editingIntegration);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `Konfigurasi ${serviceName} berhasil disimpan.`,
      });

      setConfigDialogOpen(false);
      await loadAllBPJSConfigs();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal menyimpan konfigurasi",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSatuSehat = async () => {
    setLoading(true);
    try {
      const updateData: Record<string, string> = {
        client_id: ssClientId,
        client_secret: ssClientSecret,
        organization_id: ssOrgId,
        environment: ssEnvironment,
        base_url_dev: ssBaseUrlDev,
        base_url_prod: ssBaseUrlProd,
        auto_sync_enabled: ssAutoSync ? "true" : "false",
      };

      await integrationsApi.updateConfig("satusehat", updateData);

      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Konfigurasi SatuSehat berhasil disimpan.",
      });

      setConfigDialogOpen(false);
      await loadSatuSehatConfig();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal menyimpan konfigurasi SatuSehat",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEKlaim = async () => {
    setLoading(true);
    try {
      const updateData: Record<string, string> = {
        eklaim_local_url: ekLocalUrl,
        eklaim_secret_key: ekSecretKey,
        eklaim_coder_nik: ekCoderNik,
        eklaim_kode_tarif: ekKodeTarif,
        eklaim_simulation_sep: ekSimulationSep.trim() || "0000S0000000V000001",
        eklaim_simulation_auto_delete: ekSimulationAutoDelete ? "true" : "false",
      };

      await integrationsApi.updateConfig("eklaim", updateData);

      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Konfigurasi E-Klaim berhasil disimpan.",
      });

      setConfigDialogOpen(false);
      await loadEKlaimConfig();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal menyimpan konfigurasi E-Klaim",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTestConnection = async (integrationId: string) => {
    // Check if integration type is valid
    if (!isBPJSType(integrationId) && integrationId !== "satusehat" && integrationId !== "eklaim") {
      toast({
        variant: "destructive",
        title: "Belum Tersedia",
        description: "Integrasi ini belum tersedia.",
      });
      return;
    }

    setTesting(integrationId);

    try {
      const response = await integrationsApi.testConnection(
        integrationId as IntegrationType,
      );
      const result = response.data;

      // Update specific integration status
      setIntegrations((prev) =>
        prev.map((i) => {
          if (i.id === integrationId) {
            return {
              ...i,
              isConnected: result.success,
              lastTested: new Date().toLocaleString("id-ID"),
            };
          }
          return i;
        }),
      );

      if (result.success) {
        toast({
          variant: "success",
          title: "Koneksi Berhasil!",
          description: result.message,
        });
      } else {
        toast({
          variant: "destructive",
          title: "Koneksi Gagal",
          description: result.error,
        });
      }
    } catch (error: any) {
      const errorMsg = error.response?.data?.error || "Gagal menguji koneksi";

      setIntegrations((prev) =>
        prev.map((i) =>
          i.id === integrationId
            ? {
              ...i,
              isConnected: false,
              lastTested: new Date().toLocaleString("id-ID"),
            }
            : i,
        ),
      );

      toast({
        variant: "destructive",
        title: "Error",
        description: errorMsg,
      });
    } finally {
      setTesting(null);
    }
  };

  const handleTestVClaim = async () => {
    setVclaimTesting(true);
    setVclaimTestResult(null);
    setVclaimTestError(null);

    try {
      const response = await vclaimApi.getPropinsi();
      const data = response.data.data;
      setVclaimTestResult(data);
      toast({
        variant: "success",
        title: "VClaim Berhasil!",
        description: `Endpoint /referensi/propinsi berhasil. Ditemukan ${data?.length || 0} propinsi.`,
      });
    } catch (error: any) {
      const errorMsg =
        error.response?.data?.error ||
        error.message ||
        "Gagal menghubungi VClaim";
      setVclaimTestError(errorMsg);
      toast({
        variant: "destructive",
        title: "VClaim Gagal",
        description: errorMsg,
      });
    } finally {
      setVclaimTesting(false);
    }
  };

  const handleRunOutboundIPTest = async (overrides?: {
    expected_ip?: string;
    interface?: string;
    target?: string;
  }) => {
    setOutboundTesting(true);
    setOutboundError(null);
    try {
      const expected = (overrides?.expected_ip ?? expectedOutboundIP).trim();
      const iface = (overrides?.interface ?? outboundInterface).trim();
      const target = (overrides?.target ?? outboundTargetHost).trim();

      const params: { expected_ip?: string; interface?: string; target?: string } = {};
      if (expected) params.expected_ip = expected;
      if (iface) params.interface = iface;
      if (target) params.target = target;

      const response = await integrationsApi.testOutboundIP(params);
      const data = response.data;
      setOutboundResult(data);
      setOutboundRawResponse(JSON.stringify(data, null, 2));

      if (expected && data.matched === false) {
        toast({
          variant: "destructive",
          title: "IP Outbound Tidak Sesuai",
          description: `IP keluar ${data.public_ip || "-"} != Expected ${expected}`,
        });
      }
    } catch (error: any) {
      const errData = error.response?.data;
      const errorMsg =
        errData?.error || error.message || "Gagal memeriksa IP outbound server";
      setOutboundError(errorMsg);
      setOutboundResult(null);
      setOutboundRawResponse(
        errData ? JSON.stringify(errData, null, 2) : errorMsg,
      );
      toast({
        variant: "destructive",
        title: "Test IP Outbound Gagal",
        description: errorMsg,
      });
    } finally {
      setOutboundTesting(false);
    }
  };

  const handleOpenOutboundDialog = () => {
    setOutboundDialogOpen(true);
    handleRunOutboundIPTest();
  };

  const handleCopyOutboundJson = async () => {
    if (!outboundRawResponse) return;
    try {
      await navigator.clipboard.writeText(outboundRawResponse);
      setCopiedOutboundJson(true);
      setTimeout(() => setCopiedOutboundJson(false), 1500);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal menyalin",
        description: "Clipboard tidak tersedia di browser ini.",
      });
    }
  };

  const handleCopyPublicIp = async () => {
    if (!outboundResult?.public_ip) return;
    try {
      await navigator.clipboard.writeText(outboundResult.public_ip);
      setCopiedPublicIp(true);
      setTimeout(() => setCopiedPublicIp(false), 1500);
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal menyalin",
        description: "Clipboard tidak tersedia di browser ini.",
      });
    }
  };

  const getStatusBadge = (integration: IntegrationItem) => {
    if (!integration.isConfigured) {
      return (
        <Badge variant="secondary" className="gap-1">
          <AlertCircle className="h-3 w-3" />
          Belum Dikonfigurasi
        </Badge>
      );
    }
    return (
      <Badge className="bg-green-100 text-green-800 border-green-300 gap-1">
        <CheckCircle className="h-3 w-3" />
        Terkonfigurasi
      </Badge>
    );
  };

  const getConnectionBadge = (integration: IntegrationItem) => {
    if (!integration.isConfigured) {
      return <span className="text-muted-foreground text-sm">-</span>;
    }

    if (integration.isConnected === null) {
      return (
        <Badge variant="outline" className="gap-1">
          <AlertCircle className="h-3 w-3" />
          Belum Diuji
        </Badge>
      );
    }

    if (integration.isConnected) {
      return (
        <Badge className="bg-green-100 text-green-800 border-green-300 gap-1">
          <Wifi className="h-3 w-3" />
          Terhubung
        </Badge>
      );
    }

    return (
      <Badge variant="destructive" className="gap-1">
        <WifiOff className="h-3 w-3" />
        Tidak Terhubung
      </Badge>
    );
  };

  const columns: ColumnDef<IntegrationItem>[] = [
    {
      accessorKey: "name",
      header: "Integrasi",
      cell: ({ row }) => {
        const integration = row.original;
        return (
          <div className="flex items-center gap-2 min-w-0 max-w-[240px]" title={integration.description}>
            <div className="flex size-6 shrink-0 items-center justify-center rounded-[5px] border border-[var(--line)] bg-[var(--rail)] text-[var(--wa)] [&>svg]:size-3.5">
              {integration.icon}
            </div>
            <span className="text-xs font-semibold text-[var(--ink)] truncate">{integration.name}</span>
          </div>
        );
      },
    },
    {
      accessorKey: "category",
      header: "Kategori",
      cell: ({ row }) => (
        <Badge variant="outline">{row.original.category || "-"}</Badge>
      ),
    },
    {
      id: "status",
      header: "Status Konfigurasi",
      cell: ({ row }) => getStatusBadge(row.original),
    },
    {
      id: "connection",
      header: "Status Koneksi",
      cell: ({ row }) => getConnectionBadge(row.original),
    },
    {
      accessorKey: "environment",
      header: "Environment",
      cell: ({ row }) => {
        const integration = row.original;
        return integration.isConfigured && integration.environment ? (
          <Badge
            variant={
              integration.environment === "production" ? "default" : "secondary"
            }
          >
            {integration.environment === "production"
              ? "Production"
              : "Development"}
          </Badge>
        ) : (
          <span className="text-muted-foreground text-sm">-</span>
        );
      },
    },
    {
      accessorKey: "lastTested",
      header: "Terakhir Diuji",
      cell: ({ row }) => {
        return row.original.lastTested ? (
          <span className="text-sm text-muted-foreground">
            {row.original.lastTested}
          </span>
        ) : (
          <span className="text-muted-foreground text-sm">-</span>
        );
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const integration = row.original;
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-[5px] px-2.5 text-xs"
              onClick={() => handleTestConnection(integration.id)}
              disabled={!integration.isConfigured || testing === integration.id}
            >
              {testing === integration.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plug className="h-3.5 w-3.5" />
              )}
              <span className="ml-1.5 hidden sm:inline">Test</span>
            </Button>
            <Button
              variant="brand"
              size="sm"
              className="h-7 rounded-[5px] px-2.5 text-xs"
              onClick={() => handleOpenConfig(integration.id)}
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="ml-1.5 hidden sm:inline">Konfigurasi</span>
            </Button>
          </div>
        );
      },
    },
  ];

  if (fetching) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Konfigurasi Integrasi"
        description="Kelola integrasi dengan sistem eksternal"
        onBack={() => navigate(-1)}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenOutboundDialog}
            >
              <Globe className="h-4 w-4 mr-2" />
              Cek IP Outbound
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                loadAllBPJSConfigs();
                loadSatuSehatConfig();
                loadEKlaimConfig();
              }}
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        }
      />
      <PageContent>
        <DataTable
          tableId="integrations-config"
          columns={columns}
          data={integrations}
          searchPlaceholder="Cari integrasi..."
        />
      </PageContent>

      {/* BPJS Config Drawer (Warm Paper Workbench) */}
      <Sheet
        open={configDialogOpen && isBPJSType(editingIntegration || "")}
        onOpenChange={setConfigDialogOpen}
      >
        <SheetContent side="right" className="w-full sm:w-[640px] sm:max-w-[640px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]">
          <SheetHeader className="px-5 py-3.5 pr-12 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0 text-left shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <Stethoscope className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Konfigurasi BPJS{" "}
                  {editingIntegration ? getBPJSServiceName(editingIntegration) : ""}
                </SheetTitle>
                <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  Kredensial &amp; endpoint untuk layanan BPJS{" "}
                  {editingIntegration ? getBPJSServiceName(editingIntegration) : ""}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_input]:bg-[var(--canvas)] [&_[role=combobox]]:h-8 [&_[role=combobox]]:rounded-[5px] [&_[role=combobox]]:text-xs [&_[role=combobox]]:bg-[var(--canvas)]">
            {/* 01 · Kredensial */}
            <div className="px-5 py-4 bg-[var(--subtle)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                01 · Kredensial BPJS{" "}
                {editingIntegration
                  ? getBPJSServiceName(editingIntegration)
                  : ""}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="consId">Consumer ID</Label>
                  <Input
                    id="consId"
                    value={consId}
                    onChange={(e) => setConsId(e.target.value)}
                    placeholder="Masukkan Consumer ID"
                    className="font-mono"
                  />
                  {getCurrentBPJSConfig().cons_id?.has_value && (
                    <p className="text-[11px] text-[var(--wa)] flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Sudah dikonfigurasi
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="secretKey">Secret Key</Label>
                  <div className="relative">
                    <Input
                      id="secretKey"
                      type={showSecretKey ? "text" : "password"}
                      value={secretKey}
                      onChange={(e) => setSecretKey(e.target.value)}
                      placeholder={
                        getCurrentBPJSConfig().secret_key?.has_value
                          ? "••••••••"
                          : "Masukkan Secret Key"
                      }
                      className="pr-9 font-mono"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-8 w-8"
                      onClick={() => setShowSecretKey(!showSecretKey)}
                    >
                      {showSecretKey ? (
                        <EyeOff className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                      ) : (
                        <Eye className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                      )}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="userKey">User Key</Label>
                  <div className="relative">
                    <Input
                      id="userKey"
                      type={showUserKey ? "text" : "password"}
                      value={userKey}
                      onChange={(e) => setUserKey(e.target.value)}
                      placeholder={
                        getCurrentBPJSConfig().user_key?.has_value
                          ? "••••••••"
                          : "Masukkan User Key"
                      }
                      className="pr-9 font-mono"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-8 w-8"
                      onClick={() => setShowUserKey(!showUserKey)}
                    >
                      {showUserKey ? (
                        <EyeOff className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                      ) : (
                        <Eye className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* 02 · Info Faskes */}
            <div className="px-5 py-4 bg-[var(--canvas)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                02 · Informasi Fasilitas Kesehatan
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="kodePPK">Kode PPK</Label>
                  <Input
                    id="kodePPK"
                    value={kodePPK}
                    onChange={(e) => setKodePPK(e.target.value)}
                    placeholder="Contoh: 0301R001"
                    className="font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="namaPPK">Nama Faskes</Label>
                  <Input
                    id="namaPPK"
                    value={namaPPK}
                    onChange={(e) => setNamaPPK(e.target.value)}
                    placeholder="Nama Rumah Sakit"
                  />
                </div>
              </div>
            </div>

            {/* 03 · Environment */}
            <div className="px-5 py-4 bg-[var(--subtle)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                03 · Environment &amp; Endpoint
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="environment">Environment Aktif</Label>
                  <Select value={environment} onValueChange={setEnvironment}>
                    <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="development">Development</SelectItem>
                      <SelectItem value="production">Production</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="baseUrlDev">URL Development</Label>
                  <Input
                    id="baseUrlDev"
                    value={baseUrlDev}
                    onChange={(e) => setBaseUrlDev(e.target.value)}
                    className="font-mono"
                    placeholder={
                      editingIntegration === "bpjs-vclaim"
                        ? "https://dvlp.bpjs-kesehatan.go.id/VClaim-Rest-2.0"
                        : editingIntegration === "bpjs-apotek"
                          ? "https://dvlp.bpjs-kesehatan.go.id/apotek-rest/"
                          : editingIntegration === "bpjs-aplicare"
                            ? "https://dvlp.bpjs-kesehatan.go.id:8888/aplicaresws/rest"
                            : editingIntegration === "bpjs-icare"
                              ? "https://apijkn-dev.bpjs-kesehatan.go.id/ihs_dev/api/rs"
                              : "https://apijkn-dev.bpjs-kesehatan.go.id"
                    }
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="baseUrlProd">URL Production</Label>
                  <Input
                    id="baseUrlProd"
                    value={baseUrlProd}
                    onChange={(e) => setBaseUrlProd(e.target.value)}
                    className="font-mono"
                    placeholder="https://apijkn.bpjs-kesehatan.go.id"
                  />
                </div>
              </div>
            </div>

            {/* 04 · Sinkronisasi */}
            <div className="px-5 py-4 bg-[var(--canvas)] space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                04 · Pengaturan Sinkronisasi
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="syncInterval">Interval Sinkronisasi (menit)</Label>
                  <Input
                    id="syncInterval"
                    type="number"
                    min="1"
                    max="60"
                    value={syncInterval}
                    onChange={(e) => setSyncInterval(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-medium">Auto Sync</Label>
                  <div className="flex items-center space-x-2 pt-2">
                    <Switch
                      checked={autoSyncEnabled}
                      onCheckedChange={setAutoSyncEnabled}
                    />
                    <Label className="text-sm text-muted-foreground">
                      {autoSyncEnabled ? "Aktif" : "Nonaktif"}
                    </Label>
                  </div>
                </div>
              </div>
            </div>

            {/* 05 · Webhook Config - Only for BPJS Antrian */}
            {editingIntegration === "bpjs-antrian" && (
              <div className="px-5 py-4 bg-[var(--subtle)] space-y-3">
                <div>
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    05 · Konfigurasi Webhook RS
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)] mt-1 pl-3">
                    Kredensial untuk BPJS mengakses endpoint webhook RS. Kosongkan untuk memakai akun user SIMRS.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="webhookUsername">Webhook Username (Opsional)</Label>
                    <Input
                      id="webhookUsername"
                      placeholder="Kosongkan untuk pakai user SIMRS"
                      value={webhookUsername}
                      onChange={(e) => setWebhookUsername(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="webhookPassword">Webhook Password (Opsional)</Label>
                    <div className="relative">
                      <Input
                        id="webhookPassword"
                        type={showWebhookPassword ? "text" : "password"}
                        placeholder="Kosongkan untuk pakai user SIMRS"
                        value={webhookPassword}
                        onChange={(e) => setWebhookPassword(e.target.value)}
                        className="pr-9"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-8 w-8"
                        onClick={() => setShowWebhookPassword(!showWebhookPassword)}
                      >
                        {showWebhookPassword ? (
                          <EyeOff className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                        ) : (
                          <Eye className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {editingIntegration === "bpjs-vclaim" && (
              <div className="px-5 py-4 bg-[var(--subtle)] space-y-3">
                <div>
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)] flex items-center gap-1.5">
                    <Fingerprint className="h-3.5 w-3.5 text-[var(--wa)]" />
                    05 · Kredensial Aplikasi Sidik Jari
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)] mt-1 pl-3">
                    Dipakai oleh tombol sidik jari di Patient Search Show untuk membuka After.exe dan login otomatis.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="fingerprintUsername">Username Sidik Jari</Label>
                    <Input
                      id="fingerprintUsername"
                      placeholder="Masukkan username aplikasi sidik jari"
                      value={fingerprintUsername}
                      onChange={(e) => setFingerprintUsername(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="fingerprintPassword">Password Sidik Jari</Label>
                    <div className="relative">
                      <Input
                        id="fingerprintPassword"
                        type={showFingerprintPassword ? "text" : "password"}
                        placeholder="Masukkan password aplikasi sidik jari"
                        value={fingerprintPassword}
                        onChange={(e) => setFingerprintPassword(e.target.value)}
                        className="pr-9"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-8 w-8"
                        onClick={() => setShowFingerprintPassword(!showFingerprintPassword)}
                      >
                        {showFingerprintPassword ? (
                          <EyeOff className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                        ) : (
                          <Eye className="h-3.5 w-3.5 text-[var(--ink-3)]" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Test VClaim - Only for bpjs-vclaim */}
            {editingIntegration === "bpjs-vclaim" && (
              <div className="px-5 py-4 bg-[var(--canvas)] space-y-3">
                <div>
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    06 · Test VClaim API
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)] mt-1 pl-3">
                    Uji koneksi VClaim dengan mengambil data referensi propinsi dari endpoint <code className="font-mono">/referensi/propinsi</code>.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[5px] px-3 text-xs"
                  onClick={handleTestVClaim}
                  disabled={vclaimTesting}
                >
                  {vclaimTesting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Plug className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Test VClaim - Referensi Propinsi
                </Button>

                {vclaimTestError && (
                  <div className="rounded-[6px] border border-red-200 bg-red-50 p-3">
                    <div className="flex items-center gap-2 text-red-800">
                      <AlertCircle className="h-4 w-4" />
                      <span className="text-xs font-semibold">Gagal</span>
                    </div>
                    <p className="text-xs text-red-700 mt-1">{vclaimTestError}</p>
                  </div>
                )}

                {vclaimTestResult && (
                  <div className="rounded-[6px] border border-[var(--wa)]/25 bg-[var(--wa-tint)] p-3">
                    <div className="flex items-center gap-2 text-[var(--wa)] mb-2">
                      <CheckCircle className="h-3.5 w-3.5" />
                      <span className="text-xs font-semibold">
                        Berhasil - {vclaimTestResult.length} propinsi ditemukan
                      </span>
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-[5px] border border-[var(--line)] bg-[var(--canvas)]">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[var(--line)]">
                            <th className="text-left py-1 px-2">Kode</th>
                            <th className="text-left py-1 px-2">Nama Propinsi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {vclaimTestResult.map((item, idx) => (
                            <tr key={idx} className="border-b border-[var(--line)] last:border-0">
                              <td className="py-1 px-2 font-mono">{item.kode}</td>
                              <td className="py-1 px-2">{item.nama}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mapping Poli & Dokter */}
            <div className="px-5 py-4 bg-[var(--canvas)] space-y-2.5">
              <div>
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Mapping Data
                </div>
                <p className="text-[11px] text-[var(--ink-3)] mt-1 pl-3">
                  Petakan ruangan poliklinik dan dokter SIMRS dengan kode BPJS untuk antrian online.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[5px] px-3 text-xs"
                  onClick={() => {
                    setConfigDialogOpen(false);
                    navigate("/bpjs/mapping");
                  }}
                >
                  <Building2 className="h-3.5 w-3.5 mr-1.5" />
                  Kelola Mapping
                </Button>
              </div>
            </div>
          </div>

          <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 shrink-0">
            <div className="flex w-full justify-between items-center gap-2">
              <Button
                variant="destructive"
                onClick={handleReset}
                disabled={loading}
                size="sm"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reset Default
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[5px] px-3 text-xs"
                  onClick={() => setConfigDialogOpen(false)}
                >
                  Batal
                </Button>
                <Button variant="brand" size="sm" className="h-8 rounded-[5px] px-3.5 text-xs" onClick={handleSave} disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5 mr-1.5" />
                      Simpan
                    </>
                  )}
                </Button>
              </div>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* SatuSehat Config Drawer */}
      <Sheet
        open={configDialogOpen && editingIntegration === "satusehat"}
        onOpenChange={setConfigDialogOpen}
      >
        <SheetContent side="right" className="w-full sm:w-[620px] sm:max-w-[620px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]">
          <SheetHeader className="px-5 py-3.5 pr-12 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0 text-left shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Konfigurasi SatuSehat
                </SheetTitle>
                <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  Integrasi dengan platform SatuSehat Kemenkes (FHIR R4)
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_input]:bg-[var(--canvas)]">
            {/* Kredensial */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Kredensial OAuth2</h4>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="ssClientId" className="text-xs font-medium">
                    Client ID
                  </Label>
                  <Input
                    id="ssClientId"
                    value={ssClientId}
                    onChange={(e) => setSsClientId(e.target.value)}
                    placeholder="Masukkan Client ID"
                  />
                  {ssConfig.client_id?.has_value && (
                    <p className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Sudah dikonfigurasi
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="ssClientSecret"
                    className="text-xs font-medium"
                  >
                    Client Secret
                  </Label>
                  <div className="relative">
                    <Input
                      id="ssClientSecret"
                      type={showSsClientSecret ? "text" : "password"}
                      value={ssClientSecret}
                      onChange={(e) => setSsClientSecret(e.target.value)}
                      placeholder={
                        ssConfig.client_secret?.has_value
                          ? "••••••••"
                          : "Masukkan Client Secret"
                      }
                      className="pr-10"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-0 top-0 h-full px-3"
                      onClick={() => setShowSsClientSecret(!showSsClientSecret)}
                    >
                      {showSsClientSecret ? (
                        <EyeOff className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <Eye className="h-4 w-4 text-muted-foreground" />
                      )}
                    </Button>
                  </div>
                  {ssConfig.client_secret?.has_value && (
                    <p className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      Terenkripsi
                    </p>
                  )}
                </div>
              </div>
            </div>

            <hr />

            {/* Organization Info */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Informasi Organisasi</h4>
              <div className="space-y-2">
                <Label htmlFor="ssOrgId" className="text-xs font-medium">
                  Organization ID (IHS Number)
                </Label>
                <Input
                  id="ssOrgId"
                  value={ssOrgId}
                  onChange={(e) => setSsOrgId(e.target.value)}
                  placeholder="Contoh: 10000001"
                />
                <p className="text-xs text-muted-foreground">
                  ID Organisasi dari SatuSehat, digunakan untuk mengambil data
                  encounter yang sudah dikirim sebelumnya
                </p>
              </div>
            </div>

            <hr />

            {/* Environment */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Environment</h4>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label
                    htmlFor="ssEnvironment"
                    className="text-xs font-medium"
                  >
                    Environment
                  </Label>
                  <Select
                    value={ssEnvironment}
                    onValueChange={setSsEnvironment}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="development">
                        Staging/Development
                      </SelectItem>
                      <SelectItem value="production">Production</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ssBaseUrlDev" className="text-xs font-medium">
                    URL Staging
                  </Label>
                  <Input
                    id="ssBaseUrlDev"
                    value={ssBaseUrlDev}
                    onChange={(e) => setSsBaseUrlDev(e.target.value)}
                    placeholder="https://api-satusehat-stg.dto.kemkes.go.id"
                  />
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor="ssBaseUrlProd"
                    className="text-xs font-medium"
                  >
                    URL Production
                  </Label>
                  <Input
                    id="ssBaseUrlProd"
                    value={ssBaseUrlProd}
                    onChange={(e) => setSsBaseUrlProd(e.target.value)}
                    placeholder="https://api-satusehat.kemkes.go.id"
                  />
                </div>
              </div>
            </div>

            <hr />

            {/* Auto Sync */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Pengaturan Sinkronisasi</h4>
              <div className="space-y-2">
                <Label className="text-xs font-medium">
                  Auto Sync ke SatuSehat
                </Label>
                <div className="flex items-center space-x-2 pt-2">
                  <Switch
                    checked={ssAutoSync}
                    onCheckedChange={setSsAutoSync}
                  />
                  <Label className="text-sm text-muted-foreground">
                    {ssAutoSync
                      ? "Aktif - Data akan otomatis dikirim ke SatuSehat"
                      : "Nonaktif"}
                  </Label>
                </div>
              </div>
            </div>
          </div>

          <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 shrink-0">
            <div className="flex w-full justify-between items-center gap-2">
              <Button
                variant="destructive"
                onClick={handleReset}
                disabled={loading}
                size="sm"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reset Default
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setConfigDialogOpen(false)}
                >
                  Batal
                </Button>
                <Button variant="brand" size="sm" className="h-8 rounded-[5px] px-3.5 text-xs" onClick={handleSave} disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5 mr-1.5" />
                      Simpan
                    </>
                  )}
                </Button>
              </div>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* E-Klaim Config Drawer */}
      <Sheet
        open={configDialogOpen && editingIntegration === "eklaim"}
        onOpenChange={setConfigDialogOpen}
      >
        <SheetContent side="right" className="w-full sm:w-[580px] sm:max-w-[580px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]">
          <SheetHeader className="px-5 py-3.5 pr-12 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0 text-left shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Konfigurasi E-Klaim
                </SheetTitle>
                <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                  Integrasi dengan Server E-Klaim (INA-CBG)
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_input]:bg-[var(--canvas)]">
            {/* Server URL */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Server E-Klaim</h4>
              <div className="space-y-2">
                <Label htmlFor="ekLocalUrl" className="text-xs font-medium">
                  URL Server E-Klaim
                </Label>
                <Input
                  id="ekLocalUrl"
                  value={ekLocalUrl}
                  onChange={(e) => setEkLocalUrl(e.target.value)}
                  placeholder="http://localhost/E-Klaim/ws.php"
                />
                {ekConfig.eklaim_local_url?.has_value && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle className="h-3 w-3" />
                    Sudah dikonfigurasi
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Alamat penuh ke endpoint ws.php pada server E-Klaim
                </p>
              </div>
            </div>

            <hr />

            {/* Secret Key */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Kredensial</h4>
              <div className="space-y-2">
                <Label htmlFor="ekSecretKey" className="text-xs font-medium">
                  Secret Key
                </Label>
                <div className="relative">
                  <Input
                    id="ekSecretKey"
                    type={showEkSecretKey ? "text" : "password"}
                    value={ekSecretKey}
                    onChange={(e) => setEkSecretKey(e.target.value)}
                    placeholder={
                      ekConfig.eklaim_secret_key?.has_value
                        ? "••••••••"
                        : "Masukkan Secret Key"
                    }
                    className="pr-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowEkSecretKey(!showEkSecretKey)}
                  >
                    {showEkSecretKey ? (
                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <Eye className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                </div>
                {ekConfig.eklaim_secret_key?.has_value && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle className="h-3 w-3" />
                    Terenkripsi
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Secret key yang digunakan untuk mengenkripsi data ke E-Klaim
                </p>
              </div>
            </div>

            <hr />

            {/* Coder NIK */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Koder Default</h4>
              <div className="space-y-2">
                <Label htmlFor="ekCoderNik" className="text-xs font-medium">
                  NIK Koder Default
                </Label>
                <Input
                  id="ekCoderNik"
                  value={ekCoderNik}
                  onChange={(e) => setEkCoderNik(e.target.value)}
                  placeholder="Masukkan NIK Koder"
                />
                {ekConfig.eklaim_coder_nik?.has_value && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle className="h-3 w-3" />
                    Sudah dikonfigurasi
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  NIK koder BPJS yang digunakan sebagai default saat mengirim
                  klaim
                </p>
              </div>
            </div>

            <hr />

            {/* Kode Tarif RS */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Kode Tarif RS</h4>
              <div className="space-y-2">
                <Label htmlFor="ekKodeTarif" className="text-xs font-medium">
                  Jenis Tarif RS Default
                </Label>
                <select
                  id="ekKodeTarif"
                  value={ekKodeTarif}
                  onChange={(e) => setEkKodeTarif(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">-- Pilih Kode Tarif --</option>
                  <option value="AP">AP - RS Kelas A Pemerintah</option>
                  <option value="AS">AS - RS Kelas A Swasta</option>
                  <option value="BP">BP - RS Kelas B Pemerintah</option>
                  <option value="BS">BS - RS Kelas B Swasta</option>
                  <option value="CP">CP - RS Kelas C Pemerintah</option>
                  <option value="CS">CS - RS Kelas C Swasta</option>
                  <option value="DP">DP - RS Kelas D Pemerintah</option>
                  <option value="DS">DS - RS Kelas D Swasta</option>
                  <option value="RSCM">RSCM - RSUPN Cipto Mangunkusumo</option>
                  <option value="RSJP">RSJP - RSJPD Harapan Kita</option>
                  <option value="RSD">RSD - RS Kanker Dharmais</option>
                  <option value="RSAB">RSAB - RSAB Harapan Kita</option>
                </select>
                {ekConfig.eklaim_kode_tarif?.has_value && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle className="h-3 w-3" />
                    Sudah dikonfigurasi: {ekConfig.eklaim_kode_tarif.value}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Kode tarif RS yang otomatis terisi saat membuat klaim baru
                </p>
              </div>
            </div>

            <hr />

            {/* Simulasi Tarif / Kendali Biaya */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold">Simulasi Tarif (Kendali Biaya)</h4>
              <div className="space-y-2">
                <Label htmlFor="ekSimulationSep" className="text-xs font-medium">
                  Nomor SEP Simulasi
                </Label>
                <Input
                  id="ekSimulationSep"
                  value={ekSimulationSep}
                  onChange={(e) => setEkSimulationSep(e.target.value)}
                  placeholder="0000S0000000V000001"
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  Satu nomor SEP dummy khusus untuk estimasi tarif INA-CBG di rekam medis. Tidak disimpan ke tabel SEP maupun daftar klaim pasien, dan tidak pernah difinalisasi.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2.5">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-medium text-[var(--ink)]">
                    Hapus klaim simulasi otomatis setelah grouping
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Nonaktif (disarankan): pakai ulang 1 draft SEP dummy agar lebih cepat. Aktif: panggil delete_claim setiap selesai estimasi.
                  </p>
                </div>
                <Switch
                  checked={ekSimulationAutoDelete}
                  onCheckedChange={setEkSimulationAutoDelete}
                />
              </div>
            </div>
          </div>

          <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 shrink-0">
            <div className="flex w-full justify-between items-center gap-2">
              <Button
                variant="destructive"
                onClick={handleReset}
                disabled={loading}
                size="sm"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reset Default
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[5px] px-3 text-xs"
                  onClick={() => setConfigDialogOpen(false)}
                >
                  Batal
                </Button>
                <Button variant="brand" size="sm" className="h-8 rounded-[5px] px-3.5 text-xs" onClick={handleSave} disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5 mr-1.5" />
                      Simpan
                    </>
                  )}
                </Button>
              </div>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Outbound IP & VPN Route Test Dialog */}
      <Dialog open={outboundDialogOpen} onOpenChange={setOutboundDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              Test IP Outbound &amp; Rute VPN BPJS
            </DialogTitle>
            <DialogDescription>
              Memeriksa IP publik yang dipakai server saat HIT keluar serta interface jaringan menuju endpoint BPJS.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="expected-ip">Expected Public IP (Opsional)</Label>
                <Input
                  id="expected-ip"
                  placeholder="contoh: 103.xxx.xxx.xxx"
                  value={expectedOutboundIP}
                  onChange={(e) => setExpectedOutboundIP(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="outbound-iface">Interface (Opsional)</Label>
                <Input
                  id="outbound-iface"
                  placeholder="contoh: wg0"
                  value={outboundInterface}
                  onChange={(e) => setOutboundInterface(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="outbound-target">Host BPJS Tambahan (Opsional)</Label>
                <Input
                  id="outbound-target"
                  placeholder="contoh: new-api.bpjs-kesehatan.go.id"
                  value={outboundTargetHost}
                  onChange={(e) => setOutboundTargetHost(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => handleRunOutboundIPTest()}
                disabled={outboundTesting}
              >
                {outboundTesting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Menguji Koneksi...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Jalankan Test
                  </>
                )}
              </Button>
            </div>

            {outboundError && (
              <div className="p-3 rounded-md bg-destructive/10 border border-destructive/30 text-sm text-destructive flex items-start gap-2">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{outboundError}</span>
              </div>
            )}

            {outboundResult && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 p-4 rounded-lg border-2 border-blue-500/60 bg-blue-50/80 dark:bg-blue-950/30 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                        IP Publik yang HIT ke API Luar
                      </span>
                      {outboundResult.public_ip && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleCopyPublicIp}
                          className="h-6 px-2 text-xs text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                        >
                          {copiedPublicIp ? (
                            <>
                              <Check className="h-3 w-3 mr-1" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 mr-1" />
                              Salin IP
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-2xl font-bold text-blue-950 dark:text-blue-100 select-all">
                        {outboundResult.public_ip || "-"}
                      </span>
                      {outboundResult.outbound_interface && (
                        <Badge className="bg-blue-600 text-white hover:bg-blue-600 font-mono">
                          Interface: {outboundResult.outbound_interface}
                        </Badge>
                      )}
                      {outboundResult.expected_ip && (
                        outboundResult.matched ? (
                          <Badge className="bg-green-100 text-green-800 border-green-300">
                            Cocok dengan Expected IP
                          </Badge>
                        ) : (
                          <Badge variant="destructive">
                            Tidak Cocok ({outboundResult.expected_ip})
                          </Badge>
                        )
                      )}
                    </div>
                    <div className="text-xs text-blue-800/80 dark:text-blue-300/80">
                      {outboundResult.provider
                        ? `Terdeteksi lewat ${outboundResult.provider} (${outboundResult.latency_ms} ms)`
                        : "Provider cek IP gagal"}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg border bg-muted/40 space-y-1.5 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-muted-foreground">
                        IP Pengakses / Client (Browser)
                      </div>
                      <div className="font-mono text-base font-semibold mt-1">
                        {outboundResult.client_ip || "-"}
                      </div>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {outboundResult.checked_at || ""}
                    </div>
                  </div>
                </div>

                {outboundResult.interfaces && outboundResult.interfaces.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">
                      Interface Jaringan Server
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {outboundResult.interfaces.map((iface) => (
                        <Badge
                          key={iface.name}
                          variant={iface.up ? "outline" : "secondary"}
                          className="font-mono text-xs cursor-pointer"
                          onClick={() => setOutboundInterface(iface.name)}
                          title="Klik untuk filter interface ini"
                        >
                          {iface.name}: {iface.ipv4.join(", ")}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Rute &amp; Koneksi TCP :443 ke Server BPJS
                  </Label>
                  <div className="border rounded-md overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 border-b">
                        <tr>
                          <th className="text-left p-2 font-medium">Host BPJS</th>
                          <th className="text-left p-2 font-medium">IP Publik HIT</th>
                          <th className="text-left p-2 font-medium">Interface / Local IP</th>
                          <th className="text-left p-2 font-medium">Resolved IP</th>
                          <th className="text-left p-2 font-medium">TCP :443</th>
                          <th className="text-right p-2 font-medium">Latency</th>
                        </tr>
                      </thead>
                      <tbody>
                        {outboundResult.bpjs_routes?.map((route) => {
                          const sameOutboundRoute =
                            !outboundResult.outbound_interface ||
                            !route.interface ||
                            route.interface === outboundResult.outbound_interface;
                          return (
                            <tr key={route.host} className="border-b last:border-b-0">
                              <td className="p-2 font-mono">{route.host}</td>
                              <td className="p-2 font-mono">
                                {outboundResult.public_ip && sameOutboundRoute ? (
                                  <Badge className="bg-blue-100 text-blue-900 border-blue-300 hover:bg-blue-100 font-mono font-semibold">
                                    {outboundResult.public_ip}
                                  </Badge>
                                ) : route.interface && !sameOutboundRoute ? (
                                  <Badge className="bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-100 font-mono">
                                    Split-tunnel: {route.interface}
                                  </Badge>
                                ) : (
                                  "-"
                                )}
                              </td>
                              <td className="p-2 font-mono">
                                {route.interface ? `${route.interface} (${route.local_ip})` : route.local_ip || "-"}
                              </td>
                              <td className="p-2 font-mono">
                                {route.resolved_ips?.join(", ") || "-"}
                              </td>
                              <td className="p-2">
                                {route.tcp_443_ok ? (
                                  <Badge className="bg-green-100 text-green-800 border-green-300">
                                    OK
                                  </Badge>
                                ) : (
                                  <div className="space-y-0.5">
                                    <Badge variant="destructive">Gagal</Badge>
                                    {route.error && (
                                      <div className="text-[11px] text-destructive break-all">
                                        {route.error}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="p-2 text-right font-mono">
                                {route.latency_ms} ms
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {outboundRawResponse && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-muted-foreground">
                    Response Sistem (JSON)
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCopyOutboundJson}
                    className="h-7 px-2 text-xs"
                  >
                    {copiedOutboundJson ? (
                      <>
                        <Check className="h-3.5 w-3.5 mr-1 text-green-600" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 mr-1" />
                        Salin JSON
                      </>
                    )}
                  </Button>
                </div>
                <pre className="p-3 rounded-md bg-muted text-xs font-mono overflow-x-auto max-h-48 border">
                  {outboundRawResponse}
                </pre>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOutboundDialogOpen(false)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        onConfirm={executeReset}
        title="Reset Konfigurasi?"
        description="Reset konfigurasi ke default? Semua nilai yang tersimpan akan dihapus."
        confirmText="Ya, Reset"
        cancelText="Batal"
        variant="destructive"
        loading={loading}
      />
    </PageShell>
  );
}
