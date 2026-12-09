import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { productsApi } from '../../services/api';
import { ProductListItemDto, UNIT_LABELS } from '../../types/api';

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 250;

interface Props {
  /** Seçili ürün (gösterim için ürün bilgisi de tutulur). */
  value: ProductListItemDto | null;
  onChange: (product: ProductListItemDto | null) => void;
  /** Listede gösterilmeyecek ürünler (örn. fişte zaten bulunanlar). */
  excludeIds?: string[];
  /** Yalnızca aktif ürünler (varsayılan: true). */
  onlyActive?: boolean;
  placeholder?: string;
  allowClear?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Sunucu tarafı aramalı ürün seçici. Ürün sayısından bağımsız çalışır:
 * yazdıkça ad/SKU/barkod üzerinde arar, sonuçları sayfa sayfa yükler.
 */
export const ProductPicker: React.FC<Props> = ({
  value,
  onChange,
  excludeIds = [],
  onlyActive = true,
  placeholder = 'Ürün ara (ad, SKU veya barkod)...',
  allowClear = false,
  className = '',
  ariaLabel = 'Ürün seç',
}) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [items, setItems] = useState<ProductListItemDto[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const requestId = useRef(0);

  // Arama terimi değişince ilk sayfayı (gecikmeli) yükle.
  useEffect(() => {
    if (!open) return;
    const id = ++requestId.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await productsApi.getAll({
          search: term.trim() || undefined,
          isActive: onlyActive ? true : undefined,
          page: 1,
          pageSize: PAGE_SIZE,
        });
        if (id !== requestId.current) return; // eski isteğin cevabı
        setItems(res.items);
        setPage(1);
        setHasMore(res.hasNextPage);
        setHighlight(0);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term, open, onlyActive]);

  // Dışarı tıklanınca kapat.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const loadMore = async () => {
    const id = requestId.current;
    setLoading(true);
    try {
      const res = await productsApi.getAll({
        search: term.trim() || undefined,
        isActive: onlyActive ? true : undefined,
        page: page + 1,
        pageSize: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      setItems((prev) => [...prev, ...res.items]);
      setPage(page + 1);
      setHasMore(res.hasNextPage);
    } finally {
      setLoading(false);
    }
  };

  const visible = items.filter((p) => !excludeIds.includes(p.id) || p.id === value?.id);

  const select = (p: ProductListItemDto) => {
    onChange(p);
    setOpen(false);
    setTerm('');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      e.preventDefault();
      return;
    }
    if (e.key === 'ArrowDown') {
      setHighlight((h) => Math.min(h + 1, visible.length - 1));
      e.preventDefault();
    } else if (e.key === 'ArrowUp') {
      setHighlight((h) => Math.max(h - 1, 0));
      e.preventDefault();
    } else if (e.key === 'Enter' && visible[highlight]) {
      select(visible[highlight]);
      e.preventDefault();
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const label = value ? `[${value.sku}] ${value.name}` : '';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={open ? term : label}
          placeholder={open && label ? label : placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setTerm(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className="w-full pl-8 pr-14 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {allowClear && value && (
            <button type="button" aria-label="Seçimi temizle" onClick={() => onChange(null)} className="text-slate-400 hover:text-slate-600">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg text-xs"
        >
          {visible.map((p, i) => (
            <li
              key={p.id}
              role="option"
              aria-selected={p.id === value?.id}
              onMouseDown={(e) => {
                e.preventDefault();
                select(p);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={`px-3 py-1.5 cursor-pointer flex justify-between gap-2 ${
                i === highlight ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''
              }`}
            >
              <span className="truncate">
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{p.sku}</span> {p.name}
              </span>
              <span className="text-slate-400 shrink-0">{UNIT_LABELS[p.unit]?.short}</span>
            </li>
          ))}
          {!loading && visible.length === 0 && <li className="px-3 py-2 text-slate-400">Sonuç bulunamadı.</li>}
          {loading && <li className="px-3 py-2 text-slate-400">Yükleniyor...</li>}
          {!loading && hasMore && (
            <li>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  loadMore();
                }}
                className="w-full px-3 py-1.5 text-indigo-600 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Daha fazla göster...
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
};
