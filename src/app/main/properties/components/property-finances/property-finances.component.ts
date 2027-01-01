import { monthName, toLocalIsoDate } from 'src/app/shared/utils/local-date';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { FormerTenantsComponent } from './components/former-tenants/former-tenants.component';
import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, OnChanges, SimpleChanges } from '@angular/core';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { StatisticAction, StatisticPaymentStateType, RoomModel, LocataireModel, LocationModel, PropertyState } from 'src/app/shared/store';
import { StatisticState } from 'src/app/shared/store/statistic-data/statistic.state';
import { ExcelExportService } from 'src/app/shared/services/excel-export.service';
import { MonthlyRevenueAnalysisComponent } from './components/monthly-revenue-analysis/monthly-revenue-analysis.component';
import { DepositsSummaryComponent } from './components/deposits-summary/deposits-summary.component';
import { TenantPaymentTrackingComponent } from './components/tenant-payment-tracking/tenant-payment-tracking.component';
import { FinancialOverviewComponent } from './components/financial-overview/financial-overview.component';
import { IbmIconComponent } from '../../../../../@youpez/components/ibm-icon/ibm-icon.component';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { SelectModule } from 'carbon-components-angular';
import { FormsModule } from '@angular/forms';
import { NgIf, NgFor, NgClass } from '@angular/common';

export interface ExportData {
  type: 'excel' | 'csv';
  data: any[];
  filename: string;
}

@Component({
  selector: 'app-property-finances',
  templateUrl: './property-finances.component.html',
  styleUrls: ['./property-finances.component.scss'],
  standalone: true,
  imports: [FormerTenantsComponent, NgIf, FormsModule, NgFor, SelectModule, NgClass, ExtendedModule, IbmIconComponent, FinancialOverviewComponent, TenantPaymentTrackingComponent, DepositsSummaryComponent, MonthlyRevenueAnalysisComponent, TranslatePipe]
})
export class PropertyFinancesComponent implements OnInit, OnDestroy, OnChanges {
  @Input() propertyId: string = '';
  @Input() finances: any = null; // Garde pour compatibilité
  @Input() units: RoomModel[] = [];
  @Input() tenants: LocataireModel[] = [];
  @Input() locations: LocationModel[] = [];

  @Output() quickAction = new EventEmitter<string>();

  selectedYear: number = new Date().getFullYear();
  // 4 onglets clairs et distincts
  activeSection: 'situation' | 'tenants' | 'deposits' | 'monthly' = 'situation';
  isLoading: boolean = false;

  financeTabs: Array<{
    id: 'situation' | 'tenants' | 'deposits' | 'monthly';
    label: string;
    icon: string;
  }> = [];

  backendData: any = null;

  private subscriptionReset$ = new Subject<void>();
  private destroy$ = new Subject<void>();

  constructor(
    private store: Store,
    private excelExportService: ExcelExportService,
    private translate: TranslateService
  ) {
    this.initializeFinanceTabs();
  }

  private initializeFinanceTabs(): void {
    this.financeTabs = [
      { id: 'situation', label: this.translate.instant('PROPERTY_FINANCES.FINANCIAL_SITUATION'), icon: 'analytics' },
      { id: 'tenants',   label: this.translate.instant('PROPERTY_FINANCES.TENANTS'),           icon: 'user'      },
      { id: 'deposits',  label: this.translate.instant('PROPERTY_FINANCES.DEPOSITS'),             icon: 'security'  },
      { id: 'monthly',   label: this.translate.instant('PROPERTY_FINANCES.RENT_COLLECTED'),    icon: 'money'     }
    ];
  }

