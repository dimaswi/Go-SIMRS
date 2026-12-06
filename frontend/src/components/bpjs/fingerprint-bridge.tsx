import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  Loader2,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  bpjsApi,
  type BPJSFingerprintLaunchRequest,
  type BPJSFingerprintLaunchResponse,
} from "@/lib/api/bpjs";
import { useToast } from "@/hooks/use-toast";

export type FingerprintBridgePayload = BPJSFingerprintLaunchResponse["data"];

export interface FingerprintLaunchAttemptResult {
  launched: boolean;
  source: "server" | "client_bridge" | "needs_bridge";
  message: string;
  payload?: FingerprintBridgePayload;
}

const CLIENT_BRIDGE_BASE_URL = "http://127.0.0.1:47291";

export async function postToLocalWindowsBridge(
  payload: FingerprintBridgePayload,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${CLIENT_BRIDGE_BASE_URL}/launch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        executable_path: payload.executable_path,
        username: payload.username,
        password: payload.password,
        auto_submit: payload.auto_submit,
        bpjs_card_number: payload.bpjs_card_number || "",
        script: payload.script || "",
      }),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function launchBPJSFingerprintWithBridge(
  request: BPJSFingerprintLaunchRequest,
): Promise<FingerprintLaunchAttemptResult> {
  const res = await bpjsApi.launchFingerprintApp(request);
  const payload = res.data.data;

  if (payload?.mode !== "client_bridge") {
    return {
      launched: true,
      source: "server",
      message: res.data.message,
      payload,
    };
  }

  const ok = await postToLocalWindowsBridge(payload);
  if (ok) {
    return {
      launched: true,
      source: "client_bridge",
      message: "Aplikasi sidik jari BPJS dibuka di komputer client Windows.",
      payload,
    };
  }

  return {
    launched: false,
    source: "needs_bridge",
    message: res.data.message,
    payload,
  };
}

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function buildProtocolUri(payload: FingerprintBridgePayload): string {
  const compact = JSON.stringify({
    executable_path: payload.executable_path,
    username: payload.username || "",
    password: payload.password || "",
    auto_submit: Boolean(payload.auto_submit),
    bpjs_card_number: payload.bpjs_card_number || "",
  });
  return `simrs-bpjs-fp://launch?d=${encodeBase64Url(compact)}`;
}

