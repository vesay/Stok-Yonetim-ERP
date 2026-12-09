import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Ban, CheckCircle2, Edit3, Plus, Printer, Save, Trash2, X } from 'lucide-react';
import { stockApi, stockDocumentsApi } from '../../services/api';
import {
  DOCUMENT_STATUS_META,
  DOCUMENT_TYPE_META,
  ProductListItemDto,
  StockDocumentDto,
  StockMovementDto,
} from '../../types/api';
import { formatCurrency, formatDate, formatDateTime, formatQuantity, formatUnitCost, toInputDate } from '../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { ProductPicker } from '../common/ProductPicker';
import { useToast } from '../ToastContext';

interface Props {
  documentId: string;
  onClose: () => void;
  /** Fiş veya stok değiştiğinde (liste ve sayaçları yenilemek için). */
  onChanged: (stockChanged: boolean) => void;
}

export const DocumentDetailModal: React.FC<Props> = ({ documentId, onClose, onChanged }) => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();

  const [doc, setDoc] = useState<StockDocumentDto | null>(null);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [busy, setBusy] = useState(false);

  const [headerDate, setHeaderDate] = useState('');
  const [headerDesc, setHeaderDesc] = useState('');

  const [addProduct, setAddProduct] = useState<ProductListItemDto | null>(null);
  const [addQty, setAddQty] = useState(1);
  const [addCost, setAddCost] = useState(0);

  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState(1);
  const [editCost, setEditCost] = useState(0);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [d, m] = await Promise.all([
        stockDocumentsApi.getById(documentId),
        stockApi.getMovements({ documentId, page: 1, pageSize: 200 }),
      ]);
      setDoc(d);
      setMovements(m.items);
      setHeaderDate(toInputDate(d.documentDate));
      setHeaderDesc(d.description || '');
    } catch (err) {
      showError(err, 'Fiş detayı alınamadı');
      onClose();
    }
  }, [documentId, showError, onClose]);

  useEffect(() => {
    load();
  }, [load]);

  /** Bir işlemi çalıştırır, başarıda mesaj gösterir ve fişi yeniden yükler. Başarılıysa true döner. */
  const run = async (action: () => Promise<unknown>, title: string, detail: string, stockChanged = false): Promise<boolean> => {
    setBusy(true);
    try {
      await action();
      showSuccess(title, detail);
      setEditingLineId(null);
      await load();
      onChanged(stockChanged);
      return true;
    } catch (err) {
      showError(err, `${title} başarısız`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!doc) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-sm text-slate-500">Fiş detayları yükleniyor...</div>
      </div>
    );
  }

  const isDraft = doc.status === 'Draft';
  const editable = isDraft && can('edit');
  const isCount = doc.type === 'Count';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto print:max-h-none print:shadow-none print:border-0 print:my-0 printable">
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400">{doc.documentNumber}</span>
                <span className={`px-2.5 py-0.5 rounded-md text-xs font-medium border ${DOCUMENT_TYPE_META[doc.type].badgeClass}`}>{DOCUMENT_TYPE_META[doc.type].label}</span>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${DOCUMENT_STATUS_META[doc.status].badgeClass}`}>{DOCUMENT_STATUS_META[doc.status].label}</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Fiş tarihi: <strong>{formatDate(doc.documentDate)}</strong> • Depo: <strong>{doc.warehouseName}</strong>
                {doc.destinationWarehouseName && <> → Hedef: <strong>{doc.destinationWarehouseName}</strong></>} • Oluşturan:{' '}
                <strong>{doc.createdBy || 'system'}</strong> ({formatDateTime(doc.createdAtUtc)})
              </p>
            </div>

            <div className="flex items-center gap-2 print:hidden">
              {isDraft && can('approve') && (
                <button
                  onClick={() => run(() => stockDocumentsApi.approve(doc.id), 'Fiş Onaylandı', `${doc.documentNumber} stok bakiyelerine yansıtıldı.`, true)}
                  disabled={busy || doc.lines.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" /> Onayla ve Stoka Yansıt
                </button>
              )}
              {doc.status !== 'Cancelled' && can('approve') && (
                <button
                  onClick={() => setCancelOpen((v) => !v)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                >
                  <Ban className="w-4 h-4" /> İptal Et
                </button>
              )}
              <button onClick={() => window.print()} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" title="Yazdır / PDF" aria-label="Yazdır">
                <Printer className="w-4 h-4" />
              </button>
              <button onClick={onClose} aria-label="Kapat" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {cancelOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!cancelReason.trim()) return;
                const wasApproved = doc.status === 'Approved';
                run(
                  () => stockDocumentsApi.cancel(doc.id, cancelReason.trim()),
                  'Fiş İptal Edildi',
                  wasApproved ? 'Stok hareketleri ters kayıtla geri alındı.' : 'Taslak fiş iptal edildi.',
                  wasApproved
                ).then((ok) => {
                  if (!ok) return;
                  setCancelOpen(false);
                  setCancelReason('');
                });
              }}
              className="p-4 rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-3 print:hidden"
            >
              <div className="text-xs font-bold text-rose-800 dark:text-rose-200">
                {doc.status === 'Approved'
                  ? 'DİKKAT: Onaylı fiş iptal edildiğinde tüm stok hareketleri ters kayıtla geri alınır. Fişten sonra aynı ürün/depoda başka giriş-çıkış olduysa iptal reddedilir; bu durumda düzeltme fişi kesin.'
                  : 'Taslak fişi iptal etmek üzeresiniz.'}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input required maxLength={500} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="İptal nedeni (zorunlu)..." className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700" />
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white">İptali Onayla</button>
              </div>
            </form>
          )}

          {doc.status === 'Approved' && (
            <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
              <span>Bu fiş <strong>{formatDateTime(doc.approvedAtUtc)}</strong> tarihinde onaylanarak stoka işlenmiştir.</span>
              {doc.description && <span>Not: {doc.description}</span>}
            </div>
          )}
          {doc.status === 'Cancelled' && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs">
              <strong>İptal Tarihi:</strong> {formatDateTime(doc.cancelledAtUtc)} • <strong>İptal Nedeni:</strong> {doc.cancellationReason}
            </div>
          )}

          {editable && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(() => stockDocumentsApi.updateHeader(doc.id, { documentDate: headerDate, description: headerDesc.trim() || null }), 'Başlık Güncellendi', 'Fiş tarihi ve açıklaması kaydedildi.');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 print:hidden"
            >
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold mb-1">Fiş Tarihi</label>
                <input type="date" required max={toInputDate()} value={headerDate} onChange={(e) => setHeaderDate(e.target.value)} className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="sm:col-span-7">
                <label className="block text-[11px] font-semibold mb-1">Fiş Açıklaması</label>
                <input maxLength={500} value={headerDesc} onChange={(e) => setHeaderDesc(e.target.value)} className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" disabled={busy} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-700">
                  <Save className="w-3.5 h-3.5" /> Kaydet
                </button>
              </div>
            </form>
          )}

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">Fiş Satırları ({doc.lines.length})</h4>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3">Ürün Adı</th>
                    {isCount && <th className="py-2.5 px-3 text-right" title="Sayım girildiği andaki sistem miktarı">Sistem Miktarı</th>}
                    <th className="py-2.5 px-3 text-right">{isCount ? 'Sayılan' : 'Miktar'}</th>
                    {isCount && <th className="py-2.5 px-3 text-right">Fark</th>}
                    <th className="py-2.5 px-3 text-right">Birim Maliyet</th>
                    <th className="py-2.5 px-3 text-right">Satır Tutarı</th>
                    {editable && <th className="py-2.5 px-3 text-right print:hidden">İşlem</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {doc.lines.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-slate-400">Bu fişte henüz satır bulunmuyor.</td>
                    </tr>
                  ) : (
                    doc.lines.map((line) => {
                      const editing = editingLineId === line.id;
                      const diff = line.systemQuantity !== null ? line.quantity - line.systemQuantity : null;
                      return (
                        <tr key={line.id}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">{line.sku}</td>
                          <td className="py-2.5 px-3 font-medium">{line.productName}</td>
                          {isCount && <td className="py-2.5 px-3 text-right font-mono text-slate-500">{line.systemQuantity !== null ? formatQuantity(line.systemQuantity, line.unit) : '—'}</td>}
                          <td className="py-2.5 px-3 text-right font-mono">
                            {editing ? (
                              <input type="number" aria-label="Miktar" min={isCount ? 0 : 0.0001} step="any" value={editQty} onChange={(e) => setEditQty(Number(e.target.value))} className="w-24 px-2 py-1 rounded border border-indigo-400 text-right bg-white dark:bg-slate-900" />
                            ) : (
                              formatQuantity(line.quantity, line.unit)
                            )}
                          </td>
                          {isCount && (
                            <td className={`py-2.5 px-3 text-right font-mono font-semibold ${diff === null ? '' : diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {diff === null ? '—' : `${diff >= 0 ? '+' : ''}${formatQuantity(diff)}`}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right font-mono">
                            {editing && doc.type === 'Receipt' ? (
                              <input type="number" aria-label="Birim maliyet" min={0} step="any" value={editCost} onChange={(e) => setEditCost(Number(e.target.value))} className="w-28 px-2 py-1 rounded border border-indigo-400 text-right bg-white dark:bg-slate-900" />
                            ) : line.unitCost !== null ? (
                              formatUnitCost(line.unitCost)
                            ) : (
                              <span className="text-slate-400">Ort. Maliyet</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold">{line.lineTotal !== null ? formatCurrency(line.lineTotal) : '—'}</td>
                          {editable && (
                            <td className="py-2.5 px-3 text-right print:hidden">
                              {editing ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => run(() => stockDocumentsApi.updateLine(doc.id, line.id, { quantity: Number(editQty), unitCost: doc.type === 'Receipt' ? Number(editCost) : null }), 'Satır Güncellendi', 'Miktar/maliyet kaydedildi.')}
                                    disabled={busy}
                                    className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold"
                                  >
                                    Kaydet
                                  </button>
                                  <button onClick={() => setEditingLineId(null)} className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-[11px]">Vazgeç</button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    onClick={() => {
                                      setEditingLineId(line.id);
                                      setEditQty(line.quantity);
                                      setEditCost(line.unitCost ?? 0);
                                    }}
                                    className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                                    title="Satırı Düzenle"
                                    aria-label="Satırı düzenle"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => run(() => stockDocumentsApi.removeLine(doc.id, line.id), 'Satır Silindi', 'Ürün satırı taslaktan kaldırıldı.')}
                                    className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600"
                                    title="Satırı Sil"
                                    aria-label="Satırı sil"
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

            {editable && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!addProduct) return;
                  run(
                    () => stockDocumentsApi.addLine(doc.id, { productId: addProduct.id, quantity: Number(addQty), unitCost: doc.type === 'Receipt' ? Number(addCost) : null }),
                    'Satır Eklendi',
                    `${addProduct.sku} taslak fişe eklendi.`
                  ).then((ok) => ok && setAddProduct(null));
                }}
                className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-900/50 print:hidden"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold mb-1">Yeni Ürün Satırı Ekle</label>
                  <ProductPicker value={addProduct} onChange={setAddProduct} excludeIds={doc.lines.map((l) => l.productId)} />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold mb-1">{isCount ? 'Sayılan Miktar' : 'Miktar'}</label>
                  <input type="number" min={isCount ? 0 : 0.0001} step="any" required value={addQty} onChange={(e) => setAddQty(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                </div>
                {doc.type === 'Receipt' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold mb-1">Birim Maliyet</label>
                    <input type="number" min={0} step="any" required value={addCost} onChange={(e) => setAddCost(Number(e.target.value))} className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                  </div>
                )}
                <div className={doc.type === 'Receipt' ? 'sm:col-span-2' : 'sm:col-span-4'}>
                  <button type="submit" disabled={busy || !addProduct} className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50">
                    <Plus className="w-3.5 h-3.5" /> Satır Ekle
                  </button>
                </div>
              </form>
            )}
          </div>

          {movements.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-indigo-500" /> Bu Fişe Ait Envanter Defteri Kayıtları ({movements.length})
              </h4>
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 px-3">İşlem Zamanı</th>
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
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 px-3 text-slate-500">{formatDateTime(m.occurredAtUtc)}</td>
                        <td className="py-2 px-3 font-medium">[{m.sku}] {m.productName}</td>
                        <td className="py-2 px-3 font-mono">{m.warehouseCode}</td>
                        <td className="py-2 px-3">
                          <span className={`font-semibold ${m.direction === 'In' ? 'text-emerald-600' : 'text-rose-600'}`}>{m.direction === 'In' ? 'GİRİŞ (+)' : 'ÇIKIŞ (-)'}</span>
                          {m.isReversal && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">TERS KAYIT</span>}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">{formatQuantity(m.quantity)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatUnitCost(m.unitCost)}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">{formatQuantity(m.balanceAfter)}</td>
                        <td className="py-2 px-3 text-right font-mono">{formatUnitCost(m.averageCostAfter)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
