import {
  Bell,
  Check,
  X,
  Activity,
  FileText,
  Pill,
  LogOut,
  Package,
  CheckCheck,
  AlertTriangle,
  AlertOctagon,
  Clock,
  Receipt,
  Download,
  Hotel,
  type LucideIcon,
} from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export type NotificationCategory =
  | "kunjungan"
  | "rawat_inap"
  | "order"
  | "stok"
  | "sistem";

export interface NotificationMeta {
  label: string;
  category: NotificationCategory;
  icon: LucideIcon;
  toneClass: string;
}

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  kunjungan: "Kunjungan",
  rawat_inap: "Rawat Inap",
  order: "Order Layanan",
  stok: "Stok & Logistik",
  sistem: "Sistem",
};

export function getNotificationMeta(type: string): NotificationMeta {
  switch (type) {
    case "visit_created":
      return {
        label: "Kunjungan",
        category: "kunjungan",
        icon: Activity,
        toneClass: "bg-[var(--wa-tint)] text-[var(--wa)]",
      };
    case "discharge":
      return {
        label: "Pulang",
        category: "kunjungan",
        icon: LogOut,
        toneClass: "bg-[var(--subtle)] text-[var(--ink-2)]",
      };
    case "admission_request":
      return {
        label: "Rawat Inap",
        category: "rawat_inap",
        icon: FileText,
        toneClass: "bg-amber-50 text-amber-700",
      };
    case "admission_approved":
      return {
        label: "Rawat Inap",
        category: "rawat_inap",
        icon: Check,
        toneClass: "bg-[var(--wa-tint)] text-[var(--wa)]",
      };
    case "admission_rejected":
      return {
        label: "Rawat Inap",
        category: "rawat_inap",
        icon: X,
        toneClass: "bg-red-50 text-red-700",
      };
    case "bed_transfer":
      return {
        label: "Mutasi Bed",
        category: "rawat_inap",
        icon: Hotel,
        toneClass: "bg-[var(--subtle)] text-[var(--ink-2)]",
      };
    case "procedure_order":
      return {
        label: "Tindakan",
        category: "order",
        icon: Activity,
        toneClass: "bg-sky-50 text-sky-700",
      };
    case "medicine_order":
      return {
        label: "Order Obat",
        category: "order",
        icon: Pill,
        toneClass: "bg-[var(--wa-tint)] text-[var(--wa)]",
      };
    case "stock_request_created":
      return {
        label: "Stok",
        category: "stok",
        icon: Package,
        toneClass: "bg-sky-50 text-sky-700",
      };
    case "stock_request_approved":
      return {
        label: "Stok",
        category: "stok",
        icon: Check,
        toneClass: "bg-[var(--wa-tint)] text-[var(--wa)]",
      };
    case "stock_request_rejected":
      return {
        label: "Stok",
        category: "stok",
        icon: X,
        toneClass: "bg-red-50 text-red-700",
      };
    case "stock_request_completed":
      return {
        label: "Stok",
        category: "stok",
        icon: CheckCheck,
        toneClass: "bg-[var(--wa-tint)] text-[var(--wa)]",
      };
    case "low_stock":
      return {
        label: "Stok Menipis",
        category: "stok",
        icon: AlertTriangle,
        toneClass: "bg-amber-50 text-amber-700",
      };
    case "out_of_stock":
      return {
        label: "Stok Habis",
        category: "stok",
        icon: AlertOctagon,
        toneClass: "bg-red-50 text-red-700",
      };
    case "item_expiring":
      return {
        label: "Kedaluwarsa",
        category: "stok",
        icon: Clock,
        toneClass: "bg-amber-50 text-amber-700",
      };
    case "purchase_created":
      return {
        label: "Pembelian",
        category: "stok",
        icon: Receipt,
        toneClass: "bg-sky-50 text-sky-700",
      };
    case "purchase_received":
      return {
        label: "Penerimaan",
        category: "stok",
        icon: Download,
        toneClass: "bg-[var(--wa-tint)] text-[var(--wa)]",
      };
    default:
      return {
        label: "Sistem",
        category: "sistem",
        icon: Bell,
        toneClass: "bg-[var(--subtle)] text-[var(--ink-2)]",
      };
  }
}

export function getNotificationTargetUrl(notification: {
  type: string;
  data?: string;
}): string | null {
  try {
    const data = notification.data ? JSON.parse(notification.data) : {};

    switch (notification.type) {
      case "visit_created":
      case "bed_transfer":
      case "discharge":
        return data.visit_id ? `/visits/${data.visit_id}` : null;
      case "admission_request":
        return data.request_id ? `/registrations?tab=admission_requests` : null;
      case "admission_approved":
        return data.inpatient_visit_id ? `/visits/${data.inpatient_visit_id}` : null;
      case "procedure_order":
        return data.target_visit_id ? `/visits/${data.target_visit_id}` : null;
      case "medicine_order":
        return data.pharmacy_visit_id ? `/visits/${data.pharmacy_visit_id}` : null;
      case "stock_request_created":
      case "stock_request_approved":
      case "stock_request_rejected":
      case "stock_request_completed":
        return data.stock_request_id ? `/stock-requests/${data.stock_request_id}` : null;
      case "purchase_created":
      case "purchase_received":
        return data.purchase_id ? `/purchases/${data.purchase_id}` : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function formatNotificationRelative(dateStr?: string): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "-";
  return formatDistanceToNow(date, { addSuffix: true, locale: idLocale });
}

export function formatNotificationFull(dateStr?: string): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "-";
  return format(date, "dd/MM/yyyy HH:mm", { locale: idLocale });
}
