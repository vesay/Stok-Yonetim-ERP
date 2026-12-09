import {
  CategoryDto,
  CreateCategoryRequest,
  UpdateCategoryRequest,
  ProductListItemDto,
  ProductDetailDto,
  CreateProductRequest,
  UpdateProductRequest,
  GetProductsParams,
  WarehouseDto,
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
  StockDocumentListItemDto,
  StockDocumentDto,
  CreateStockDocumentRequest,
  UpdateStockDocumentRequest,
  StockDocumentLineInput,
  UpdateStockDocumentLineRequest,
  GetStockDocumentsParams,
  StockBalanceReportDto,
  GetStockBalancesParams,
  StockMovementDto,
  GetStockMovementsParams,
  StockAlertDto,
  StockSummaryDto,
  PagedResult,
  IdResponse,
  ProblemDetails,
  LoginResult,
  UserDto,
  CreateUserRequest,
  UpdateUserRequest,
  BackupInfo,
  FailedOutboxMessageDto,
  HealthReport,
} from '../types/api';

// ==========================================
// Oturum (JWT) yönetimi
// ==========================================

const TOKEN_STORAGE_KEY = 'stok_yonetim_token';

/** Oturum düştüğünde (401) veya şifre değişikliği gerektiğinde (403) yayınlanan olaylar. */
export const AUTH_EVENTS = {
  unauthorized: 'stok:auth-unauthorized',
  passwordChangeRequired: 'stok:auth-password-change-required',
} as const;

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export class ApiError extends Error {
  status: number;
  title: string;
  code?: string;
  validationErrors?: Record<string, string[]>;

  constructor(problem: ProblemDetails, fallbackStatus: number) {
    const validationMessages = problem.errors
      ? Object.entries(problem.errors)
          .flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`))
          .join(' | ')
      : '';

    const message =
      validationMessages ||
      problem.detail ||
      problem.title ||
      `Sunucu hatası (HTTP ${fallbackStatus})`;

    super(message);
    this.name = 'ApiError';
    this.status = problem.status || fallbackStatus;
    this.title = problem.title || 'İşlem Hatası';
    this.code = problem.code;
    this.validationErrors = problem.errors;
  }
}

export function buildQuery(params?: Record<string, unknown>): string {
  if (!params) return '';
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, String(value));
    }
  }
  const str = searchParams.toString();
  return str ? `?${str}` : '';
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let problem: ProblemDetails = {};
    try {
      problem = await response.json();
    } catch {
      problem = {
        title: response.statusText || 'Sunucu Hatası',
        status: response.status,
        detail: `HTTP ${response.status} hatası oluştu.`,
      };
    }
    const error = new ApiError(problem, response.status);
    // Giriş isteğinin kendi 401'i oturumu kapatmamalı; diğer 401'ler oturumun düştüğünü gösterir.
    if (response.status === 401 && !path.includes('/api/auth/login')) {
      window.dispatchEvent(new CustomEvent(AUTH_EVENTS.unauthorized));
    }
    if (response.status === 403 && error.code === 'Auth.PasswordChangeRequired') {
      window.dispatchEvent(new CustomEvent(AUTH_EVENTS.passwordChangeRequired));
    }
    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return response.json();
  }
  return (await response.text()) as unknown as T;
}

// ==========================================
// Health Check (/health)
// ==========================================

export const healthApi = {
  /** API ve veritabanı erişilebilir mi? (Degraded = çalışıyor ama uyarı var.) */
  check: async (): Promise<boolean> => {
    try {
      const report = await request<HealthReport>('/health');
      return report.status !== 'Unhealthy';
    } catch {
      return false;
    }
  },
  report: () => request<HealthReport>('/health'),
};

// ==========================================
// Auth & Users API (/api/auth, /api/users)
// ==========================================

export const authApi = {
  login: (userName: string, password: string) =>
    request<LoginResult>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ userName, password }),
    }),

  me: () => request<UserDto>('/api/auth/me'),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<LoginResult>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
};

export const usersApi = {
  getAll: () => request<UserDto[]>('/api/users'),

  create: (data: CreateUserRequest) =>
    request<IdResponse>('/api/users', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: UpdateUserRequest) =>
    request<void>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  resetPassword: (id: string, newPassword: string) =>
    request<void>(`/api/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),
};

export const systemApi = {
  getBackups: () => request<BackupInfo[]>('/api/system/backups'),
  createBackup: () => request<BackupInfo>('/api/system/backups', { method: 'POST' }),
  getFailedOutbox: () => request<FailedOutboxMessageDto[]>('/api/system/outbox/failed'),
  retryOutbox: (id: string) => request<void>(`/api/system/outbox/${id}/retry`, { method: 'POST' }),
};

