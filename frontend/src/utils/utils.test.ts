import { describe, expect, it, vi } from 'vitest';
import { csvCell, fetchAllPages, toCsv } from './csv';
import { calculatePriceWithVat, formatQuantity, toInputDate } from './formatters';
import { hasPermission } from '../auth/permissions';
import { validateNewPassword } from '../auth/passwordRules';

describe('csv', () => {
  it('ayraç, tırnak veya satır sonu içeren hücreleri tırnaklar', () => {
    expect(csvCell('düz')).toBe('düz');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('5" ekran')).toBe('"5"" ekran"');
    expect(csvCell(null)).toBe('');
  });

  it('Excel için BOM ekler ve satırları CRLF ile ayırır', () => {
    const csv = toCsv(['SKU', 'Ad'], [['A-1', 'Şişe']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('SKU;Ad\r\nA-1;Şişe');
  });

  it('tüm sayfaları sırayla çeker ve toplam sayıya ulaşınca durur', async () => {
    const fetchPage = vi.fn(async (page: number) => ({
      items: page < 3 ? [page * 10, page * 10 + 1] : [30],
      totalCount: 5,
      pageSize: 2,
    }));
    const all = await fetchAllPages(fetchPage);
    expect(all).toEqual([10, 11, 20, 21, 30]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });
});

describe('formatters', () => {
  it('KDV dahil fiyatı hesaplar', () => {
    expect(calculatePriceWithVat(100, 20)).toBe(120);
  });

  it('tarihi input formatına çevirir', () => {
    expect(toInputDate('2026-03-05T00:00:00')).toBe('2026-03-05');
  });

  it('miktarı birimle birlikte biçimlendirir', () => {
    expect(formatQuantity(5, 'Kilogram')).toContain('Kg');
  });
});

describe('yetkiler', () => {
  it('rol hiyerarşisini backend politikalarıyla aynı uygular', () => {
    expect(hasPermission('Viewer', 'read')).toBe(true);
    expect(hasPermission('Viewer', 'edit')).toBe(false);
    expect(hasPermission('Operator', 'edit')).toBe(true);
    expect(hasPermission('Operator', 'approve')).toBe(false);
    expect(hasPermission('Manager', 'approve')).toBe(true);
    expect(hasPermission('Manager', 'admin')).toBe(false);
    expect(hasPermission('Admin', 'admin')).toBe(true);
    expect(hasPermission(null, 'read')).toBe(false);
  });
});

describe('şifre kuralı', () => {
  it('kısa, harfsiz veya rakamsız şifreleri reddeder', () => {
    expect(validateNewPassword('kisa1')).not.toBeNull();
    expect(validateNewPassword('12345678')).not.toBeNull();
    expect(validateNewPassword('sadeceharf')).not.toBeNull();
    expect(validateNewPassword('Güçlü2026')).toBeNull();
  });
});
