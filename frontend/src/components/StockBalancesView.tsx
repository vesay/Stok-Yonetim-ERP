import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  BarChart3,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Download,
  TrendingUp,
} from 'lucide-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { stockApi, warehousesApi, categoriesApi } from '../services/api';
import { StockBalanceReportDto, WarehouseDto, ProductListItemDto, CategoryDto, UNIT_LABELS } from '../types/api';
import { ProductPicker } from './common/ProductPicker';
import { downloadCsv, fetchAllPages } from '../utils/csv';

const PAGE_SIZE = 50;
import {
  formatCurrency,
  formatUnitCost,
  formatQuantity,
  formatDateTime,
} from '../utils/formatters';
import { useToast } from './ToastContext';

export const StockBalancesView: React.FC = () => {
  const { showError } = useToast();
  const [report, setReport] = useState<StockBalanceReportDto>({
    items: [],
    totalQuantity: 0,
    totalValue: 0,
    page: 1,
    pageSize: PAGE_SIZE,
    totalCount: 0,
  });
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);

  const [warehouseId, setWarehouseId] = useState('');
  const [product, setProduct] = useState<ProductListItemDto | null>(null);
  const productId = product?.id ?? '';
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyBelowMinimum, setOnlyBelowMinimum] = useState(false);
  const [loading, setLoading] = useState(true);

  const filters = useMemo(
    () => ({
      warehouseId: warehouseId || undefined,
      productId: productId || undefined,
      categoryId: categoryId || undefined,
      onlyInStock,
      onlyBelowMinimum,
    }),
    [warehouseId, productId, categoryId, onlyInStock, onlyBelowMinimum]
  );

  // Filtre değişince ilk sayfaya dön.
  useEffect(() => {
    setPage(1);
  }, [warehouseId, productId, categoryId, onlyInStock, onlyBelowMinimum]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [reportRes, whRes, catRes] = await Promise.all([
        stockApi.getBalances({ ...filters, page, pageSize: PAGE_SIZE }),
        warehousesApi.getAll(true),
        categoriesApi.getAll(),
      ]);
      setReport(reportRes);
      setWarehouses(whRes);
      setCategories(catRes);
    } catch (err) {
      showError(err, 'Stok bakiye raporu yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [filters, page, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  /** Sadece görünen sayfayı değil, filtreye uyan tüm satırları dışa aktarır. */
  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = await fetchAllPages((p) => stockApi.getBalances({ ...filters, page: p, pageSize: 200 }));
      downloadCsv(
        `stok_bakiye_raporu_${new Date().toISOString().slice(0, 10)}.csv`,
        ['SKU', 'Ürün Adı', 'Birim', 'Depo Kodu', 'Depo Adı', 'Miktar', 'Ağırlıklı Ort. Maliyet (TRY)', 'Toplam Değer (TRY)', 'Kritik Stok Seviyesi', 'Kritik Durum'],
        all.map((i) => [
          i.sku, i.productName, UNIT_LABELS[i.unit]?.short ?? i.unit, i.warehouseCode, i.warehouseName,
          i.quantity, i.averageCost, i.totalValue, i.minimumStockLevel, i.isBelowMinimum ? 'KRİTİK' : 'NORMAL',
        ])
      );
    } catch (err) {
      showError(err, 'CSV oluşturulamadı');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(report.totalCount / PAGE_SIZE));

  return (
    <div className="space-y-5">
      {/* Üst Başlık ve Özet KPI */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Anlık Stok Bakiyeleri & Maliyet Raporu
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Ürün × Depo bazında mevcut miktar, hareketli ağırlıklı ortalama maliyet ve envanter değerlemesi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Toplam Miktar
            </div>
            <div className="text-sm font-bold font-mono text-slate-900 dark:text-white">
              {formatQuantity(report.totalQuantity)} birim
            </div>
          </div>

          <div className="px-4 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800">
            <div className="text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1">
              <TrendingUp className="w-3 h-3" /> Toplam Envanter Değeri
            </div>
            <div className="text-base font-bold font-mono text-emerald-700 dark:text-emerald-300">
              {formatCurrency(report.totalValue)}
            </div>
          </div>

          <button
            onClick={exportCsv}
            disabled={report.items.length === 0 || exporting}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Hazırlanıyor...' : 'CSV İndir'}
          </button>
        </div>
      </div>

      {/* Filtreler ve Rapor Tablosu */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5 items-center">
          <select
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Tüm Depolar</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                [{w.code}] {w.name}
              </option>
            ))}
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Tüm Kategoriler</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <ProductPicker value={product} onChange={setProduct} onlyActive={false} allowClear placeholder="Tüm ürünler (ara...)" ariaLabel="Ürün filtresi" />

          <div className="flex flex-col gap-1.5">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Sadece stokta olanlar (&gt; 0)
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-rose-600 dark:text-rose-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyBelowMinimum}
                onChange={(e) => setOnlyBelowMinimum(e.target.checked)}
                className="rounded border-slate-300 text-rose-600"
              />
              Kritik seviye altındakiler
            </label>
          </div>

          <div className="flex justify-end">
            <button
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Raporu Yenile
            </button>
          </div>
        </div>

        {report.items.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500">
            Seçilen filtrelere uygun stok bakiye kaydı bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">SKU</th>
                  <th className="py-3 px-3">Ürün Adı</th>
                  <th className="py-3 px-3">Depo</th>
                  <th className="py-3 px-3 text-right">Mevcut Miktar</th>
                  <th className="py-3 px-3 text-right">Ağırlıklı Ort. Maliyet</th>
                  <th className="py-3 px-3 text-right">Toplam Değer</th>
                  <th className="py-3 px-3 text-right">Kritik Eşik</th>
                  <th className="py-3 px-3 text-center">Stok Durumu</th>
                  <th className="py-3 pl-3 text-right">Son Hareket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {report.items.map((item) => (
                  <tr
                    key={`${item.productId}-${item.warehouseId}`}
                    className={`transition-colors ${
                      item.isBelowMinimum
                        ? 'bg-rose-50/40 dark:bg-rose-950/20 hover:bg-rose-50/80 dark:hover:bg-rose-950/40'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 pr-3 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {item.sku}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                      {item.productName}
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                        [{item.warehouseCode}]
                      </span>{' '}
                      <span className="text-slate-500">{item.warehouseName}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-bold">
                      {formatQuantity(item.quantity, item.unit)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatUnitCost(item.averageCost)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(item.totalValue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-500">
                      {item.minimumStockLevel > 0
                        ? formatQuantity(item.minimumStockLevel, item.unit)
                        : '—'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {item.isBelowMinimum ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          <AlertTriangle className="w-3 h-3" /> Kritik Seviye
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" /> Yeterli
                        </span>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(item.lastMovementAtUtc)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          <span>
            Toplam <strong>{report.totalCount}</strong> bakiye kaydı (Sayfa {page} / {totalPages})
          </span>
          <div className="flex items-center gap-1.5">
            <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40">
              <ChevronLeft className="w-3.5 h-3.5" /> Önceki
            </button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40">
              Sonraki <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