// ==========================================
// Categories API (/api/categories)
// ==========================================

export const categoriesApi = {
  getAll: (search?: string) =>
    request<CategoryDto[]>(`/api/categories${buildQuery({ search })}`),

  getById: (id: string) =>
    request<CategoryDto>(`/api/categories/${id}`),

  create: (data: CreateCategoryRequest) =>
    request<IdResponse>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateCategoryRequest) =>
    request<void>(`/api/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    request<void>(`/api/categories/${id}`, {
      method: 'DELETE',
    }),
};

// ==========================================
// Products API (/api/products)
// ==========================================

export const productsApi = {
  getAll: (params?: GetProductsParams) =>
    request<PagedResult<ProductListItemDto>>(
      `/api/products${buildQuery(params as Record<string, unknown>)}`
    ),

  getById: (id: string) =>
    request<ProductDetailDto>(`/api/products/${id}`),

  create: (data: CreateProductRequest) =>
    request<IdResponse>('/api/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateProductRequest) =>
    request<void>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  activate: (id: string) =>
    request<void>(`/api/products/${id}/activate`, {
      method: 'POST',
    }),

  deactivate: (id: string) =>
    request<void>(`/api/products/${id}/deactivate`, {
      method: 'POST',
    }),

  delete: (id: string) =>
    request<void>(`/api/products/${id}`, {
      method: 'DELETE',
    }),
};

// ==========================================
// Warehouses API (/api/warehouses)
// ==========================================

export const warehousesApi = {
  getAll: (includeInactive: boolean = true) =>
    request<WarehouseDto[]>(`/api/warehouses${buildQuery({ includeInactive })}`),

  getById: (id: string) =>
    request<WarehouseDto>(`/api/warehouses/${id}`),

  create: (data: CreateWarehouseRequest) =>
    request<IdResponse>('/api/warehouses', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: UpdateWarehouseRequest) =>
    request<void>(`/api/warehouses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  activate: (id: string) =>
    request<void>(`/api/warehouses/${id}/activate`, {
      method: 'POST',
    }),

  deactivate: (id: string) =>
    request<void>(`/api/warehouses/${id}/deactivate`, {
      method: 'POST',
    }),

  delete: (id: string) =>
    request<void>(`/api/warehouses/${id}`, {
      method: 'DELETE',
    }),
};

// ==========================================
// Stock Documents API (/api/stock-documents)
// ==========================================

