// ==========================================
// Backend Domain Enums & Value Types
// ==========================================

export type UnitOfMeasure =
  | 'Piece'
  | 'Kilogram'
  | 'Gram'
  | 'Liter'
  | 'Meter'
  | 'Box'
  | 'Package';

export const UNIT_LABELS: Record<UnitOfMeasure, { label: string; short: string }> = {
  Piece: { label: 'Adet', short: 'Adet' },
  Kilogram: { label: 'Kilogram', short: 'Kg' },
  Gram: { label: 'Gram', short: 'Gr' },
  Liter: { label: 'Litre', short: 'Lt' },
  Meter: { label: 'Metre', short: 'Mt' },
  Box: { label: 'Koli', short: 'Koli' },
  Package: { label: 'Paket', short: 'Pkt' },
};

export const COMMON_VAT_RATES = [0, 1, 10, 20];

export type StockDocumentType = 'Receipt' | 'Issue' | 'Transfer' | 'Count';

export const DOCUMENT_TYPE_META: Record<
  StockDocumentType,
  { label: string; prefix: string; badgeClass: string; description: string }
> = {
  Receipt: {
    label: 'Giriş Fişi',
    prefix: 'GRS',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    description: 'Satın alma, üretimden giriş veya dönem başı açılış fişi (Birim maliyet zorunludur).',
  },
  Issue: {
    label: 'Çıkış Fişi',
    prefix: 'CKS',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    description: 'Sarf, fire veya satış çıkışı (Ağırlıklı ortalama maliyetten düşülür).',
  },
  Transfer: {
    label: 'Depo Transfer Fişi',
    prefix: 'TRF',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    description: 'Kaynak depodan hedef depoya mevcut ağırlıklı ortalama maliyetle stok aktarımı.',
  },
  Count: {
    label: 'Sayım Fişi',
    prefix: 'SAY',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    description: 'Fiili sayım miktarı girilir; sistem miktarı ile arasındaki fark otomatik düzeltilir.',
  },
};

export type StockDocumentStatus = 'Draft' | 'Approved' | 'Cancelled';

export const DOCUMENT_STATUS_META: Record<
  StockDocumentStatus,
  { label: string; badgeClass: string }
