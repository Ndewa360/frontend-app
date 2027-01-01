import { TranslateService } from '@ngx-translate/core';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { Injectable } from '@angular/core';

export interface ExcelColumn {
  key: string;
  label?: string;
  /** Ajoute la somme de cette colonne dans la feuille de résumé. */
  total?: boolean;
  /** Largeur Excel forcée (en caractères). */
  width?: number;
}

export interface ExcelExportOptions {
  sheetName?: string;
  includeMetadata?: boolean;
  metadata?: { [key: string]: any };
  autoWidth?: boolean;
  headerStyle?: any;
  title?: string;
  subtitle?: string;
  columns?: ExcelColumn[];
}

@Injectable({
  providedIn: 'root'
})
export class ExcelExportService {

  constructor(private translate: TranslateService) {}

  /**
   * Exporter des données vers Excel (feuille Résumé + feuille de données).
   */
  exportToExcel(data: any[], filename: string, options: ExcelExportOptions = {}): Promise<void> {
    return this.perform(async () => {
      const XLSX: any = await import('xlsx');

      const config = {
        sheetName: this.translate.instant('EXPORTS.DATA'),
        includeMetadata: false,
        autoWidth: true,
        ...options
      };

      const keys = config.columns?.length
        ? config.columns.map(col => col.key)
        : Object.keys(data[0] || {});
      const labels = config.columns?.length
        ? config.columns.map(col => col.label || col.key)
        : keys;

      const workbook = XLSX.utils.book_new();

      // Feuille de résumé
      if (config.includeMetadata || config.title) {
        const summary = this.buildSummarySheet(XLSX, data, keys, labels, config);
        XLSX.utils.book_append_sheet(workbook, summary, this.translate.instant('EXPORTS.SUMMARY'));
      }

      // Feuille principale
      const rows = data.map(row => keys.map(key => row[key] ?? ''));
      const worksheet = XLSX.utils.aoa_to_sheet([labels, ...rows]);

      if (config.autoWidth) {
        worksheet['!cols'] = labels.map((label, index) => {
          const forced = config.columns?.[index]?.width;
          if (forced) return { wch: forced };
          const values = [label, ...rows.map(row => row[index])];
          return { wch: this.computeWidth(values) };
        });
      }

      worksheet['!autofilter'] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: rows.length, c: Math.max(labels.length - 1, 0) }
        })
      };

      XLSX.utils.book_append_sheet(workbook, worksheet, this.safeSheetName(config.sheetName));

      const fileName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
      XLSX.writeFile(workbook, fileName);
    });
  }

  /**
   * Feuille de résumé : titre, métadonnées, date, nombre de lignes et totaux.
   */
  private buildSummarySheet(
    XLSX: any,
    data: any[],
    keys: string[],
    labels: string[],
    config: ExcelExportOptions
  ): any {
    const rows: any[][] = [];
    const sheetLabel = config.sheetName || this.translate.instant('EXPORTS.DATA');
    rows.push([config.title || this.translate.instant('EXPORTS.REPORT', { p0: sheetLabel })]);
    rows.push([config.subtitle || this.translate.instant('EXPORTS.SUMMARY_GENERATED_BY_NDEWA360')]);
    rows.push([]);
    rows.push([this.translate.instant('EXPORTS.GENERATED_ON'), new Date().toLocaleString(appLocale())]);
    rows.push([this.translate.instant('EXPORTS.NUMBER_OF_RECORDS'), data.length]);

    if (config.metadata) {
      Object.entries(config.metadata).forEach(([key, value]) => rows.push([key, value]));
    }

    const totalColumns = (config.columns || []).filter(col => col.total);
    if (totalColumns.length > 0) {
      rows.push([]);
      rows.push([this.translate.instant('EXPORTS.TOTALS')]);
      totalColumns.forEach(col => {
        const total = data.reduce(
          (sum, row) => sum + (Number(row[col.key]) || 0),
          0
        );
        rows.push([this.translate.instant('EXPORTS.TOTAL', { p0: col.label || col.key }), this.formatCurrency(total)]);
      });
    }

    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = [{ wch: 32 }, { wch: 60 }];
    sheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } }
    ];
    return sheet;
  }

  private computeWidth(values: any[]): number {
    const longest = values.reduce((max, value) => {
      const text = value === null || value === undefined ? '' : String(value);
      return Math.max(max, text.length);
    }, 0);
    return Math.min(Math.max(longest + 2, 10), 48);
  }

  private safeSheetName(name: string): string {
    return (name || this.translate.instant('EXPORTS.DATA'))
      .replace(/[\\/?*[\]:]/g, ' ')
      .substring(0, 31);
  }

  private formatCurrency(value: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(value);
  }

  private async perform(action: () => Promise<void>): Promise<void> {
    await action();
  }
}