export const stockDocumentsApi = {
  getAll: (params?: GetStockDocumentsParams) =>
    request<PagedResult<StockDocumentListItemDto>>(
      `/api/stock-documents${buildQuery(params as Record<string, unknown>)}`
    ),

  getById: (id: string) =>
    request<StockDocumentDto>(`/api/stock-documents/${id}`),

  create: (data: CreateStockDocumentRequest) =>
    request<IdResponse>('/api/stock-documents', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateHeader: (id: string, data: UpdateStockDocumentRequest) =>
    request<void>(`/api/stock-documents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  addLine: (documentId: string, data: StockDocumentLineInput) =>
    request<IdResponse>(`/api/stock-documents/${documentId}/lines`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateLine: (documentId: string, lineId: string, data: UpdateStockDocumentLineRequest) =>
    request<void>(`/api/stock-documents/${documentId}/lines/${lineId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  removeLine: (documentId: string, lineId: string) =>
    request<void>(`/api/stock-documents/${documentId}/lines/${lineId}`, {
      method: 'DELETE',
    }),

  approve: (id: string) =>
    request<StockDocumentDto>(`/api/stock-documents/${id}/approve`, {
      method: 'POST',
    }),

  cancel: (id: string, reason: string) =>
    request<StockDocumentDto>(`/api/stock-documents/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};

// ==========================================
// Stock Balances & Movements API (/api/stock)
// ==========================================

export const stockApi = {
  getBalances: (params?: GetStockBalancesParams) =>
    request<StockBalanceReportDto>(
      `/api/stock/balances${buildQuery(params as Record<string, unknown>)}`
    ),

  getMovements: (params?: GetStockMovementsParams) =>
    request<PagedResult<StockMovementDto>>(
      `/api/stock/movements${buildQuery(params as Record<string, unknown>)}`
    ),

  /** Dashboard için toplam değer, depo bazında özet ve kritik bakiye sayısı. */
  getSummary: () => request<StockSummaryDto>('/api/stock/summary'),
};

// ==========================================
// Stock Alerts API (/api/stock-alerts)
// ==========================================

export const stockAlertsApi = {
  getAll: (onlyOpen: boolean = true, page: number = 1, pageSize: number = 50) =>
    request<PagedResult<StockAlertDto>>(`/api/stock-alerts${buildQuery({ onlyOpen, page, pageSize })}`),

  /** Açık uyarı sayısı (yalnızca sayaç için; tek kayıt çeker). */
  countOpen: async () => (await stockAlertsApi.getAll(true, 1, 1)).totalCount,

  acknowledge: (id: string) =>
    request<void>(`/api/stock-alerts/${id}/acknowledge`, {
      method: 'POST',
    }),
};

// ==========================================
// Demo Data Seeder (Tek Tıkla Örnek Veri Yükleyici)
// ==========================================

export async function seedDemoData(): Promise<{ summary: string }> {
  // 1. Mevcut verileri kontrol et
  const existingWarehouses = await warehousesApi.getAll(true);
  const existingCategories = await categoriesApi.getAll();
  const existingProducts = await productsApi.getAll({ page: 1, pageSize: 100 });

  // Depoları oluştur veya bul
  let mrkId = existingWarehouses.find((w) => w.code === 'MRK-01')?.id;
  if (!mrkId) {
    const res = await warehousesApi.create({
      code: 'MRK-01',
      name: 'İstanbul Merkez Lojistik Deposu',
      address: 'İkitelli OSB Mah. Lojistik Cad. No:14 Başakşehir / İstanbul',
    });
    mrkId = res.id;
  }

  let ankId = existingWarehouses.find((w) => w.code === 'ANK-01')?.id;
  if (!ankId) {
    const res = await warehousesApi.create({
      code: 'ANK-01',
      name: 'Ankara Bölge Dağıtım Deposu',
      address: 'Ostim OSB 100. Yıl Bulvarı No:52 Yenimahalle / Ankara',
    });
    ankId = res.id;
  }

  let izmId = existingWarehouses.find((w) => w.code === 'IZM-01')?.id;
  if (!izmId) {
    const res = await warehousesApi.create({
      code: 'IZM-01',
      name: 'İzmir Ege Serbest Bölge Deposu',
      address: 'ESBAŞ Gaziemir / İzmir',
    });
    izmId = res.id;
  }

  // Kategorileri oluştur veya bul (Hiyerarşik)
  let elektronikId = existingCategories.find((c) => c.name === 'Elektronik & Donanım')?.id;
  if (!elektronikId) {
    const res = await categoriesApi.create({
      name: 'Elektronik & Donanım',
      description: 'Endüstriyel bilgisayar, sensör ve otomasyon ekipmanları',
    });
    elektronikId = res.id;
  }

  let elAltId = existingCategories.find((c) => c.name === 'Barkod & El Terminalleri')?.id;
  if (!elAltId) {
    const res = await categoriesApi.create({
      name: 'Barkod & El Terminalleri',
      description: 'Depo otomasyon okuyucuları ve endüstriyel terminaller',
      parentId: elektronikId,
    });
    elAltId = res.id;
  }

  let ambalajId = existingCategories.find((c) => c.name === 'Sarf & Ambalaj Malzemeleri')?.id;
  if (!ambalajId) {
    const res = await categoriesApi.create({
      name: 'Sarf & Ambalaj Malzemeleri',
      description: 'Streç film, koli, termal etiket ve paketleme ürünleri',
    });
    ambalajId = res.id;
  }

  // Ürünleri oluştur veya bul
  const sampleProducts: CreateProductRequest[] = [
    {
      sku: 'TRM-ZEB-001',
      name: 'Zebra Endüstriyel El Terminali TC52',
      description: 'Android tabanlı 2D karekod okuyuculu depo el terminali',
      barcode: '8690001122331',
      categoryId: elAltId,
      unit: 'Piece',
      vatRate: 20,
      minimumStockLevel: 10,
    },
    {
      sku: 'BRK-HNY-002',
      name: 'Honeywell Kablosuz 2D Barkod Okuyucu',
      description: 'Bluetooth uzun menzilli endüstriyel barkod okuyucu',
      barcode: '8690001122332',
      categoryId: elAltId,
      unit: 'Piece',
      vatRate: 20,
      minimumStockLevel: 15,
    },
    {
      sku: 'ETK-TRM-100',
      name: 'Termal Kargo Etiketi 100x150mm (Rulo)',
      description: '500 sarımlı kendinden yapışkanlı eco termal etiket',
      barcode: '8690001122333',
      categoryId: ambalajId,
      unit: 'Package',
      vatRate: 20,
      minimumStockLevel: 50,
    },
    {
      sku: 'AMB-STR-017',
      name: 'Palet Streç Film 17 Mikron (2.2 Kg)',
      description: 'Yüksek mukavemetli şeffaf palet sarım streci',
      barcode: '8690001122334',
      categoryId: ambalajId,
      unit: 'Kilogram',
      vatRate: 20,
      minimumStockLevel: 100,
    },
    {
      sku: 'KOL-STD-6040',
      name: 'Çift Oluklu Mukavva Koli 60x40x40',
      description: 'Ağır yük taşımaya uygun Kraft dopel koli',
      barcode: '8690001122335',
      categoryId: ambalajId,
      unit: 'Box',
      vatRate: 10,
      minimumStockLevel: 200,
    },
  ];

  const productIds: Record<string, string> = {};
  for (const p of existingProducts.items) {
    productIds[p.sku] = p.id;
  }

  for (const sample of sampleProducts) {
    if (!productIds[sample.sku]) {
      const created = await productsApi.create(sample);
      productIds[sample.sku] = created.id;
    }
  }

  // Mevcut fiş sayısı 0 ise örnek stok fişleri oluştur ve onayla
  const existingDocs = await stockDocumentsApi.getAll({ page: 1, pageSize: 10 });
  if (existingDocs.totalCount === 0) {
    const today = new Date().toISOString().split('T')[0];

    // 1) Merkez Depo Açılış Giriş Fişi (Onaylı)
    const receiptDoc = await stockDocumentsApi.create({
      type: 'Receipt',
      warehouseId: mrkId,
      documentDate: today,
      description: 'Dönem başı mal kabul ve stok açılış fişi',
      lines: [
        { productId: productIds['TRM-ZEB-001'], quantity: 25, unitCost: 18500 },
        { productId: productIds['BRK-HNY-002'], quantity: 20, unitCost: 6400 },
        { productId: productIds['ETK-TRM-100'], quantity: 120, unitCost: 145 },
        { productId: productIds['AMB-STR-017'], quantity: 300, unitCost: 95 },
        { productId: productIds['KOL-STD-6040'], quantity: 500, unitCost: 38.5 },
      ],
    });
    await stockDocumentsApi.approve(receiptDoc.id);

    // 2) Merkez Depodan Ankara Deposuna Transfer Fişi (Onaylı)
    const transferDoc = await stockDocumentsApi.create({
      type: 'Transfer',
      warehouseId: mrkId,
      destinationWarehouseId: ankId,
      documentDate: today,
      description: 'Ankara bölge deposu ilk sevkiyat transferi',
      lines: [
        { productId: productIds['TRM-ZEB-001'], quantity: 5 },
        { productId: productIds['ETK-TRM-100'], quantity: 40 },
        { productId: productIds['KOL-STD-6040'], quantity: 150 },
      ],
    });
    await stockDocumentsApi.approve(transferDoc.id);

    // 3) Merkez Depo Çıkış Fişi (BRK-HNY-002 stoğunu 20'den 12'ye düşürerek kritik stok [15] uyarısını tetikler!)
    const issueDoc = await stockDocumentsApi.create({
      type: 'Issue',
      warehouseId: mrkId,
      documentDate: today,
      description: 'Operasyon sahası donanım tahsis ve sarf çıkışı',
      lines: [
        { productId: productIds['BRK-HNY-002'], quantity: 8 },
        { productId: productIds['AMB-STR-017'], quantity: 60 },
      ],
    });
    await stockDocumentsApi.approve(issueDoc.id);

    // 4) Taslak Sayım Fişi (Kullanıcının inceleyip onaylayabilmesi için Taslak bırakılır)
    await stockDocumentsApi.create({
      type: 'Count',
      warehouseId: mrkId,
      documentDate: today,
      description: 'Ay sonu raf sayım kontrol fişi (Onay bekliyor)',
      lines: [
        { productId: productIds['ETK-TRM-100'], quantity: 78 },
        { productId: productIds['KOL-STD-6040'], quantity: 355 },
      ],
    });
  }

  return {
    summary:
      '3 Depo, 3 Kategori, 5 Ürün ve 4 Stok Fişi (Giriş, Transfer, Çıkış ve Taslak Sayım) başarıyla hazırlandı.',
  };
}