function triggerBlobDownload(data: BlobPart, filename: string) {
  const blob = new Blob([data], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function FingerprintBridgeDialog({
  open,
  onOpenChange,
  payload,
  onLaunched,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payload: FingerprintBridgePayload | null;
  onLaunched?: (message: string) => void;
}) {
  const { toast } = useToast();
  const [downloadingOneShot, setDownloadingOneShot] = useState(false);
  const [downloadingInstaller, setDownloadingInstaller] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  if (!payload) return null;

  const handleDownloadOneShot = async () => {
    setDownloadingOneShot(true);
    try {
      const res = await bpjsApi.downloadFingerprintOneShotLauncher({
        executable_path: payload.executable_path,
        username: payload.username,
        password: payload.password,
        auto_submit: payload.auto_submit,
        bpjs_card_number: payload.bpjs_card_number,
      });
      triggerBlobDownload(res.data, "Buka-Sidik-Jari-BPJS.cmd");
      toast({
        title: "Launcher siap dijalankan",
        description: "Klik file Buka-Sidik-Jari-BPJS.cmd di bar unduhan browser Anda (tanpa install).",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal membuat launcher",
        description: error?.response?.data?.error || "Tidak dapat mengunduh launcher langsung.",
      });
    } finally {
      setDownloadingOneShot(false);
    }
  };

  const handleDownloadInstaller = async () => {
    setDownloadingInstaller(true);
    try {
      const res = await bpjsApi.downloadFingerprintClientInstaller();
      triggerBlobDownload(res.data, "Install-BPJS-Fingerprint-Client.bat");
      toast({
        title: "Bridge diunduh",
        description: "Jalankan Install-BPJS-Fingerprint-Client.bat sekali di PC loket Windows, lalu klik Coba Sambungkan.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal mengunduh bridge",
        description: error?.response?.data?.error || "Tidak dapat mengunduh bridge client Windows.",
      });
    } finally {
      setDownloadingInstaller(false);
    }
  };

  const handleRetryBridge = async () => {
    setRetrying(true);
    try {
      const ok = await postToLocalWindowsBridge(payload);
      if (ok) {
        onOpenChange(false);
        const msg = "Aplikasi sidik jari BPJS dibuka di komputer client Windows.";
        toast({ variant: "success", title: "Berhasil", description: msg });
        onLaunched?.(msg);
      } else {
        toast({
          variant: "destructive",
          title: "Bridge lokal belum aktif",
          description: "Pastikan Install-BPJS-Fingerprint-Client.bat sudah dijalankan di PC ini, atau gunakan tombol Jalankan Tanpa Install (.cmd).",
        });
      }
    } finally {
      setRetrying(false);
    }
  };

  const handleLaunchProtocol = () => {
    window.location.href = buildProtocolUri(payload);
    toast({
      title: "Memanggil Protocol Windows",
      description: "Izinkan browser membuka SIMRS BPJS Fingerprint Protocol jika diminta.",
    });
  };

  const handleCopyCard = async () => {
    if (!payload.bpjs_card_number) return;
    try {
      await navigator.clipboard.writeText(payload.bpjs_card_number);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-xl rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader className="px-5 py-3.5 pr-10 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-1 text-left">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              <Fingerprint className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold uppercase tracking-wider">
                Buka Sidik Jari BPJS (Client Windows)
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                Browser (Chrome/Brave/Edge) memblokir situs web dari server Linux untuk menjalankan{" "}
                <span className="font-mono font-semibold text-foreground">After.exe</span> langsung di PC tanpa izin lokal.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-3.5 overflow-y-auto text-xs min-w-0">
          {payload.bpjs_card_number && (
            <div className="flex items-center justify-between gap-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/30 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  No. Kartu BPJS Pasien
                </div>
                <div className="font-mono font-semibold text-sm text-foreground truncate">
                  {payload.bpjs_card_number}
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 shrink-0 rounded-none text-xs shadow-none"
                onClick={handleCopyCard}
              >
                {copiedCard ? <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                Salin NOKA
              </Button>
            </div>
          )}

          <div className="border border-neutral-200 dark:border-neutral-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">Cara 1: Jalankan Langsung Sekali (Tanpa Install)</span>
              <Badge variant="outline" className="rounded-none text-[10px] shrink-0">
                Tidak ubah sistem
              </Badge>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              Mengunduh launcher <span className="font-mono text-foreground">Buka-Sidik-Jari-BPJS.cmd</span> untuk langsung membuka{" "}
              <span className="font-mono text-foreground">After.exe</span> beserta login dan No. Kartu pasien ini.
            </p>
            <div>
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-none text-xs shadow-none"
                onClick={handleDownloadOneShot}
                disabled={downloadingOneShot}
              >
                {downloadingOneShot ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Play className="mr-1.5 h-3.5 w-3.5" />}
                Jalankan Tanpa Install (.cmd)
              </Button>
            </div>
          </div>

          <div className="border border-neutral-200 dark:border-neutral-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">Cara 2: Pasang Bridge 1x (Agar klik tombol langsung terbuka)</span>
              <Badge variant="outline" className="rounded-none text-[10px] shrink-0">
                Tanpa Hak Admin
              </Badge>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground leading-relaxed">
              <li>Unduh dan jalankan <span className="font-mono text-foreground">Install-BPJS-Fingerprint-Client.bat</span> 1x di PC loket ini.</li>
              <li>Setelah terpasang, klik tombol Sidik Jari di web akan otomatis membuka <span className="font-mono text-foreground">After.exe</span> tanpa unduh lagi.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-none text-xs shadow-none"
                onClick={handleDownloadInstaller}
                disabled={downloadingInstaller}
              >
                {downloadingInstaller ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
                Unduh Bridge 1x (.bat)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-none text-xs shadow-none"
                onClick={handleLaunchProtocol}
              >
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Protocol Windows
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-8 rounded-none text-xs shadow-none"
                onClick={handleRetryBridge}
                disabled={retrying}
              >
                {retrying ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                Coba Sambungkan
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
