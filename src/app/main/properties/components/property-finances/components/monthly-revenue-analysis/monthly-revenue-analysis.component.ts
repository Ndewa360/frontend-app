import { monthName } from 'src/app/shared/utils/local-date';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, OnDestroy } from '@angular/core';
import { Store } from '@ngxs/store';
import { takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { ExportData } from '../../property-finances.component';
import { PropertyFinancialManagerService, MonthlyFinancialData } from 'src/app/main/properties/services/property-financial-manager.service';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { NgIf, NgClass, NgFor, DecimalPipe, CurrencyPipe } from '@angular/common';

export interface MonthlyRevenueData {
  month: number;
  monthName: string;
  expectedRevenue: number;
  receivedRevenue: number;
  totalRevenue: number; // Alias pour receivedRevenue
  collectionRate: number;
  paymentsCount: number;
  activeUnits: number;
  growth: number; // Croissance par rapport au mois précédent
  performancePercentage: number; // Performance en pourcentage
  unitDetails: Array<{
    unitCode: string;
    unitPrice: number;
    amountReceived: number;
    tenantName?: string;
    paymentRate: number;
  }>;
}

@Component({
  selector: 'app-monthly-revenue-analysis',
  templateUrl: './monthly-revenue-analysis.component.html',
  styleUrls: ['./monthly-revenue-analysis.component.scss'],
  standalone: true,
  imports: [NgIf, NgClass, ExtendedModule, NgFor, DecimalPipe, CurrencyPipe, TranslatePipe]
})
export class MonthlyRevenueAnalysisComponent implements OnInit, OnChanges, OnDestroy {
  @Input() selectedYear: number = new Date().getFullYear();
  @Input() propertyId: string = '';
  @Input() isLoading: boolean = false;

  @Output() exportData = new EventEmitter<ExportData>();

  monthlyData: MonthlyFinancialData[] = [];
  selectedMonth: number = new Date().getMonth();
  private destroy$ = new Subject<void>();

  // Statistiques globales
  yearlyStatsCalculated = {
    totalExpected: 0,
    totalReceived: 0,
    averageCollectionRate: 0,
    bestMonth: { month: 0, rate: 0 },
    worstMonth: { month: 0, rate: 0 }
  };

  constructor(private translate: TranslateService, 
    private store: Store,
    private propertyFinancialManager: PropertyFinancialManagerService
  ) {}

  ngOnInit(): void {
    this.loadFinancialData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['propertyId'] || changes['selectedYear']) {
      this.loadFinancialData();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFinancialData(): void {
    if (!this.propertyId) {
      this.monthlyData = [];
      return;
    }

    this.propertyFinancialManager.loadPropertyFinancialData(this.propertyId, this.selectedYear)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (backendData) => {
          if (backendData && backendData.length > 0) {
            this.monthlyData = this.propertyFinancialManager.extractRawMonthlyData(backendData[0]);
            this.calculateYearlyStats();
          } else {
            this.monthlyData = [];
          }
        },
        error: (error) => {
          this.monthlyData = [];
        }
      });
  }

  private calculateYearlyStats(): void {
    if (!this.monthlyData || this.monthlyData.length === 0) {
      this.yearlyStatsCalculated = {
        totalExpected: 0,
        totalReceived: 0,
        averageCollectionRate: 0,
        bestMonth: { month: 0, rate: 0 },
        worstMonth: { month: 0, rate: 0 }
      };
      return;
    }

    // Totaux déjà calculés par le backend, on les agrège ici uniquement pour bestMonth/worstMonth
    const totalExpected = this.monthlyData.reduce((sum, month) => sum + month.expected, 0);
    const totalReceived = this.monthlyData.reduce((sum, month) => sum + month.received, 0);

    let bestMonth = { month: 0, rate: 0 };
    let worstMonth = { month: 0, rate: 100 };

    // Mois sans loyer attendu (avant l'entrée, unité vide) : ni meilleur ni
    // pire mois, comme le backend (ils sortaient en « pire mois » à 0 %).
    this.monthlyData.filter((month) => month.expected > 0).forEach((month) => {
      if (month.rate > bestMonth.rate) bestMonth = { month: month.monthIndex, rate: month.rate };
      if (month.rate < worstMonth.rate) worstMonth = { month: month.monthIndex, rate: month.rate };
    });

    this.yearlyStatsCalculated = {
      totalExpected: Math.round(totalExpected * 100) / 100,
      totalReceived: Math.round(totalReceived * 100) / 100,
      // Taux moyen calculé sur la base des totaux (plus précis que la moyenne des taux mensuels)
      averageCollectionRate: totalExpected > 0
        ? Math.round((totalReceived / totalExpected) * 100 * 100) / 100
        : 0,
      bestMonth,
      worstMonth
    };
  }

  // === MÉTHODES D'ACTIONS ===

  onMonthSelect(monthIndex: number): void {
    this.selectedMonth = monthIndex;
  }

  getSelectedMonthData(): MonthlyFinancialData {
    return this.monthlyData[this.selectedMonth] || this.monthlyData[0];
  }

  // === MÉTHODES D'EXPORT ===

  onExportMonthlyAnalysis(): void {
    const exportData = this.monthlyData.map(month => ({
      [this.translate.instant('PROPERTY_FINANCES.MONTH')]: month.month,
      [this.translate.instant('PROPERTY_FINANCES.EXPECTED_INCOME')]: month.expected,
      [this.translate.instant('PROPERTY_FINANCES.INCOME_RECEIVED')]: month.received,
      [this.translate.instant('PROPERTY_FINANCES.COLLECTION_RATE')]: month.rate,
      [this.translate.instant('PROPERTY_FINANCES.DIFFERENCE')]: month.expected - month.received
    }));

    this.exportData.emit({
      type: 'excel',
      data: exportData,
      filename: `analyse-revenus-mensuels-${this.selectedYear}`
    });
  }

  onExportMonthDetails(): void {
    const selectedMonth = this.getSelectedMonthData();
    if (!selectedMonth) return;

    const exportData = [{
      [this.translate.instant('PROPERTY_FINANCES.MONTH')]: selectedMonth.month,
      [this.translate.instant('PROPERTY_FINANCES.EXPECTED_INCOME')]: selectedMonth.expected,
      [this.translate.instant('PROPERTY_FINANCES.INCOME_RECEIVED')]: selectedMonth.received,
      [this.translate.instant('PROPERTY_FINANCES.RATE')]: selectedMonth.rate,
      [this.translate.instant('PROPERTY_FINANCES.PROFIT')]: selectedMonth.profit
    }];

    this.exportData.emit({
      type: 'excel',
      data: exportData,
      filename: `details-${selectedMonth.month.toLowerCase()}-${this.selectedYear}`
    });
  }

  // === MÉTHODES UTILITAIRES ===

  formatPrice(price: number | null | undefined): string {
    if (!price) return '0 FCFA';
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  formatPercentage(value: number | null | undefined): string {
    if (value === null || value === undefined || isNaN(value)) return '0.0%';
    return `${value.toFixed(1)}%`;
  }

  getMonthName(monthIndex: number): string {
    return monthName(monthIndex);
  }

  getMonthShortName(monthIndex: number): string {
    return monthName(monthIndex, 'short');
  }

  getCollectionRateColor(rate: number): string {
    if (rate >= 90) return 'text-green-600';
    if (rate >= 70) return 'text-yellow-600';
    return 'text-red-600';
  }

  getCollectionRateBackground(rate: number): string {
    if (rate >= 90) return 'bg-green-100';
    if (rate >= 70) return 'bg-yellow-100';
    return 'bg-red-100';
  }

  trackByMonth(_: number, month: MonthlyFinancialData): number {
    return month.monthIndex;
  }

  getTotalRevenue(): number {
    return Math.round(this.monthlyData.reduce((total, month) => total + month.received, 0) * 100) / 100;
  }

  getAverageMonthlyRevenue(): number {
    const monthsWithRevenue = this.monthlyData.filter(m => m.received > 0);
    if (monthsWithRevenue.length === 0) return 0;
    
    const totalRevenue = this.getTotalRevenue();
    return Math.round((totalRevenue / monthsWithRevenue.length) * 100) / 100;
  }

  getBestMonth(): string {
    if (this.monthlyData.length === 0) return 'N/A';

    const bestMonth = this.monthlyData.reduce((best, current) =>
      current.received > best.received ? current : best
    );

    return bestMonth.month;
  }
  
  getWorstMonth(): string {
    // FIX #F11 : filtrer sur expected > 0 pour inclure les mois impayés
    // (un mois avec expected > 0 et received = 0 est le pire mois, pas un mois futur)
    const monthsWithQuota = this.monthlyData.filter(m => m.expected > 0);
    if (monthsWithQuota.length === 0) return 'N/A';

    const worstMonth = monthsWithQuota.reduce((worst, current) =>
      current.rate < worst.rate ? current : worst
    );

    return worstMonth.month;
  }

  // Méthodes d'export
  exportToExcel(): void {
    const data = this.prepareExportData();
    this.exportData.emit({
      type: 'excel',
      data,
      filename: `analyse-revenus-mensuels-${this.selectedYear}.xlsx`
    });
  }

  exportToCSV(): void {
    const data = this.prepareExportData();
    this.exportData.emit({
      type: 'csv',
      data,
      filename: `analyse-revenus-mensuels-${this.selectedYear}.csv`
    });
  }

  private prepareExportData(): any[] {
    return this.monthlyData.map(month => ({
      [this.translate.instant('PROPERTY_FINANCES.MONTH')]: month.month,
      [this.translate.instant('PROPERTY_FINANCES.YEAR')]: this.selectedYear,
      [this.translate.instant('PROPERTY_FINANCES.TOTAL_INCOME')]: month.received,
      [this.translate.instant('PROPERTY_FINANCES.EXPECTED_INCOME')]: month.expected,
      [this.translate.instant('PROPERTY_FINANCES.COLLECTION_RATE_2')]: month.rate,
      [this.translate.instant('PROPERTY_FINANCES.PROFIT')]: month.profit
    }));
  }
}
