import React, { useEffect, useState, useCallback } from 'react';
import {
  FileText,
  Plus,
  Search,
  Eye,
  CheckCircle2,
  Ban,
  Trash2,
  Edit3,
  Save,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  X,
  Activity,
} from 'lucide-react';
import {
  stockDocumentsApi,
  warehousesApi,
  productsApi,
  stockApi,
} from '../services/api';
import {
  StockDocumentListItemDto,
  StockDocumentDto,
  StockDocumentType,
  StockDocumentStatus,
  StockDocumentLineInput,
  WarehouseDto,
  ProductListItemDto,
  StockMovementDto,
  StockBalanceDto,
  DOCUMENT_TYPE_META,
  DOCUMENT_STATUS_META,
  UNIT_LABELS,
} from '../types/api';
import {
  formatDate,
  formatDateTime,
  formatCurrency,
  formatUnitCost,
  formatQuantity,
  toInputDate,
} from '../utils/formatters';
import { useToast } from './ToastContext';

interface StockDocumentsViewProps {
  onStockChanged?: () => void;
}

export const StockDocumentsView: React.FC<StockDocumentsViewProps> = ({
  onStockChanged,
}) => {
  const { showSuccess, showError } = useToast();

  // List & Filter state
  const [documents, setDocuments] = useState<StockDocumentListItemDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [products, setProducts] = useState<ProductListItemDto[]>([]);
  const [balances, setBalances] = useState<StockBalanceDto[]>([]);

  const [docNumberSearch, setDocNumberSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<StockDocumentType | ''>('');
  const [statusFilter, setStatusFilter] = useState<StockDocumentStatus | ''>('');
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  // Create Document Wizard Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newType, setNewType] = useState<StockDocumentType>('Receipt');
  const [newWarehouseId, setNewWarehouseId] = useState('');
  const [newDestWarehouseId, setNewDestWarehouseId] = useState('');
  const [newDocDate, setNewDocDate] = useState(toInputDate());
  const [newDescription, setNewDescription] = useState('');
  const [newLines, setNewLines] = useState<StockDocumentLineInput[]>([]);
  const [autoApprove, setAutoApprove] = useState(false);
  const [creating, setCreating] = useState(false);

  // Detail & Draft Management Modal state
  const [activeDoc, setActiveDoc] = useState<StockDocumentDto | null>(null);
  const [docMovements, setDocMovements] = useState<StockMovementDto[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Draft Header editing inside Detail Modal
  const [editHeaderDate, setEditHeaderDate] = useState('');
  const [editHeaderDesc, setEditHeaderDesc] = useState('');
  const [savingHeader, setSavingHeader] = useState(false);

  // Draft Line adding/editing inside Detail Modal
  const [addLineProductId, setAddLineProductId] = useState('');
  const [addLineQty, setAddLineQty] = useState<number>(1);
  const [addLineCost, setAddLineCost] = useState<number>(0);
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editingLineQty, setEditingLineQty] = useState<number>(1);
  const [editingLineCost, setEditingLineCost] = useState<number>(0);

  // Cancel reason dialog inside Detail Modal
  const [cancelPromptOpen, setCancelPromptOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, warehousesRes, productsRes, balancesRes] = await Promise.all([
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
        productsApi.getAll({ isActive: true, page: 1, pageSize: 200 }),
        stockApi.getBalances(),
      ]);

      setDocuments(docsRes.items);
      setTotalCount(docsRes.totalCount);
      setTotalPages(docsRes.totalPages);
      setWarehouses(warehousesRes);
      setProducts(productsRes.items);
      setBalances(balancesRes.items);
    } catch (err) {
      showError(err, 'Stok fişleri yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [
    docNumberSearch,
    typeFilter,
    statusFilter,
    warehouseFilter,
    fromDate,
    toDate,
    page,
    pageSize,
    showError,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Helper: Get balance in warehouse for a product
  const getBalanceInfo = (productId: string, warehouseId: string) => {
    return balances.find(
      (b) => b.productId === productId && b.warehouseId === warehouseId
    );
  };

  // =============== Create Document Wizard ===============
  const openCreateWizard = () => {
    const activeWarehouses = warehouses.filter((w) => w.isActive);
    const firstWh = activeWarehouses[0]?.id || '';
    const secondWh = activeWarehouses[1]?.id || '';
    setNewType('Receipt');
    setNewWarehouseId(firstWh);
    setNewDestWarehouseId(secondWh);
    setNewDocDate(toInputDate());
    setNewDescription('');
    setAutoApprove(false);
    setNewLines(
      products.length > 0
        ? [{ productId: products[0].id, quantity: 1, unitCost: 100 }]
        : []
    );
    setCreateOpen(true);
  };

  const addWizardLine = () => {
    const unusedProduct = products.find(
      (p) => !newLines.some((l) => l.productId === p.id)
    );
    if (!unusedProduct) {
      showError(new Error('Tüm aktif ürünler zaten fiş satırlarına eklendi.'));
      return;
    }
    setNewLines((prev) => [
      ...prev,
      {
        productId: unusedProduct.id,
        quantity: 1,
        unitCost: newType === 'Receipt' ? 100 : null,
      },
    ]);
  };

  const updateWizardLine = (
    index: number,
    patch: Partial<StockDocumentLineInput>
  ) => {
    setNewLines((prev) =>
      prev.map((l, idx) => (idx === index ? { ...l, ...patch } : l))
    );
  };

  const removeWizardLine = (index: number) => {
    setNewLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const normalizedLines = newLines.map((l) => ({
        productId: l.productId,
        quantity: Number(l.quantity),
        unitCost: newType === 'Receipt' ? Number(l.unitCost ?? 0) : null,
      }));

      const created = await stockDocumentsApi.create({
        type: newType,
        warehouseId: newWarehouseId,
        destinationWarehouseId:
          newType === 'Transfer' ? newDestWarehouseId : null,
        documentDate: newDocDate,
        description: newDescription.trim() || null,
        lines: normalizedLines,
      });

      if (autoApprove && normalizedLines.length > 0) {
        await stockDocumentsApi.approve(created.id);
        showSuccess(
          'Fiş Oluşturuldu ve Onaylandı',
          'Stok bakiyeleri ve hareket defteri anında güncellendi.'
        );
        onStockChanged?.();
      } else {
        showSuccess(
          'Taslak Fiş Oluşturuldu',
          'Fiş detayından satırları düzenleyebilir veya onaylayabilirsiniz.'
        );
      }

      setCreateOpen(false);
      await loadData();
      await openDocumentDetail(created.id);
    } catch (err) {
      showError(err, 'Fiş oluşturulamadı');
    } finally {
      setCreating(false);
    }
  };

  // =============== Detail & Draft Operations ===============
  const openDocumentDetail = async (id: string) => {
    setDetailLoading(true);
    setCancelPromptOpen(false);
    setEditingLineId(null);
    try {
      const [doc, movs] = await Promise.all([
        stockDocumentsApi.getById(id),
        stockApi.getMovements({ documentId: id, page: 1, pageSize: 100 }),
      ]);
      setActiveDoc(doc);
      setDocMovements(movs.items);
      setEditHeaderDate(toInputDate(doc.documentDate));
      setEditHeaderDesc(doc.description || '');

      const availableProduct = products.find(
        (p) => !doc.lines.some((l) => l.productId === p.id)
      );
      setAddLineProductId(availableProduct?.id || products[0]?.id || '');
      setAddLineQty(1);
      setAddLineCost(100);
    } catch (err) {
      showError(err, 'Fiş detayı alınamadı');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpdateHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc) return;
    setSavingHeader(true);
    try {
      await stockDocumentsApi.updateHeader(activeDoc.id, {
        documentDate: editHeaderDate,
        description: editHeaderDesc.trim() || null,
      });
      showSuccess('Başlık Güncellendi', 'Taslak fiş tarih ve açıklaması kaydedildi.');
      await openDocumentDetail(activeDoc.id);
      await loadData();
    } catch (err) {
      showError(err);
    } finally {
      setSavingHeader(false);
    }
  };

  const handleAddDraftLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !addLineProductId) return;
    setActionBusy(true);
    try {
      await stockDocumentsApi.addLine(activeDoc.id, {
        productId: addLineProductId,
        quantity: Number(addLineQty),
        unitCost: activeDoc.type === 'Receipt' ? Number(addLineCost) : null,
      });
      showSuccess('Satır Eklendi', 'Taslak fişe yeni ürün satırı eklendi.');
      await openDocumentDetail(activeDoc.id);
      await loadData();
    } catch (err) {
      showError(err);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveEditLine = async (lineId: string) => {
    if (!activeDoc) return;
    setActionBusy(true);
    try {
      await stockDocumentsApi.updateLine(activeDoc.id, lineId, {
        quantity: Number(editingLineQty),
        unitCost: activeDoc.type === 'Receipt' ? Number(editingLineCost) : null,
      });
      showSuccess('Satır Güncellendi', 'Satır miktarı/maliyeti güncellendi.');
      setEditingLineId(null);
      await openDocumentDetail(activeDoc.id);
    } catch (err) {
      showError(err);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveDraftLine = async (lineId: string) => {
    if (!activeDoc) return;
    setActionBusy(true);
    try {
      await stockDocumentsApi.removeLine(activeDoc.id, lineId);
      showSuccess('Satır Silindi', 'Ürün satırı taslak fişten kaldırıldı.');
      await openDocumentDetail(activeDoc.id);
      await loadData();
    } catch (err) {
      showError(err);
    } finally {
      setActionBusy(false);
    }
  };

  const handleApproveDocument = async () => {
    if (!activeDoc) return;
    setActionBusy(true);
    try {
      const updated = await stockDocumentsApi.approve(activeDoc.id);
      setActiveDoc(updated);
      showSuccess(
        'Fiş Onaylandı',
        `${updated.documentNumber} numaralı fiş onaylandı ve stok bakiyelerine yansıtıldı.`
      );
      await openDocumentDetail(activeDoc.id);
      await loadData();
      onStockChanged?.();
    } catch (err) {
      showError(err, 'Fiş Onaylanamadı');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoc || !cancelReason.trim()) return;
    setActionBusy(true);
    try {
      const wasApproved = activeDoc.status === 'Approved';
      const updated = await stockDocumentsApi.cancel(
        activeDoc.id,
        cancelReason.trim()
      );
      setActiveDoc(updated);
      setCancelPromptOpen(false);
      setCancelReason('');
      showSuccess(
        'Fiş İptal Edildi',
        wasApproved
          ? 'Onaylı fiş iptal edildi ve tüm stok hareketleri ters kayıt (Reversal) ile geri alındı.'
          : 'Taslak fiş iptal edildi.'
      );
      await openDocumentDetail(activeDoc.id);
      await loadData();
      onStockChanged?.();
    } catch (err) {
      showError(err, 'Fiş İptal Edilemedi');
    } finally {
      setActionBusy(false);
    }
  };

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

        <button
          onClick={openCreateWizard}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Yeni Stok Fişi Oluştur
        </button>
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
                      onClick={() => openDocumentDetail(doc.id)}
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
                            openDocumentDetail(doc.id);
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

      {/* =============== YENİ STOK FİŞİ SİHİRBAZI MODAL =============== */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Yeni Stok Fişi Oluştur
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {DOCUMENT_TYPE_META[newType].description}
                </p>
              </div>
              <button
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-5 mt-4">
              {/* Fiş Türü Seçici */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(Object.keys(DOCUMENT_TYPE_META) as StockDocumentType[]).map(
                  (t) => {
                    const meta = DOCUMENT_TYPE_META[t];
                    const active = newType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setNewType(t)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {meta.label}
                          </span>
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                            {meta.prefix}
                          </span>
                        </div>
                      </button>
                    );
                  }
                )}
              </div>

              {/* Depo ve Tarih Bilgileri */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {newType === 'Transfer' ? 'Kaynak Depo *' : 'İşlem Deposu *'}
                  </label>
                  <select
                    required
                    value={newWarehouseId}
                    onChange={(e) => setNewWarehouseId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">Depo Seçin...</option>
                    {warehouses
                      .filter((w) => w.isActive)
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          [{w.code}] {w.name}
                        </option>
                      ))}
                  </select>
                </div>

                {newType === 'Transfer' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Hedef Depo *
                    </label>
                    <select
                      required
                      value={newDestWarehouseId}
                      onChange={(e) => setNewDestWarehouseId(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="">Hedef Depo Seçin...</option>
                      {warehouses
                        .filter((w) => w.isActive && w.id !== newWarehouseId)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            [{w.code}] {w.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fiş Tarihi *
                  </label>
                  <input
                    type="date"
                    required
                    value={newDocDate}
                    onChange={(e) => setNewDocDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fiş Açıklaması (Opsiyonel)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="İrsaliye no, tedarikçi veya işlem notu..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              {/* Fiş Satırları */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Fiş Satırları ({newLines.length})
                  </span>
                  <button
                    type="button"
                    onClick={addWizardLine}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
                  >
                    <Plus className="w-3.5 h-3.5" /> Satır Ekle
                  </button>
                </div>

                {newLines.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                    Henüz satır eklenmedi. Boş taslak olarak kaydedebilir veya yukarıdan satır ekleyebilirsiniz.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {newLines.map((line, index) => {
                      const bal = getBalanceInfo(line.productId, newWarehouseId);
                      const prod = products.find((p) => p.id === line.productId);
                      return (
                        <div
                          key={index}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800"
                        >
                          <div className="sm:col-span-5">
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              Ürün
                            </label>
                            <select
                              value={line.productId}
                              onChange={(e) =>
                                updateWizardLine(index, {
                                  productId: e.target.value,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  [{p.sku}] {p.name} ({UNIT_LABELS[p.unit]?.short})
                                </option>
                              ))}
                            </select>
                            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-3">
                              <span>
                                Depo Mevcut:{' '}
                                <strong>
                                  {formatQuantity(bal?.quantity ?? 0, prod?.unit)}
                                </strong>
                              </span>
                              <span>
                                Ort. Maliyet:{' '}
                                <strong>{formatUnitCost(bal?.averageCost ?? 0)}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[10px] text-slate-400 mb-0.5">
                              {newType === 'Count' ? 'Sayılan Fiili Miktar *' : 'Miktar *'}
                            </label>
                            <input
                              type="number"
                              min={newType === 'Count' ? 0 : 0.0001}
                              step="any"
                              required
                              value={line.quantity}
                              onChange={(e) =>
                                updateWizardLine(index, {
                                  quantity: Number(e.target.value),
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                            />
                            {newType === 'Count' && (
                              <div className="text-[11px] mt-1 font-mono">
                                Fark:{' '}
                                <strong
                                  className={
                                    line.quantity - (bal?.quantity ?? 0) >= 0
                                      ? 'text-emerald-600'
                                      : 'text-rose-600'
                                  }
                                >
                                  {line.quantity - (bal?.quantity ?? 0) >= 0 ? '+' : ''}
                                  {(line.quantity - (bal?.quantity ?? 0)).toFixed(2)}
                                </strong>
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-3">
                            {newType === 'Receipt' ? (
                              <>
                                <label className="block text-[10px] text-slate-400 mb-0.5">
                                  Birim Maliyet (KDV Hariç TRY) *
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  required
                                  value={line.unitCost ?? 0}
                                  onChange={(e) =>
                                    updateWizardLine(index, {
                                      unitCost: Number(e.target.value),
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                                />
                                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                                  Tutar: {formatCurrency((line.unitCost ?? 0) * line.quantity)}
                                </div>
                              </>
                            ) : (
                              <div className="text-[11px] text-slate-400 pt-3">
                                Maliyet otomatik olarak ağırlıklı ortalamadan (
                                {formatUnitCost(bal?.averageCost ?? 0)}) hesaplanır.
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-1 text-right">
                            <button
                              type="button"
                              onClick={() => removeWizardLine(index)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                              title="Satırı Kaldır"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Alt Onay Seçeneği ve Butonlar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    disabled={newLines.length === 0}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    Oluşturduktan hemen sonra <strong>Onayla</strong> ve stok bakiyelerine yansıt
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
                  >
                    {creating
                      ? 'İşleniyor...'
                      : autoApprove
                      ? 'Oluştur ve Onayla'
                      : 'Taslak Olarak Kaydet'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =============== FİŞ DETAY VE TASLAK YÖNETİM MODALI =============== */}
      {(activeDoc || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
            {detailLoading || !activeDoc ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Fiş detayları yükleniyor...
              </div>
            ) : (
              <div className="space-y-6">
                {/* Başlık */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400">
                        {activeDoc.documentNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-xs font-medium border ${
                          DOCUMENT_TYPE_META[activeDoc.type].badgeClass
                        }`}
                      >
                        {DOCUMENT_TYPE_META[activeDoc.type].label}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                          DOCUMENT_STATUS_META[activeDoc.status].badgeClass
                        }`}
                      >
                        {DOCUMENT_STATUS_META[activeDoc.status].label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Depo: <strong>{activeDoc.warehouseName}</strong>
                      {activeDoc.destinationWarehouseName && (
                        <>
                          {' '}
                          → Hedef Depo: <strong>{activeDoc.destinationWarehouseName}</strong>
                        </>
                      )}{' '}
                      • Oluşturan: <strong>{activeDoc.createdBy || 'system'}</strong> (
                      {formatDateTime(activeDoc.createdAtUtc)})
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeDoc.status === 'Draft' && (
                      <button
                        onClick={handleApproveDocument}
                        disabled={actionBusy || activeDoc.lines.length === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Fişi Onayla ve Stoka Yansıt
                      </button>
                    )}

                    {activeDoc.status !== 'Cancelled' && (
                      <button
                        onClick={() => setCancelPromptOpen((v) => !v)}
                        disabled={actionBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                      >
                        <Ban className="w-4 h-4" />
                        Fişi İptal Et
                      </button>
                    )}

                    <button
                      onClick={() => setActiveDoc(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* İptal Nedeni Formu */}
                {cancelPromptOpen && (
                  <form
                    onSubmit={handleCancelDocument}
                    className="p-4 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-3"
                  >
                    <div className="text-xs font-bold text-rose-800 dark:text-rose-200">
                      {activeDoc.status === 'Approved'
                        ? 'DİKKAT: Bu fiş onaylıdır! İptal edildiğinde tüm stok hareketleri üretim sırasının tersiyle (Reversal) geri alınacaktır.'
                        : 'Taslak fişi iptal etmek üzeresiniz.'}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        maxLength={500}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="İptal nedenini yazınız (zorunlu)..."
                        className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700"
                      />
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                      >
                        İptali Onayla
                      </button>
                    </div>
                  </form>
                )}

                {/* İptal Edilmiş veya Onaylanmış Bilgi Bandı */}
                {activeDoc.status === 'Approved' && (
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
                    <span>
                      Bu fiş <strong>{formatDateTime(activeDoc.approvedAtUtc)}</strong> tarihinde onaylanarak stok bakiyelerine işlenmiştir.
                    </span>
                    {activeDoc.description && <span>Not: {activeDoc.description}</span>}
                  </div>
                )}

                {activeDoc.status === 'Cancelled' && (
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                    <strong>İptal Tarihi:</strong> {formatDateTime(activeDoc.cancelledAtUtc)} •{' '}
                    <strong>İptal Nedeni:</strong> {activeDoc.cancellationReason}
                  </div>
                )}

                {/* Taslak Başlık Güncelleme Formu (PUT /api/stock-documents/{id}) */}
                {activeDoc.status === 'Draft' && (
                  <form
                    onSubmit={handleUpdateHeader}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Fiş Tarihi
                      </label>
                      <input
                        type="date"
                        required
                        value={editHeaderDate}
                        onChange={(e) => setEditHeaderDate(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Fiş Açıklaması
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        value={editHeaderDesc}
                        onChange={(e) => setEditHeaderDesc(e.target.value)}
                        placeholder="Taslak fiş açıklaması..."
                        className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={savingHeader}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-700 dark:hover:bg-slate-600"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Başlığı Kaydet
                      </button>
                    </div>
                  </form>
                )}

                {/* Fiş Satırları Tablosu */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                    Fiş Satırları ({activeDoc.lines.length})
                  </h4>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2.5 px-3">SKU</th>
                          <th className="py-2.5 px-3">Ürün Adı</th>
                          <th className="py-2.5 px-3 text-right">
                            {activeDoc.type === 'Count' ? 'Sayılan Miktar' : 'Miktar'}
                          </th>
                          <th className="py-2.5 px-3 text-right">Birim Maliyet</th>
                          <th className="py-2.5 px-3 text-right">Satır Tutarı</th>
                          {activeDoc.status === 'Draft' && (
                            <th className="py-2.5 px-3 text-right">İşlem</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeDoc.lines.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="py-6 text-center text-slate-400"
                            >
                              Bu fişte henüz satır bulunmuyor.
                            </td>
                          </tr>
                        ) : (
                          activeDoc.lines.map((line) => {
                            const isEditing = editingLineId === line.id;
                            return (
                              <tr key={line.id}>
                                <td className="py-2.5 px-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                                  {line.sku}
                                </td>
                                <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                                  {line.productName}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono">
                                  {isEditing ? (
                                    <input
                                      type="number"
                                      min={activeDoc.type === 'Count' ? 0 : 0.0001}
                                      step="any"
                                      value={editingLineQty}
                                      onChange={(e) =>
                                        setEditingLineQty(Number(e.target.value))
                                      }
                                      className="w-24 px-2 py-1 rounded border border-indigo-400 text-right bg-white dark:bg-slate-900"
                                    />
                                  ) : (
                                    formatQuantity(line.quantity, line.unit)
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono">
                                  {isEditing && activeDoc.type === 'Receipt' ? (
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={editingLineCost}
                                      onChange={(e) =>
                                        setEditingLineCost(Number(e.target.value))
                                      }
                                      className="w-28 px-2 py-1 rounded border border-indigo-400 text-right bg-white dark:bg-slate-900"
                                    />
                                  ) : line.unitCost !== null ? (
                                    formatUnitCost(line.unitCost)
                                  ) : (
                                    <span className="text-slate-400">Ort. Maliyet</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-semibold">
                                  {line.lineTotal !== null
                                    ? formatCurrency(line.lineTotal)
                                    : '—'}
                                </td>
                                {activeDoc.status === 'Draft' && (
                                  <td className="py-2.5 px-3 text-right">
                                    {isEditing ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          onClick={() => handleSaveEditLine(line.id)}
                                          disabled={actionBusy}
                                          className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                                        >
                                          Kaydet
                                        </button>
                                        <button
                                          onClick={() => setEditingLineId(null)}
                                          className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-[11px]"
                                        >
                                          İptal
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          onClick={() => {
                                            setEditingLineId(line.id);
                                            setEditingLineQty(line.quantity);
                                            setEditingLineCost(line.unitCost ?? 0);
                                          }}
                                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                                          title="Satırı Düzenle"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          onClick={() => handleRemoveDraftLine(line.id)}
                                          className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600"
                                          title="Satırı Sil"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Taslak Fişe Yeni Satır Ekleme Formu (POST /api/stock-documents/{id}/lines) */}
                  {activeDoc.status === 'Draft' && (
                    <form
                      onSubmit={handleAddDraftLine}
                      className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/50"
                    >
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Taslak Fişe Yeni Ürün Satırı Ekle
                        </label>
                        <select
                          value={addLineProductId}
                          onChange={(e) => setAddLineProductId(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.sku}] {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Miktar
                        </label>
                        <input
                          type="number"
                          min={activeDoc.type === 'Count' ? 0 : 0.0001}
                          step="any"
                          required
                          value={addLineQty}
                          onChange={(e) => setAddLineQty(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        />
                      </div>
                      {activeDoc.type === 'Receipt' && (
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Birim Maliyet (TRY)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            required
                            value={addLineCost}
                            onChange={(e) => setAddLineCost(Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          />
                        </div>
                      )}
                      <div
                        className={
                          activeDoc.type === 'Receipt' ? 'sm:col-span-2' : 'sm:col-span-4'
                        }
                      >
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                          <Plus className="w-3.5 h-3.5" /> Satır Ekle
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Bu Fişten Üretilen Stok Hareketleri (Varsa) */}
                {docMovements.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-indigo-500" />
                      Bu Fişe Ait Envanter Defteri Kayıtları ({docMovements.length})
                    </h4>
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                            <th className="py-2 px-3">Tarih</th>
                            <th className="py-2 px-3">Ürün</th>
                            <th className="py-2 px-3">Depo</th>
                            <th className="py-2 px-3">Yön</th>
                            <th className="py-2 px-3 text-right">Miktar</th>
                            <th className="py-2 px-3 text-right">Birim Maliyet</th>
                            <th className="py-2 px-3 text-right">Sonraki Bakiye</th>
                            <th className="py-2 px-3 text-right">Sonraki Ort. Maliyet</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {docMovements.map((m) => (
                            <tr key={m.id}>
                              <td className="py-2 px-3 text-slate-500">
                                {formatDateTime(m.occurredAtUtc)}
                              </td>
                              <td className="py-2 px-3 font-medium">
                                [{m.sku}] {m.productName}
                              </td>
                              <td className="py-2 px-3 font-mono">{m.warehouseCode}</td>
                              <td className="py-2 px-3">
                                <span
                                  className={`font-semibold ${
                                    m.direction === 'In'
                                      ? 'text-emerald-600'
                                      : 'text-rose-600'
                                  }`}
                                >
                                  {m.direction === 'In' ? 'GİRİŞ (+)' : 'ÇIKIŞ (-)'}
                                </span>
                                {m.isReversal && (
                                  <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                                    TERS KAYIT
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-semibold">
                                {formatQuantity(m.quantity)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                {formatUnitCost(m.unitCost)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-semibold">
                                {formatQuantity(m.balanceAfter)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono">
                                {formatUnitCost(m.averageCostAfter)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
