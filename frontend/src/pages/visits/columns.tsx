import type { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Eye, PhoneCall, Loader2, UserCheck, XCircle } from "lucide-react";
import { formatPatientName } from "@/lib/print-utils";
import { formatVisitRoomBed } from "@/lib/api/visits";

interface Visit {
  id: number;
  visit_number: string;
  registration_id: number;
  room_id: number;
  doctor_id?: number;
  visit_type: string;
  referral_from?: number; // ID visit asal jika ini adalah visit order
  status: string;
  check_in_time?: string;
  end_time?: string;
  created_at?: string;
  complaint?: string;
  bed_id?: number;
  inpatient_class?: string;
  billing_room_id?: number | null;
  bed?: {
    id: number;
    bed_number: string;
    status: string;
    room_unit?: {
      id: number;
      code?: string;
      name?: string;
      class?: string;
    };
  };
  // SEP linked to this visit (by visit_id)
  sep?: {
    id: number;
    no_sep: string;
  };
  registration?: {
    id: number;
    registration_number: string;
    payment_method?: string;
    sep_number?: string;
    sep?: {
      id: number;
      no_sep: string;
    };
    patient?: {
      id: number;
      no_rm: string;
      nama_lengkap: string;
      jenis_kelamin: string;
      tanggal_lahir?: string;
    };
  };
  room?: {
    id: number;
    code: string;
    name: string;
    service_type?: string;
    room_type?: string;
  };
  doctor?: {
    id: number;
    nama_lengkap: string;
  };
  order_room?: {
    id: number;
    code: string;
    name: string;
    service_type?: string;
    room_type?: string;
  };
  order_doctor?: {
    id: number;
    nama_lengkap: string;
  };
  referral_visit?: {
    id: number;
    room?: {
      id: number;
      code: string;
      name: string;
      service_type?: string;
      room_type?: string;
    };
    bed?: {
      id: number;
      bed_number: string;
      status: string;
      room_unit?: {
        id: number;
        code?: string;
        name?: string;
        class?: string;
      };
    };
    doctor?: {
      id: number;
      nama_lengkap: string;
    };
  };
  room_queue?: {
    id: number;
    queue_number: string;
    status: string;
    priority: string;
  };
}

interface CreateColumnsProps {
  activeTab?: string;
  onCallQueue: (visit: Visit) => void;
  onRecallQueue: (visit: Visit) => void;
  onAcceptPatient: (visit: Visit) => void;
  onCancelVisit: (visit: Visit) => void;
  onViewDetail: (visit: Visit) => void;
  callingId: number | null;
  recallingId: number | null;
  acceptingId: number | null;
  cancellingId: number | null;
  hasCallPermission: boolean;
  hasAcceptPermission: boolean;
  hasViewPermission: boolean;
  hasCancelPermission: boolean;
}

