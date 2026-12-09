import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProductPicker } from './common/ProductPicker';
import { LoginView } from './auth/LoginView';
import { AuthProvider } from '../auth/AuthContext';
import * as api from '../services/api';
import { ProductListItemDto } from '../types/api';

const product = (i: number): ProductListItemDto => ({
  id: `p${i}`,
  sku: `SKU-${i}`,
  name: `Ürün ${i}`,
  barcode: null,
  categoryId: 'c',
  categoryName: 'Kat',
  unit: 'Piece',
  vatRate: 20,
  minimumStockLevel: 0,
  isActive: true,
});

afterEach(() => vi.restoreAllMocks());

describe('ProductPicker', () => {
  it('yazılan terimle sunucuda arar ve seçilen ürünü bildirir', async () => {
    const getAll = vi.spyOn(api.productsApi, 'getAll').mockResolvedValue({
      items: [product(1), product(2)],
      page: 1,
      pageSize: 20,
      totalCount: 2,
      totalPages: 1,
      hasNextPage: false,
    });
    const onChange = vi.fn();
    render(<ProductPicker value={null} onChange={onChange} />);

    await userEvent.type(screen.getByRole('combobox'), 'vida');
    await waitFor(() => expect(getAll).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'vida', isActive: true })));

    await userEvent.click(await screen.findByText('Ürün 2'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'p2' }));
  });

  it('hariç tutulan ürünleri listelemez ve 200+ ürün için sayfa sayfa yükler', async () => {
    const getAll = vi
      .spyOn(api.productsApi, 'getAll')
      .mockResolvedValueOnce({ items: [product(1), product(2)], page: 1, pageSize: 20, totalCount: 250, totalPages: 13, hasNextPage: true })
      .mockResolvedValueOnce({ items: [product(3)], page: 2, pageSize: 20, totalCount: 250, totalPages: 13, hasNextPage: true });
    render(<ProductPicker value={null} onChange={() => {}} excludeIds={['p1']} />);

    await userEvent.click(screen.getByRole('combobox'));
    expect(await screen.findByText('Ürün 2')).toBeInTheDocument();
    expect(screen.queryByText('Ürün 1')).not.toBeInTheDocument();

    await userEvent.click(screen.getByText('Daha fazla göster...'));
    expect(await screen.findByText('Ürün 3')).toBeInTheDocument();
    expect(getAll).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });
});

describe('LoginView', () => {
  it('başarılı girişte token kaydeder', async () => {
    vi.spyOn(api.authApi, 'login').mockResolvedValue({
      token: 'tok',
      expiresAtUtc: '2030-01-01T00:00:00Z',
      user: { id: 'u', userName: 'ali', fullName: 'Ali', role: 'Operator', isActive: true, mustChangePassword: false, lastLoginAtUtc: null, createdAtUtc: '' },
    });
    render(<AuthProvider><LoginView /></AuthProvider>);

    await userEvent.type(await screen.findByLabelText('Kullanıcı adı'), 'ali');
    await userEvent.type(screen.getByLabelText('Şifre'), 'Sifre123');
    await userEvent.click(screen.getByRole('button', { name: /Giriş Yap/ }));

    await waitFor(() => expect(api.getToken()).toBe('tok'));
  });

  it('hatalı girişte sunucu mesajını gösterir', async () => {
    vi.spyOn(api.authApi, 'login').mockRejectedValue(new Error('Kullanıcı adı veya şifre hatalı.'));
    render(<AuthProvider><LoginView /></AuthProvider>);

    await userEvent.type(await screen.findByLabelText('Kullanıcı adı'), 'ali');
    await userEvent.type(screen.getByLabelText('Şifre'), 'yanlis');
    await userEvent.click(screen.getByRole('button', { name: /Giriş Yap/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kullanıcı adı veya şifre hatalı.');
    expect(api.getToken()).toBeNull();
  });
});
