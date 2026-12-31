/** Export CSV renvoyé par le backend (admin/utils/csv-export.ts). */
export interface CsvExport {
  filename: string;
  mimeType: string;
  /** Contenu complet (BOM UTF-8 + séparateur « ; », lisible par Excel). */
  content: string;
  recordCount: number;
  generatedAt: string;
}

/** Enregistre l'export sur le poste de l'administrateur. */
export function downloadCsv(file: CsvExport | null | undefined): void {
  if (!file?.content) return;
  const blob = new Blob([file.content], { type: file.mimeType || 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename || 'export.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fabrique un export à partir de lignes déjà chargées (même format que le serveur). */
export function buildCsv(name: string, headers: string[], rows: unknown[][]): CsvExport {
  const cell = (value: unknown): string => {
    let text = value === null || value === undefined ? '' : String(value);
    // Un texte qui commence par = + - @ serait lu comme une formule par Excel.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const now = new Date().toISOString();
  return {
    filename: `${name}-${now.slice(0, 10)}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    content: '\uFEFF' + [headers, ...rows].map((row) => row.map(cell).join(';')).join('\r\n'),
    recordCount: rows.length,
    generatedAt: now,
  };
}
