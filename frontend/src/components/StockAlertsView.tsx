import React, { useEffect, useState, useCallback } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Bell,
  Clock,
  UserCheck,
} from 'lucide-react';
import { stockAlertsApi } from '../services/api';
import { StockAlertDto } from '../types/api';
import { formatDateTime, formatQuantity } from '../utils/formatters';
import { useToast } from './ToastContext';
import { useAuth } from '../auth/AuthContext';

interface StockAlertsViewProps {
  onAlertsChanged?: () => void;
}

export const StockAlertsView: React.FC<StockAlertsViewProps> = ({
  onAlertsChanged,
}) => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();
  const [alerts, setAlerts] = useState<StockAlertDto[]>([]);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await stockAlertsApi.getAll(onlyOpen, page, 50);
      setAlerts(data.items);
      setTotalPages(data.totalPages);
      setTotalCount(data.totalCount);
    } catch (err) {
      showError(err, 'Kritik stok uyarıları yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [onlyOpen, page, showError]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleAcknowledge = async (alert: StockAlertDto) => {
    setBusyId(alert.id);
    try {
      await stockAlertsApi.acknowledge(alert.id);
      showSuccess(
        'Uyarı Onaylandı',
        `${alert.sku} - ${alert.productName} uyarısı görüldü olarak işaretlendi.`
      );
      await loadAlerts();
      onAlertsChanged?.();
    } catch (err) {
      showError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-rose-600 dark:text-rose-400" />
            Kritik Stok Uyarıları (Transactional Outbox Event)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Bir ürünün depodaki stoğu kritik eşiğin altına indiğinde Domain Event + Outbox Processor tarafından otomatik üretilen uyarılar.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => { setOnlyOpen(true); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                onlyOpen
                  ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Açık Uyarılar
            </button>
            <button
              onClick={() => { setOnlyOpen(false); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                !onlyOpen
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Tüm Geçmiş
            </button>
          </div>

          <button
            onClick={loadAlerts}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Yenile"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Uyarı Listesi */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        {alerts.length === 0 ? (
          <div className="text-center py-12">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {onlyOpen
                ? 'Harika! Bekleyen açık kritik stok uyarısı bulunmuyor.'
                : 'Henüz hiç kritik stok uyarısı oluşmamış.'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Stok çıkışlarında miktar ürünün kritik stok seviyesine veya altına indiğinde Outbox arka plan servisi (5 sn içinde) burada otomatik uyarı oluşturur.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Durum</th>
                  <th className="py-3 px-3">Ürün (SKU)</th>
                  <th className="py-3 px-3">Depo</th>
                  <th className="py-3 px-3 text-right">Düştüğü Miktar</th>
                  <th className="py-3 px-3 text-right">Kritik Eşik</th>
                  <th className="py-3 px-3">Oluşturulma Zamanı</th>
                  <th className="py-3 px-3">Onaylayan / Tarih</th>
                  <th className="py-3 pl-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {alerts.map((a) => (
                  <tr
                    key={a.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-3">
                      {!a.isAcknowledged ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5" /> Açık Uyarı
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Onaylandı
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {a.productName || 'Bilinmeyen Ürün'}
                      </div>
                      <div className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                        {a.sku}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {a.warehouseName}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                      {formatQuantity(a.quantity)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatQuantity(a.minimumStockLevel)}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {formatDateTime(a.createdAtUtc)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      {a.isAcknowledged ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                          <UserCheck className="w-3.5 h-3.5" />
                          {a.acknowledgedBy || 'system'} ({formatDateTime(a.acknowledgedAtUtc)})
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {!a.isAcknowledged && can('edit') && (
                        <button
                          onClick={() => handleAcknowledge(a)}
                          disabled={busyId === a.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Görüldü İşaretle
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <span>Toplam <strong>{totalCount}</strong> uyarı (Sayfa {page} / {totalPages})</span>
            <div className="flex gap-1.5">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40">Önceki</button>
              <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40">Sonraki</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