> = {
  Draft: {
    label: 'Taslak',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  Approved: {
    label: 'Onaylandı',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  Cancelled: {
    label: 'İptal Edildi',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  },
};

export type MovementDirection = 'In' | 'Out';

// ==========================================
// Common Responses & Paging
// ==========================================

export interface IdResponse {
  id: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

// ==========================================
// Categories (/api/categories)
// ==========================================

export interface CategoryDto {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  productCount: number;
  createdAtUtc: string;
}

export interface CreateCategoryRequest {
  name: string;
  description?: string | null;
  parentId?: string | null;
}

export interface UpdateCategoryRequest {
  name: string;
  description?: string | null;
  parentId?: string | null;
}

// ==========================================
// Products (/api/products)
// ==========================================

export interface ProductListItemDto {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
  categoryId: string;
  categoryName: string | null;
  unit: UnitOfMeasure;
  vatRate: number;
  minimumStockLevel: number;
  isActive: boolean;
}

export interface ProductStockDto {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  averageCost: number;
  totalValue: number;
}

export interface ProductDetailDto {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  barcode: string | null;
  categoryId: string;
  categoryName: string | null;
  unit: UnitOfMeasure;
  vatRate: number;
  minimumStockLevel: number;
  isActive: boolean;
  totalQuantity: number;
  totalValue: number;
  stocks: ProductStockDto[];
  createdAtUtc: string;
  createdBy: string | null;
  updatedAtUtc: string | null;
  updatedBy: string | null;
}

export interface CreateProductRequest {
  sku: string;
  name: string;
  description?: string | null;
  barcode?: string | null;
  categoryId: string;
  unit: UnitOfMeasure;
  vatRate: number;
  minimumStockLevel: number;
}

export interface UpdateProductRequest {
  name: string;
  description?: string | null;
  barcode?: string | null;
  categoryId: string;
  unit: UnitOfMeasure;
  vatRate: number;
  minimumStockLevel: number;
}

export interface GetProductsParams {
  search?: string;
  categoryId?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

// ==========================================
// Warehouses (/api/warehouses)
// ==========================================

export interface WarehouseDto {
  id: string;
  code: string;
  name: string;
  address: string | null;
  isActive: boolean;
  createdAtUtc: string;
}

export interface CreateWarehouseRequest {
  code: string;
  name: string;
  address?: string | null;
}

export interface UpdateWarehouseRequest {
  name: string;
  address?: string | null;
}

// ==========================================
// Stock Documents (/api/stock-documents)
// ==========================================

export interface StockDocumentLineInput {
  productId: string;
  quantity: number;
  unitCost?: number | null;
}

export interface StockDocumentListItemDto {
  id: string;
  documentNumber: string;
  type: StockDocumentType;
  status: StockDocumentStatus;
  documentDate: string;
  warehouseId: string;
  warehouseName: string | null;
  destinationWarehouseId: string | null;
  destinationWarehouseName: string | null;
  lineCount: number;
  description: string | null;
}

export interface StockDocumentLineDto {
  id: string;
  productId: string;
  sku: string | null;
  productName: string | null;
  unit: UnitOfMeasure | null;
  quantity: number;
  unitCost: number | null;
  lineTotal: number | null;
  /** Sayım fişlerinde: sayımın girildiği andaki sistem miktarı. */
  systemQuantity: number | null;
}

export interface StockDocumentDto {
  id: string;
  documentNumber: string;
  type: StockDocumentType;
  status: StockDocumentStatus;
  documentDate: string;
  warehouseId: string;
  warehouseName: string | null;
  destinationWarehouseId: string | null;
  destinationWarehouseName: string | null;
  description: string | null;
  approvedAtUtc: string | null;
  cancelledAtUtc: string | null;
  cancellationReason: string | null;
  createdAtUtc: string;
  createdBy: string | null;
  lines: StockDocumentLineDto[];
}

export interface CreateStockDocumentRequest {
  type: StockDocumentType;
  warehouseId: string;
  destinationWarehouseId?: string | null;
  documentDate?: string | null;
  description?: string | null;
  lines?: StockDocumentLineInput[];
}

export interface UpdateStockDocumentRequest {
  documentDate: string;
  description?: string | null;
}

export interface UpdateStockDocumentLineRequest {
  quantity: number;
  unitCost?: number | null;
}

export interface GetStockDocumentsParams {
  type?: StockDocumentType;
  status?: StockDocumentStatus;
  warehouseId?: string;
  from?: string;
  to?: string;
  documentNumber?: string;
  page?: number;
  pageSize?: number;
}

// ==========================================
// Stock Reports (/api/stock)
// ==========================================

export interface StockBalanceDto {
  productId: string;
  sku: string;
  productName: string;
  unit: UnitOfMeasure;
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  averageCost: number;
  totalValue: number;
  minimumStockLevel: number;
  isBelowMinimum: boolean;
  lastMovementAtUtc: string | null;
}

/** Items sayfalıdır; toplamlar filtreye uyan tüm satırları kapsar. */
export interface StockBalanceReportDto {
  items: StockBalanceDto[];
  totalQuantity: number;
  totalValue: number;
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface GetStockBalancesParams {
  warehouseId?: string;
  productId?: string;
  categoryId?: string;
  onlyInStock?: boolean;
  onlyBelowMinimum?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface WarehouseStockSummaryDto {
  warehouseId: string;
  code: string;
  name: string;
  productCount: number;
  totalQuantity: number;
  totalValue: number;
}

export interface StockSummaryDto {
  totalQuantity: number;
  totalValue: number;
  balanceCount: number;
  belowMinimumCount: number;
  warehouses: WarehouseStockSummaryDto[];
}

export interface StockMovementDto {
  id: string;
  occurredAtUtc: string;
  /** Fişin belge tarihi; tarih filtreleri buna göre çalışır. */
  documentDate: string;
  stockDocumentId: string;
  documentNumber: string;
  documentType: StockDocumentType;
  productId: string;
  sku: string | null;
  productName: string | null;
  warehouseId: string;
  warehouseCode: string | null;
  direction: MovementDirection;
  quantity: number;
  unitCost: number;
  totalCost: number;
  balanceAfter: number;
  averageCostAfter: number;
  isReversal: boolean;
}

export interface GetStockMovementsParams {
  productId?: string;
  warehouseId?: string;
  documentId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

// ==========================================
// Stock Alerts (/api/stock-alerts)
// ==========================================

export interface StockAlertDto {
  id: string;
  productId: string;
  sku: string | null;
  productName: string | null;
  warehouseId: string;
  warehouseName: string | null;
  quantity: number;
  minimumStockLevel: number;
  createdAtUtc: string;
  isAcknowledged: boolean;
  acknowledgedAtUtc: string | null;
  acknowledgedBy: string | null;
}

// ==========================================
// Kimlik doğrulama ve kullanıcılar (/api/auth, /api/users)
// ==========================================

export type UserRole = 'Viewer' | 'Operator' | 'Manager' | 'Admin';

export const ROLE_META: Record<UserRole, { label: string; level: number; description: string }> = {
  Viewer: { label: 'Görüntüleyici', level: 1, description: 'Yalnızca görüntüleme' },
  Operator: { label: 'Operatör', level: 2, description: 'Taslak fiş ve kart oluşturma/düzenleme' },
  Manager: { label: 'Yönetici', level: 3, description: 'Fiş onay/iptal, silme ve pasife alma' },
  Admin: { label: 'Sistem Yöneticisi', level: 4, description: 'Kullanıcı ve sistem yönetimi' },
};

export interface UserDto {
  id: string;
  userName: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAtUtc: string | null;
  createdAtUtc: string;
}

export interface LoginResult {
  token: string;
  expiresAtUtc: string;
  user: UserDto;
}

export interface CreateUserRequest {
  userName: string;
  fullName: string;
  role: UserRole;
  password: string;
}

export interface UpdateUserRequest {
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

// ==========================================
// Sistem (/api/system)
// ==========================================

export interface BackupInfo {
  fileName: string;
  sizeBytes: number;
  createdAtUtc: string;
}

export interface FailedOutboxMessageDto {
  id: string;
  type: string;
  occurredOnUtc: string;
  attempts: number;
  error: string | null;
}

export interface HealthReport {
  status: 'Healthy' | 'Degraded' | 'Unhealthy';
  checks: Record<string, { status: string; description: string | null }>;
}
