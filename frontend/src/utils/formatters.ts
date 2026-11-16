import { UnitOfMeasure, UNIT_LABELS } from '../types/api';

const currencyFormatter = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const costFormatter = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const quantityFormatter = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 4,
});

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return currencyFormatter.format(value);
}

export function formatUnitCost(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return costFormatter.format(value);
}

export function formatQuantity(value: number | null | undefined, unit?: UnitOfMeasure | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const formatted = quantityFormatter.format(value);
  if (!unit) return formatted;
  const unitInfo = UNIT_LABELS[unit];
  return `${formatted} ${unitInfo ? unitInfo.short : unit}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function toInputDate(iso?: string | null): string {
  if (!iso) {
    const now = new Date();
    return now.toISOString().split('T')[0];
  }
  return iso.split('T')[0];
}

export function calculatePriceWithVat(netPrice: number, vatRate: number): number {
  return Math.round(netPrice * (1 + vatRate / 100) * 100) / 100;
}
