import { useEffect, useState } from "react";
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
  source: "server" | "relay" | "client_bridge" | "needs_bridge";
  message: string;
  payload?: FingerprintBridgePayload;
}

const CLIENT_TRAY_BASE_URL = "http://127.0.0.1:47291";

export async function postToLocalWindowsTray(
  payload: FingerprintBridgePayload,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${CLIENT_TRAY_BASE_URL}/launch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        executable_path: payload.executable_path,
        username: payload.username || "",
        password: payload.password || "",
        auto_submit: payload.auto_submit,
        bpjs_card_number: payload.bpjs_card_number || "",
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
  if (request.bpjs_card_number) {
    try {
      await navigator.clipboard.writeText(request.bpjs_card_number);
    } catch {
      // Clipboard API may be unavailable
    }
  }

  const res = await bpjsApi.launchFingerprintApp(request);
  const payload = res.data.data;

  if (payload?.mode === "relay_dispatched") {
    return {
      launched: true,
      source: "relay",
      message: res.data.message,
      payload,
    };
  }

  if (payload?.mode !== "client_bridge") {
    return {
      launched: true,
      source: "server",
      message: res.data.message,
      payload,
    };
  }

  const ok = await postToLocalWindowsTray(payload);
  if (ok) {
    return {
      launched: true,
      source: "client_bridge",
      message: "Aplikasi sidik jari BPJS dibuka oleh SIMRS Tray App (No. Kartu disalin).",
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
  const [downloading, setDownloading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [relayConnected, setRelayConnected] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) {
      setRelayConnected(null);
      return;
    }
    let cancelled = false;
    const checkStatus = async () => {
      try {
        const res = await bpjsApi.getFingerprintRelayStatus();
        if (!cancelled) {
          setRelayConnected(Boolean(res.data?.relay_connected));
        }
      } catch {
        // Ignore transient status poll errors
      }
    };
    void checkStatus();
    const timer = window.setInterval(checkStatus, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open]);

  if (!payload) return null;

  const handleDownloadTrayExe = async () => {
    setDownloading(true);
    try {
      const res = await bpjsApi.downloadFingerprintTrayApp();
      triggerBlobDownload(res.data, "SIMRS-BPJS-Fingerprint.exe");
      toast({
        title: "SIMRS Tray App diunduh",
        description: "Jalankan SIMRS-BPJS-Fingerprint.exe di PC Windows Anda, lalu tunggu beberapa detik & klik Coba Sambungkan.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal mengunduh Tray App",
        description: error?.response?.data?.error || "Tidak dapat mengunduh SIMRS-BPJS-Fingerprint.exe.",
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleRetryTray = async () => {
    setRetrying(true);
    try {
      const attempt = await launchBPJSFingerprintWithBridge({
        executable_path: payload.executable_path,
        username: payload.username,
        password: payload.password,
        auto_submit: payload.auto_submit,
        bpjs_card_number: payload.bpjs_card_number,
      });
      if (attempt.launched) {
        onOpenChange(false);
        toast({ variant: "success", title: "Berhasil", description: attempt.message });
        onLaunched?.(attempt.message);
      } else {
        let isRelayUp = false;
        try {
          const statusRes = await bpjsApi.getFingerprintRelayStatus();
          isRelayUp = Boolean(statusRes.data?.relay_connected);
          setRelayConnected(isRelayUp);
        } catch {
          // Keep default false
        }
        toast({
          variant: "destructive",
          title: "Tray App belum terhubung ke PC ini",
          description: isRelayUp
            ? "Relay terhubung, coba klik Coba Sambungkan sekali lagi."
            : "SIMRS-BPJS-Fingerprint.exe belum aktif/terhubung ke server. Unduh & jalankan ulang .exe terbaru (otomatis menggantikan versi lama), lalu klik Coba Sambungkan.",
        });
      }
    } finally {
      setRetrying(false);
    }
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
      <DialogContent className="w-[95vw] sm:max-w-lg rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader className="px-5 py-3.5 pr-10 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-1 text-left">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              <Fingerprint className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold uppercase tracking-wider">
                SIMRS BPJS Fingerprint Tray App
              </DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                Aplikasi tray native Windows (<span className="font-mono font-semibold text-foreground">.exe</span>) ini terhubung ke server via HTTPS sehingga aman di Brave Shields &amp; membuka{" "}
                <span className="font-mono font-semibold text-foreground">After.exe</span> langsung di PC loket.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-3.5 overflow-y-auto text-xs min-w-0">
          {payload.bpjs_card_number && (
            <div className="flex items-center justify-between gap-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/30 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  No. Kartu BPJS Pasien (Tersalin Otomatis)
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
              <span className="font-semibold text-foreground">Setup Native Tray App (1x per PC Loket)</span>
              <Badge
                variant="outline"
                className={
                  relayConnected
                    ? "rounded-none text-[10px] shrink-0 border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "rounded-none text-[10px] shrink-0"
                }
              >
                {relayConnected ? "HTTPS Relay Terhubung" : "HTTPS Relay + Lokal"}
              </Badge>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground leading-relaxed">
              <li>Klik <strong className="text-foreground">Download Tray App (.exe)</strong> untuk mengunduh <span className="font-mono text-foreground">SIMRS-BPJS-Fingerprint.exe</span>.</li>
              <li>Jalankan file <span className="font-mono text-foreground">.exe</span> tersebut di PC loket (otomatis terhubung ke akun SIMRS Anda &amp; auto-start saat login Windows).</li>
              <li>Klik <strong className="text-foreground">Coba Sambungkan</strong> untuk langsung membuka <span className="font-mono text-foreground">After.exe</span>.</li>
            </ol>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-none text-xs shadow-none"
                onClick={handleDownloadTrayExe}
                disabled={downloading}
              >
                {downloading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
                Download Tray App (.exe)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-none text-xs shadow-none"
                onClick={handleRetryTray}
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
