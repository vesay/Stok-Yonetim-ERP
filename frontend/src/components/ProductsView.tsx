import React, { useEffect, useState, useCallback } from 'react';
import {
  Package,
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  Power,
  Barcode,
  Calculator,
  Warehouse,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { productsApi, categoriesApi } from '../services/api';
import {
  ProductListItemDto,
  ProductDetailDto,
  CategoryDto,
  UnitOfMeasure,
  UNIT_LABELS,
  COMMON_VAT_RATES,
} from '../types/api';
import {
  formatCurrency,
  formatUnitCost,
  formatQuantity,
  formatDateTime,
  calculatePriceWithVat,
} from '../utils/formatters';
import { useToast } from './ToastContext';
import { useAuth } from '../auth/AuthContext';

export const ProductsView: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();

  // Filter & Pagination state
  const [products, setProducts] = useState<ProductListItemDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  // Create / Edit Modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductListItemDto | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unit, setUnit] = useState<UnitOfMeasure>('Piece');
  const [vatRate, setVatRate] = useState<number>(20);
  const [minimumStockLevel, setMinimumStockLevel] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);

  // Detail Modal state
  const [detailProduct, setDetailProduct] = useState<ProductDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [netPriceSample, setNetPriceSample] = useState<number>(1000);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [productsRes, categoriesRes] = await Promise.all([
        productsApi.getAll({
          search: search.trim() || undefined,
          categoryId: categoryFilter || undefined,
          isActive:
            statusFilter === 'all' ? undefined : statusFilter === 'active',
          page,
          pageSize,
        }),
        categoriesApi.getAll(),
      ]);
      setProducts(productsRes.items);
      setTotalCount(productsRes.totalCount);
      setTotalPages(productsRes.totalPages);
      setCategories(categoriesRes);
    } catch (err) {
      showError(err, 'Ürünler yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, page, pageSize, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setSku('');
    setName('');
    setDescription('');
    setBarcode('');
    setCategoryId(categories[0]?.id || '');
    setUnit('Piece');
    setVatRate(20);
    setMinimumStockLevel(10);
    setFormModalOpen(true);
  };

  const openEditModal = async (product: ProductListItemDto) => {
    try {
      const detail = await productsApi.getById(product.id);
      setEditingProduct(product);
      setSku(detail.sku);
      setName(detail.name);
      setDescription(detail.description || '');
      setBarcode(detail.barcode || '');
      setCategoryId(detail.categoryId);
      setUnit(detail.unit);
      setVatRate(detail.vatRate);
      setMinimumStockLevel(detail.minimumStockLevel);
      setFormModalOpen(true);
    } catch (err) {
      showError(err);
    }
  };

  const openDetailModal = async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await productsApi.getById(id);
      setDetailProduct(detail);
      if (detail.stocks.length > 0 && detail.stocks[0].averageCost > 0) {
        setNetPriceSample(Math.round(detail.stocks[0].averageCost * 1.25 * 100) / 100);
      } else {
        setNetPriceSample(1000);
      }
    } catch (err) {
      showError(err, 'Ürün detayı alınamadı');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingProduct) {
        await productsApi.update(editingProduct.id, {
          name: name.trim(),
          description: description.trim() || null,
          barcode: barcode.trim() || null,
          categoryId,
          unit,
          vatRate: Number(vatRate),
          minimumStockLevel: Number(minimumStockLevel),
        });
        showSuccess('Ürün Güncellendi', `'${name}' bilgileri güncellendi.`);
      } else {
        await productsApi.create({
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          barcode: barcode.trim() || null,
          categoryId,
          unit,
          vatRate: Number(vatRate),
          minimumStockLevel: Number(minimumStockLevel),
        });
        showSuccess('Ürün Oluşturuldu', `'${sku.toUpperCase()}' stok kartı oluşturuldu.`);
      }
      setFormModalOpen(false);
      await loadData();
    } catch (err) {
      showError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (product: ProductListItemDto) => {
    try {
      if (product.isActive) {
        await productsApi.deactivate(product.id);
        showSuccess('Ürün Pasife Alındı', `${product.sku} artık yeni fişlerde kullanılamaz.`);
      } else {
        await productsApi.activate(product.id);
        showSuccess('Ürün Aktif Edildi', `${product.sku} tekrar kullanıma açıldı.`);
      }
      await loadData();
    } catch (err) {
      showError(err);
    }
  };

  const handleDelete = async (product: ProductListItemDto) => {
    if (
      !window.confirm(
        `'${product.sku} - ${product.name}' ürününü silmek istediğinize emin misiniz? (Stoğu olan ürün silinemez)`
      )
    ) {
      return;
    }

    try {
      await productsApi.delete(product.id);
      showSuccess('Ürün Silindi', `${product.sku} silindi (Soft Delete).`);
      await loadData();
    } catch (err) {
      showError(err, 'Ürün Silinemedi');
    }
  };

  return (
    <div className="space-y-5">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Ürün Kartları & Stok Kalemleri
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            SKU, Barkod (EAN 8-14), Ölçü Birimi, KDV Oranı, Kritik Stok Eşiği ve Depo Dağılımı.
          </p>
        </div>

        {can('edit') && (
        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Yeni Ürün Kartı
        </button>
        )}
      </div>

      {/* Filtreler ve Tablo */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Ürün adı, SKU veya tam barkod ara..."
              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Tüm Kategoriler</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                setPage(1);
              }}
              className="flex-1 px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Tüm Durumlar</option>
              <option value="active">Yalnızca Aktif</option>
              <option value="inactive">Yalnızca Pasif</option>
            </select>

            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500">
            Kriterlere uygun ürün kartı bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">SKU / Barkod</th>
                  <th className="py-3 px-3">Ürün Adı</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3 text-center">Birim</th>
                  <th className="py-3 px-3 text-right">KDV</th>
                  <th className="py-3 px-3 text-right">Kritik Stok</th>
                  <th className="py-3 px-3 text-center">Durum</th>
                  <th className="py-3 pl-3 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {products.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {p.sku}
                      </div>
                      {p.barcode && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 mt-0.5">
                          <Barcode className="w-3 h-3" /> {p.barcode}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                      <button
                        onClick={() => openDetailModal(p.id)}
                        className="text-left hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {p.categoryName || '—'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {UNIT_LABELS[p.unit]?.label || p.unit}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs">%{p.vatRate}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                      {p.minimumStockLevel > 0
                        ? formatQuantity(p.minimumStockLevel, p.unit)
                        : 'Takip Yok'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {p.isActive ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                          <CheckCircle2 className="w-3 h-3" /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                          <XCircle className="w-3 h-3" /> Pasif
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openDetailModal(p.id)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400"
                          title="Detay, Depo Stokları & KDV Hesaplayıcı"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {can('edit') && (
                        <button
                          onClick={() => openEditModal(p)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          title="Düzenle"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        )}
                        {can('approve') && (
                        <button
                          onClick={() => handleToggleActive(p)}
                          className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${
                            p.isActive ? 'text-amber-600' : 'text-emerald-600'
                          }`}
                          title={p.isActive ? 'Pasife Al' : 'Aktif Et'}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        )}
                        {can('approve') && (
                        <button
                          onClick={() => handleDelete(p)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                          title="Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Sayfalama */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span>
              Toplam <strong>{totalCount}</strong> ürün (Sayfa {page} / {Math.max(1, totalPages)})
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            >
              <option value={10}>10 / sayfa</option>
              <option value={20}>20 / sayfa</option>
              <option value={50}>50 / sayfa</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Önceki
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Sonraki <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Ürün Oluştur / Düzenle Modal */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingProduct ? `Ürün Düzenle (${editingProduct.sku})` : 'Yeni Ürün Kartı Oluştur'}
              </h3>
              <button
                onClick={() => setFormModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stok Kodu (SKU) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!!editingProduct}
                    maxLength={50}
                    value={sku}
                    onChange={(e) => setSku(e.target.value.toUpperCase())}
                    placeholder="Örn: TRM-ZEB-001"
                    className="w-full px-3.5 py-2 rounded-xl text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-60"
                  />
                  <span className="text-[11px] text-slate-400">
                    {editingProduct
                      ? 'SKU oluşturulduktan sonra değiştirilemez.'
                      : 'Harf, rakam, -, _ veya . içerebilir.'}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Barkod (Opsiyonel, 8-14 Hane Rakam)
                  </label>
                  <input
                    type="text"
                    pattern="^[0-9]{8,14}$"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Örn: 8690001122331"
                    className="w-full px-3.5 py-2 rounded-xl text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ürün Adı * (En fazla 200 karakter)
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ürün tam adı..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kategori *
                  </label>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">Kategori Seçin...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ölçü Birimi *
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as UnitOfMeasure)}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    {(Object.keys(UNIT_LABELS) as UnitOfMeasure[]).map((u) => (
                      <option key={u} value={u}>
                        {UNIT_LABELS[u].label} ({UNIT_LABELS[u].short})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    KDV Oranı (%) *
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      required
                      value={vatRate}
                      onChange={(e) => setVatRate(Number(e.target.value))}
                      className="w-24 px-3 py-2 rounded-xl text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                    <div className="flex items-center gap-1">
                      {COMMON_VAT_RATES.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setVatRate(rate)}
                          className={`px-2 py-1 rounded-lg text-xs font-mono font-semibold border ${
                            vatRate === rate
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          %{rate}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kritik Stok Seviyesi (0 = Takip Yok)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.0001"
                    required
                    value={minimumStockLevel}
                    onChange={(e) => setMinimumStockLevel(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-xl text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Açıklama (Opsiyonel)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Teknik özellikler veya stok notu..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Kaydediliyor...' : editingProduct ? 'Güncelle' : 'Ürünü Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ürün Detay, Depo Bazlı Stok Dağılımı & KDV Hesaplayıcı Modal */}
      {(detailProduct || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl my-8">
            {detailLoading || !detailProduct ? (
              <div className="py-12 text-center text-sm text-slate-500">Yükleniyor...</div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {detailProduct.sku}
                      </span>
                      {detailProduct.barcode && (
                        <span className="font-mono text-xs text-slate-500">
                          Barkod: {detailProduct.barcode}
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                      {detailProduct.name}
                    </h3>
                    {detailProduct.description && (
                      <p className="text-xs text-slate-500 mt-1">{detailProduct.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => setDetailProduct(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Özet Bilgiler */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Toplam Stok</div>
                    <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                      {formatQuantity(detailProduct.totalQuantity, detailProduct.unit)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Toplam Envanter Değeri</div>
                    <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatCurrency(detailProduct.totalValue)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">KDV Oranı</div>
                    <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                      %{detailProduct.vatRate}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Kritik Eşik</div>
                    <div className="text-base font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                      {formatQuantity(detailProduct.minimumStockLevel, detailProduct.unit)}
                    </div>
                  </div>
                </div>

                {/* Depo Bazında Stok Dağılımı */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                    <Warehouse className="w-4 h-4 text-indigo-500" />
                    Depo Bazında Stok Dağılımı ve Ağırlıklı Ortalama Maliyet
                  </h4>
                  {detailProduct.stocks.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 text-center">
                      Bu ürün için henüz hiçbir depoda stok hareketi gerçekleşmemiş.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            <th className="py-2.5 px-3">Depo</th>
                            <th className="py-2.5 px-3 text-right">Mevcut Miktar</th>
                            <th className="py-2.5 px-3 text-right">Ağırlıklı Ort. Maliyet</th>
                            <th className="py-2.5 px-3 text-right">Toplam Değer</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {detailProduct.stocks.map((s) => (
                            <tr key={s.warehouseId}>
                              <td className="py-2.5 px-3 font-medium">
                                <span className="font-mono text-indigo-600 dark:text-indigo-400 mr-1.5">
                                  [{s.warehouseCode}]
                                </span>
                                {s.warehouseName}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold">
                                {formatQuantity(s.quantity, detailProduct.unit)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                {formatUnitCost(s.averageCost)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(s.totalValue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* KDV Dahil Fiyat Hesaplayıcı (Domain Product.CalculatePriceWithVat karşılığı) */}
                <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-900 dark:text-indigo-200 mb-2.5">
                    <Calculator className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    KDV Dahil Birim Fiyat Hesaplayıcı (KDV: %{detailProduct.vatRate})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Net Fiyat (KDV Hariç TRY)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={netPriceSample}
                        onChange={(e) => setNetPriceSample(Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-lg text-sm font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Hesaplanan KDV Tutarı</div>
                      <div className="text-sm font-mono font-semibold text-slate-700 dark:text-slate-300 mt-1">
                        {formatCurrency(
                          calculatePriceWithVat(netPriceSample, detailProduct.vatRate) -
                            netPriceSample
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">KDV Dahil Satış Fiyatı</div>
                      <div className="text-base font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                        {formatCurrency(
                          calculatePriceWithVat(netPriceSample, detailProduct.vatRate)
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Audit Bilgileri */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-400">
                  <span>
                    Oluşturulma: {formatDateTime(detailProduct.createdAtUtc)} (
                    {detailProduct.createdBy || 'system'})
                  </span>
                  {detailProduct.updatedAtUtc && (
                    <span>
                      Son Güncelleme: {formatDateTime(detailProduct.updatedAtUtc)} (
                      {detailProduct.updatedBy || 'system'})
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
