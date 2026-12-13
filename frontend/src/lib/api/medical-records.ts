import { api } from './client';

export interface InformedConsent {
  id?: number;
  visit_id: number;
  judul_tindakan?: string;
  jenis_tindakan?: string;
  penerima_informasi_source?: string;
  dokter_pemberi_informasi_id?: number;
  penerima_informasi_nama?: string;
  penerima_informasi_umur?: number;
  penerima_informasi_jk?: string;
  penerima_informasi_alamat?: string;
  penerima_informasi_no_identitas?: string;
  penerima_informasi_no_telp?: string;
  penerima_informasi_hubungan?: string;
  pj_nama?: string;
  pj_umur?: number;
  pj_jenis_kelamin?: string;
  pj_alamat?: string;
  pj_no_identitas?: string;
  pj_no_telp?: string;
  pj_hubungan?: string;
  info_diagnosis_kerja?: boolean;
  isi_diagnosis_kerja?: string;
  info_indikasi_tindakan?: boolean;
  isi_indikasi_tindakan?: string;
  info_tata_cara?: boolean;
  isi_tata_cara?: string;
  info_tujuan?: boolean;
  isi_tujuan?: string;
  info_risiko?: boolean;
  isi_risiko?: string;
  info_komplikasi?: boolean;
  isi_komplikasi?: string;
  info_prognosis?: boolean;
  isi_prognosis?: string;
  info_alternatif?: boolean;
  isi_alternatif?: string;
  info_lain_lain?: boolean | string;
  isi_lain_lain?: string;
  pernyataan_dokter?: boolean;
  stmt_menerima_penjelasan?: boolean;
  stmt_memahami_penjelasan?: boolean;
  stmt_kesempatan_bertanya?: boolean;
  stmt_jawaban_baik?: boolean;
  status_kompetensi_pasien?: string;
  persetujuan_tindakan?: string;
  alasan_penolakan?: string;
  stmt_membaca_memahami_isi?: boolean;
  stmt_data_benar?: boolean;
  stmt_setuju_sadar?: boolean;
  saksi_1_nama?: string;
  saksi_2_nama?: string;
  perawat_nama?: string;
  tindakan_1?: string;
  tindakan_2?: string;

  // Signer names
  signer_name_pasien?: string;
  signer_name_dokter?: string;
  signer_name_perawat?: string;
  signer_name_saksi1?: string;
  signer_name_saksi2?: string;

  // Status
  is_fully_signed?: boolean;
  procedures?: InformedConsentProcedure[];
}

export interface InformedConsentProcedure {
  id?: number;
  informed_consent_id?: number;
  procedure_id: number;
  procedure?: {
    id: number;
    code: string;
    name: string;
  };
  notes?: string;
}

export interface GeneralConsentAuthorizedPerson {
  id?: number;
  general_consent_id?: number;
  name: string;
  relation: string;
  phone: string;
}

export interface GeneralConsent {
  id?: number;
  visit_id: number;
  signer_name?: string;
  signer_relation?: string;
  pj_nama?: string;
  pj_umur?: number;
  pj_jenis_kelamin?: string;
  pj_alamat?: string;
  pj_no_identitas?: string;
  pj_no_telp?: string;
  pj_hubungan?: string;
  authorized_persons?: GeneralConsentAuthorizedPerson[];
  created_at?: string;
  updated_at?: string;
}

export interface GeneralConsentInpatient {
  id?: number;
  visit_id: number;
  signer_name?: string;
  signer_relation?: string;
  pj_nama?: string;
  pj_umur?: number;
  pj_jenis_kelamin?: string;
  pj_alamat?: string;
  pj_no_identitas?: string;
  pj_no_telp?: string;
  pj_hubungan?: string;
  created_at?: string;
  updated_at?: string;
}

