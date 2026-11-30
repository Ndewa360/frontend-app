import { Injectable } from '@angular/core';
import type { WorkSheet } from 'xlsx';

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

  constructor() { }

  /**
   * Exporter des données vers Excel (feuille Résumé + feuille de données).
   */
  exportToExcel(data: any[], filename: string, options: ExcelExportOptions = {}): Promise<void> {
    return this.perform(async () => {
      const XLSX: any = await import('xlsx');

      const config = {
        sheetName: 'Données',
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
        XLSX.utils.book_append_sheet(workbook, summary, 'Résumé');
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
   * Exporter plusieurs feuilles vers Excel
   */
  exportMultipleSheets(sheets: { name: string; data: any[] }[], filename: string): Promise<void> {
    return this.perform(async () => {
      const XLSX: any = await import('xlsx');
      const workbook = XLSX.utils.book_new();

      sheets.forEach(sheet => {
        const keys = Object.keys(sheet.data[0] || {});
        const worksheet = XLSX.utils.json_to_sheet(sheet.data);
        this.autoSizeColumns(worksheet, sheet.data, keys);
        worksheet['!autofilter'] = {
          ref: XLSX.utils.encode_range({
            s: { r: 0, c: 0 },
            e: { r: sheet.data.length, c: Math.max(keys.length - 1, 0) }
          })
        };
        XLSX.utils.book_append_sheet(workbook, worksheet, this.safeSheetName(sheet.name));
      });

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
    const sheetLabel = config.sheetName || 'Données';
    rows.push([config.title || `Rapport ${sheetLabel}`]);
    rows.push([config.subtitle || 'Récapitulatif généré par Ndewa360']);
    rows.push([]);
    rows.push(['Date de génération', new Date().toLocaleString('fr-FR')]);
    rows.push(['Nombre d\'enregistrements', data.length]);

    if (config.metadata) {
      Object.entries(config.metadata).forEach(([key, value]) => rows.push([key, value]));
    }

    const totalColumns = (config.columns || []).filter(col => col.total);
    if (totalColumns.length > 0) {
      rows.push([]);
      rows.push(['TOTAUX']);
      totalColumns.forEach(col => {
        const total = data.reduce(
          (sum, row) => sum + (Number(row[col.key]) || 0),
          0
        );
        rows.push([`Total ${col.label || col.key}`, this.formatCurrency(total)]);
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

  /**
   * Ajuster automatiquement la largeur des colonnes
   */
  private autoSizeColumns(worksheet: WorkSheet, data: any[], keys?: string[]): void {
    if (!data || data.length === 0) return;

    const columns = keys || Object.keys(data[0] || {});
    worksheet['!cols'] = columns.map(key => {
      const values = [key, ...data.map(row => row[key])];
      return { wch: this.computeWidth(values) };
    });
  }

  private computeWidth(values: any[]): number {
    const longest = values.reduce((max, value) => {
      const text = value === null || value === undefined ? '' : String(value);
      return Math.max(max, text.length);
    }, 0);
    return Math.min(Math.max(longest + 2, 10), 48);
  }

  private safeSheetName(name: string): string {
    return (name || 'Données')
      .replace(/[\\/?*[\]:]/g, ' ')
      .substring(0, 31);
  }

  /**
   * Formater les données financières pour l'export
   */
  formatFinancialData(data: any[]): any[] {
    return data.map(row => {
      const formattedRow = { ...row };

      // Formater les montants en FCFA
      Object.keys(formattedRow).forEach(key => {
        const value = formattedRow[key];

        // Si c'est un montant (contient des mots-clés financiers)
        if (this.isFinancialField(key) && typeof value === 'number') {
          formattedRow[key] = this.formatCurrency(value);
        }

        // Si c'est un pourcentage
        if (this.isPercentageField(key) && typeof value === 'number') {
          formattedRow[key] = `${value.toFixed(2)}%`;
        }

        // Si c'est une date
        if (this.isDateField(key) && value) {
          formattedRow[key] = this.formatDate(value);
        }
      });

      return formattedRow;
    });
  }

  private isFinancialField(fieldName: string): boolean {
    const financialKeywords = [
      'montant', 'prix', 'coût', 'revenus', 'dépenses', 'loyer',
      'caution', 'charges', 'total', 'solde', 'paiement'
    ];

    return financialKeywords.some(keyword =>
      fieldName.toLowerCase().includes(keyword)
    );
  }

  private isPercentageField(fieldName: string): boolean {
    const percentageKeywords = ['taux', 'pourcentage', 'rate', '%'];

    return percentageKeywords.some(keyword =>
      fieldName.toLowerCase().includes(keyword)
    );
  }

  private isDateField(fieldName: string): boolean {
    const dateKeywords = ['date', 'créé', 'modifié', 'début', 'fin'];

    return dateKeywords.some(keyword =>
      fieldName.toLowerCase().includes(keyword)
    );
  }

  private formatCurrency(value: number): string {
    return new Intl.NumberFormat('fr-CM', {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(value);
  }

  private formatDate(value: any): string {
    try {
      const date = new Date(value);
      return date.toLocaleDateString('fr-FR');
    } catch {
      return String(value);
    }
  }

  /**
   * Créer un rapport financier complet
   */
  exportFinancialReport(
    propertyId: string,
    year: number,
    sections: { [key: string]: any[] }
  ): void {
    const sheets = Object.entries(sections).map(([sectionName, data]) => ({
      name: this.getSectionDisplayName(sectionName),
      data: this.formatFinancialData(data)
    }));

    // Ajouter une feuille de résumé
    const summaryData = this.createSummarySheet(sections);
    sheets.unshift({
      name: 'Résumé',
      data: summaryData
    });

    const filename = `rapport-financier-${propertyId}-${year}`;
    this.exportMultipleSheets(sheets, filename);
  }

  private getSectionDisplayName(sectionName: string): string {
    const displayNames: { [key: string]: string } = {
      dashboard: 'Tableau de bord',
      overview: 'Vue d\'ensemble',
      tenants: 'Analyse locataires',
      deposits: 'Cautions',
      monthly: 'Revenus mensuels',
      payments: 'Paiements',
      statistics: 'Statistiques'
    };

    return displayNames[sectionName] || sectionName;
  }

  private createSummarySheet(sections: { [key: string]: any[] }): any[] {
    const summary = [];

    Object.entries(sections).forEach(([sectionName, data]) => {
      summary.push({
        'Section': this.getSectionDisplayName(sectionName),
        'Nombre d\'enregistrements': data.length,
        'Dernière mise à jour': new Date().toLocaleDateString('fr-FR')
      });
    });

    return summary;
  }

  private async perform(action: () => Promise<void>): Promise<void> {
    await action();
  }
}
