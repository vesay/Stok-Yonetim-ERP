import React, { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { stockDocumentsApi } from '../../services/api';
import { DOCUMENT_TYPE_META, ProductListItemDto, StockDocumentType, WarehouseDto } from '../../types/api';
import { formatCurrency, formatQuantity, formatUnitCost, toInputDate } from '../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { useBalanceLookup } from '../../hooks/useBalanceLookup';
import { ProductPicker } from '../common/ProductPicker';
import { useToast } from '../ToastContext';

interface WizardLine {
  key: number;
  product: ProductListItemDto | null;
  quantity: number;
  unitCost: number | null;
}

interface Props {
  warehouses: WarehouseDto[];
  onClose: () => void;
  /** Fiş oluşturulduktan sonra çağrılır (onaylandıysa approved = true). */
  onCreated: (documentId: string, approved: boolean) => void;
}

let lineKey = 0;
const newLine = (type: StockDocumentType): WizardLine => ({
  key: ++lineKey,
  product: null,
  quantity: 1,
  unitCost: type === 'Receipt' ? 0 : null,
});

const field = 'w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700';

export const CreateDocumentModal: React.FC<Props> = ({ warehouses, onClose, onCreated }) => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();
  const active = warehouses.filter((w) => w.isActive);

  const [type, setType] = useState<StockDocumentType>('Receipt');
  const [warehouseId, setWarehouseId] = useState(active[0]?.id ?? '');
  const [destinationId, setDestinationId] = useState(active[1]?.id ?? '');
  const [documentDate, setDocumentDate] = useState(toInputDate());
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<WizardLine[]>([newLine('Receipt')]);
  const [autoApprove, setAutoApprove] = useState(false);
  const [busy, setBusy] = useState(false);

  const balances = useBalanceLookup(warehouseId, lines.map((l) => l.product?.id ?? ''));

  const update = (key: number, patch: Partial<WizardLine>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const changeType = (t: StockDocumentType) => {
    setType(t);
    setLines((prev) => prev.map((l) => ({ ...l, unitCost: t === 'Receipt' ? l.unitCost ?? 0 : null })));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filled = lines.filter((l) => l.product);
    if (filled.length !== lines.length) {
      showError(new Error('Her satır için bir ürün seçin veya boş satırları kaldırın.'));
      return;
    }
    setBusy(true);
    try {
      const created = await stockDocumentsApi.create({
        type,
        warehouseId,
        destinationWarehouseId: type === 'Transfer' ? destinationId : null,
        documentDate,
        description: description.trim() || null,
        lines: filled.map((l) => ({
          productId: l.product!.id,
          quantity: Number(l.quantity),
          unitCost: type === 'Receipt' ? Number(l.unitCost ?? 0) : null,
        })),
      });

      const approve = autoApprove && filled.length > 0 && can('approve');
      if (approve) {
        await stockDocumentsApi.approve(created.id);
        showSuccess('Fiş Oluşturuldu ve Onaylandı', 'Stok bakiyeleri ve hareket defteri güncellendi.');
      } else {
        showSuccess('Taslak Fiş Oluşturuldu', 'Fiş detayından satırları düzenleyebilir veya onaylayabilirsiniz.');
      }
      onCreated(created.id, approve);
    } catch (err) {
      showError(err, 'Fiş oluşturulamadı');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Yeni Stok Fişi Oluştur</h3>
            <p className="text-xs text-slate-500 mt-0.5">{DOCUMENT_TYPE_META[type].description}</p>
          </div>
          <button onClick={onClose} aria-label="Kapat" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-5 mt-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(Object.keys(DOCUMENT_TYPE_META) as StockDocumentType[]).map((t) => {
              const meta = DOCUMENT_TYPE_META[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => changeType(t)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    type === t
                      ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{meta.label}</span>
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700">{meta.prefix}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{type === 'Transfer' ? 'Kaynak Depo *' : 'İşlem Deposu *'}</label>
              <select required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={field}>
                <option value="">Depo Seçin...</option>
                {active.map((w) => (
                  <option key={w.id} value={w.id}>[{w.code}] {w.name}</option>
                ))}
              </select>
            </div>
            {type === 'Transfer' && (
              <div>
                <label className="block text-xs font-semibold mb-1">Hedef Depo *</label>
                <select required value={destinationId} onChange={(e) => setDestinationId(e.target.value)} className={field}>
                  <option value="">Hedef Depo Seçin...</option>
                  {active.filter((w) => w.id !== warehouseId).map((w) => (
                    <option key={w.id} value={w.id}>[{w.code}] {w.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Fiş Tarihi *</label>
              <input type="date" required max={toInputDate()} value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} className={field} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Fiş Açıklaması (Opsiyonel)</label>
            <input type="text" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="İrsaliye no, tedarikçi veya işlem notu..." className={field} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Fiş Satırları ({lines.length})</span>
              <button
                type="button"
                onClick={() => setLines((prev) => [...prev, newLine(type)])}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
              >
                <Plus className="w-3.5 h-3.5" /> Satır Ekle
              </button>
            </div>

            {lines.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                Henüz satır eklenmedi. Boş taslak olarak kaydedebilirsiniz.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {lines.map((line) => {
                  const bal = line.product ? balances.get(line.product.id) : undefined;
                  const current = bal?.quantity ?? 0;
                  const diff = line.quantity - current;
                  return (
                    <div key={line.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                      <div className="sm:col-span-5">
                        <label className="block text-[10px] text-slate-400 mb-0.5">Ürün</label>
                        <ProductPicker
                          value={line.product}
                          onChange={(p) => update(line.key, { product: p })}
                          excludeIds={lines.filter((l) => l.key !== line.key && l.product).map((l) => l.product!.id)}
                        />
                        {line.product && (
                          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-3">
                            <span>Depo Mevcut: <strong>{formatQuantity(current, line.product.unit)}</strong></span>
                            <span>Ort. Maliyet: <strong>{formatUnitCost(bal?.averageCost ?? 0)}</strong></span>
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] text-slate-400 mb-0.5">{type === 'Count' ? 'Sayılan Fiili Miktar *' : 'Miktar *'}</label>
                        <input
                          type="number"
                          min={type === 'Count' ? 0 : 0.0001}
                          step="any"
                          required
                          value={line.quantity}
                          onChange={(e) => update(line.key, { quantity: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                        />
                        {type === 'Count' && line.product && (
                          <div className="text-[11px] mt-1 font-mono">
                            Fark: <strong className={diff >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{diff >= 0 ? '+' : ''}{diff.toFixed(2)}</strong>
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-3">
                        {type === 'Receipt' ? (
                          <>
                            <label className="block text-[10px] text-slate-400 mb-0.5">Birim Maliyet (KDV Hariç TRY) *</label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              required
                              value={line.unitCost ?? 0}
                              onChange={(e) => update(line.key, { unitCost: Number(e.target.value) })}
                              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                            />
                            <div className="text-[11px] text-emerald-600 font-mono mt-1">Tutar: {formatCurrency((line.unitCost ?? 0) * line.quantity)}</div>
                          </>
                        ) : (
                          <div className="text-[11px] text-slate-400 pt-4">Maliyet ağırlıklı ortalamadan ({formatUnitCost(bal?.averageCost ?? 0)}) hesaplanır.</div>
                        )}
                      </div>
                      <div className="sm:col-span-1 text-right pt-4">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          title="Satırı Kaldır"
                          aria-label="Satırı kaldır"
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

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            {can('approve') ? (
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                <input type="checkbox" checked={autoApprove} disabled={lines.length === 0} onChange={(e) => setAutoApprove(e.target.checked)} className="rounded border-slate-300 text-indigo-600" />
                <span>Oluşturduktan hemen sonra <strong>Onayla</strong> ve stok bakiyelerine yansıt</span>
              </label>
            ) : (
              <span className="text-xs text-slate-500">Fiş taslak olarak kaydedilir; onay için Yönetici yetkisi gerekir.</span>
            )}
            <div className="flex items-center justify-end gap-2.5">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700">Vazgeç</button>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50">
                {busy ? 'İşleniyor...' : autoApprove ? 'Oluştur ve Onayla' : 'Taslak Olarak Kaydet'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
