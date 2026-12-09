import React, { useEffect, useState, useCallback } from 'react';
import {
  TrendingUp,
  Package,
  Warehouse,
  AlertTriangle,
  FileText,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Plus,
  Layers,
  Activity,
} from 'lucide-react';
import {
  stockApi,
  productsApi,
  warehousesApi,
  categoriesApi,
  stockDocumentsApi,
  stockAlertsApi,
  seedDemoData,
} from '../services/api';
import {
  StockSummaryDto,
  StockMovementDto,
  StockDocumentListItemDto,
  StockAlertDto,
  WarehouseDto,
  DOCUMENT_TYPE_META,
  DOCUMENT_STATUS_META,
} from '../types/api';
import {
  formatCurrency,
  formatQuantity,
  formatDateTime,
  formatDate,
  formatUnitCost,
} from '../utils/formatters';
import { useToast } from './ToastContext';
import { useAuth } from '../auth/AuthContext';

export type { NavTab } from '../routes';
import type { NavTab } from '../routes';

interface DashboardViewProps {
  onNavigate: (tab: NavTab) => void;
  onAlertsChanged: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onAlertsChanged,
}) => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [summary, setSummary] = useState<StockSummaryDto>({
    totalQuantity: 0,
    totalValue: 0,
    balanceCount: 0,
    belowMinimumCount: 0,
    warehouses: [],
  });
  const [openAlertCount, setOpenAlertCount] = useState(0);
  const [productCount, setProductCount] = useState(0);
  const [categoryCount, setCategoryCount] = useState(0);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [recentDocs, setRecentDocs] = useState<StockDocumentListItemDto[]>([]);
  const [draftCount, setDraftCount] = useState(0);
  const [recentMovements, setRecentMovements] = useState<StockMovementDto[]>([]);
  const [openAlerts, setOpenAlerts] = useState<StockAlertDto[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [
        balancesRes,
        productsRes,
        categoriesRes,
        warehousesRes,
        docsRes,
        draftsRes,
        movementsRes,
        alertsRes,
      ] = await Promise.all([
        stockApi.getSummary(),
        productsApi.getAll({ page: 1, pageSize: 1 }),
        categoriesApi.getAll(),
        warehousesApi.getAll(true),
        stockDocumentsApi.getAll({ page: 1, pageSize: 6 }),
        stockDocumentsApi.getAll({ status: 'Draft', page: 1, pageSize: 1 }),
        stockApi.getMovements({ page: 1, pageSize: 6 }),
        stockAlertsApi.getAll(true, 1, 4),
      ]);

      setSummary(balancesRes);
      setProductCount(productsRes.totalCount);
      setCategoryCount(categoriesRes.length);
      setWarehouses(warehousesRes);
      setRecentDocs(docsRes.items);
      setDraftCount(draftsRes.totalCount);
      setRecentMovements(movementsRes.items);
      setOpenAlerts(alertsRes.items);
      setOpenAlertCount(alertsRes.totalCount);
    } catch (err) {
      showError(err, 'Dashboard verileri yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      const res = await seedDemoData();
      showSuccess('Örnek ERP Verileri Yüklendi', res.summary);
      // Outbox arka plan servisi uyarıları işlesin diye kısa bir bekleme sonrası yenile
      await loadDashboard();
      onAlertsChanged();
      setTimeout(() => {
        loadDashboard();
        onAlertsChanged();
      }, 2500);
    } catch (err) {
      showError(err, 'Demo verisi oluşturulurken hata');
    } finally {
      setSeeding(false);
    }
  };

  const handleAcknowledgeAlert = async (id: string) => {
    try {
      await stockAlertsApi.acknowledge(id);
      showSuccess('Uyarı Onaylandı', 'Kritik stok uyarısı görüldü olarak işaretlendi.');
      await loadDashboard();
      onAlertsChanged();
    } catch (err) {
      showError(err);
    }
  };

  // Depo bazında envanter dağılımı hesaplama
  // Depo bazında dağılım sunucuda hesaplanır (/api/stock/summary); burada yalnızca oran eklenir.
  const warehouseStats = warehouses.map((w) => {
    const row = summary.warehouses.find((s) => s.warehouseId === w.id);
    const totalVal = row?.totalValue ?? 0;
    return {
      ...w,
      totalVal,
      totalQty: row?.totalQuantity ?? 0,
      skuCount: row?.productCount ?? 0,
      share: summary.totalValue > 0 ? (totalVal / summary.totalValue) * 100 : 0,
    };
  });

  const belowMinimumCount = summary.belowMinimumCount;

  return (
    <div className="space-y-6">
      {/* Üst Başlık ve Hızlı Aksiyonlar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span>Kurumsal Envanter & Stok Özeti</span>
            <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              Canlı Veri
            </span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Ağırlıklı ortalama maliyet, depo stok dengeleri, fiş hareketleri ve kritik eşik takibi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {can('approve') && (
          <button
            onClick={handleSeedDemo}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 dark:text-amber-300 dark:border-amber-800 transition-colors disabled:opacity-50"
          >
            <Sparkles className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
            {seeding ? 'Yükleniyor...' : 'Örnek Veri Yükle'}
          </button>
          )}

          <button
            onClick={() => onNavigate('documents')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Yeni Stok Fişi
          </button>

          <button
            onClick={loadDashboard}
            disabled={loading}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
            title="Verileri Yenile"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Kartları */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('balances')}
          className="cursor-pointer group bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-indigo-500/50 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Toplam Stok Değeri
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">
              {formatCurrency(summary.totalValue)}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
              <span>Toplam Miktar: {formatQuantity(summary.totalQuantity)}</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-medium group-hover:underline">
                Bakiye Raporu →
              </span>
            </p>
          </div>
        </div>

        <div
          onClick={() => onNavigate('products')}
          className="cursor-pointer group bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-indigo-500/50 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Ürün & Katalog
            </span>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {productCount} <span className="text-sm font-normal text-slate-500">Ürün Kartı</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" /> {categoryCount} Kategori
              </span>
              <span className="text-indigo-600 dark:text-indigo-400 font-medium group-hover:underline">
                Katalog →
              </span>
            </p>
          </div>
        </div>

        <div
          onClick={() => onNavigate('documents')}
          className="cursor-pointer group bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-indigo-500/50 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Depolar & Stok Fişleri
            </span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <FileText className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {warehouses.filter((w) => w.isActive).length}{' '}
              <span className="text-sm font-normal text-slate-500">Aktif Depo</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
              <span>
                Onay Bekleyen Taslak:{' '}
                <strong className="text-amber-600 dark:text-amber-400">{draftCount}</strong>
              </span>
              <span className="text-indigo-600 dark:text-indigo-400 font-medium group-hover:underline">
                Fişler →
              </span>
            </p>
          </div>
        </div>

        <div
          onClick={() => onNavigate('alerts')}
          className="cursor-pointer group bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-rose-500/50 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Kritik Stok & Uyarılar
            </span>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                openAlertCount > 0 || belowMinimumCount > 0
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {openAlertCount}{' '}
              <span className="text-sm font-normal text-slate-500">Açık Uyarı</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-between">
              <span>Kritik Eşik Altı: {belowMinimumCount} kalem</span>
              <span className="text-rose-600 dark:text-rose-400 font-medium group-hover:underline">
                Uyarılar →
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Açık Kritik Stok Uyarıları Banner (Varsa) */}
      {openAlerts.length > 0 && (
        <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/70 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>Outbox Tarafından Üretilen Açık Kritik Stok Uyarıları ({openAlertCount})</span>
            </div>
            <button
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline"
            >
              Tümünü Yönet →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {openAlerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="flex items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-rose-200/80 dark:border-rose-900/50 shadow-sm"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {alert.sku || 'SKU'}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {alert.productName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Depo: <strong>{alert.warehouseName}</strong> • Mevcut:{' '}
                    <strong className="text-rose-600 dark:text-rose-400">
                      {formatQuantity(alert.quantity)}
                    </strong>{' '}
                    (Kritik Eşik: {formatQuantity(alert.minimumStockLevel)})
                  </p>
                </div>
                {can('edit') && (
                <button
                  onClick={() => handleAcknowledgeAlert(alert.id)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Görüldü
                </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Orta Bölüm: Depo Dağılımı & Son Fişler */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Depo Bazlı Stok Dağılımı */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Warehouse className="w-4 h-4 text-indigo-500" />
                Depo Bazlı Stok Değeri
              </h2>
              <button
                onClick={() => onNavigate('warehouses')}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                Depolar →
              </button>
            </div>

            {warehouseStats.length === 0 ? (
              <div className="text-center py-8 text-sm text-slate-500">
                Henüz tanımlı depo bulunmuyor.
              </div>
            ) : (
              <div className="space-y-4">
                {warehouseStats.map((w) => (
                  <div
                    key={w.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {w.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {w.name}
                        </span>
                      </div>
                      <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                        {formatCurrency(w.totalVal)}
                      </span>
                    </div>
                    <div className="mt-2.5 w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(w.share, w.totalVal > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-2">
                      <span>{w.skuCount} Çeşit Ürün</span>
                      <span>Toplam {formatQuantity(w.totalQty)} birim</span>
                      <span>%{w.share.toFixed(1)} pay</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Son Stok Fişleri */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-500" />
              Son Stok Fişleri
            </h2>
            <button
              onClick={() => onNavigate('documents')}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
            >
              Tüm Fişler →
            </button>
          </div>

          {recentDocs.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">
              Henüz stok fişi oluşturulmamış. Üstteki <strong>"Örnek Veri Yükle"</strong> veya{' '}
              <strong>"Yeni Stok Fişi"</strong> butonunu kullanabilirsiniz.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-3">Fiş No</th>
                    <th className="py-2.5 px-3">Tür</th>
                    <th className="py-2.5 px-3">Depo</th>
                    <th className="py-2.5 px-3">Tarih</th>
                    <th className="py-2.5 px-3 text-center">Satır</th>
                    <th className="py-2.5 pl-3 text-right">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                  {recentDocs.map((doc) => {
                    const typeMeta = DOCUMENT_TYPE_META[doc.type];
                    const statusMeta = DOCUMENT_STATUS_META[doc.status];
                    return (
                      <tr
                        key={doc.id}
                        onClick={() => onNavigate('documents')}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                      >
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          {doc.documentNumber}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${typeMeta.badgeClass}`}
                          >
                            {typeMeta.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 dark:text-slate-300">
                          {doc.warehouseName}
                          {doc.destinationWarehouseName && (
                            <span className="text-slate-400"> → {doc.destinationWarehouseName}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-500">
                          {formatDate(doc.documentDate)}
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-xs">
                          {doc.lineCount}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Son Stok Hareketleri (Envanter Defteri) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-500" />
            Son Envanter Hareketleri (Stok Defteri)
          </h2>
          <button
            onClick={() => onNavigate('movements')}
            className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
          >
            Tüm Hareket Defteri →
          </button>
        </div>

        {recentMovements.length === 0 ? (
          <div className="text-center py-8 text-sm text-slate-500">
            Henüz onaylanmış stok hareketi bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-3">Tarih / Saat</th>
                  <th className="py-2.5 px-3">Fiş No</th>
                  <th className="py-2.5 px-3">Ürün</th>
                  <th className="py-2.5 px-3">Depo</th>
                  <th className="py-2.5 px-3">Yön</th>
                  <th className="py-2.5 px-3 text-right">Miktar</th>
                  <th className="py-2.5 px-3 text-right">Birim Maliyet</th>
                  <th className="py-2.5 pl-3 text-right">Sonraki Bakiye</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {recentMovements.map((m) => (
                  <tr
                    key={m.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(m.occurredAtUtc)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                      {m.documentNumber}
                      {m.isReversal && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          TERS KAYIT
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-xs text-slate-900 dark:text-white">
                        {m.productName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">{m.sku}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {m.warehouseCode}
                    </td>
                    <td className="py-2.5 px-3">
                      {m.direction === 'In' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <ArrowDownRight className="w-3.5 h-3.5" /> Giriş
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                          <ArrowUpRight className="w-3.5 h-3.5" /> Çıkış
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold">
                      {m.direction === 'In' ? '+' : '-'}
                      {formatQuantity(m.quantity)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatUnitCost(m.unitCost)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {formatQuantity(m.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
