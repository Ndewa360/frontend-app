import { Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';
import { toLocalIsoDate } from 'src/app/shared/utils/local-date';

export interface ExportColumn {
  key: string;
  label: string;
  formatter?: (value: any) => string;
  /** Ajoute la somme de cette colonne (valeur brute) dans la ligne de total. */
  total?: boolean;
  /** Largeur Excel forcée (en caractères). */
  width?: number;
}

export interface ExportSummaryItem {
  label: string;
  value: any;
}

export interface ExportOptions {
  filename: string;
  sheetName?: string;
  columns: ExportColumn[];
  data: any[];
  propertyName?: string; // Nom de la propriété pour un nom de fichier plus lisible
  title?: string;        // Titre du rapport (feuille Résumé)
  subtitle?: string;     // Sous-titre du rapport
  metadata?: ExportSummaryItem[]; // Informations complémentaires du résumé
  includeSummary?: boolean;       // Ajoute une feuille Résumé (défaut : true)
}

@Injectable({
  providedIn: 'root'
})
export class ExportService {

  constructor(private toastr: ToastrService, private translate: TranslateService) {}

  /**
   * Exporter en CSV (UTF-8 avec BOM, prêt pour Excel)
   */
  exportToCSV(options: ExportOptions): void {
    try {
      if (!options.data || options.data.length === 0) {
        this.toastr.warning(this.translate.instant('NOTIFICATIONS.EXPORT_NO_DATA'), 'Ndewa360°');
        return;
      }

      const csvContent = this.generateCSV(options);
      const fileName = this.generateFileName(options.filename, options.propertyName, 'csv');
      this.downloadFile(csvContent, fileName, 'text/csv;charset=utf-8;');

      this.toastr.success(this.translate.instant('NOTIFICATIONS.EXPORT_SUCCESS', { count: options.data.length }), 'Ndewa360°');
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.EXPORT_ERROR'), 'Ndewa360°');
    }
  }

  /**
   * Exporter en Excel (vrai format Excel, avec feuille de résumé)
   */
  async exportToExcel(options: ExportOptions): Promise<void> {
    try {
      if (!options.data || options.data.length === 0) {
        this.toastr.warning(this.translate.instant('NOTIFICATIONS.EXPORT_NO_DATA'), 'Ndewa360°');
        return;
      }

      await this.generateExcelFile(options);

      this.toastr.success(this.translate.instant('NOTIFICATIONS.EXPORT_SUCCESS', { count: options.data.length }), 'Ndewa360°');
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.EXPORT_ERROR'), 'Ndewa360°');
    }
  }

  /**
   * Générer un fichier Excel réel
   */
  private async generateExcelFile(options: ExportOptions): Promise<void> {
    const XLSX: any = await import('xlsx');

    const workbook = XLSX.utils.book_new();

    // Feuille de résumé (titre, métadonnées, totaux)
    if (options.includeSummary !== false) {
      const summarySheet = this.buildSummarySheet(XLSX, options);
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Résumé');
    }

    // Feuille de données
    const headerRow = options.columns.map(col => col.label);
    const dataRows = options.data.map(item =>
      options.columns.map(col => this.getCellValue(item, col))
    );

    const totalRow = this.buildTotalRow(options);
    const sheetData: any[][] = [headerRow, ...dataRows];
    if (totalRow) sheetData.push(totalRow);

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);

    // Largeurs de colonnes calculées à partir des en-têtes et des valeurs
    worksheet['!cols'] = options.columns.map((col, index) => ({
      wch: col.width || this.computeColumnWidth(
        sheetData.map(row => row[index])
      )
    }));

    // Filtre automatique sur les données (hors ligne de total)
    worksheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: dataRows.length, c: options.columns.length - 1 }
      })
    };

    const sheetName = options.sheetName || 'Données';
    XLSX.utils.book_append_sheet(workbook, worksheet, this.safeSheetName(sheetName));

    const fileName = this.generateFileName(options.filename, options.propertyName, 'xlsx');
    XLSX.writeFile(workbook, fileName);
  }

  /**
   * Construit la feuille de résumé : titre, métadonnées, date et totaux.
   */
  private buildSummarySheet(XLSX: any, options: ExportOptions): any {
    const rows: any[][] = [];
    const title = options.title || `Rapport ${options.sheetName || options.filename}`;

    rows.push([title]);
    rows.push([options.subtitle || 'Récapitulatif généré par Ndewa360']);
    rows.push([]);
    rows.push(['Date de génération', new Date().toLocaleString('fr-FR')]);
    if (options.propertyName) rows.push(['Bien / Propriété', options.propertyName]);
    (options.metadata || []).forEach(item => rows.push([item.label, item.value]));
    rows.push(['Nombre d\'enregistrements', options.data.length]);
    rows.push(['Colonnes exportées', options.columns.length]);

    const totalColumns = options.columns.filter(col => col.total);
    if (totalColumns.length > 0) {
      rows.push([]);
      rows.push(['TOTAUX']);
      totalColumns.forEach(col => {
        const total = options.data.reduce(
          (sum, item) => sum + (Number(this.getNestedValue(item, col.key)) || 0),
          0
        );
        rows.push([`Total ${col.label}`, col.formatter ? col.formatter(total) : total]);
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
   * Générer le contenu CSV
   */
  private generateCSV(options: ExportOptions): string {
    const headers = options.columns.map(col => col.label);
    const rows: string[] = [];

    rows.push(headers.map(header => this.escapeCSVValue(header)).join(','));

    options.data.forEach(item => {
      rows.push(
        options.columns
          .map(col => this.escapeCSVValue(this.getCellValue(item, col)))
          .join(',')
      );
    });

    const totalRow = this.buildTotalRow(options);
    if (totalRow) {
      rows.push(totalRow.map(value => this.escapeCSVValue(value)).join(','));
    }

    // BOM UTF-8 pour un affichage correct des accents dans Excel
    return `\uFEFF${rows.join('\r\n')}`;
  }

  /**
   * Ligne de total optionnelle (colonnes marquées `total: true`).
   */
  private buildTotalRow(options: ExportOptions): any[] | null {
    if (!options.columns.some(col => col.total)) return null;

    return options.columns.map((col, index) => {
      if (index === 0) return 'TOTAL';
      if (!col.total) return '';
      const total = options.data.reduce(
        (sum, item) => sum + (Number(this.getNestedValue(item, col.key)) || 0),
        0
      );
      return col.formatter ? col.formatter(total) : total;
    });
  }

  /**
   * Valeur d'une cellule, en conservant le type brut si aucun formateur.
   */
  private getCellValue(item: any, col: ExportColumn): any {
    const raw = this.getNestedValue(item, col.key);
    if (raw === null || raw === undefined) return '';
    return col.formatter ? col.formatter(raw) : raw;
  }

  /**
   * Largeur lisible d'une colonne, bornée pour rester exploitable.
   */
  private computeColumnWidth(values: any[]): number {
    const longest = values.reduce((max, value) => {
      const text = value === null || value === undefined ? '' : String(value);
      return Math.max(max, text.length);
    }, 0);
    return Math.min(Math.max(longest + 2, 10), 48);
  }

  /**
   * Échapper les valeurs CSV
   */
  private escapeCSVValue(value: any): string {
    if (value === null || value === undefined) {
      return '""';
    }

    const stringValue = String(value);

    if (/[",\n\r]/.test(stringValue)) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }

    return stringValue;
  }

  /**
   * Obtenir une valeur imbriquée d'un objet
   */
  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : null;
    }, obj);
  }

  /**
   * Nettoyer le nom de feuille (31 caractères max, caractères interdits)
   */
  private safeSheetName(name: string): string {
    return (name || 'Données')
      .replace(/[\\/?*[\]:]/g, ' ')
      .substring(0, 31);
  }

  /**
   * Nettoyer le nom de fichier pour qu'il soit valide
   */
  private sanitizeFileName(name: string): string {
    if (!name) return 'Export';

    return name
      .replace(/[<>:"/\\|?*]/g, '_') // Remplacer les caractères interdits par des underscores
      .replace(/\s+/g, '_') // Remplacer les espaces par des underscores
      .replace(/_{2,}/g, '_') // Remplacer les underscores multiples par un seul
      .replace(/^_|_$/g, '') // Supprimer les underscores en début et fin
      .substring(0, 50); // Limiter la longueur
  }

  /**
   * Générer un nom de fichier intelligent
   */
  generateFileName(baseFileName: string, propertyName?: string, extension: string = ''): string {
    const currentDate = toLocalIsoDate();

    let fileName = baseFileName;

    if (propertyName) {
      const cleanPropertyName = this.sanitizeFileName(propertyName);
      fileName = `${baseFileName}_${cleanPropertyName}`;
    }

    fileName = `${fileName}_${currentDate}`;

    if (extension) {
      fileName = `${fileName}.${extension}`;
    }

    return fileName;
  }

  /**
   * Télécharger un fichier
   */
  private downloadFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const link = document.createElement('a');

    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.BROWSER_DOWNLOAD_NOT_SUPPORTED'), 'Ndewa360°');
    }
  }

  /**
   * Formateurs communs
   */
  static formatters = {
    date: (value: any) => {
      if (!value) return 'N/A';
      const date = new Date(value);
      return date.toLocaleDateString('fr-FR');
    },

    dateTime: (value: any) => {
      if (!value) return 'N/A';
      const date = new Date(value);
      return date.toLocaleString('fr-FR');
    },

    currency: (value: any) => {
      if (!value || isNaN(value)) return '0 FCFA';
      return new Intl.NumberFormat('fr-FR', {
        style: 'currency',
        currency: 'XAF',
        minimumFractionDigits: 0
      }).format(value).replace('XAF', 'FCFA');
    },

    number: (value: any) => {
      if (value === null || value === undefined || isNaN(value)) return '0';
      return new Intl.NumberFormat('fr-FR').format(value);
    },

    boolean: (value: any) => {
      return value ? 'Oui' : 'Non';
    },

    status: (value: any) => {
      const statusMap: { [key: string]: string } = {
        'available': 'Disponible',
        'occupied': 'Occupée',
        'maintenance': 'En maintenance',
        'active': 'Actif',
        'inactive': 'Inactif',
        'paid': 'Payé',
        'unpaid': 'Non payé',
        'pending': 'En attente'
      };
      return statusMap[value] || value || 'N/A';
    }
  };
}