// V2 - Separated table interfaces
export interface Triage {
  id: number;
  visit_id: number;
  triage_level?: string;
  arrival_mode?: string;
  rujukan_dari?: string;
  triage_complaint?: string;
  // ABC Assessment
  airway?: string;
  airway_note?: string;
  breathing?: string;
  breathing_note?: string;
  breathing_rate?: string; // Backend field name
  circulation?: string;
  circulation_note?: string;
  // Vital Signs for Triage
  blood_pressure?: string;
  heart_rate?: number | string;
  respiratory_rate?: number; // Frontend field name (alias)
  temperature?: number | string;
  oxygen_saturation?: number | string;
  // Consciousness
  gcs_e?: number;
  gcs_v?: number;
  gcs_m?: number;
  // Pain & Assessment
  pain_method?: string;
  pain_scale?: number;
  pain_location?: string;
  triage_assessment?: string;
  immediate_actions?: string;
  // Tracking
  created_by_id?: number;
  updated_by_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface BersalinRecord {
  id?: number;
  visit_id: number;
  jam_datang?: string;
  jam_pengkajian?: string;
  anamnesis_type?: string;
  keluhan_utama?: string;
  pemeriksaan_fisik?: any;
  genetalia?: any;
  skor_norton?: number;
  skor_must?: number;
  skor_barthel?: number;
  skor_morse?: number;
  nyeri?: any;
  edukasi?: any;
  riwayat_medis?: any;
  rencana_asuhan?: any;
  ketuban_pecah_jam?: string;
  mules_sejak_jam?: string;
  lembar_observasi?: any;
  partograf_data?: any;
  laporan_tindakan?: any;
  catatan_kala_1?: any;
  catatan_kala_2?: any;
  catatan_kala_3?: any;
  bayi_baru_lahir?: any;
  pemantauan_kala_4?: any;
  catatan_kala_4?: any;
}

export interface Anamnesis {
  id: number;
  visit_id: number;
  anamnesis_source?: string;
  functional_status?: string;
  chief_complaint?: string;
  history_of_present_illness?: string;
  onset?: string;
  duration?: string;
  severity?: string;
  location?: string;
  character?: string;
  aggravating_factors?: string;
  relieving_factors?: string;
  past_medical_history?: string;
  past_surgical_history?: string;
  family_history?: string;
  social_history?: string;
  smoking_status?: string;
  alcohol_use?: string;
  drug_use?: string;
  allergies?: string;
  allergy_type?: string;
  allergy_reaction?: string;
  current_medications?: string;
  immunization_history?: string;
  menstrual_history?: string;
  obstetric_history?: string;
  review_of_systems?: string;
  created_by_id?: number;
  updated_by_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface VitalSignEntry {
  id: number;
  visit_id: number;
  blood_pressure?: string;
  systolic?: number;
  diastolic?: number;
  heart_rate?: number;
  respiratory_rate?: number;
  temperature?: string;
  oxygen_saturation?: number;
  pain_scale?: number;
  measured_at: string;
  measured_by_id?: number;
  measured_by?: {
    id: number;
    full_name?: string;
    name?: string;
  };
  note?: string;
}

export interface VitalSignInput {
  blood_pressure?: string;
  blood_pressure_systolic?: number;
  blood_pressure_diastolic?: number;
  heart_rate?: number;
  respiratory_rate?: number;
  temperature?: number;
  oxygen_saturation?: number;
  pain_scale?: number;
  measured_at?: string;
  note?: string;
}

export interface PhysicalExam {
  id: number;
  visit_id: number;
  general_condition?: string;
  consciousness?: string;
  // Vital Signs (from backend - can be string or number)
  blood_pressure?: string;
  systolic?: number;
  diastolic?: number;
  blood_pressure_systolic?: number;
  blood_pressure_diastolic?: number;
  heart_rate?: string | number;
  respiratory_rate?: string | number;
  temperature?: string | number;
  oxygen_saturation?: string | number;
  weight?: string | number;
  height?: string | number;
  bmi?: number;
  upper_arm_circum?: string;
  head_circum?: string;
  waist?: string;
  // Systemic Examination (new fields)
  head?: string;
  eyes?: string;
  ears?: string;
  nose?: string;
  throat?: string;
  neck?: string;
  chest?: string;
  heart?: string;
  lungs?: string;
  abdomen?: string;
  extremities?: string;
  skin?: string;
  neurological?: string;
  genitourinary?: string;
  other_findings?: string;
  // Legacy fields from backend
  head_neck?: string;
  ent?: string;
  thorax?: string;
  cardiac?: string;
  pulmonary?: string;
  musculoskel?: string;
  // Supporting Examinations - ECG
  ecg_performed?: boolean;
  ecg_result?: string;
  ecg_interpretation?: string;
  ecg_notes?: string;
  // Supporting Examinations - CTG
  ctg_performed?: boolean;
  ctg_result?: string;
  ctg_interpretation?: string;
  ctg_notes?: string;
  // Supporting Examinations - Pelvis
  pelvic_performed?: boolean;
  pelvic_result?: string;
  pelvic_notes?: string;
  // Pain Assessment
  pain_method?: string;
  pain_scale?: number;
  pain_location?: string;
  // Extra fields
  liver?: string;
  spleen?: string;
  lymph_nodes?: string;
  mental_status?: string;
  cranial_nerves?: string;
  motor?: string;
  sensory?: string;
  reflexes?: string;
  musculoskeletal?: string;
  created_by_id?: number;
  updated_by_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface DiagnosisItem {
  id?: number;
  diagnosis_id?: number;
  icd10_code: string;
  icd10_name: string;
  diagnosis_type: 'primary' | 'secondary' | 'differential';
  clinical_status?: string;
  verification_status?: string;
  severity?: string;
  body_site?: string;
  onset_date?: string;
  differential_diagnosis?: string;
  note?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Diagnosis {
  id: number;
  visit_id: number;
  clinical_impression?: string;
  differential_diagnosis?: string;
  items?: DiagnosisItem[];
  created_by_id?: number;
  updated_by_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface AssessmentPlan {
  id: number;
  visit_id: number;
  clinical_assessment?: string;
  prognosis?: string;
  treatment_plan?: string;
  medication_plan?: string;
  diet_plan?: string;
  activity_plan?: string;
  education_plan?: string;
  monitoring_plan?: string;
  procedure_plan?: string;
  consultation_plan?: string;
  informed_consent?: string;
  created_by_id?: number;
  updated_by_id?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Disposition {
  id: number;
  visit_id: number;
  disposition_type?: string;
  disposition_note?: string;
  discharge_status?: string;
  discharge_condition?: string;
  // Discharge instructions
  discharge_instruction?: string;
  discharge_medication?: string;
  // For referral (Surat Rujukan)
  referral_facility?: string;
  referral_address?: string;
  referral_phone?: string;
  referral_specialist?: string;
  referral_reason?: string;
  referral_urgency?: string;
  referral_diagnosis?: string;
  referral_therapy?: string;
  referral_lab_result?: string;
  referral_notes?: string;
  // For admission / rawat inap
  admission_type?: string;
  admission_ward?: string;
  admission_reason?: string;
  admission_room_id?: number;
  admission_bed_id?: number;
  admission_room?: { id: number; name: string; code: string };
  admission_bed?: { id: number; bed_number: string };
  // For death
  death_time?: string;
  death_cause?: string;
  // Follow-up / Kontrol
  follow_up_date?: string;
  follow_up_instruction?: string;
  follow_up_room_id?: number;
  follow_up_room?: { id: number; name: string; code: string };
  // Created records
  inpatient_visit_id?: number;
  follow_up_registration_id?: number;
  follow_up_registration?: {
    id: number;
    registration_number: string;
    scheduled_date: string;
    destination_room_id: number;
    destination_room_name: string;
    doctor_id?: number;
    doctor_name?: string;
    status: string;
  } | null;
  // Audit
  discharged_by_id?: number;
  discharged_by?: { id: number; name: string };
  outpatient_room_id?: number
  outpatient_doctor_id?: number
  transfer_reason?: string
  created_at?: string;
  updated_at?: string;
}

export interface DischargePlanningItem {
  section_code: string;
  section_title: string;
  no: string;
  criteria: string;
  checked: boolean;
  officer_name: string;
}

export interface DischargePlanning {
  id?: number;
  visit_id: number;
  items: DischargePlanningItem[];
  updated_by_id?: number;
  updated_by?: { id: number; nama_lengkap?: string; name?: string };
  created_at?: string;
  updated_at?: string;
}

export interface BodyMarkerPoint {
  id?: string;
  x: number;
  y: number;
  label?: string;
  note?: string;
}

export interface BodyMarkerItem {
  id?: string;
  image_master_id: number;
  image_code: string;
  image_name: string;
  image_url: string;
  category_code?: string;
  category_name?: string;
  markers: BodyMarkerPoint[];
}

export interface BodyMarkerData {
  id?: number;
  visit_id: number;
  items: BodyMarkerItem[];
  updated_by_id?: number;
  updated_by?: { id: number; nama_lengkap?: string; name?: string };
  created_at?: string;
  updated_at?: string;
}

export interface SickLetter {
  id: number;
  visit_id: number;
  letter_number?: string;
  start_date: string;
  end_date: string;
  days: number;
  reason?: string;
  purpose?: string;
  institution?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DeathCertificate {
  id: number;
  visit_id: number;
  certificate_number?: string;
  death_type: string; // doa, dod, inpatient_death
  death_datetime: string;
  death_location?: string;
  primary_cause_code?: string;
  primary_cause_name?: string;
  secondary_cause_code?: string;
  secondary_cause_name?: string;
  underlying_cause_code?: string;
  underlying_cause_name?: string;
  manner_of_death?: string; // natural, accident, suicide, homicide, undetermined, pending
  duration_of_illness?: string;
  autopsy_performed?: boolean;
  autopsy_findings?: string;
  declaring_doctor_id?: number;
  declaring_doctor?: { id: number; nama_lengkap: string };
  declaring_doctor_name?: string;
  witness_name?: string;
  witness_relation?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface HealthCertificate {
  id: number;
  visit_id: number;
  letter_number?: string;
  exam_date: string;
  purpose?: string;
  institution?: string;
  result?: string; // sehat, sehat_dengan_catatan
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface BirthCertificate {
  id: number;
  visit_id: number;
  letter_number?: string;
  birth_date: string;
  birth_time?: string;
  baby_name?: string;
  gender: string;
  birth_weight?: number;
  birth_length?: number;
  birth_method?: string;
  mother_name?: string;
  father_name?: string;
  mother_mrn?: string;
  dpjp_name?: string;
  midwife_name?: string;
  apgar_score?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface LeaveCertificate {
  id: number;
  visit_id: number;
  letter_number?: string;
  leave_type: string; // sakit, hamil, melahirkan, lainnya
  start_date: string;
  end_date: string;
  days: number;
  reason?: string;
  diagnosis?: string;
  institution?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface MCUCertificate {
  id: number;
  visit_id: number;
  letter_number?: string;
  exam_date: string;
  purpose?: string;
  institution?: string;
  conclusion?: string; // layak, tidak_layak, layak_dengan_catatan
  recommendation?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface OpnameCertificate {
  id: number;
  visit_id: number;
  letter_number?: string;
  admission_date: string;
  discharge_date?: string;
  room_name?: string;
  diagnosis?: string;
  purpose?: string;
  institution?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CompanionCertificate {
  id: number;
  visit_id: number;
  letter_number?: string;
  companion_name: string;
  companion_nik?: string;
  companion_birth_date?: string;
  companion_address?: string;
  relationship?: string;
  companion_institution?: string;
  start_date: string;
  end_date?: string;
  room_name?: string;
  notes?: string;
  status?: string;
  issued_by_id?: number;
  issued_by?: { id: number; nama_lengkap: string };
  issued_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface VisitMedicineItemSummary {
  id: number;
  visit_id: number;
  registration_id: number;
  room_id: number;
  room_medicine_id?: number;
  medicine_id: number;
  quantity: number;
  unit?: string;
  dosage?: string;
  frequency?: string;
  route?: string;
  duration?: string;
  instructions?: string;
  notes?: string;
  status?: string;
  created_at?: string;
  updated_at?: string;
  medicine?: {
    id: number;
    code?: string;
    name?: string;
    generic_name?: string;
    strength?: string;
    unit?: string;
    selling_price?: number;
  };
  room?: {
    id: number;
    code?: string;
    name?: string;
  };
}

export interface MedicalRecordSummary {
  triage?: Triage;
  anamnesis?: Anamnesis;
  physical_exam?: PhysicalExam;
  diagnosis?: Diagnosis;
  assessment_plan?: AssessmentPlan;
  disposition?: Disposition;
  body_marker?: { items?: BodyMarkerItem[] };
  visit_medicine_items?: VisitMedicineItemSummary[];
}

// Legacy interface for backward compatibility
export interface MedicalRecord {
  id: number;
  visit_id: number;
  // Triage
  triage_level?: string;
  arrival_mode?: string;
  triage_complaint?: string;
  airway?: string;
  breathing?: string;
  circulation?: string;
  pain_scale?: number;
  gcs_e?: number;
  gcs_v?: number;
  gcs_m?: number;
  triage_assessment?: string;
  immediate_actions?: string;
  // Anamnesis
  chief_complaint?: string;
  history_of_present_illness?: string;
  past_medical_history?: string;
  family_history?: string;
  social_history?: string;
  allergies?: string;
  current_medications?: string;
  // Physical Exam
  general_condition?: string;
  consciousness?: string;
  blood_pressure?: string;
  heart_rate?: string;
  respiratory_rate?: string;
  temperature?: string;
  oxygen_saturation?: string;
  weight?: string;
  height?: string;
  head_neck?: string;
  thorax?: string;
  abdomen?: string;
  extremities?: string;
  neurological?: string;
  other_findings?: string;
  // Relations
  diagnoses?: Array<{
    id: number;
    icd10_code: string;
    icd10_name: string;
    type: 'primary' | 'secondary';
  }>;
}

export const medicalRecordsApi = {
  // Get complete medical record summary for a visit (all sections)
  get: async (visitId: number) => {
    return api.get<MedicalRecordSummary>(`/visits/${visitId}/medical-record`);
  },

  // Triage endpoints
  getTriage: async (visitId: number) => {
    return api.get<Triage>(`/visits/${visitId}/triage`);
  },
  saveTriage: async (visitId: number, data: Partial<Triage>) => {
    return api.post<Triage>(`/visits/${visitId}/triage`, data);
  },

  // Anamnesis endpoints
  getAnamnesis: async (visitId: number) => {
    return api.get<Anamnesis>(`/visits/${visitId}/anamnesis`);
  },
  saveAnamnesis: async (visitId: number, data: Partial<Anamnesis>) => {
    return api.post<Anamnesis>(`/visits/${visitId}/anamnesis`, data);
  },

  // Physical Exam endpoints
  getPhysicalExam: async (visitId: number) => {
    return api.get<PhysicalExam>(`/visits/${visitId}/physical-exam`);
  },
  savePhysicalExam: async (visitId: number, data: Partial<PhysicalExam>) => {
    return api.post<PhysicalExam>(`/visits/${visitId}/physical-exam`, data);
  },

  // Multi-input Vital Signs endpoints
  getVitalSigns: async (visitId: number) => {
    return api.get<VitalSignEntry[]>(`/visits/${visitId}/vital-signs`);
  },
  createVitalSign: async (visitId: number, data: VitalSignInput) => {
    return api.post<VitalSignEntry>(`/visits/${visitId}/vital-signs`, data);
  },
  updateVitalSign: async (visitId: number, vitalId: number, data: VitalSignInput) => {
    return api.put<VitalSignEntry>(`/visits/${visitId}/vital-signs/${vitalId}`, data);
  },
  deleteVitalSign: async (visitId: number, vitalId: number) => {
    return api.delete<{ message: string }>(`/visits/${visitId}/vital-signs/${vitalId}`);
  },

  // Diagnosis endpoints
  getDiagnosis: async (visitId: number) => {
    return api.get<Diagnosis>(`/visits/${visitId}/diagnosis`);
  },
  saveDiagnosis: async (visitId: number, data: Partial<Diagnosis>) => {
    return api.post<Diagnosis>(`/visits/${visitId}/diagnosis`, data);
  },

  // Assessment Plan endpoints
  getAssessmentPlan: async (visitId: number) => {
    return api.get<AssessmentPlan>(`/visits/${visitId}/assessment-plan`);
  },
  saveAssessmentPlan: async (visitId: number, data: Partial<AssessmentPlan>) => {
    return api.post<AssessmentPlan>(`/visits/${visitId}/assessment-plan`, data);
  },

  // Informed Consent endpoints
  getInformedConsents: async (visitId: number) => {
    return api.get<{data: InformedConsent[]}>(`/visits/${visitId}/informed-consents`);
  },
  getInformedConsentById: async (visitId: number, id: number) => {
    return api.get<{data: InformedConsent}>(`/visits/${visitId}/informed-consents/${id}`);
  },
  saveInformedConsent: async (visitId: number, data: Partial<InformedConsent>) => {
    if (data.id) {
      return api.put<InformedConsent>(`/visits/${visitId}/informed-consents/${data.id}`, data);
    }
    return api.post<InformedConsent>(`/visits/${visitId}/informed-consents`, data);
  },

  // General Consent (RM 02)
  getGeneralConsent: async (visitId: number) => {
    return api.get<{ data: GeneralConsent | null }>(`/visits/${visitId}/general-consent`);
  },
  saveGeneralConsent: async (visitId: number, data: Partial<GeneralConsent>) => {
    return api.post<{ message: string; data: GeneralConsent }>(`/visits/${visitId}/general-consent`, data);
  },

  // General Consent Inpatient (RM 03)
  getGeneralConsentInpatient: async (visitId: number) => {
    return api.get<{ data: GeneralConsentInpatient | null }>(`/visits/${visitId}/general-consent-inpatient`);
  },
  saveGeneralConsentInpatient: async (visitId: number, data: Partial<GeneralConsentInpatient>) => {
    return api.post<{ message: string; data: GeneralConsentInpatient }>(`/visits/${visitId}/general-consent-inpatient`, data);
  },

  getBersalinRecord: async (visitId: number) => {
    return api.get<BersalinRecord>(`/visits/${visitId}/bersalin`);
  },
  saveBersalinRecord: async (visitId: number, data: Partial<BersalinRecord>) => {
    return api.post<BersalinRecord>(`/visits/${visitId}/bersalin`, data);
  },

  // Disposition endpoints
  getDisposition: async (visitId: number) => {
    return api.get<Disposition>(`/visits/${visitId}/disposition`);
  },
  saveDisposition: async (visitId: number, data: Partial<Disposition>) => {
    return api.post<Disposition>(`/visits/${visitId}/disposition`, data);
  },
  getDischargePlanning: async (visitId: number) => {
    return api.get<DischargePlanning>(`/visits/${visitId}/discharge-planning`);
  },
  saveDischargePlanning: async (visitId: number, data: Pick<DischargePlanning, 'items'>) => {
    return api.post<DischargePlanning>(`/visits/${visitId}/discharge-planning`, data);
  },
  getBodyMarkers: async (visitId: number) => {
    return api.get<BodyMarkerData>(`/visits/${visitId}/body-markers`);
  },
  saveBodyMarkers: async (visitId: number, data: Pick<BodyMarkerData, 'items'>) => {
    return api.post<BodyMarkerData>(`/visits/${visitId}/body-markers`, data);
  },
  cancelDisposition: async (visitId: number, options?: { cancel_follow_up?: boolean }) => {
    const params =
      options && typeof options.cancel_follow_up === 'boolean'
        ? { cancel_follow_up: String(options.cancel_follow_up) }
        : undefined;
    return api.delete<{ message: string }>(`/visits/${visitId}/disposition`, { params });
  },
  saveVisitFollowUp: async (visitId: number, data: {
    follow_up_date?: string;
    follow_up_instruction?: string;
    follow_up_room_id?: number;
    follow_up_doctor_id?: number;
    create_follow_up?: boolean;
  }) => {
    return api.post<Disposition>(`/visits/${visitId}/follow-up`, data);
  },
  saveVisitReferral: async (visitId: number, data: {
    referral_facility: string;
    referral_address?: string;
    referral_phone?: string;
    referral_specialist?: string;
    referral_reason?: string;
    referral_urgency?: string;
    referral_diagnosis?: string;
    referral_therapy?: string;
    referral_lab_result?: string;
    referral_notes?: string;
  }) => {
    return api.post<Disposition>(`/visits/${visitId}/referral`, data);
  },
  deleteVisitReferral: async (visitId: number) => {
    return api.delete<{ message: string }>(`/visits/${visitId}/referral`);
  },
  cancelFollowUpRegistration: async (visitId: number) => {
    return api.delete<{ message: string }>(`/visits/${visitId}/follow-up-registration`);
  },
  checkPendingOrders: async (visitId: number) => {
    return api.get<{
      has_pending_orders: boolean;
      pending_medicine_orders: number;
      pending_procedure_orders: number;
      pending_pharmacy_visits: number;
      can_discharge: boolean;
      is_inpatient: boolean;
      visit_type: string;
      registration_type: string;
    }>(`/visits/${visitId}/pending-orders`);
  },

  // Consultation endpoints - untuk visit konsultasi
  getConsultation: async (visitId: number) => {
    return api.get(`/visits/${visitId}/consultation`);
  },
  saveConsultation: async (visitId: number, data: { 
    subjective: string; 
    objective: string; 
    assessment: string; 
    plan: string;
    recommendation?: string;
    notes?: string;
  }) => {
    return api.post(`/visits/${visitId}/consultation`, data);
  },

  // Sick Letter endpoints - Surat Keterangan Sakit
  getSickLetter: async (visitId: number) => {
    return api.get<SickLetter>(`/visits/${visitId}/sick-letter`);
  },
  getSickLetters: async (visitId: number) => {
    return api.get<SickLetter[]>(`/visits/${visitId}/sick-letters`);
  },
  saveSickLetter: async (visitId: number, data: Partial<SickLetter>) => {
    return api.post<SickLetter>(`/visits/${visitId}/sick-letter`, data);
  },
  deleteSickLetter: async (visitId: number, letterId: number) => {
    return api.delete(`/visits/${visitId}/sick-letter/${letterId}`);
  },

  // Death Certificate - Surat Kematian
  getDeathCertificate: async (visitId: number) => {
    return api.get<DeathCertificate>(`/visits/${visitId}/death-certificate`);
  },
  getDeathCertificates: async (visitId: number) => {
    return api.get<DeathCertificate[]>(`/visits/${visitId}/death-certificates`);
  },
  saveDeathCertificate: async (visitId: number, data: Partial<DeathCertificate>) => {
    return api.post<DeathCertificate>(`/visits/${visitId}/death-certificate`, data);
  },
  deleteDeathCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/death-certificate/${certId}`);
  },

  // Health Certificate - Surat Keterangan Sehat
  getHealthCertificates: async (visitId: number) => {
    return api.get<HealthCertificate[]>(`/visits/${visitId}/health-certificates`);
  },
  saveHealthCertificate: async (visitId: number, data: Partial<HealthCertificate>) => {
    return api.post<HealthCertificate>(`/visits/${visitId}/health-certificate`, data);
  },
  deleteHealthCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/health-certificate/${certId}`);
  },

  // Birth Certificate - Surat Keterangan Kelahiran
  getBirthCertificates: async (visitId: number) => {
    return api.get<BirthCertificate[]>(`/visits/${visitId}/birth-certificates`);
  },
  saveBirthCertificate: async (visitId: number, data: Partial<BirthCertificate>) => {
    return api.post<BirthCertificate>(`/visits/${visitId}/birth-certificate`, data);
  },
  deleteBirthCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/birth-certificate/${certId}`);
  },

  // Leave Certificate - Surat Keterangan Cuti
  getLeaveCertificates: async (visitId: number) => {
    return api.get<LeaveCertificate[]>(`/visits/${visitId}/leave-certificates`);
  },
  saveLeaveCertificate: async (visitId: number, data: Partial<LeaveCertificate>) => {
    return api.post<LeaveCertificate>(`/visits/${visitId}/leave-certificate`, data);
  },
  deleteLeaveCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/leave-certificate/${certId}`);
  },

  // MCU Certificate - Medical Check-Up
  getMCUCertificates: async (visitId: number) => {
    return api.get<MCUCertificate[]>(`/visits/${visitId}/mcu-certificates`);
  },
  saveMCUCertificate: async (visitId: number, data: Partial<MCUCertificate>) => {
    return api.post<MCUCertificate>(`/visits/${visitId}/mcu-certificate`, data);
  },
  deleteMCUCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/mcu-certificate/${certId}`);
  },

  // Opname Certificate - Surat Keterangan Opname
  getOpnameCertificates: async (visitId: number) => {
    return api.get<OpnameCertificate[]>(`/visits/${visitId}/opname-certificates`);
  },
  saveOpnameCertificate: async (visitId: number, data: Partial<OpnameCertificate>) => {
    return api.post<OpnameCertificate>(`/visits/${visitId}/opname-certificate`, data);
  },
  deleteOpnameCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/opname-certificate/${certId}`);
  },

  // Companion Certificate - Surat Keterangan Menunggui
  getCompanionCertificates: async (visitId: number) => {
    return api.get<CompanionCertificate[]>(`/visits/${visitId}/companion-certificates`);
  },
  saveCompanionCertificate: async (visitId: number, data: Partial<CompanionCertificate>) => {
    return api.post<CompanionCertificate>(`/visits/${visitId}/companion-certificate`, data);
  },
  deleteCompanionCertificate: async (visitId: number, certId: number) => {
    return api.delete(`/visits/${visitId}/companion-certificate/${certId}`);
  },
  getPatientHistory: async (patientId: number) => {
    return api.get<PatientMedicalHistoryResponse>(`/patients/${patientId}/medical-history`);
  },
};

export interface PatientHistoryProfile {
  id: number;
  no_rm: string;
  nama_lengkap: string;
  jenis_kelamin: string;
  tanggal_lahir?: string;
  nik?: string;
  golongan_darah?: string;
  allergies: string[];
}

export interface PatientHistoryTriage {
  triage_level?: string;
  arrival_mode?: string;
  rujukan_dari?: string;
  triage_complaint?: string;
  airway?: string;
  breathing?: string;
  breathing_rate?: string;
  circulation?: string;
  akral?: string;
  crt?: string;
  gcs_e?: number;
  gcs_v?: number;
  gcs_m?: number;
  consciousness?: string;
  blood_pressure?: string;
  heart_rate?: string;
  temperature?: string;
  oxygen_saturation?: string;
  pain_scale?: number;
  pain_location?: string;
  triage_assessment?: string;
  immediate_actions?: string;
}

export interface PatientHistoryAnamnesis {
  anamnesis_source?: string;
  functional_status?: string;
  chief_complaint?: string;
  history_of_present_illness?: string;
  past_medical_history?: string;
  family_history?: string;
  social_history?: string;
  allergies?: string;
  current_medications?: string;
}

export interface PatientHistoryVitalSigns {
  blood_pressure?: string;
  heart_rate?: string;
  respiratory_rate?: string;
  temperature?: string;
  oxygen_saturation?: string;
  weight?: string;
  height?: string;
  general_condition?: string;
  consciousness?: string;
}

export interface PatientHistoryDiagnosis {
  id: number;
  icd10_code: string;
  icd10_name: string;
  diagnosis_type: string;
}

export interface PatientHistoryProcedureResult {
  parameter_name: string;
  value: string;
  unit?: string;
  normal_range?: string;
  flag?: string;
}

export interface PatientHistoryProcedure {
  id: number;
  code?: string;
  name: string;
  procedure_type?: string;
  source: string;
  order_type?: string;
  status?: string;
  result_summary?: string;
  conclusion?: string;
  suggestion?: string;
  results?: PatientHistoryProcedureResult[];
}

export interface PatientHistoryMedication {
  id: number;
  name: string;
  quantity: number;
  unit?: string;
  dosage?: string;
  frequency?: string;
  route?: string;
  duration?: string;
  instructions?: string;
  status?: string;
}

export interface PatientHistoryCPPT {
  id: number;
  record_date: string;
  profession: string;
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
}

export interface PatientHistoryInpatientInfo {
  bed_number?: string;
  unit_name?: string;
  inpatient_class?: string;
  admission_time?: string;
  discharge_time?: string;
  cppt_count: number;
  recent_cppt?: PatientHistoryCPPT[];
}

export interface PatientHistoryAssessmentPlan {
  clinical_assessment?: string;
  prognosis?: string;
  treatment_plan?: string;
  disposition_type?: string;
  discharge_status?: string;
  referral_facility?: string;
}

export interface PatientHistoryMedicalLetter {
  type: string;
  label: string;
  letter_number?: string;
}

export interface PatientHistoryVisitItem {
  id: number;
  visit_number: string;
  visit_type: string;
  status: string;
  visit_date?: string;
  room_name: string;
  service_type?: string;
  doctor_name: string;
  payment_method: string;
  queue_number?: string;
  referral_from?: number;
  triage?: PatientHistoryTriage;
  anamnesis?: PatientHistoryAnamnesis;
  chief_complaint?: string;
  vital_signs?: PatientHistoryVitalSigns;
  inpatient_info?: PatientHistoryInpatientInfo;
  assessment_plan?: PatientHistoryAssessmentPlan;
  diagnoses: PatientHistoryDiagnosis[];
  procedures: PatientHistoryProcedure[];
  medical_letters: PatientHistoryMedicalLetter[];
}

export interface PatientHistoryTransition {
  visit_id: number;
  visit_number: string;
  visit_type: string;
  service_type?: string;
  room_name: string;
  doctor_name?: string;
  visit_date?: string;
  queue_number?: string;
}

export interface PatientHistorySupportOrder {
  order_number: string;
  visit_id: number;
  visit_number?: string;
  room_name?: string;
  order_date?: string;
  status?: string;
  clinical_notes?: string;
  result_summary?: string;
  conclusion?: string;
  suggestion?: string;
  items: PatientHistoryProcedure[];
}

export interface PatientHistoryMedicineOrder {
  order_number: string;
  visit_id: number;
  visit_number?: string;
  room_name?: string;
  order_date?: string;
  status?: string;
  prescription_type?: string;
  notes?: string;
  items: PatientHistoryMedication[];
}

export interface PatientHistoryTimesheetEntry {
  id: number;
  scheduled_at: string;
  status: string;
  reason_code?: string;
  reason_detail?: string;
  administered_at?: string;
  notes?: string;
}

export interface PatientHistoryTimesheetItem {
  id: number;
  visit_id: number;
  medicine_name: string;
  quantity: number;
  unit?: string;
  dosage?: string;
  frequency?: string;
  instructions?: string;
  entries: PatientHistoryTimesheetEntry[];
}

export interface PatientHistoryRegistrationGroup {
  id: number;
  registration_number: string;
  registration_date: string;
  registration_type: string;
  status: string;
  payment_method: string;
  destination_room: string;
  doctor_name: string;
  queue_number?: string;
  visit_ids: number[];
  transitions: PatientHistoryTransition[];
  clinical_visits: PatientHistoryVisitItem[];
  lab_orders: PatientHistorySupportOrder[];
  radiology_orders: PatientHistorySupportOrder[];
  pharmacy_orders: PatientHistoryMedicineOrder[];
  medication_timesheets?: PatientHistoryTimesheetItem[];
}

export interface PatientMedicalHistoryResponse {
  patient: PatientHistoryProfile;
  registrations: PatientHistoryRegistrationGroup[];
}
