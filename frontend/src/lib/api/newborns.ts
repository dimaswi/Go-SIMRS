import { api } from "./client";

export interface NewbornVisitItem {
  id: number;
  visit_number: string;
  registration_id: number;
  room_id: number;
  bed_id?: number;
  doctor_id?: number;
  status: string;
  complaint?: string;
  admission_time?: string;
  inpatient_class?: string;
  mother_visit_id?: number;
  is_rooming_in?: boolean;
  registration?: {
    id: number;
    registration_number: string;
    payment_method: string;
    bpjs_number?: string;
    status: string;
    patient?: {
      id: number;
      no_rm: string;
      nama_lengkap: string;
      jenis_kelamin: string;
      tanggal_lahir?: string;
      is_newborn?: boolean;
      mother_patient_id?: number;
    };
  };
  room?: {
    id: number;
    code: string;
    name: string;
    room_class?: string;
  };
  bed?: {
    id: number;
    bed_number: string;
    room_unit?: {
      id: number;
      name: string;
      class?: string;
    };
  };
  doctor?: {
    id: number;
    nama_lengkap: string;
  };
}

export interface RegisterNewbornPayload {
  mother_visit_id: number;
  baby_name?: string;
  jenis_kelamin: "L" | "P";
  birth_date?: string;
  birth_time?: string;
  birth_weight?: string;
  birth_length?: string;
  placement_mode: "rooming_in" | "separate_bed";
  room_id?: number;
  bed_id?: number;
  doctor_id?: number;
  payment_method?: string;
  bpjs_number?: string;
  notes?: string;
}

export interface RegisterNewbornResponse {
  message: string;
  patient: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
  };
  registration: {
    id: number;
    registration_number: string;
  };
  visit: NewbornVisitItem;
}

export const newbornsApi = {
  getEligibleMothers: (search?: string) =>
    api.get<{ data: NewbornVisitItem[] }>("/newborns/eligible-mothers", {
      params: search ? { search } : undefined,
    }),

  getVisitNewborns: (motherVisitId: number) =>
    api.get<{ data: NewbornVisitItem[] }>(`/visits/${motherVisitId}/newborns`),

  register: (data: RegisterNewbornPayload) =>
    api.post<RegisterNewbornResponse>("/newborns/register", data),
};
