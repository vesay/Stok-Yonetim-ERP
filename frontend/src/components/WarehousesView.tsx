import React, { useEffect, useState, useCallback } from 'react';
import {
  Warehouse,
  Plus,
  Edit3,
  Trash2,
  Power,
  MapPin,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Package,
  X,
} from 'lucide-react';
import { warehousesApi, stockApi } from '../services/api';
import { WarehouseDto, StockBalanceReportDto } from '../types/api';
import {
  formatDateTime,
  formatCurrency,
  formatQuantity,
  formatUnitCost,
} from '../utils/formatters';
import { useToast } from './ToastContext';
import { useAuth } from '../auth/AuthContext';

export const WarehousesView: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [includeInactive, setIncludeInactive] = useState(true);
  const [loading, setLoading] = useState(true);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseDto | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Warehouse Stock Inspection Modal
  const [inspectWarehouse, setInspectWarehouse] = useState<WarehouseDto | null>(null);
  const [warehouseReport, setWarehouseReport] = useState<StockBalanceReportDto | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const loadWarehouses = useCallback(async () => {
    setLoading(true);
    try {
      const data = await warehousesApi.getAll(includeInactive);
      setWarehouses(data);
    } catch (err) {
      showError(err, 'Depolar yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [includeInactive, showError]);

  useEffect(() => {
    loadWarehouses();
  }, [loadWarehouses]);

  const openCreateModal = () => {
    setEditingWarehouse(null);
    setCode('');
    setName('');
    setAddress('');
    setModalOpen(true);
  };

  const openEditModal = async (w: WarehouseDto) => {
    try {
      const fresh = await warehousesApi.getById(w.id);
      setEditingWarehouse(fresh);
      setCode(fresh.code);
      setName(fresh.name);
      setAddress(fresh.address || '');
      setModalOpen(true);
    } catch (err) {
      showError(err);
    }
  };

  const openInspectModal = async (w: WarehouseDto) => {
    setInspectWarehouse(w);
    setInspectLoading(true);
    try {
      const report = await stockApi.getBalances({ warehouseId: w.id, pageSize: 200 });
      setWarehouseReport(report);
    } catch (err) {
      showError(err);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingWarehouse) {
        await warehousesApi.update(editingWarehouse.id, {
          name: name.trim(),
          address: address.trim() || null,
        });
        showSuccess('Depo Güncellendi', `${editingWarehouse.code} bilgileri güncellendi.`);
      } else {
        await warehousesApi.create({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          address: address.trim() || null,
        });
        showSuccess('Depo Oluşturuldu', `${code.toUpperCase()} deposu tanımlandı.`);
      }
      setModalOpen(false);
      await loadWarehouses();
    } catch (err) {
      showError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (w: WarehouseDto) => {
    try {
      if (w.isActive) {
        await warehousesApi.deactivate(w.id);
        showSuccess('Depo Pasife Alındı', `${w.code} deposunda yeni stok hareketi yapılamaz.`);
      } else {
        await warehousesApi.activate(w.id);
        showSuccess('Depo Aktif Edildi', `${w.code} deposu kullanıma açıldı.`);
      }
      await loadWarehouses();
    } catch (err) {
      showError(err);
    }
  };

  const handleDelete = async (w: WarehouseDto) => {
    if (
      !window.confirm(
        `'${w.code} - ${w.name}' deposunu silmek istediğinize emin misiniz? (İçinde stok bulunan depo silinemez)`
      )
    ) {
      return;
    }

    try {
      await warehousesApi.delete(w.id);
      showSuccess('Depo Silindi', `${w.code} silindi (Soft Delete).`);
      await loadWarehouses();
    } catch (err) {
      showError(err, 'Depo Silinemedi');
    }
  };

  return (
    <div className="space-y-5">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Warehouse className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Depolar & Lokasyon Yönetimi
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Fiziksel veya mantıksal depolar. Pasif depolarda stok girişi/çıkışı/transferi engellenir.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Pasif depoları göster
          </label>

          <button
            onClick={loadWarehouses}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Yenile"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {can('edit') && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Yeni Depo Tanımla
          </button>
          )}
        </div>
      </div>

      {/* Depo Kartları */}
      {warehouses.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-12 text-center text-sm text-slate-500">
          Tanımlı depo bulunamadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {warehouses.map((w) => (
            <div
              key={w.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between hover:border-indigo-400/60 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {w.code}
                    </span>
                    {w.isActive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="w-3 h-3" /> Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        <XCircle className="w-3 h-3" /> Pasif
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {can('edit') && (
                    <button
                      onClick={() => openEditModal(w)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                      title="Düzenle"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    )}
                    {can('approve') && (
                    <button
                      onClick={() => handleToggleStatus(w)}
                      className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        w.isActive ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                      title={w.isActive ? 'Pasife Al' : 'Aktif Et'}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    )}
                    {can('approve') && (
                    <button
                      onClick={() => handleDelete(w)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                      title="Sil"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    )}
                  </div>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-3">
                  {w.name}
                </h3>

                <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400 mt-2 min-h-[2.5rem]">
                  <MapPin className="w-4 h-4 shrink-0 text-slate-400 mt-0.5" />
                  <span>{w.address || 'Adres bilgisi girilmemiş.'}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] text-slate-400">
                  Kayıt: {formatDateTime(w.createdAtUtc)}
                </span>
                <button
                  onClick={() => openInspectModal(w)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 dark:bg-slate-800 dark:hover:bg-indigo-950 dark:text-slate-200 dark:hover:text-indigo-300 transition-colors"
                >
                  <Package className="w-3.5 h-3.5" />
                  Depo Stoklarını Gör
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Depo Oluştur / Düzenle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingWarehouse ? `Depo Düzenle (${editingWarehouse.code})` : 'Yeni Depo Tanımla'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Depo Kodu * (2-20 karakter, harf/rakam/tire)
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editingWarehouse}
                  maxLength={20}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Örn: MRK-01 veya IST-ANA"
                  className="w-full px-3.5 py-2 rounded-xl text-sm font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-60"
                />
                {editingWarehouse && (
                  <span className="text-[11px] text-slate-400">
                    Depo kodu oluşturulduktan sonra değiştirilemez.
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Depo Adı * (En fazla 100 karakter)
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Örn: İstanbul Merkez Lojistik Deposu"
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adres (Opsiyonel, en fazla 500 karakter)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Depo açık adresi..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Kaydediliyor...' : editingWarehouse ? 'Güncelle' : 'Depoyu Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Depo Stokları İnceleme Modalı */}
      {inspectWarehouse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {inspectWarehouse.code}
                </span>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {inspectWarehouse.name} — Mevcut Stok Bakiyeleri
                </h3>
              </div>
              <button
                onClick={() => {
                  setInspectWarehouse(null);
                  setWarehouseReport(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectLoading || !warehouseReport ? (
              <div className="py-12 text-center text-sm text-slate-500">Yükleniyor...</div>
            ) : warehouseReport.items.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Bu depoda henüz stok kaydı bulunmuyor.
              </div>
            ) : (
              <div className="space-y-4 mt-4">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                  <span>
                    Toplam Çeşit: <strong>{warehouseReport.totalCount} SKU</strong>
                  </span>
                  <span>
                    Toplam Birim: <strong>{formatQuantity(warehouseReport.totalQuantity)}</strong>
                  </span>
                  <span>
                    Toplam Depo Değeri:{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                      {formatCurrency(warehouseReport.totalValue)}
                    </strong>
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2.5 px-3">SKU</th>
                        <th className="py-2.5 px-3">Ürün Adı</th>
                        <th className="py-2.5 px-3 text-right">Miktar</th>
                        <th className="py-2.5 px-3 text-right">Ağırlıklı Ort. Maliyet</th>
                        <th className="py-2.5 px-3 text-right">Toplam Değer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {warehouseReport.items.map((item) => (
                        <tr key={item.productId}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                            {item.sku}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                            {item.productName}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold">
                            {formatQuantity(item.quantity, item.unit)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            {formatUnitCost(item.averageCost)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(item.totalValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {warehouseReport.totalCount > warehouseReport.items.length && (
                    <div className="p-2.5 text-[11px] text-slate-500 border-t border-slate-200 dark:border-slate-800">
                      İlk {warehouseReport.items.length} kayıt gösteriliyor. Tamamı için “Stok Bakiyeleri” ekranında bu depoyu filtreleyin.
                    </div>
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
