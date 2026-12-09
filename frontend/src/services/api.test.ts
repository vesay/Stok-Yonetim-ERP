import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_EVENTS, ApiError, productsApi, setToken, buildQuery } from './api';

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  );
}

afterEach(() => vi.restoreAllMocks());

describe('api istemcisi', () => {
  it('kayıtlı token varsa Authorization başlığı gönderir', async () => {
    setToken('abc.def.ghi');
    const fetchSpy = mockFetch(200, { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasNextPage: false });

    await productsApi.getAll({ search: 'vida', page: 2 });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('/api/products?search=vida&page=2');
    expect(new Headers(init!.headers).get('Authorization')).toBe('Bearer abc.def.ghi');
  });

  it('401 cevabında oturum düştü olayını yayınlar', async () => {
    mockFetch(401, { title: 'Yetkisiz' });
    const listener = vi.fn();
    window.addEventListener(AUTH_EVENTS.unauthorized, listener);

    await expect(productsApi.getAll()).rejects.toBeInstanceOf(ApiError);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(AUTH_EVENTS.unauthorized, listener);
  });

  it('doğrulama hatalarını okunur mesaja çevirir', async () => {
    mockFetch(400, { status: 400, title: 'Doğrulama hatası', errors: { Sku: ['Stok kodu boş olamaz.'] } });
    await expect(productsApi.getAll()).rejects.toThrow('Sku: Stok kodu boş olamaz.');
  });

  it('boş parametreleri sorgu metnine eklemez', () => {
    expect(buildQuery({ a: 1, b: '', c: undefined, d: null, e: false })).toBe('?a=1&e=false');
  });
});
