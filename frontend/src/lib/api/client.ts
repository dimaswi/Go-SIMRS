import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8080/api` : 'http://localhost:8080/api');

export const getApiBaseUrl = () => API_URL.replace(/\/api\/?$/, '');

export const resolveBackendFileUrl = (value?: string) => {
  const raw = (value || '').trim();
  if (!raw) return '';

  if (/^(https?:|data:|blob:)/i.test(raw)) {
    return raw;
  }

  const normalizedPath = raw.startsWith('/') ? raw : `/${raw}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
};

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ==================== Master-Data GET Cache + In-Flight Deduplication ====================
// Caches read-only master-data GET responses for 60s to avoid redundant 300-800ms network round-trips
// across tabs/pages, and automatically invalidates matching entries on any POST/PUT/PATCH/DELETE.
const MASTER_CACHE_TTL_MS = 60_000;
const MASTER_CACHE_PREFIXES = [
  '/master-data',
  '/regions',
  '/ppk',
  '/procedure-orders/rooms/',
  '/procedure-orders/procedures/',
  '/procedure-orders/doctors/',
  '/procedures',
  '/employees',
  '/clinical-packages',
  '/counters',
  '/buildings',
  '/icd',
];

const masterGetCache = new Map<string, { expiresAt: number; response: any }>();
const masterInFlight = new Map<string, Promise<any>>();

function normalizeApiPath(url?: string): string {
  if (!url) return '';
  const withoutOrigin = url.replace(/^https?:\/\/[^/]+/i, '').replace(/^\/api(?=\/|$)/i, '');
  return withoutOrigin.startsWith('/') ? withoutOrigin : `/${withoutOrigin}`;
}

function isCacheableMasterPath(url?: string): boolean {
  const path = normalizeApiPath(url).split('?')[0];
  if (!path) return false;
  // Exact /rooms list only (never cache /rooms/:id/medicines or /rooms/:id/inventories stock!)
  if (path === '/rooms' || path === '/rooms/pharmacy') return true;
  return MASTER_CACHE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || (prefix.endsWith('/') && path.startsWith(prefix)));
}

function buildMasterCacheKey(url: string, params?: Record<string, unknown>): string {
  const path = normalizeApiPath(url);
  if (!params || Object.keys(params).length === 0) return path;
  const sortedEntries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  if (sortedEntries.length === 0) return path;
  return `${path}?${sortedEntries.map(([k, v]) => `${k}=${String(v)}`).join('&')}`;
}

export function clearMasterApiCache(prefix?: string) {
  if (!prefix) {
    masterGetCache.clear();
    return;
  }
  const normalized = normalizeApiPath(prefix).split('?')[0];
  const rootSeg = '/' + normalized.split('/').filter(Boolean)[0];
  // Cross-domain integration writes (SatuSehat/BPJS) can mutate employees, rooms, procedures, PPK, etc.
  if (
    rootSeg === '/integrations' ||
    rootSeg === '/satusehat' ||
    rootSeg === '/bpjs' ||
    normalized.includes('/satusehat/')
  ) {
    masterGetCache.clear();
    return;
  }
  for (const key of Array.from(masterGetCache.keys())) {
    if (key.startsWith(rootSeg) || (rootSeg === '/rooms' && key.startsWith('/procedure-orders/rooms/'))) {
      masterGetCache.delete(key);
    }
    if (rootSeg === '/procedures' && key.startsWith('/procedure-orders/procedures/')) {
      masterGetCache.delete(key);
    }
    if (rootSeg === '/employees' && key.startsWith('/procedure-orders/doctors/')) {
      masterGetCache.delete(key);
    }
  }
}

const rawApiGet = api.get.bind(api);
api.get = (function cachedGet<T = any, R = import('axios').AxiosResponse<T>, D = any>(
  url: string,
  config?: import('axios').AxiosRequestConfig<D>,
): Promise<R> {
  if (config?.responseType && config.responseType !== 'json') {
    return rawApiGet<T, R, D>(url, config);
  }
  if (!isCacheableMasterPath(url)) {
    return rawApiGet<T, R, D>(url, config);
  }

  const key = buildMasterCacheKey(url, config?.params as Record<string, unknown> | undefined);
  const now = Date.now();
  const cached = masterGetCache.get(key);
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.response as R);
  }

  const existingPromise = masterInFlight.get(key);
  if (existingPromise) {
    return existingPromise as Promise<R>;
  }

  const reqPromise = rawApiGet<T, R, D>(url, config)
    .then((res) => {
      masterGetCache.set(key, { expiresAt: Date.now() + MASTER_CACHE_TTL_MS, response: res });
      masterInFlight.delete(key);
      return res;
    })
    .catch((err) => {
      masterInFlight.delete(key);
      throw err;
    });

  masterInFlight.set(key, reqPromise);
  return reqPromise;
}) as typeof api.get;

let globalIsCasemix = false;
let globalCasemixEklaimId: number | null = null;

export const setCasemixContext = (isCasemix: boolean, eklaimId?: number) => {
  globalIsCasemix = isCasemix;
  globalCasemixEklaimId = eklaimId || null;
  if (isCasemix && eklaimId) {
    sessionStorage.setItem('casemix_active', 'true');
    sessionStorage.setItem('casemix_eklaim_id', String(eklaimId));
  } else {
    sessionStorage.removeItem('casemix_active');
    sessionStorage.removeItem('casemix_eklaim_id');
  }
};

export const restoreCasemixContext = () => {
  const active = sessionStorage.getItem('casemix_active') === 'true';
  const eklaimId = sessionStorage.getItem('casemix_eklaim_id');
  if (active && eklaimId) {
    globalIsCasemix = true;
    globalCasemixEklaimId = Number(eklaimId);
    return { isCasemix: true, eklaimId: Number(eklaimId) };
  }
  return { isCasemix: false, eklaimId: null };
};

// Request interceptor to add token and casemix context
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Restore from sessionStorage if in-memory state was lost (e.g. after navigation)
    if (!globalIsCasemix) {
      restoreCasemixContext();
    }

    // Inject casemix parameters for visit/order/clinical routes used in RM Duplicate workflows
    const requestUrl = config.url || '';
    const supportsCasemixScope =
      requestUrl.includes('/visits/') ||
      requestUrl.includes('/medicine-orders') ||
      requestUrl.includes('/procedure-orders') ||
      requestUrl.includes('/nutrition-orders') ||
      requestUrl.includes('/bed-transfers') ||
      requestUrl.includes('/bhp-usage') ||
      requestUrl.includes('/informed-consents') ||
      requestUrl.includes('/sick-letters') ||
      requestUrl.includes('/medical-records');

    if (globalIsCasemix && supportsCasemixScope) {
      config.params = {
        ...config.params,
        is_casemix: 'true',
      };
      if (globalCasemixEklaimId) {
        config.params.casemix_eklaim_id = globalCasemixEklaimId;
      }
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors and auto-invalidate master cache on writes
api.interceptors.response.use(
  (response) => {
    const method = (response.config?.method || 'get').toLowerCase();
    if (method !== 'get' && method !== 'head' && method !== 'options') {
      clearMasterApiCache(response.config?.url);
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      clearMasterApiCache();
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
