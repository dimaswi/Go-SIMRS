import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  const [downloading, setDownloading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  if (!payload) return null;

  const handleDownloadInstaller = async () => {
    setDownloading(true);
    try {
      const res = await bpjsApi.downloadFingerprintClientInstaller();
      const blob = new Blob([res.data], { type: "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "Install-BPJS-Fingerprint-Client.bat";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast({
        title: "Installer diunduh",
        description: "Jalankan Install-BPJS-Fingerprint-Client.bat sekali di PC loket Windows, lalu klik Coba Sambungkan Ulang.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal mengunduh installer",
        description: error?.response?.data?.error || "Tidak dapat mengunduh installer client bridge.",
      });
    } finally {
      setDownloading(false);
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
          description: "Pastikan Install-BPJS-Fingerprint-Client.bat sudah dijalankan di PC Windows ini (port 127.0.0.1:47291), atau gunakan tombol Protocol Windows.",
        });
      }
    } finally {
      setRetrying(false);
    }
  };

  const handleLaunchProtocol = () => {
    const uri = buildProtocolUri(payload);
    window.location.href = uri;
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
      <DialogContent className="sm:max-w-lg rounded-none">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Fingerprint className="h-4 w-4 text-emerald-600" />
            Hubungkan Client Windows (Sidik Jari BPJS)
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Backend SIMRS berjalan di server Linux, sedangkan aplikasi <span className="font-mono font-semibold text-foreground">After.exe</span> ada di komputer loket Windows Anda. Pasang bridge ringan ini sekali di tiap PC loket Windows agar tombol dapat membuka aplikasi sidik jari langsung dari browser.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          {payload.bpjs_card_number && (
            <div className="flex items-center justify-between gap-2 border bg-muted/30 px-3 py-2">
              <div>
                <div className="text-[10px] uppercase font-semibold text-muted-foreground">No. Kartu BPJS Pasien</div>
                <div className="font-mono font-semibold text-sm">{payload.bpjs_card_number}</div>
              </div>
              <Button type="button" variant="outline" size="sm" className="h-7 rounded-none text-xs" onClick={handleCopyCard}>
                {copiedCard ? <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                Salin NOKA
              </Button>
            </div>
          )}

          <div className="border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Langkah Setup (1x per PC Loket Windows)</span>
              <Badge variant="outline" className="rounded-none text-[10px]">Tanpa Hak Admin</Badge>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
              <li>Klik <strong className="text-foreground">Download Installer (.bat)</strong> di bawah.</li>
              <li>Jalankan file <span className="font-mono text-foreground">Install-BPJS-Fingerprint-Client.bat</span> di PC Windows Anda.</li>
              <li>Setelah muncul pesan <span className="font-mono text-foreground">[OK]</span>, klik <strong className="text-foreground">Coba Sambungkan Ulang</strong>.</li>
            </ol>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-none text-xs" onClick={handleDownloadInstaller} disabled={downloading}>
            {downloading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
            Download Installer (.bat)
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-none text-xs" onClick={handleLaunchProtocol}>
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            Buka via Protocol
          </Button>
          <Button type="button" size="sm" className="h-8 rounded-none text-xs" onClick={handleRetryBridge} disabled={retrying}>
            {retrying ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
            Coba Sambungkan Ulang
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
