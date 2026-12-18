import { useState, useEffect, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  Send,
  Copy,
  Check,
  CheckCircle,
  XCircle,
  RefreshCw,
  Terminal,
  Braces,
  Key,
  Database,
  History,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { BPJSPageFrame } from "./shared-page-chrome";
import { DetailFormSkeleton } from "@/components/ui/page-skeleton";

interface BPJSConfig {
  cons_id: string;
  secret_key: string;
  user_key: string;
  environment: string;
  base_url_dev: string;
  base_url_prod: string;
}

interface APITestResult {
  success: boolean;
  request: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: string;
  };
  response: {
    status_code: number;
    headers: Record<string, string[]>;
    body: string;
    duration_ms: number;
  };
  error?: string;
  config: {
    environment: string;
    base_url: string;
    cons_id: string;
  };
}

interface PresetEndpoint {
  group: "Referensi" | "Monitoring" | "Transaksi";
  label: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  endpoint: string;
  body: string;
}

interface SessionHistoryItem {
  id: number;
  method: string;
  endpoint: string;
  env: string;
  statusCode: number;
  durationMs: number;
  success: boolean;
  body: string;
  result: APITestResult;
}

const todayISO = () => new Date().toISOString().slice(0, 10);

function buildPresets(): PresetEndpoint[] {
  const today = todayISO();
  return [
    { group: "Referensi", label: "Referensi Poli", method: "GET", endpoint: "/ref/poli", body: "" },
    { group: "Referensi", label: "Referensi Dokter", method: "GET", endpoint: "/ref/dokter", body: "" },
    {
      group: "Referensi",
      label: "Jadwal Dokter",
      method: "GET",
      endpoint: `/jadwaldokter/kodepoli/ANA/tanggal/${today}`,
      body: "",
    },
    {
      group: "Monitoring",
      label: "Antrean Aktif",
      method: "GET",
      endpoint: "/antrean/pendaftaran/aktif",
      body: "",
    },
    {
      group: "Monitoring",
      label: "Antrean Per Tanggal",
      method: "GET",
      endpoint: `/antrean/pendaftaran/tanggal/${today}`,
      body: "",
    },
    {
      group: "Monitoring",
      label: "Dashboard Waktu Tunggu",
      method: "GET",
      endpoint: `/dashboard/waktutunggu/tanggal/${today}/waktu/rs`,
      body: "",
    },
    {
      group: "Transaksi",
      label: "Tambah Antrean",
      method: "POST",
      endpoint: "/antrean/add",
      body: JSON.stringify(
        {
          kodebooking: "TEST001",
          jenispasien: "JKN",
          nomorkartu: "0001234567890",
          nik: "3201234567890001",
          nohp: "081234567890",
          kodepoli: "ANA",
          namapoli: "ANAK",
          pasienbaru: 0,
          norm: "123456",
          tanggalperiksa: today,
          kodedokter: 12345,
          namadokter: "dr. Test",
          jampraktek: "08:00-12:00",
          jeniskunjungan: 1,
          nomorreferensi: "0001R0010121K000001",
          nomorantrean: "ANA-001",
          angkaantrean: 1,
          estimasidilayani: Date.now() + 3600000,
          sisakuotajkn: 10,
          kuotajkn: 20,
          sisakuotanonjkn: 5,
          kuotanonjkn: 10,
          keterangan: "Test antrean",
        },
        null,
        2
      ),
    },
    {
      group: "Transaksi",
      label: "Update Waktu Task",
      method: "POST",
      endpoint: "/antrean/updatewaktu",
      body: JSON.stringify(
        {
          kodebooking: "TEST001",
          taskid: 1,
          waktu: Date.now(),
        },
        null,
        2
      ),
    },
    {
      group: "Transaksi",
      label: "Batal Antrean",
      method: "POST",
      endpoint: "/antrean/batal",
      body: JSON.stringify(
        {
          kodebooking: "TEST001",
          keterangan: "Dibatalkan untuk test",
        },
        null,
        2
      ),
    },
  ];
}

function getMethodBadgeClass(method: string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "text-blue-700 dark:text-blue-400 border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40";
    case "POST":
      return "text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40";
    case "PUT":
      return "text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40";
    case "DELETE":
      return "text-red-700 dark:text-red-400 border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40";
    default:
      return "text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800";
  }
}

