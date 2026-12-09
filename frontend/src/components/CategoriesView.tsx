import React, { useEffect, useState, useCallback } from 'react';
import {
  Layers,
  Plus,
  Search,
  Edit3,
  Trash2,
  FolderTree,
  List,
  ChevronRight,
  Package,
  RefreshCw,
  X,
} from 'lucide-react';
import { categoriesApi } from '../services/api';
import { CategoryDto } from '../types/api';
import { formatDateTime } from '../utils/formatters';
import { useToast } from './ToastContext';
import { useAuth } from '../auth/AuthContext';

export const CategoriesView: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { can } = useAuth();
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [allCategories, setAllCategories] = useState<CategoryDto[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'tree' | 'table'>('tree');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryDto | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const [filtered, all] = await Promise.all([
        categoriesApi.getAll(search || undefined),
        categoriesApi.getAll(),
      ]);
      setCategories(filtered);
      setAllCategories(all);
    } catch (err) {
      showError(err, 'Kategoriler yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [search, showError]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreateModal = (defaultParentId?: string | null) => {
    setEditingCategory(null);
    setName('');
    setDescription('');
    setParentId(defaultParentId || '');
    setModalOpen(true);
  };

  const openEditModal = async (cat: CategoryDto) => {
    try {
      // GET /api/categories/{id} endpoint'ini de aktif kullanıyoruz
      const fresh = await categoriesApi.getById(cat.id);
      setEditingCategory(fresh);
      setName(fresh.name);
      setDescription(fresh.description || '');
      setParentId(fresh.parentId || '');
      setModalOpen(true);
    } catch (err) {
      showError(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        parentId: parentId || null,
      };

      if (editingCategory) {
        await categoriesApi.update(editingCategory.id, payload);
        showSuccess('Kategori Güncellendi', `'${payload.name}' başarıyla güncellendi.`);
      } else {
        await categoriesApi.create(payload);
        showSuccess('Kategori Oluşturuldu', `'${payload.name}' kataloğa eklendi.`);
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      showError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (cat: CategoryDto) => {
    if (
      !window.confirm(
        `'${cat.name}' kategorisini silmek istediğinize emin misiniz? (Alt kategorisi veya ürünü olan kategori silinemez)`
      )
    ) {
      return;
    }

    try {
      await categoriesApi.delete(cat.id);
      showSuccess('Kategori Silindi', `'${cat.name}' silindi (Soft Delete).`);
      await loadCategories();
    } catch (err) {
      showError(err, 'Kategori Silinemedi');
    }
  };

  const getCategoryName = (id: string | null) => {
    if (!id) return '— (Ana Kategori)';
    return allCategories.find((c) => c.id === id)?.name || 'Bilinmeyen';
  };

  // Ağaç görünümü için özyinelemeli render
  const renderTreeNodes = (parentKey: string | null, depth = 0): React.ReactNode => {
    const children = categories.filter((c) => (c.parentId || null) === parentKey);
    if (children.length === 0) return null;

    return (
      <div className={depth > 0 ? 'ml-6 pl-4 border-l-2 border-slate-200 dark:border-slate-800 space-y-2 mt-2' : 'space-y-2.5'}>
        {children.map((cat) => (
          <div key={cat.id}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-400/60 transition-all">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {depth > 0 && <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                  <span className="font-semibold text-sm text-slate-900 dark:text-white">
                    {cat.name}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    <Package className="w-3 h-3" /> {cat.productCount} ürün
                  </span>
                </div>
                {cat.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {cat.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {can('edit') && (
                <button
                  onClick={() => openCreateModal(cat.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-500 transition-colors"
                  title="Alt Kategori Ekle"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-500" /> Alt Kategori
                </button>
                )}
                {can('edit') && (
                <button
                  onClick={() => openEditModal(cat)}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-indigo-600 transition-colors"
                  title="Düzenle"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                )}
                {can('approve') && (
                <button
                  onClick={() => handleDelete(cat)}
                  className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 transition-colors"
                  title="Sil"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                )}
              </div>
            </div>
            {renderTreeNodes(cat.id, depth + 1)}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Üst Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Ürün Kategorileri & Hiyerarşi Yönetimi
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Çok seviyeli (Parent-Child) kategori ağacı. Döngüsel hiyerarşi koruması ve ürün sayısı takibi.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setViewMode('tree')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'tree'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" /> Ağaç
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Tablo
            </button>
          </div>

          {can('edit') && (
          <button
            onClick={() => openCreateModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Yeni Kategori
          </button>
          )}
        </div>
      </div>

      {/* Arama ve Liste */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm p-5">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kategori adına göre filtrele..."
              className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            onClick={loadCategories}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            title="Yenile"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {categories.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500">
            Kayıtlı kategori bulunamadı.
          </div>
        ) : viewMode === 'tree' && !search ? (
          renderTreeNodes(null)
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-3">Kategori Adı</th>
                  <th className="py-3 px-3">Üst Kategori</th>
                  <th className="py-3 px-3">Açıklama</th>
                  <th className="py-3 px-3 text-center">Ürün Sayısı</th>
                  <th className="py-3 px-3">Oluşturulma</th>
                  <th className="py-3 pl-3 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                {categories.map((cat) => (
                  <tr
                    key={cat.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-3 font-semibold text-slate-900 dark:text-white">
                      {cat.name}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
                      {getCategoryName(cat.parentId)}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 max-w-xs truncate">
                      {cat.description || '—'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {cat.productCount}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      {formatDateTime(cat.createdAtUtc)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {can('edit') && (
                        <button
                          onClick={() => openCreateModal(cat.id)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400"
                          title="Alt Kategori Ekle"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        )}
                        {can('edit') && (
                        <button
                          onClick={() => openEditModal(cat)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                          title="Düzenle"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        )}
                        {can('approve') && (
                        <button
                          onClick={() => handleDelete(cat)}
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
      </div>

      {/* Kategori Oluştur / Düzenle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingCategory ? 'Kategoriyi Düzenle' : 'Yeni Kategori Oluştur'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Kategori Adı * (En fazla 100 karakter)
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Örn: Endüstriyel Donanım"
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Üst Kategori (Opsiyonel)
                </label>
                <select
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">— Ana Kategori (Üst Kategori Yok) —</option>
                  {allCategories
                    .filter((c) => c.id !== editingCategory?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Açıklama (En fazla 500 karakter)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Kategori kapsamı hakkında açıklama..."
                  className="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Kaydediliyor...' : editingCategory ? 'Güncelle' : 'Oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
