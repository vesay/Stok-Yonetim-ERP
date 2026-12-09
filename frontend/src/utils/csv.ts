/** CSV hücresi: ayraç (;), tırnak veya satır sonu içeriyorsa tırnak içine alınır. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Excel'in Türkçe karakterleri doğru açması için UTF-8 BOM'lu, ';' ayraçlı CSV metni. */
export function toCsv(headers: string[], rows: unknown[][]): string {
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

export function downloadCsv(fileName: string, headers: string[], rows: unknown[][]): void {
  const blob = new Blob([toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Sayfalı bir uç noktanın tüm sayfalarını sırayla çeker (dışa aktarma için). */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<{ items: T[]; totalCount: number; pageSize: number }>,
  maxPages = 500
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetchPage(page);
    all.push(...res.items);
    if (res.items.length === 0 || all.length >= res.totalCount) break;
  }
  return all;
}