function formatJSON(str: string): string {
  if (!str) return "";
  try {
    return JSON.stringify(JSON.parse(str), null, 2);
  } catch {
    return str;
  }
}

function formatBytes(str: string): string {
  const bytes = new Blob([str || ""]).size;
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

// Isolated live UNIX timestamp so the main workbench doesn't re-render every second
function LiveTimestamp() {
  const [ts, setTs] = useState(() => Math.floor(Date.now() / 1000).toString());
  useEffect(() => {
    const id = setInterval(() => setTs(Math.floor(Date.now() / 1000).toString()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className="font-mono tabular-nums">{ts}</span>;
}

export default function BPJSAPITesterPage() {
  const { toast } = useToast();
  const presets = useMemo(() => buildPresets(), []);

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [loading, setLoading] = useState(false);
  const [method, setMethod] = useState("GET");
  const [endpoint, setEndpoint] = useState("/ref/poli");
  const [requestBody, setRequestBody] = useState("");
  const [requestTab, setRequestTab] = useState<"body" | "headers" | "config">("headers");
  const [result, setResult] = useState<APITestResult | null>(null);
  const [history, setHistory] = useState<SessionHistoryItem[]>([]);
  const [config, setConfig] = useState<BPJSConfig | null>(null);
  const [selectedEnv, setSelectedEnv] = useState<string>("development");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadConfig = useCallback(async () => {
    try {
      setLoadingConfig(true);
      const response = await api.get("/bpjs/config");
      const data = response.data.data || {};

      const extractValue = (key: string) => {
        const item = data[`bpjs_${key}`];
        if (item && typeof item === "object") {
          return item.value || "";
        }
        return item || "";
      };

      const env = extractValue("environment") || "development";
      setConfig({
        cons_id: extractValue("cons_id"),
        secret_key: extractValue("secret_key"),
        user_key: extractValue("user_key"),
        environment: env,
        base_url_dev: extractValue("base_url_dev"),
        base_url_prod: extractValue("base_url_prod"),
      });
      setSelectedEnv(env);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } }; message?: string };
      toast({
        variant: "destructive",
        title: "Gagal memuat konfigurasi",
        description: err.response?.data?.error || err.message || "Terjadi kesalahan",
      });
    } finally {
      setLoadingConfig(false);
    }
  }, [toast]);

  useEffect(() => {
    setPageTitle("API Tester BPJS");
    loadConfig();
  }, [loadConfig]);

  const baseURL = useMemo(() => {
    if (!config) return "";
    let url = selectedEnv === "production" ? config.base_url_prod : config.base_url_dev;
    if (url && !url.includes("/antreanrs")) {
      url = url + (selectedEnv === "production" ? "/antreanrs" : "/antreanrs_dev");
    }
    return url;
  }, [config, selectedEnv]);

  const fullURL = useMemo(() => {
    const cleanEp = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    return baseURL ? `${baseURL}${cleanEp}` : endpoint;
  }, [baseURL, endpoint]);

  const jsonValidation = useMemo(() => {
    if (!requestBody.trim()) return { valid: true, message: "" };
    try {
      JSON.parse(requestBody);
      return { valid: true, message: "JSON valid" };
    } catch (e: unknown) {
      return { valid: false, message: (e as Error).message };
    }
  }, [requestBody]);

  const sendRequest = useCallback(async () => {
    if (loading || !config?.cons_id) return;
    if ((method === "POST" || method === "PUT") && requestBody.trim() && !jsonValidation.valid) {
      toast({
        variant: "destructive",
        title: "Format JSON tidak valid",
        description: jsonValidation.message,
      });
      return;
    }

    setLoading(true);
    try {
      const cleanEp = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
      const response = await api.post<APITestResult>("/bpjs/api-test", {
        method,
        endpoint: cleanEp,
        body: method === "POST" || method === "PUT" ? requestBody || undefined : undefined,
        environment: selectedEnv,
      });
      const resData = response.data;
      setResult(resData);
      setHistory((prev) => [
        {
          id: Date.now(),
          method,
          endpoint: cleanEp,
          env: selectedEnv,
          statusCode: resData.response.status_code,
          durationMs: resData.response.duration_ms,
          success: resData.success,
          body: requestBody,
          result: resData,
        },
        ...prev.slice(0, 7),
      ]);
      toast({
        variant: resData.success ? "success" : "destructive",
        title: resData.success ? "Request berhasil" : "Request selesai dengan error",
        description: `HTTP ${resData.response.status_code} · ${resData.response.duration_ms}ms`,
      });
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal mengirim request",
        description: err.response?.data?.error || "Periksa koneksi atau konfigurasi BPJS.",
      });
    } finally {
      setLoading(false);
    }
  }, [config?.cons_id, endpoint, jsonValidation, loading, method, requestBody, selectedEnv, toast]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast({ variant: "destructive", title: "Gagal menyalin" });
    }
  };

  const selectPreset = (preset: PresetEndpoint) => {
    setMethod(preset.method);
    setEndpoint(preset.endpoint);
    setRequestBody(preset.body);
    if (preset.method === "POST" || preset.method === "PUT") {
      setRequestTab("body");
    }
  };

  const restoreHistory = (item: SessionHistoryItem) => {
    setMethod(item.method);
    setEndpoint(item.endpoint);
    setSelectedEnv(item.env);
    setRequestBody(item.body);
    setResult(item.result);
  };

  const handleFormatBody = () => {
    if (!requestBody.trim()) return;
    try {
      setRequestBody(JSON.stringify(JSON.parse(requestBody), null, 2));
    } catch {
      toast({
        variant: "destructive",
        title: "JSON tidak valid",
        description: "Perbaiki sintaks JSON sebelum memformat.",
      });
    }
  };

  const groupedPresets = useMemo(() => {
    const groups: ("Referensi" | "Monitoring" | "Transaksi")[] = [
      "Referensi",
      "Monitoring",
      "Transaksi",
    ];
    return groups.map((g) => ({
      name: g,
      items: presets.filter((p) => p.group === g),
    }));
  }, [presets]);

  if (loadingConfig) {
    return <DetailFormSkeleton />;
  }

  return (
    <BPJSPageFrame
      icon={Terminal}
      title="API Tester BPJS"
      description="Uji endpoint bridging BPJS secara langsung dengan signature otomatis dari konfigurasi aktif"
      noPadding
      actions={
        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase px-2 py-1 border ${
              selectedEnv === "production"
                ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400"
                : "border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                selectedEnv === "production" ? "bg-red-600" : "bg-emerald-600"
              }`}
            />
            {selectedEnv === "production" ? "Production" : "Development"}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
            onClick={loadConfig}
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Reload Config
          </Button>
        </div>
      }
    >
      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-11.5rem)]">
        {/* LEFT RAIL: Presets & Session History */}
        <aside className="w-full lg:w-[270px] border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/30 shrink-0 flex flex-col">
          <ScrollArea className="flex-1 max-h-[260px] lg:max-h-none">
            <div className="p-3 space-y-5">
              {/* Presets by Group */}
              {groupedPresets.map((group) => (
                <div key={group.name} className="space-y-1">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500 px-2 pb-1">
                    {group.name}
                  </p>
                  {group.items.map((preset) => {
                    const isActive =
                      endpoint === preset.endpoint && method === preset.method;
                    return (
                      <button
                        key={`${preset.method}-${preset.endpoint}`}
                        type="button"
                        onClick={() => selectPreset(preset)}
                        className={`w-full flex items-center gap-2 px-2 py-2 text-left text-xs transition-colors border-l-2 ${
                          isActive
                            ? "border-l-neutral-900 dark:border-l-white bg-background text-foreground font-semibold"
                            : "border-l-transparent text-muted-foreground hover:text-foreground hover:bg-neutral-100/80 dark:hover:bg-neutral-900/50"
                        }`}
                      >
                        <span
                          className={`font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 border w-11 text-center shrink-0 ${getMethodBadgeClass(
                            preset.method
                          )}`}
                        >
                          {preset.method}
                        </span>
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}

              {/* Session History */}
              {history.length > 0 && (
                <div className="space-y-1 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                  <div className="flex items-center justify-between px-2 pb-1">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500 flex items-center gap-1.5">
                      <History className="h-3 w-3" />
                      Riwayat Sesi
                    </p>
                    <button
                      type="button"
                      onClick={() => setHistory([])}
                      className="text-neutral-400 hover:text-foreground"
                      title="Bersihkan riwayat"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  {history.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => restoreHistory(item)}
                      className="w-full px-2 py-1.5 text-left hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-foreground truncate">
                          {item.method} {item.endpoint}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-semibold shrink-0 ${
                            item.statusCode >= 200 && item.statusCode < 300
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {item.statusCode}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-neutral-400">
                        {item.env === "production" ? "PROD" : "DEV"} · {item.durationMs}ms
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Compact Active Credential Footer */}
          <div className="border-t border-neutral-200 dark:border-neutral-800 px-4 py-3 bg-background text-[11px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Cons ID</span>
              <span className="font-mono font-semibold text-foreground">
                {config?.cons_id || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Secret Key</span>
              <span className="font-mono text-foreground">
                {config?.secret_key ? "Tersimpan" : "Kosong"}
              </span>
            </div>
          </div>
        </aside>

        {/* RIGHT WORKBENCH: Command Bar + Request Tabs + Response Inspector */}
        <div className="flex-1 min-w-0 flex flex-col bg-background">
          {/* 1. Unified Request Command Bar */}
          <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <Select
                value={method}
                onValueChange={(v) => {
                  setMethod(v);
                  if (v === "POST" || v === "PUT") setRequestTab("body");
                }}
              >
                <SelectTrigger className="w-full sm:w-[100px] h-9 rounded-none font-mono text-xs font-bold bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="GET" className="font-mono text-xs font-semibold">GET</SelectItem>
                  <SelectItem value="POST" className="font-mono text-xs font-semibold">POST</SelectItem>
                  <SelectItem value="PUT" className="font-mono text-xs font-semibold">PUT</SelectItem>
                  <SelectItem value="DELETE" className="font-mono text-xs font-semibold">DELETE</SelectItem>
                </SelectContent>
              </Select>

              <Select value={selectedEnv} onValueChange={setSelectedEnv}>
                <SelectTrigger className="w-full sm:w-[125px] h-9 rounded-none text-xs font-semibold bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-none">
                  <SelectItem value="development" className="text-xs">Development</SelectItem>
                  <SelectItem value="production" className="text-xs">Production</SelectItem>
                </SelectContent>
              </Select>

              {/* Unified Base URL + Editable Endpoint */}
              <div className="flex-1 flex items-center border border-neutral-300 dark:border-neutral-700 bg-background focus-within:ring-1 focus-within:ring-neutral-900 dark:focus-within:ring-white min-w-0">
                {baseURL && (
                  <span
                    className="hidden md:inline-block px-2.5 py-2 text-[11px] font-mono text-neutral-500 bg-neutral-100 dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 max-w-[260px] truncate shrink-0"
                    title={baseURL}
                  >
                    {baseURL}
                  </span>
                )}
                <Input
                  value={endpoint}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.includes("/antreanrs_dev")) {
                      setEndpoint(val.split("/antreanrs_dev")[1] || "/");
                    } else if (val.includes("/antreanrs")) {
                      setEndpoint(val.split("/antreanrs")[1] || "/");
                    } else {
                      setEndpoint(val);
                    }
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      sendRequest();
                    }
                  }}
                  placeholder="/ref/poli"
                  className="border-0 h-9 rounded-none font-mono text-xs focus-visible:ring-0 focus-visible:ring-offset-0"
                />
              </div>

              <Button
                onClick={sendRequest}
                disabled={loading || !config?.cons_id}
                className="h-9 rounded-none px-5 text-xs font-semibold shrink-0"
              >
                {loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : (
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                )}
                Kirim
              </Button>
            </div>

            {/* Resolved Full URL strip */}
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="font-mono text-muted-foreground truncate min-w-0">
                <span className="text-neutral-400 mr-1.5">URL:</span>
                <span className="text-foreground">{fullURL || "(Base URL belum dikonfigurasi)"}</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(fullURL, "url")}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-foreground shrink-0"
              >
                {copiedId === "url" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Salin URL
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 2. Request Configuration Tabs */}
          <div className="border-b border-neutral-200 dark:border-neutral-800">
            <Tabs
              value={requestTab}
              onValueChange={(v) => setRequestTab(v as "body" | "headers" | "config")}
              className="w-full"
            >
              <div className="px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 bg-background">
                <TabsList className="h-7 bg-transparent p-0 gap-1 rounded-none">
                  <TabsTrigger
                    value="body"
                    className="h-7 px-2.5 text-xs rounded-none data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900"
                  >
                    <Braces className="h-3 w-3 mr-1.5" />
                    Body JSON
                  </TabsTrigger>
                  <TabsTrigger
                    value="headers"
                    className="h-7 px-2.5 text-xs rounded-none data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900"
                  >
                    <Key className="h-3 w-3 mr-1.5" />
                    Headers (Auto-Auth)
                  </TabsTrigger>
                  <TabsTrigger
                    value="config"
                    className="h-7 px-2.5 text-xs rounded-none data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900"
                  >
                    <Database className="h-3 w-3 mr-1.5" />
                    Konfigurasi DB
                  </TabsTrigger>
                </TabsList>

                {requestTab === "body" && (
                  <div className="flex items-center gap-2">
                    {requestBody.trim() && (
                      <span
                        className={`font-mono text-[10px] ${
                          jsonValidation.valid
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {jsonValidation.valid ? "JSON valid" : "Syntax error"}
                      </span>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleFormatBody}
                      disabled={!requestBody.trim()}
                      className="h-6 rounded-none px-2 text-[11px] font-mono"
                    >
                      Format JSON
                    </Button>
                  </div>
                )}
              </div>

              <TabsContent value="body" className="m-0 p-4">
                {method === "GET" || method === "DELETE" ? (
                  <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-6 text-center text-xs text-muted-foreground">
                    Method <span className="font-mono font-semibold text-foreground">{method}</span>{" "}
                    tidak mengirim request body. Ganti ke POST atau PUT untuk mengisi payload JSON.
                  </div>
                ) : (
                  <Textarea
                    value={requestBody}
                    onChange={(e) => setRequestBody(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        sendRequest();
                      }
                    }}
                    placeholder='{\n  "key": "value"\n}'
                    className="font-mono text-xs rounded-none min-h-[170px] bg-neutral-50/40 dark:bg-neutral-950/40 leading-relaxed"
                  />
                )}
              </TabsContent>

              <TabsContent value="headers" className="m-0">
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2 bg-neutral-50/60 dark:bg-neutral-900/40 font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                    <span>Header</span>
                    <span>Nilai (Otomatis dari Backend)</span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2 font-mono">
                    <span className="text-muted-foreground">X-cons-id</span>
                    <span className="text-foreground">{config?.cons_id || "(belum diisi)"}</span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2 font-mono">
                    <span className="text-muted-foreground">X-timestamp</span>
                    <span className="text-foreground">
                      <LiveTimestamp />
                    </span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2 font-mono">
                    <span className="text-muted-foreground">X-signature</span>
                    <span className="text-muted-foreground italic">
                      HMAC-SHA256 di-generate saat kirim
                    </span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2 font-mono">
                    <span className="text-muted-foreground">user_key</span>
                    <span className="text-foreground">
                      {config?.user_key ? `${config.user_key.substring(0, 8)}••••••••` : "(belum diisi)"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2 font-mono">
                    <span className="text-muted-foreground">Content-Type</span>
                    <span className="text-foreground">application/json</span>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="config" className="m-0">
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2">
                    <span className="text-muted-foreground">Default Env</span>
                    <span className="font-mono font-semibold uppercase text-foreground">
                      {config?.environment || "development"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2">
                    <span className="text-muted-foreground">Base URL Dev</span>
                    <span className="font-mono text-foreground break-all">
                      {config?.base_url_dev || "—"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[160px_1fr] px-4 py-2">
                    <span className="text-muted-foreground">Base URL Prod</span>
                    <span className="font-mono text-foreground break-all">
                      {config?.base_url_prod || "—"}
                    </span>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* 3. Response Inspector */}
          <div className="flex-1 flex flex-col min-h-[340px]">
            {!result ? (
              <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-2">
                <Terminal className="h-8 w-8 text-neutral-300 dark:text-neutral-700" />
                <p className="text-xs font-semibold text-foreground">Siap menguji endpoint BPJS</p>
                <p className="text-xs text-muted-foreground max-w-sm">
                  Pilih preset di panel kiri atau ketik endpoint pada kolom URL, lalu klik{" "}
                  <strong>Kirim</strong> atau tekan{" "}
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900">
                    Ctrl + Enter
                  </kbd>
                  .
                </p>
              </div>
            ) : (
              <Tabs defaultValue="response-body" className="flex-1 flex flex-col">
                {/* Response Status Bar */}
                <div className="px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 flex flex-wrap items-center justify-between gap-3">
                  <TabsList className="h-7 bg-transparent p-0 gap-1 rounded-none">
                    <TabsTrigger
                      value="response-body"
                      className="h-7 px-2.5 text-xs rounded-none data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900"
                    >
                      Response Body
                    </TabsTrigger>
                    <TabsTrigger
                      value="response-headers"
                      className="h-7 px-2.5 text-xs rounded-none data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900"
                    >
                      Response Headers
                    </TabsTrigger>
                    <TabsTrigger
                      value="request-sent"
                      className="h-7 px-2.5 text-xs rounded-none data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900"
                    >
                      Request Terkirim
                    </TabsTrigger>
                  </TabsList>

                  <div className="flex items-center gap-3 text-xs font-mono">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 border ${
                        result.response.status_code >= 200 && result.response.status_code < 300
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                      }`}
                    >
                      {result.success ? (
                        <CheckCircle className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      HTTP {result.response.status_code || "ERR"}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {result.response.duration_ms}ms
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatBytes(result.response.body)}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-none px-2.5 text-[11px]"
                      onClick={() => handleCopy(formatJSON(result.response.body), "res-body")}
                    >
                      {copiedId === "res-body" ? (
                        <>
                          <Check className="h-3 w-3 mr-1 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 mr-1" />
                          Salin
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {result.error && (
                  <div className="px-4 py-2.5 border-b border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 text-xs text-red-700 dark:text-red-300">
                    <span className="font-mono font-semibold uppercase mr-2">Error:</span>
                    {result.error}
                  </div>
                )}

                <TabsContent value="response-body" className="m-0 flex-1">
                  <ScrollArea className="h-[420px] bg-neutral-950 text-neutral-100">
                    <pre className="p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all">
                      {formatJSON(result.response.body) || "(response body kosong)"}
                    </pre>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="response-headers" className="m-0 flex-1">
                  <ScrollArea className="h-[420px] bg-neutral-950 text-neutral-100">
                    <pre className="p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all">
                      {JSON.stringify(result.response.headers, null, 2)}
                    </pre>
                  </ScrollArea>
                </TabsContent>

                <TabsContent value="request-sent" className="m-0 flex-1 p-4 space-y-4">
                  <div className="space-y-1.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Endpoint Aktual ({result.config.environment})
                    </p>
                    <div className="p-3 bg-neutral-950 text-neutral-100 font-mono text-xs break-all">
                      <span className="text-emerald-400 font-bold mr-2">
                        {result.request.method}
                      </span>
                      {result.request.url}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                        Signed Headers
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 rounded-none px-2 text-[11px] font-mono"
                        onClick={() =>
                          handleCopy(JSON.stringify(result.request.headers, null, 2), "req-hdr")
                        }
                      >
                        {copiedId === "req-hdr" ? "Tersalin" : "Salin Headers"}
                      </Button>
                    </div>
                    <ScrollArea className="h-[180px] bg-neutral-950 text-neutral-100">
                      <pre className="p-3.5 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all">
                        {JSON.stringify(result.request.headers, null, 2)}
                      </pre>
                    </ScrollArea>
                  </div>

                  {result.request.body && (
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                        Request Body Terkirim
                      </p>
                      <ScrollArea className="h-[140px] bg-neutral-950 text-neutral-100">
                        <pre className="p-3.5 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all">
                          {formatJSON(result.request.body)}
                        </pre>
                      </ScrollArea>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            )}
          </div>
        </div>
      </div>
    </BPJSPageFrame>
  );
}
