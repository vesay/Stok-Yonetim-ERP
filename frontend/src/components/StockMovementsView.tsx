import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { Download } from 'lucide-react';
import { stockApi, warehousesApi } from '../services/api';
import { ProductPicker } from './common/ProductPicker';
import { downloadCsv, fetchAllPages } from '../utils/csv';
import {
  StockMovementDto,
  WarehouseDto,
  ProductListItemDto,
  DOCUMENT_TYPE_META,
} from '../types/api';
import {
  formatDate,
  formatDateTime,
  formatCurrency,
  formatUnitCost,
  formatQuantity,
} from '../utils/formatters';
import { useToast } from './ToastContext';

export const StockMovementsView: React.FC = () => {
  const { showError } = useToast();
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [product, setProduct] = useState<ProductListItemDto | null>(null);
  const productId = product?.id ?? '';
  const [exporting, setExporting] = useState(false);
  const [warehouseId, setWarehouseId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [movRes, whRes] = await Promise.all([
        stockApi.getMovements({
          productId: productId || undefined,
          warehouseId: warehouseId || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          page,
          pageSize,
        }),
        warehousesApi.getAll(true),
      ]);
      setMovements(movRes.items);
      setTotalCount(movRes.totalCount);
      setTotalPages(movRes.totalPages);
      setWarehouses(whRes);
    } catch (err) {
      showError(err, 'Stok hareketleri yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [productId, warehouseId, fromDate, toDate, page, pageSize, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  /** Filtreye uyan tüm hareketleri (tüm sayfalar) CSV olarak indirir. */
  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = await fetchAllPages((p) =>
        stockApi.getMovements({
          productId: productId || undefined,
          warehouseId: warehouseId || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          page: p,
          pageSize: 200,
        })
      );
      downloadCsv(
        `envanter_defteri_${new Date().toISOString().slice(0, 10)}.csv`,
        ['Fiş Tarihi', 'İşlem Zamanı', 'Fiş No', 'Fiş Türü', 'SKU', 'Ürün', 'Depo', 'Yön', 'Miktar', 'Birim Maliyet', 'Toplam Maliyet', 'Sonraki Bakiye', 'Sonraki Ort. Maliyet', 'Ters Kayıt'],
        all.map((m) => [
          formatDate(m.documentDate), formatDateTime(m.occurredAtUtc), m.documentNumber, DOCUMENT_TYPE_META[m.documentType].label,
          m.sku, m.productName, m.warehouseCode, m.direction === 'In' ? 'GİRİŞ' : 'ÇIKIŞ', m.quantity, m.unitCost, m.totalCost,
          m.balanceAfter, m.averageCostAfter, m.isReversal ? 'Evet' : 'Hayır',
        ])
      );
    } catch (err) {
      showError(err, 'CSV oluşturulamadı');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Envanter Defteri & Stok Kartı Ekstresi (Immutable Ledger)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Değiştirilemez stok hareket geçmişi. Her hareketin işlem sonrası bakiye ve ortalama maliyet izi.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={exportCsv}
            disabled={exporting || totalCount === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-800 disabled:opacity-40"
          >
            <Download className="w-4 h-4" /> {exporting ? 'Hazırlanıyor...' : 'CSV İndir'}
          </button>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Yenile
          </button>
        </div>
      </div>

      {/* Filtreler ve Tablo */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
          <ProductPicker
            className="lg:col-span-2"
            value={product}
            onChange={(p) => {
              setProduct(p);
              setPage(1);
            }}
            onlyActive={false}
            allowClear
            placeholder="Tüm ürünler (ara...)"
            ariaLabel="Ürün filtresi"
          />

          <select
            value={warehouseId}
            onChange={(e) => {
              setWarehouseId(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Tüm Depolar</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                [{w.code}] {w.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            title="Başlangıç Tarihi"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            title="Bitiş Tarihi"
          />
        </div>

        {movements.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500">
            Kayıtlı stok hareketi bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3" title="Üstte fiş (belge) tarihi, altta sisteme işlendiği an">Fiş Tarihi / İşlem</th>
                  <th className="py-3 px-3">Fiş No & Tür</th>
                  <th className="py-3 px-3">Ürün (SKU)</th>
                  <th className="py-3 px-3">Depo</th>
                  <th className="py-3 px-3">Yön</th>
                  <th className="py-3 px-3 text-right">Hareket Miktarı</th>
                  <th className="py-3 px-3 text-right">Birim Maliyet</th>
                  <th className="py-3 px-3 text-right">Toplam Maliyet</th>
                  <th className="py-3 px-3 text-right">Sonraki Bakiye</th>
                  <th className="py-3 pl-3 text-right">Sonraki Ort. Maliyet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {movements.map((m) => {
                  const docMeta = DOCUMENT_TYPE_META[m.documentType];
                  return (
                    <tr
                      key={m.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 pr-3 text-xs whitespace-nowrap">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">{formatDate(m.documentDate)}</div>
                        <div className="text-[10px] text-slate-400">{formatDateTime(m.occurredAtUtc)}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          {m.documentNumber}
                        </div>
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="text-[10px] text-slate-500">
                            {docMeta?.label || m.documentType}
                          </span>
                          {m.isReversal && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                              <RotateCcw className="w-2.5 h-2.5" /> TERS KAYIT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-xs text-slate-900 dark:text-white">
                          {m.productName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">{m.sku}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {m.warehouseCode}
                      </td>
                      <td className="py-2.5 px-3">
                        {m.direction === 'In' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                            <ArrowDownRight className="w-3.5 h-3.5" /> Giriş
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                            <ArrowUpRight className="w-3.5 h-3.5" /> Çıkış
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono text-xs font-bold ${
                          m.direction === 'In'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {m.direction === 'In' ? '+' : '-'}
                        {formatQuantity(m.quantity)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                        {formatUnitCost(m.unitCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {formatCurrency(m.totalCost)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-bold text-slate-900 dark:text-white bg-slate-50/70 dark:bg-slate-800/40">
                        {formatQuantity(m.balanceAfter)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                        {formatUnitCost(m.averageCostAfter)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Sayfalama */}
        <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
          <span>
            Toplam <strong>{totalCount}</strong> hareket kaydı (Sayfa {page} /{' '}
            {Math.max(1, totalPages)})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Önceki
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Sonraki <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
