import { useEffect, useState } from 'react';
import { stockApi } from '../services/api';
import { StockBalanceDto } from '../types/api';

/**
 * Seçili depodaki belirli ürünlerin bakiyelerini getirir (tüm bakiyeleri çekmek yerine).
 * Dönen fonksiyon, ürünün o depodaki bakiyesini (yoksa undefined) verir.
 */
export function useBalanceLookup(warehouseId: string, productIds: string[]) {
  const [cache, setCache] = useState<Record<string, StockBalanceDto | null>>({});
  const key = (productId: string) => `${warehouseId}:${productId}`;
  const missing = warehouseId ? [...new Set(productIds)].filter((id) => id && !(key(id) in cache)) : [];
  const missingKey = missing.join(',');

  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    Promise.all(
      missingKey.split(',').map(async (productId) => {
        const report = await stockApi.getBalances({ warehouseId, productId, pageSize: 1 });
        return [`${warehouseId}:${productId}`, report.items[0] ?? null] as const;
      })
    )
      .then((entries) => {
        if (!cancelled) setCache((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
      })
      .catch(() => {
        /* bakiye bilgisi yalnızca yardımcıdır; hata fişi engellemez */
      });
    return () => {
      cancelled = true;
    };
  }, [warehouseId, missingKey]);

  /** Fiş onayından sonra güncel bakiyeleri yeniden çekmek için önbelleği temizler. */
  const invalidate = () => setCache({});

  return {
    get: (productId: string): StockBalanceDto | undefined => cache[key(productId)] ?? undefined,
    invalidate,
  };
}
