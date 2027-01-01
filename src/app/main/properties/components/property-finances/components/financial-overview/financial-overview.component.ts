import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { monthName } from 'src/app/shared/utils/local-date';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { Component, Input, Output, EventEmitter, OnInit, OnChanges, SimpleChanges, OnDestroy } from '@angular/core';
import { Store } from '@ngxs/store';
import { takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { ExportData } from '../../property-finances.component';
import { PropertyFinancialManagerService, PropertyFinancialMetrics, MonthlyFinancialData } from 'src/app/main/properties/services/property-financial-manager.service';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { NgClass, NgFor, NgIf } from '@angular/common';

@Component({
  selector: 'app-financial-overview',
  templateUrl: './financial-overview.component.html',
  styleUrls: ['./financial-overview.component.scss'],
  standalone: true,
  imports: [NgClass, ExtendedModule, NgFor, NgIf, TranslatePipe]
})
export class FinancialOverviewComponent implements OnInit, OnChanges, OnDestroy {
  @Input() selectedYear: number = new Date().getFullYear();
  @Input() propertyId: string = '';
  @Input() isLoading: boolean = false;

  @Output() exportData = new EventEmitter<ExportData>();

  propertyMetrics: PropertyFinancialMetrics | null = null;
  monthlyData: MonthlyFinancialData[] = [];
  private destroy$ = new Subject<void>();

  // Exposer Math pour le template
  Math = Math;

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
      this.resetMetrics();
      return;
    }

    // Le parent (PropertyFinancesComponent) dispatche déjà FetchStaticByPropertyIdAndYear.
    // On s'abonne uniquement au store sans re-dispatcher pour éviter le double appel API.
    this.propertyFinancialManager.loadPropertyFinancialData(this.propertyId, this.selectedYear)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (backendData) => {
          if (backendData && backendData.length > 0) {
            this.propertyMetrics = this.propertyFinancialManager.extractPropertyMetrics(backendData[0]);
            this.monthlyData = this.propertyFinancialManager.extractMonthlyData(backendData[0]);
          } else {
            this.resetMetrics();
          }
        },
        error: (error) => {
          this.resetMetrics();
        }
      });
  }

  private resetMetrics(): void {
    this.propertyMetrics = null;
    this.monthlyData = [];
  }

  getFinancialHealthScore(): number {
    if (!this.propertyMetrics) return 0;
    
    const collectionWeight = 0.5;
    const occupancyWeight = 0.5;
    
    const collectionScore = Math.min(this.propertyMetrics.collectionRate, 100);
    const occupancyScore = Math.min(this.propertyMetrics.occupancyRate, 100);
    
    return Math.round(
      (collectionScore * collectionWeight) +
      (occupancyScore * occupancyWeight)
    );
  }
  
  getHealthScoreLabel(score: number): string {
    if (score >= 80) return this.translate.instant('PROPERTY_FINANCES.EXCELLENT');
    if (score >= 60) return this.translate.instant('PROPERTY_FINANCES.GOOD');
    if (score >= 40) return this.translate.instant('PROPERTY_FINANCES.AVERAGE');
    return 'Faible';
  }
  
  getHealthScoreColor(score: number): string {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-blue-600';
    if (score >= 40) return 'text-yellow-600';
    return 'text-red-600';
  }

  onExportOverview(): void {
    if (!this.propertyMetrics) return;
    
    const exportData = [
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.TOTAL_INCOME_RECEIVED'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPrice(this.propertyMetrics.totalRevenue), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.totalRevenue },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.EXPECTED_INCOME'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPrice(this.propertyMetrics.totalExpected), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.totalExpected },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.COLLECTION_RATE'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPercentage(this.propertyMetrics.collectionRate), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.collectionRate },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.TOTAL_NUMBER_OF_UNITS'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.propertyMetrics.totalRooms, [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.totalRooms },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.OCCUPIED_UNITS'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.propertyMetrics.occupiedRooms, [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.occupiedRooms },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.OCCUPANCY_RATE'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPercentage(this.propertyMetrics.occupancyRate), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.occupancyRate },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.AVERAGE_RENT'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPrice(this.propertyMetrics.averageRent), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.averageRent },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.TOTAL_ADVANCES'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPrice(this.propertyMetrics.totalAdvances), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.totalAdvances },
      { [this.translate.instant('PROPERTY_FINANCES.METRIC')]: this.translate.instant('PROPERTY_FINANCES.TOTAL_ARREARS'), [this.translate.instant('PROPERTY_FINANCES.VALUE')]: this.formatPrice(this.propertyMetrics.totalDebts), [this.translate.instant('PROPERTY_FINANCES.NUMERIC_VALUE')]: this.propertyMetrics.totalDebts }
    ];

    this.exportData.emit({
      type: 'excel',
      data: exportData,
      filename: `vue-ensemble-financiere-${this.selectedYear}`
    });
  }

  onExportMonthlyData(): void {
    const exportData = this.monthlyData.map(month => ({
      [this.translate.instant('PROPERTY_FINANCES.MONTH')]: month.month,
      [this.translate.instant('PROPERTY_FINANCES.EXPECTED_INCOME')]: month.expected,
      [this.translate.instant('PROPERTY_FINANCES.INCOME_RECEIVED')]: month.received,
      [this.translate.instant('PROPERTY_FINANCES.COLLECTION_RATE')]: month.rate
    }));

    this.exportData.emit({
      type: 'excel',
      data: exportData,
      filename: `donnees-mensuelles-${this.selectedYear}`
    });
  }

  formatPrice(price: number | null | undefined): string {
    if (price === null || price === undefined || isNaN(price as number)) return '0 FCFA';
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }
  
  // Getters pour le template
  get totalRevenue(): number { return this.propertyMetrics?.totalRevenue ?? 0; }
  get totalExpected(): number { return this.propertyMetrics?.totalExpected ?? 0; }
  get collectionRate(): number { return this.propertyMetrics?.collectionRate ?? 0; }
  get totalRooms(): number { return this.propertyMetrics?.totalRooms ?? 0; }
  get occupiedRooms(): number { return this.propertyMetrics?.occupiedRooms ?? 0; }
  get occupancyRate(): number { return this.propertyMetrics?.occupancyRate ?? 0; }
  get averageRent(): number { return this.propertyMetrics?.averageRent ?? 0; }
  // ✅ Cautions réelles depuis cautionsAnalysis.summary.totalCautionsReceived
  get totalDeposits(): number { return this.propertyMetrics?.totalDeposits ?? 0; }
  // ✅ Manque à gagner = attendu - reçu (toujours >= 0)
  get shortfall(): number { return Math.max(0, this.totalExpected - this.totalRevenue); }

  get metrics() {
    return {
      // --- Revenus de l'année (onglet Revenus) ---
      totalRevenue:   this.totalRevenue,
      totalExpected:  this.totalExpected,
      collectionRate: this.collectionRate,
      // --- Projection cumul sur l'année (tous les autres onglets) ---
      totalCoveredInYear:  this.propertyMetrics?.totalCoveredInYear  ?? 0,
      totalPaidAllTime:    this.propertyMetrics?.totalPaidAllTime    ?? 0,
      expectedSinceEntry:  this.propertyMetrics?.expectedSinceEntry  ?? 0,
      realCollectionRate:  this.propertyMetrics?.realCollectionRate  ?? 0,
      realCollectionRateCapped: Math.min(this.propertyMetrics?.realCollectionRate ?? 0, 100),
      totalDebts:    this.propertyMetrics?.totalDebts    ?? 0,
      totalAdvances: this.propertyMetrics?.totalAdvances ?? 0,
      realShortfall: Math.max(0, (this.propertyMetrics?.expectedSinceEntry ?? 0) - (this.propertyMetrics?.totalPaidAllTime ?? 0)),
      yearShortfall: Math.max(0, (this.propertyMetrics?.totalExpected ?? 0) - (this.propertyMetrics?.totalCoveredInYear ?? 0)),
      // --- Occupation ---
      totalRooms:    this.totalRooms,
      occupiedRooms: this.occupiedRooms,
      occupancyRate: this.occupancyRate,
      averageRent:   this.averageRent,
      // --- Cautions ---
      totalDeposits: this.totalDeposits,
      // --- Compatibilité barres de progression ---
      collectionRateCapped: Math.min(this.collectionRate, 100),
      occupancyRateCapped:  Math.min(this.occupancyRate,  100),
      // --- Manque à gagner année (onglet Revenus) ---
      shortfall: this.shortfall
    };
  }

  formatPercentage(value: number): string {
    return `${value.toFixed(1)}%`;
  }

  getMonthName(monthIndex: number): string {
    return monthName(monthIndex);
  }

  getMetricIcon(metric: string): string {
    switch (metric) {
    case 'revenue': return 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1';
    case 'collection': return 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z';
    case 'occupancy': return 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4';
    case 'average': return 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6';
    default: return 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z';
    }
  }

  getMetricColor(metric: string): string {
    switch (metric) {
    case 'revenue': return 'bg-green-100 text-green-800';
    case 'collection': return 'bg-blue-100 text-blue-800';
    case 'occupancy': return 'bg-purple-100 text-purple-800';
    case 'average': return 'bg-orange-100 text-orange-800';
    default: return 'bg-gray-100 text-gray-800';
    }
  }
}