// Calculate age from birth date
const calculateAge = (birthDate: string) => {
  const today = new Date();
  const birth = new Date(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
};

const getStatusBadge = (status: string) => {
  const variants: Record<string, { variant: any; label: string }> = {
    waiting: { variant: "secondary", label: "Menunggu" },
    in_queue: { variant: "info", label: "Antrian" },
    in_progress: { variant: "default", label: "Dilayani" },
    completed: { variant: "outline", label: "Selesai" },
    cancelled: { variant: "destructive", label: "Batal" },
  };
  const config = variants[status] || { variant: "secondary", label: status };
  return <Badge variant={config.variant}>{config.label}</Badge>;
};

// Cek apakah ini kunjungan order atau kunjungan normal
// HANYA support visit (lab/rad/pharmacy/consultation) yang punya referral_from yang dianggap order
// Inpatient/rawat jalan/UGD BUKAN order meskipun punya referral_from
const getVisitCategoryBadge = (visit: Visit) => {
  const serviceType = visit.room?.service_type;
  const roomType = (visit.room?.room_type || "").toLowerCase();

  if (visit.visit_type === "lab" || serviceType === "penunjang_medis" && roomType.includes("laboratorium")) {
    return (
      <Badge variant="outline" className="rounded-none bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-xs">
        Order Laboratorium
      </Badge>
    );
  }
  if (visit.visit_type === "radiology" || serviceType === "penunjang_medis" && roomType === "radiologi") {
    return (
      <Badge variant="outline" className="rounded-none bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-xs">
        Order Radiologi
      </Badge>
    );
  }
  if (visit.visit_type === "pharmacy" || serviceType === "farmasi") {
    return (
      <Badge variant="outline" className="rounded-none bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-xs">
        Order Farmasi
      </Badge>
    );
  }

  const supportVisitTypes = ["consultation", "surgery"];
  const isOrder = visit.referral_from !== null &&
    visit.referral_from !== undefined &&
    supportVisitTypes.includes(visit.visit_type);

  if (isOrder) {
    const orderLabels: Record<string, string> = {
      consultation: "Order Konsultasi",
      surgery: "Order Operasi",
    };
    return (
      <Badge variant="outline" className="rounded-none bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-xs">
        {orderLabels[visit.visit_type] || "Order"}
      </Badge>
    );
  }

  if (serviceType === "rawat_inap" || visit.visit_type === "inpatient") {
    return (
      <Badge className="rounded-none bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 text-xs">
        Rawat Inap
      </Badge>
    );
  }
  if (serviceType === "gawat_darurat" || visit.visit_type === "emergency") {
    return (
      <Badge className="rounded-none bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200 text-xs">
        UGD
      </Badge>
    );
  }
  if (visit.visit_type === "surgery" || visit.room?.room_type === "ok") {
    return (
      <Badge className="rounded-none bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200 text-xs">
        Operasi
      </Badge>
    );
  }

  return (
    <Badge className="rounded-none bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 text-xs">
      Rawat Jalan
    </Badge>
  );
};

export const createVisitColumns = ({
  activeTab,
  onCallQueue,
  onRecallQueue,
  onAcceptPatient,
  onCancelVisit,
  onViewDetail,
  callingId,
  recallingId,
  acceptingId,
  cancellingId,
  hasCallPermission,
  hasAcceptPermission,
  hasViewPermission,
  hasCancelPermission,
}: CreateColumnsProps): ColumnDef<Visit>[] => {
  const isSupportOrderTab =
    activeTab === "pharmacy" || activeTab === "lab" || activeTab === "radiology";

  const isSupportOrderVisit = (visit: Visit) => {
    const serviceType = (visit.room?.service_type || "").toLowerCase();
    const roomType = (visit.room?.room_type || "").toLowerCase();
    return (
      visit.visit_type === "pharmacy" ||
      visit.visit_type === "lab" ||
      visit.visit_type === "radiology" ||
      serviceType === "farmasi" ||
      roomType.includes("laboratorium") ||
      roomType === "radiologi"
    );
  };

  return [
    {
      accessorKey: "room_queue.queue_number",
      header: "Antrian",
      cell: ({ row }) => {
        const queue = row.original.room_queue;
        if (!queue?.queue_number) return <span className="text-[var(--ink-3)] font-mono text-xs">-</span>;

        return (
          <span className="font-mono font-bold text-xs text-[var(--ink)]">
            {queue.queue_number}
          </span>
        );
      },
    },
    {
      id: "patient_info",
      header: "Pasien",
      cell: ({ row }) => {
        const patient = row.original.registration?.patient;
        const age = patient?.tanggal_lahir
          ? calculateAge(patient.tanggal_lahir)
          : null;
        const displayName = formatPatientName(patient?.nama_lengkap, patient?.jenis_kelamin, undefined, patient?.tanggal_lahir);
        const metaTitle = `${displayName} · RM ${patient?.no_rm || "-"}${patient?.jenis_kelamin ? ` · ${patient.jenis_kelamin}` : ""}${age !== null ? ` · ${age} th` : ""}`;
        return (
          <div className="inline-flex items-center gap-1.5 min-w-0 max-w-[230px]" title={metaTitle}>
            <span className="font-medium text-[var(--ink)] truncate">{displayName}</span>
            <span className="font-mono text-[11px] text-[var(--ink-3)] shrink-0">{patient?.no_rm || "-"}</span>
          </div>
        );
      },
    },
    {
      accessorKey: "visit_type",
      header: "Jenis",
      cell: ({ row }) => getVisitCategoryBadge(row.original),
    },
    {
      id: "room_bed",
      header: isSupportOrderTab ? "Ruangan Order" : "Ruangan / Bed",
      cell: ({ row }) => {
        const visit = row.original;
        const resolved = isSupportOrderVisit(visit)
          ? {
              location: visit.referral_visit
                ? formatVisitRoomBed(visit.referral_visit, visit.order_room?.name).location
                : visit.order_room?.name || "-",
              roomClass: visit.referral_visit
                ? formatVisitRoomBed(visit.referral_visit, visit.order_room?.name).roomClass
                : "",
            }
          : formatVisitRoomBed(visit);
        return (
          <span
            className="block max-w-[140px] truncate text-xs text-[var(--ink)]"
            title={resolved.roomClass ? `${resolved.location} (${resolved.roomClass})` : resolved.location}
          >
            {resolved.location}
          </span>
        );
      },
    },
    {
      accessorKey: "doctor.nama_lengkap",
      header: isSupportOrderTab ? "Petugas" : "Dokter",
      cell: ({ row }) => {
        const visit = row.original;
        const doctorName = isSupportOrderVisit(visit)
          ? visit.order_doctor?.nama_lengkap ||
            visit.referral_visit?.doctor?.nama_lengkap ||
            visit.doctor?.nama_lengkap ||
            "-"
          : visit.doctor?.nama_lengkap || "-";
        return (
          <span className="block max-w-[140px] truncate text-xs text-[var(--ink)]" title={doctorName}>
            {doctorName}
          </span>
        );
      },
    },
    {
      id: "sep_number",
      header: "No. SEP",
      cell: ({ row }) => {
        const registration = row.original.registration;
        const { billingClass, isTitipKelas } = formatVisitRoomBed(row.original);
        const isBpjs = registration?.payment_method === "bpjs";
        const sepNumber = row.original.sep?.no_sep || registration?.sep?.no_sep;

        if (!isBpjs && !isTitipKelas) {
          return <span className="text-[var(--ink-3)] font-mono text-xs">-</span>;
        }

        return (
          <div className="inline-flex items-center gap-1 max-w-[125px]" title={sepNumber || "Belum ada SEP"}>
            {!isBpjs ? (
              <span className="text-[var(--ink-3)] text-xs">-</span>
            ) : sepNumber ? (
              <span className="font-mono text-[11px] truncate">{sepNumber}</span>
            ) : (
              <span className="text-[var(--ink-3)] text-[11px] italic">Belum ada</span>
            )}
            {isTitipKelas && (
              <Badge variant="warning" title={`Titip Kelas${billingClass ? ` (${billingClass})` : ""}`}>
                Titip
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "check_in_time",
      header: "Masuk",
      cell: ({ row }) => {
        const time = row.original.check_in_time || row.original.created_at;
        if (!time) return <span className="text-[var(--ink-3)] text-xs">-</span>;
        const date = new Date(time);
        return (
          <span className="font-mono text-[11px] text-[var(--ink-2)] whitespace-nowrap">
            {date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}{" "}
            {date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
          </span>
        );
      },
    },
    {
      id: "priority",
      header: "Prioritas",
      cell: ({ row }) => {
        const priority = (row.original.room_queue?.priority || "normal").toLowerCase();
        if (priority === "emergency") {
          return <Badge variant="destructive">Darurat</Badge>;
        }
        if (priority === "urgent") {
          return <Badge variant="warning">Mendesak</Badge>;
        }
        return <Badge variant="outline">Normal</Badge>;
      },
    },
    {
      id: "combined_status",
      header: "Status",
      cell: ({ row }) => {
        const visit = row.original;
        const queue = visit.room_queue;
        return (
          <div className="inline-flex items-center gap-1" title={queue ? `Antrian: ${queue.status}` : undefined}>
            {getStatusBadge(visit.status)}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const visit = row.original;

        // Check if this is an emergency visit (UGD)
        const isEmergency = visit.visit_type === "emergency" ||
          visit.room?.name?.toLowerCase().includes("ugd") ||
          visit.room?.name?.toLowerCase().includes("igd");

        // Check if this is an inpatient visit (Rawat Inap)
        const isInpatient = visit.visit_type === "inpatient" ||
          visit.room?.name?.toLowerCase().includes("rawat inap") ||
          visit.room?.name?.toLowerCase().includes("ranap");

        // Check if this is a pharmacy visit
        const isPharmacy = visit.visit_type === "pharmacy" ||
          visit.room?.service_type === "farmasi" ||
          visit.room?.name?.toLowerCase().includes("farmasi") ||
          visit.room?.name?.toLowerCase().includes("apotek");

        // Check if room has no queue system (no room_queue data)
        const hasNoQueueSystem = !visit.room_queue;

        // UGD, Rawat Inap, dan Farmasi tidak memanggil antrian dari tabel kunjungan.
        // Antrean farmasi diproses terlebih dahulu baru dipanggil dari dalam detail order farmasi.
        const canCall = hasCallPermission &&
          !isEmergency &&
          !isInpatient &&
          !isPharmacy &&
          !hasNoQueueSystem &&
          visit.room_queue?.status === "waiting";

        const canRecall = hasCallPermission &&
          !isEmergency &&
          !isInpatient &&
          !isPharmacy &&
          !hasNoQueueSystem &&
          visit.room_queue?.status === "called" &&
          visit.status !== "in_progress";

        // Can accept if:
        // - Has accept permission
        // - Visit status is not yet in_progress or completed
        // - For UGD/emergency/inpatient/pharmacy/rooms without queue: can accept directly from waiting or in_queue status
        // - For regular rooms with queue: only after queue has been called
        const canAccept = hasAcceptPermission &&
          visit.status !== "in_progress" &&
          visit.status !== "completed" &&
          (
            ((isEmergency || isInpatient || isPharmacy || hasNoQueueSystem) && (visit.status === "waiting" || visit.status === "in_queue")) ||
            visit.room_queue?.status === "called"
          );

        // Can view detail:
        // - Patient has been accepted (status is in_progress or completed)
        const canViewDetail = hasViewPermission &&
          (visit.status === "in_progress" || visit.status === "completed");

        // Can cancel if:
        // - Has cancel permission
        // - Visit is not yet completed or cancelled
        const canCancel = hasCancelPermission &&
          visit.status !== "completed" &&
          visit.status !== "discharged" &&
          visit.status !== "cancelled";

        return (
          <div className="flex items-center justify-end gap-1">
            {canCall && (
              <SimpleTooltip content="Panggil Antrean">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
                  onClick={() => onCallQueue(visit)}
                  disabled={callingId === visit.id}
                >
                  {callingId === visit.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PhoneCall className="h-3.5 w-3.5" />
                  )}
                </Button>
              </SimpleTooltip>
            )}
            {canRecall && (
              <SimpleTooltip content="Panggil Ulang Antrean">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-amber-200 text-amber-600 hover:bg-amber-50 hover:text-amber-700"
                  onClick={() => onRecallQueue(visit)}
                  disabled={recallingId === visit.id}
                >
                  {recallingId === visit.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PhoneCall className="h-3.5 w-3.5" />
                  )}
                </Button>
              </SimpleTooltip>
            )}
            {canAccept && (
              <SimpleTooltip content="Terima & Layani Pasien">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-[var(--wa)]/35 text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                  onClick={() => onAcceptPatient(visit)}
                  disabled={acceptingId === visit.id}
                >
                  {acceptingId === visit.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5" />
                  )}
                </Button>
              </SimpleTooltip>
            )}
            {canViewDetail && (
              <SimpleTooltip content="Lihat Detail Kunjungan">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px]"
                  onClick={() => onViewDetail(visit)}
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
              </SimpleTooltip>
            )}
            {canCancel && (
              <SimpleTooltip content="Batalkan Kunjungan">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                  onClick={() => onCancelVisit(visit)}
                  disabled={cancellingId === visit.id}
                >
                  {cancellingId === visit.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                </Button>
              </SimpleTooltip>
            )}
          </div>
        );
      },
    },
  ];
};
