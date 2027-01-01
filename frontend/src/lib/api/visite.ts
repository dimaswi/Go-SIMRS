import { api } from "./client";

export interface VisiteSlotMapping {
  room_id?: number;
  room_unit_id?: number;
  label?: string;
  sublabel?: string;
  item_type?: "slot" | "zone" | "svg";
  floor?: string;
  category?: string;
  svg_content?: string;
  preserve_aspect?: boolean;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  custom?: boolean;
  hidden?: boolean;
}

export interface VisiteBedPatient {
  visit_id: number;
  registration_id: number;
  patient_id: number;
  name: string;
  medical_record_number: string;
  gender?: string;
  age?: number;
  insurance_type?: string;
  admission_date?: string;
  days_of_stay: number;
  doctor_id?: number;
  doctor_name?: string;
  diagnosis?: string;
  room_id: number;
  room_name?: string;
  room_service_type?: string;
  unit_id: number;
  unit_name?: string;
  bed_id: number;
  bed_number?: string;
  visited_today: boolean;
  last_doctor_cppt_at?: string;
  last_cppt_at?: string;
  unverified_cppt_count: number;
  allergy_count: number;
  has_vital_alert: boolean;
  latest_bp?: string;
  latest_hr?: number;
  latest_temp?: number;
  latest_spo2?: number;
}

export interface VisiteBedData {
  id: number;
  room_unit_id: number;
  bed_number: string;
  bed_type: string;
  status: string;
  current_patient?: VisiteBedPatient;
}

export interface VisiteUnitData {
  id: number;
  room_id: number;
  code: string;
  name: string;
  floor: number;
  capacity: number;
  class: string;
  beds: VisiteBedData[];
}

export interface VisiteRoomData {
  id: number;
  code: string;
  name: string;
  service_type: string;
  room_type: string;
  room_class: string;
  total_floors: number;
  has_bed: boolean;
  units: VisiteUnitData[];
}

export interface VisiteFloorConfig {
  key: string;
  label: string;
  short_label: string;
  elevation?: string;
  description?: string;
  custom?: boolean;
  hidden?: boolean;
  is_default?: boolean;
  order?: number;
}

export interface VisiteBoardResponse {
  rooms: VisiteRoomData[];
  slot_mappings: Record<string, VisiteSlotMapping>;
  floors?: VisiteFloorConfig[];
  current_employee_id?: number | null;
  today: string;
}

export const visiteApi = {
  getBoard: () =>
    api.get<{ data: VisiteBoardResponse }>("/visite/board"),
  saveMappings: (mappings: Record<string, VisiteSlotMapping>, floors?: VisiteFloorConfig[]) =>
    api.put<{ data: { mappings?: Record<string, VisiteSlotMapping>; floors?: VisiteFloorConfig[] }; message: string }>(
      "/visite/mappings",
      floors !== undefined ? { mappings, floors } : { mappings }
    ),
  saveFloors: (floors: VisiteFloorConfig[]) =>
    api.put<{ data: { floors?: VisiteFloorConfig[] }; message: string }>("/visite/mappings", {
      floors,
    }),
};
