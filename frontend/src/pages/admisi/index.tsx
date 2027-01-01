import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import {
  RefreshCcw,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  Eye,
  ExternalLink,
  ArrowRight,
} from "lucide-react";
import { admissionRequestApi, type AdmissionRequest } from "@/lib/api/admission-request";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { PageShell, PageHeader, PageToolbar, FilterBar, FilterPill, PageContent } from "@/components/layout/page-shell";

export default function AdmissionRequestsIndexPage() {
  const { toast } = useToast();
  const [requests, setRequests] = useState<AdmissionRequest[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState("pending");

  useEffect(() => {
    setPageTitle("Permintaan Rawat Inap");
  }, []);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      const response = await admissionRequestApi.getAll({
        status: selectedStatus === "all" ? undefined : selectedStatus,
        page: pageIndex + 1,
        limit: pageSize,
      });
      const list = response.data?.data || [];
      setRequests(list);
      setTotalRows(response.data?.meta?.total ?? list.length);
    } catch (error) {
      console.error("Failed to fetch admission requests:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data permintaan rawat inap",
      });
    } finally {
      setLoading(false);
    }
  }, [pageIndex, pageSize, selectedStatus, toast]);

  useEffect(() => {
    setPageIndex(0);
  }, [selectedStatus]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const getPatient = (request: AdmissionRequest) => {
    return (
      request.patient ||
      request.registration?.patient ||
      request.source_visit?.registration?.patient
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-300">
            <Clock className="h-3 w-3 mr-1" /> Menunggu
          </Badge>
        );
      case "approved":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
            <CheckCircle className="h-3 w-3 mr-1" /> Disetujui
          </Badge>
        );
      case "rejected":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-300">
            <XCircle className="h-3 w-3 mr-1" /> Ditolak
          </Badge>
        );
      case "cancelled":
        return (
          <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-300">
            Dibatalkan
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case "emergency":
        return <Badge variant="destructive">Emergency</Badge>;
      case "urgent":
        return <Badge className="bg-orange-500 hover:bg-orange-600">Urgent</Badge>;
      default:
        return <Badge variant="secondary">Normal</Badge>;
    }
  };

  const columns: ColumnDef<AdmissionRequest>[] = [
    {
      accessorKey: "request_number",
      header: "No. Request",
      cell: ({ row }) => (
        <span className="font-mono text-sm">{row.original.request_number}</span>
      ),
    },
    {
      accessorKey: "patient",
      header: "Pasien",
      cell: ({ row }) => {
        const patient = getPatient(row.original);
        return (
          <div>
            <Link
              to={`/patient-search/${patient?.id}`}
              className="font-medium hover:underline hover:text-primary"
            >
              {patient?.name || patient?.nama_lengkap || "N/A"}
            </Link>
            <p className="text-xs text-muted-foreground">
              RM: {patient?.medical_record_number || patient?.no_rm || "N/A"}
            </p>
          </div>
        );
      },
    },
    {
      accessorKey: "priority",
      header: "Prioritas",
      cell: ({ row }) => getPriorityBadge(row.original.priority),
    },
    {
      accessorKey: "admission_type",
      header: "Tipe",
      cell: ({ row }) => <span className="capitalize">{row.original.admission_type}</span>,
    },
    {
      id: "payment_method",
      header: "Pembayaran",
      cell: ({ row }) => {
        const pm = row.original.registration?.payment_method;
        if (pm === "bpjs") {
          return <Badge className="bg-green-100 text-green-700 border-green-300">BPJS</Badge>;
        }
        if (pm === "insurance") {
          return (
            <Badge className="bg-purple-100 text-purple-700 border-purple-300">Asuransi</Badge>
          );
        }
        return <Badge variant="secondary">Umum</Badge>;
      },
    },
    {
      accessorKey: "source_visit",
      header: "Asal Unit",
      cell: ({ row }) => {
        const visit = row.original.source_visit;
        const unitName = visit?.room?.name || row.original.registration?.destination_room?.name || "N/A";
        const visitId = visit?.id || row.original.source_visit_id;
        return visitId ? (
          <Link
            to={`/visits/${visitId}`}
            className="hover:underline hover:text-primary flex items-center gap-1"
          >
            {unitName}
            <ExternalLink className="h-3 w-3" />
          </Link>
        ) : (
          <span>{unitName}</span>
        );
      },
    },
    {
      accessorKey: "preferred_class",
      header: "Kelas Pilihan",
      cell: ({ row }) => (
        <span className="capitalize">
          {row.original.preferred_class?.replace(/_/g, " ") || "-"}
        </span>
      ),
    },
    {
      accessorKey: "requested_at",
      header: "Tanggal Request",
      cell: ({ row }) => (
        <div className="text-sm">
          {row.original.requested_at
            ? format(new Date(row.original.requested_at), "dd MMM yyyy HH:mm", {
              locale: idLocale,
            })
            : "N/A"}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => getStatusBadge(row.original.status),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const request = row.original;
        if (request.status === "pending") {
          return (
            <div className="flex items-center justify-end gap-1">
              <SimpleTooltip content="Proses Permintaan Rawat Inap">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-[var(--wa)]/35 text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                  asChild
                >
                  <Link to={`/admisi/${request.id}`}>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </SimpleTooltip>
            </div>
          );
        }
        return (
          <div className="flex items-center justify-end gap-1">
            {request.inpatient_visit_id ? (
              <SimpleTooltip content="Lihat Kunjungan Rawat Inap">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px]"
                  asChild
                >
                  <Link to={`/visits/${request.inpatient_visit_id}`}>
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </SimpleTooltip>
            ) : (
              <SimpleTooltip content="Lihat Detail Permintaan">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px]"
                  asChild
                >
                  <Link to={`/admisi/${request.id}`}>
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </SimpleTooltip>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <PageShell>
      <PageHeader
        title="Permintaan Rawat Inap"
        description="Kelola permintaan rawat inap dari unit rawat jalan dan IGD"
        count={totalRows}
        actions={
          <SimpleTooltip content="Muat Ulang Data">
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-[5px]" onClick={fetchRequests}>
              <RefreshCcw className="h-3.5 w-3.5" />
            </Button>
          </SimpleTooltip>
        }
      />
      <PageToolbar>
        <FilterBar>
          <FilterPill active={selectedStatus === "all"} onClick={() => setSelectedStatus("all")}>
            Semua
          </FilterPill>
          <FilterPill
            active={selectedStatus === "pending"}
            onClick={() => setSelectedStatus("pending")}
          >
            <Clock className="h-3 w-3" /> Menunggu
          </FilterPill>
          <FilterPill
            active={selectedStatus === "approved"}
            onClick={() => setSelectedStatus("approved")}
          >
            <CheckCircle className="h-3 w-3" /> Disetujui
          </FilterPill>
          <FilterPill
            active={selectedStatus === "rejected"}
            onClick={() => setSelectedStatus("rejected")}
          >
            <XCircle className="h-3 w-3" /> Ditolak
          </FilterPill>
          <FilterPill
            active={selectedStatus === "cancelled"}
            onClick={() => setSelectedStatus("cancelled")}
          >
            Dibatalkan
          </FilterPill>
        </FilterBar>
      </PageToolbar>
      <PageContent noPadding>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={requests}
            showSearch={false}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            pageIndex={pageIndex}
            onPageIndexChange={setPageIndex}
            manualPagination
            totalRows={totalRows}
            tableId="admission-requests"
            hideRowCount
          />
        )}
      </PageContent>
    </PageShell>
  );
}