  ngOnInit(): void {
    this.ensureValidSelectedYear();
    if (this.propertyId) {
      this.setupDataSubscriptions();
      this.loadFinancialData();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    const relevant = [changes['propertyId'], changes['selectedYear']].filter(Boolean);
    // Premier rendu : ngOnInit (appelé juste après) charge déjà les données
    if (relevant.length && relevant.every(change => change.firstChange)) return;
    if (relevant.length) {
      if (this.propertyId) {
        // FIX #F7 : annuler la subscription précédente avant d'en créer une nouvelle
        this.subscriptionReset$.next();
        this.setupDataSubscriptions();
        this.loadFinancialData();
      }
    }
  }

  ngOnDestroy(): void {
    this.subscriptionReset$.next();
    this.subscriptionReset$.complete();
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFinancialData(): void {
    if (!this.propertyId) return;
    this.isLoading = true;
    this.store.dispatch(new StatisticAction.FetchStaticByPropertyIdAndYear(this.propertyId, this.selectedYear.toString()));
  }

  private setupDataSubscriptions(): void {
    // FIX #F7 : takeUntil sur subscriptionReset$ pour annuler à chaque changement
    // et sur destroy$ pour annuler à la destruction du composant
    this.store.select(
      StatisticState.selectStateStatisticPropertyIdAndYear(this.propertyId, this.selectedYear)
    ).pipe(
      takeUntil(this.subscriptionReset$),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (backendData) => {
        this.backendData = backendData;
        if (backendData && backendData.length > 0) {
          this.isLoading = false;
        }
      },
      error: (error) => {
        this.isLoading = false;
      }
    });
  }

  // === MÉTHODES D'ACTIONS ===

  onYearChange(year: number | string): void {
    const numericYear = typeof year === 'string' ? parseInt(year, 10) : year;

    if (isNaN(numericYear) || numericYear < 2020 || numericYear > 2030) {
      return;
    }

    // Définir isLoading immédiatement avant de changer l'année
    this.isLoading = true;
    this.selectedYear = numericYear;
    this.loadFinancialData();
  }

  hasFinancialData(): boolean {
    const hasData = this.backendData && this.backendData.length > 0;
    return hasData;
  }
  
  getDataQualityScore(): number {
    return this.hasFinancialData() ? 100 : 0;
  }
  
  hasPartialData(): boolean {
    return this.hasFinancialData();
  }

  isYearCompletelyEmpty(): boolean {
    return !this.hasFinancialData() && !this.isLoading;
  }

  // ── Getters pour les blocs empty-state (même logique que l'overview) ──────

  get showNoUnitsBlock(): boolean {
    return (this.units || []).length === 0;
  }

  get showNoTenantsBlock(): boolean {
    return (this.units || []).length > 0 && (this.tenants || []).length === 0;
  }

  get showNoLocationsBlock(): boolean {
    const hasUnits          = (this.units     || []).length > 0;
    const hasTenants        = (this.tenants   || []).length > 0;
    const hasActiveLocation = (this.locations || []).some(loc => loc.isRunning);
    return hasUnits && hasTenants && !hasActiveLocation;
  }

  /** true si au moins un bloc empty-state est actif → masquer le dashboard financier */
  get showEmptyState(): boolean {
    return this.showNoUnitsBlock || this.showNoTenantsBlock || this.showNoLocationsBlock;
  }

  /**
   * Retourne l'année actuelle
   */
  getCurrentYear(): number {
    return new Date().getFullYear();
  }

  /**
   * Navigue vers l'année actuelle
   */
  goToCurrentYear(): void {
    this.onYearChange(this.getCurrentYear());
  }

  onSectionChange(section: 'situation' | 'tenants' | 'deposits' | 'monthly'): void {
    this.activeSection = section;
  }

  getSectionLabel(section: string): string {
    const labels = {
      'situation': this.translate.instant('PROPERTY_FINANCES.FINANCIAL_SITUATION'),
      'tenants':   this.translate.instant('PROPERTY_FINANCES.TENANTS'),
      'deposits':  this.translate.instant('PROPERTY_FINANCES.DEPOSITS'),
      'monthly':   this.translate.instant('PROPERTY_FINANCES.RENT_COLLECTED')
    };
    return labels[section as keyof typeof labels] || section;
  }

  getCurrentSectionIndex(): number {
    const sections = ['situation', 'tenants', 'deposits', 'monthly'];
    return sections.indexOf(this.activeSection);
  }

  getTotalSections(): number { return 4; }

  getSectionProgress(): number {
    const currentIndex = this.getCurrentSectionIndex();
    const totalSections = this.getTotalSections();
    return ((currentIndex + 1) / totalSections) * 100;
  }

  onExportData(exportData: ExportData): void {

    if (exportData.type === 'excel') {
      this.exportToExcel(exportData);
    } else if (exportData.type === 'csv') {
      this.exportToCSV(exportData);
    }
  }

  private get propertyName(): string {
    const property = this.store.selectSnapshot(PropertyState.selectStateProperties)?.find((p) => p._id === this.propertyId);
    return property?.name || this.propertyId || '';
  }

  private exportToExcel(exportData: ExportData): void {
    try {
      this.excelExportService.exportToExcel(exportData.data, exportData.filename, {
        sheetName: this.getSheetName(),
        includeMetadata: true,
        title: this.translate.instant('PROPERTY_FINANCES.REPORT_TITLE', { section: this.getSectionLabel(this.activeSection) }),
        subtitle: this.translate.instant('PROPERTY_FINANCES.PROPERTY_2', { p0: this.propertyName }),
        metadata: {
          [this.translate.instant('PROPERTY_FINANCES.PROPERTY_3')]: this.propertyName,
          [this.translate.instant('PROPERTY_FINANCES.YEAR')]: this.selectedYear,
          [this.translate.instant('PROPERTY_FINANCES.SECTION')]: this.getSectionLabel(this.activeSection),
          [this.translate.instant('PROPERTY_FINANCES.EXPORT_DATE')]: new Date().toLocaleDateString(appLocale())
        }
      });
    } catch (error) {
    }
  }

  private exportToCSV(exportData: ExportData): void {
    try {
      const csvContent = this.convertToCSV(exportData.data);
      this.downloadCSV(csvContent, exportData.filename);
    } catch (error) {
    }
  }

  private getSheetName(): string {
    const sectionNames = {
      situation: this.translate.instant('PROPERTY_FINANCES.FINANCIAL_SITUATION'),
      tenants:   this.translate.instant('PROPERTY_FINANCES.TENANTS'),
      deposits:  this.translate.instant('PROPERTY_FINANCES.DEPOSITS'),
      monthly:   this.translate.instant('PROPERTY_FINANCES.RENT_COLLECTED')
    };
    return sectionNames[this.activeSection] || this.translate.instant('PROPERTY_FINANCES.FINANCIAL_DATA');
  }

  private convertToCSV(data: any[]): string {
    if (!data || data.length === 0) return '';

    const headers = Object.keys(data[0]);
    // Excel en français attend le point-virgule
    const separator = appLocale() === 'fr-FR' ? ';' : ',';
    const escape = (value: any): string => {
      if (value === null || value === undefined) return '';
      let text = String(value);
      // Un nom commençant par « = » serait exécuté comme une formule par le tableur
      if (/^(=|@|[+-](?![\d\s(.]))/.test(text)) text = `'${text}`;
      return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };

    const rows: string[] = [headers.map(escape).join(separator)];
    data.forEach(row => {
      rows.push(headers.map(header => escape(row[header])).join(separator));
    });

    // Synthèse en fin de fichier (le tableau reste propre et exploitable)
    rows.push('');
    rows.push([escape(this.translate.instant('PROPERTY_FINANCES.REPORT_GENERATED_ON')), escape(new Date().toLocaleString(appLocale()))].join(separator));
    rows.push([escape(this.translate.instant('PROPERTY_FINANCES.PROPERTY_3')), escape(this.propertyName)].join(separator));
    rows.push([escape(this.translate.instant('PROPERTY_FINANCES.YEAR')), escape(this.selectedYear)].join(separator));
    rows.push([escape(this.translate.instant('PROPERTY_FINANCES.SECTION')), escape(this.getSectionLabel(this.activeSection))].join(separator));

    // BOM UTF-8 pour les accents dans Excel
    return `\uFEFF${rows.join('\r\n')}`;
  }

  private downloadCSV(csvContent: string, filename: string): void {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const date = toLocalIsoDate();

    link.setAttribute('href', url);
    link.setAttribute('download', `${filename}_${date}.csv`);
    link.style.visibility = 'hidden';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  refreshData(): void {
    if (!this.propertyId) return;
    this.isLoading = true;
    this.loadFinancialData();
  }

  onQuickAction(action: string): void {
    this.quickAction.emit(action);
  }

  // Méthode diagnoseFinancialData supprimée (dupliquée)

  // === MÉTHODES UTILITAIRES ===

  getAvailableYears(): number[] {
    const currentYear = new Date().getFullYear();
    const years: number[] = [];
    for (let i = currentYear - 5; i <= currentYear + 1; i++) {
      years.push(i);
    }
    return years;
  }

  /**
   * S'assure que l'année sélectionnée est valide et dans la liste des années disponibles
   */
  private ensureValidSelectedYear(): void {
    const availableYears = this.getAvailableYears();
    const currentYear = new Date().getFullYear();

    // Si selectedYear n'est pas défini ou n'est pas dans la liste, utiliser l'année courante
    if (!this.selectedYear || !availableYears.includes(this.selectedYear)) {
      this.selectedYear = currentYear;
    }
  }

  /**
   * TrackBy function pour les tabs
   */
  trackByTabId(_index: number, tab: any): string {
    return tab.id;
  }

  formatPrice(price: number | null | undefined): string {
    if (!price) return '0 FCFA';
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  formatPercentage(value: number): string {
    return `${value.toFixed(1)}%`;
  }

  getMonthName(monthIndex: number): string {
    return monthName(monthIndex);
  }

  getPaymentStateLabel(state: StatisticPaymentStateType): string {
    switch (state) {
    case StatisticPaymentStateType.PAYED: return this.translate.instant('PROPERTY_FINANCES.PAID');
    case StatisticPaymentStateType.UNPAYED: return this.translate.instant('PROPERTY_FINANCES.UNPAID');
    case StatisticPaymentStateType.PARTIAL_PAYMENT: return this.translate.instant('PROPERTY_FINANCES.PARTIAL_PAYMENT');
    case StatisticPaymentStateType.WAITING: return this.translate.instant('PROPERTY_FINANCES.PENDING');
    case StatisticPaymentStateType.ENDED_CONTRACT: return this.translate.instant('PROPERTY_FINANCES.CONTRACT_ENDED');
    case StatisticPaymentStateType.NO_CONTRACT: return this.translate.instant('PROPERTY_FINANCES.NO_CONTRACT');
    default: return this.translate.instant('PROPERTY_FINANCES.UNKNOWN');
    }
  }

  getPaymentStateColor(state: StatisticPaymentStateType): string {
    switch (state) {
    case StatisticPaymentStateType.PAYED: return 'bg-green-100 text-green-800';
    case StatisticPaymentStateType.UNPAYED: return 'bg-red-100 text-red-800';
    case StatisticPaymentStateType.PARTIAL_PAYMENT: return 'bg-yellow-100 text-yellow-800';
    case StatisticPaymentStateType.WAITING: return 'bg-blue-100 text-blue-800';
    case StatisticPaymentStateType.ENDED_CONTRACT: return 'bg-gray-100 text-gray-800';
    case StatisticPaymentStateType.NO_CONTRACT: return 'bg-purple-100 text-purple-800';
    default: return 'bg-gray-100 text-gray-800';
    }
  }
}
