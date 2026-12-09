import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Eye, FileText, Plus, RefreshCw, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { stockDocumentsApi, warehousesApi } from '../../services/api';
import {
  DOCUMENT_STATUS_META,
  DOCUMENT_TYPE_META,
  StockDocumentListItemDto,
  StockDocumentStatus,
  StockDocumentType,
  WarehouseDto,
} from '../../types/api';
import { formatDate } from '../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../ToastContext';
import { CreateDocumentModal } from './CreateDocumentModal';
import { DocumentDetailModal } from './DocumentDetailModal';

interface StockDocumentsViewProps {
  onStockChanged?: () => void;
}

/** Stok fişleri listesi. Oluşturma ve detay ekranları ayrı bileşenlerdedir. */
export const StockDocumentsView: React.FC<StockDocumentsViewProps> = ({ onStockChanged }) => {
  const { showError } = useToast();
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [documents, setDocuments] = useState<StockDocumentListItemDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [docNumberSearch, setDocNumberSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<StockDocumentType | ''>('');
  const [statusFilter, setStatusFilter] = useState<StockDocumentStatus | ''>(
    (searchParams.get('status') as StockDocumentStatus | null) ?? ''
  );
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  // Açık fiş adres çubuğunda tutulur (?fis=<id>): bağlantı paylaşılabilir, yenilemede kaybolmaz.
  const activeDocId = searchParams.get('fis');
  const setActiveDocId = useCallback(
    (id: string | null) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (id) next.set('fis', id);
          else next.delete('fis');
          return next;
        },
        { replace: !id }
      ),
    [setSearchParams]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, warehousesRes] = await Promise.all([
        stockDocumentsApi.getAll({
          documentNumber: docNumberSearch.trim() || undefined,
          type: typeFilter || undefined,
          status: statusFilter || undefined,
          warehouseId: warehouseFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          page,
          pageSize,
        }),
        warehousesApi.getAll(true),
      ]);
      setDocuments(docsRes.items);
      setTotalCount(docsRes.totalCount);
      setTotalPages(docsRes.totalPages);
      setWarehouses(warehousesRes);
    } catch (err) {
      showError(err, 'Stok fişleri yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [docNumberSearch, typeFilter, statusFilter, warehouseFilter, fromDate, toDate, page, showError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const closeDetail = useCallback(() => setActiveDocId(null), [setActiveDocId]);

  return (
    <div className="space-y-5">
      {/* Üst Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Stok Fişleri (Giriş, Çıkış, Transfer, Sayım)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Taslak fiş oluşturma, satır yönetimi, onaylama ve ters kayıtla (Reversal) iptal işlemleri.
          </p>
        </div>

        {can('edit') && (
        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Yeni Stok Fişi Oluştur
        </button>
        )}
      </div>

      {/* Filtreler & Fiş Tablosu */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={docNumberSearch}
              onChange={(e) => {
                setDocNumberSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Fiş numarası ara (Örn: GRS-2026...)"
              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as StockDocumentType | '');
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Tüm Fiş Türleri</option>
            <option value="Receipt">Giriş Fişi (GRS)</option>
            <option value="Issue">Çıkış Fişi (CKS)</option>
            <option value="Transfer">Transfer Fişi (TRF)</option>
            <option value="Count">Sayım Fişi (SAY)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StockDocumentStatus | '');
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Tüm Durumlar</option>
            <option value="Draft">Taslak</option>
            <option value="Approved">Onaylandı</option>
            <option value="Cancelled">İptal Edildi</option>
          </select>

          <select
            value={warehouseFilter}
            onChange={(e) => {
              setWarehouseFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <option value="">Tüm Depolar</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                [{w.code}] {w.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              title="Başlangıç Tarihi"
              className="w-full px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              title="Bitiş Tarihi"
              className="w-full px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
              title="Yenile"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {documents.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500">
            Kriterlere uygun stok fişi bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Fiş Numarası</th>
                  <th className="py-3 px-3">Fiş Türü</th>
                  <th className="py-3 px-3">Depo / Rota</th>
                  <th className="py-3 px-3">Fiş Tarihi</th>
                  <th className="py-3 px-3">Açıklama</th>
                  <th className="py-3 px-3 text-center">Kalem</th>
                  <th className="py-3 px-3 text-center">Durum</th>
                  <th className="py-3 pl-3 text-right">Detay / İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {documents.map((doc) => {
                  const typeMeta = DOCUMENT_TYPE_META[doc.type];
                  const statusMeta = DOCUMENT_STATUS_META[doc.status];
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => setActiveDocId(doc.id)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 pr-3 font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {doc.documentNumber}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${typeMeta.badgeClass}`}
                        >
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>{doc.warehouseName}</span>
                        {doc.destinationWarehouseName && (
                          <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 ml-1">
                            <ArrowRight className="w-3 h-3" /> {doc.destinationWarehouseName}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500">
                        {formatDate(doc.documentDate)}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500 max-w-xs truncate">
                        {doc.description || '—'}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-xs font-semibold">
                        {doc.lineCount}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveDocId(doc.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          <Eye className="w-3.5 h-3.5" /> İncele
                        </button>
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
            Toplam <strong>{totalCount}</strong> stok fişi (Sayfa {page} / {Math.max(1, totalPages)})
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

      {createOpen && (
        <CreateDocumentModal
          warehouses={warehouses}
          onClose={() => setCreateOpen(false)}
          onCreated={async (id, approved) => {
            setCreateOpen(false);
            await loadData();
            if (approved) onStockChanged?.();
            setActiveDocId(id);
          }}
        />
      )}

      {activeDocId && (
        <DocumentDetailModal
          documentId={activeDocId}
          onClose={closeDetail}
          onChanged={(stockChanged) => {
            loadData();
            if (stockChanged) onStockChanged?.();
          }}
        />
      )}
    </div>
  );
};
