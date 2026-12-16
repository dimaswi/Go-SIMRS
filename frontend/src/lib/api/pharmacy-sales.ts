import { api } from './client';

export interface PharmacySaleItem {
  id: number;
  pharmacy_sale_id: number;
  medicine_id: number;
  medicine?: {
    id: number;
    name: string;
    code: string;
    unit: string;
    selling_price?: number;
  };
  medicine_name: string;
  medicine_code?: string;
  unit: string;
  item_type?: 'non_racikan' | 'racikan' | string;
  racikan_group?: string;
  racikan_name?: string;
  racikan_type?: string;
  racikan_qty?: number;
  racikan_unit?: string;
  dosage?: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  signa?: string;
  signa2?: string;
  notes?: string;
}

export interface PharmacySale {
  id: number;
  created_at: string;
  updated_at: string;
  sale_number: string;
  sale_date: string;
  pharmacy_room_id: number;
  pharmacy_room?: {
    id: number;
    name: string;
    code: string;
  };
  buyer_name: string;
  buyer_phone?: string;
  buyer_address?: string;
  patient_id?: number;
  patient?: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
  };
  total_amount: number;
  status: 'pending' | 'completed' | 'cancelled';
  payment_status: 'unpaid' | 'paid' | 'cancelled';
  billing_id?: number;
  billing?: {
    id: number;
    billing_number: string;
    status: string;
    total_amount: number;
    paid_amount: number;
    remaining_amount: number;
  };
  notes?: string;
  created_by_id: number;
  created_by?: {
    id: number;
    name?: string;
    username: string;
  };
  items?: PharmacySaleItem[];
}

export interface PharmacySalePayload {
  pharmacy_room_id: number;
  buyer_name: string;
  buyer_phone?: string;
  buyer_address?: string;
  patient_id?: number;
  notes?: string;
  items: Array<{
    medicine_id: number;
    item_type?: 'non_racikan' | 'racikan';
    racikan_group?: string;
    racikan_name?: string;
    racikan_type?: string;
    racikan_qty?: number;
    racikan_unit?: string;
    dosage?: string;
    quantity: number;
    unit_price?: number;
    signa?: string;
    signa2?: string;
    notes?: string;
  }>;
}

export const pharmacySalesApi = {
  getAll: (params?: {
    search?: string;
    status?: string;
    payment_status?: string;
    pharmacy_room_id?: number;
    start_date?: string;
    end_date?: string;
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.payment_status) query.set('payment_status', params.payment_status);
    if (params?.pharmacy_room_id) query.set('pharmacy_room_id', String(params.pharmacy_room_id));
    if (params?.start_date) query.set('start_date', params.start_date);
    if (params?.end_date) query.set('end_date', params.end_date);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return api.get<{ data: PharmacySale[]; meta: { page: number; limit: number; total: number } }>(
      `/pharmacy-sales${qs ? `?${qs}` : ''}`
    );
  },

  getById: (id: number) => api.get<{ data: PharmacySale }>(`/pharmacy-sales/${id}`),

  create: (data: PharmacySalePayload) => api.post<{ data: PharmacySale }>('/pharmacy-sales', data),

  update: (id: number, data: PharmacySalePayload) => api.put<{ data: PharmacySale }>(`/pharmacy-sales/${id}`, data),

  cancel: (id: number) => api.post<{ data: PharmacySale; message: string }>(`/pharmacy-sales/${id}/cancel`),
};
