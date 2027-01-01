import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { withLeaseRents } from 'src/app/shared/utils/lease-rent';
import { Component, Input, Output, EventEmitter, OnChanges } from '@angular/core';
import { PropertyModel, RoomModel, LocataireModel, LocationModel } from 'src/app/shared/store';
import { PropertyMetrics, FinancialSummary, PropertyMetricsService } from '../../services/property-metrics.service';
import { HistoryItem } from '../../services/property-data.service';
import { PropertyDetailsTranslationService } from '../../services/property-details-translation.service';
import { TranslationService } from 'src/app/shared/services/localization/translation.service';
import { PropertyAccessService } from 'src/app/shared/services/property-access.service';
import { TranslatePipe } from '@ngx-translate/core';
import { NgIf, NgFor, LowerCasePipe, DatePipe } from '@angular/common';

@Component({
  selector: 'app-property-overview',
  templateUrl: './property-overview.component.html',
  styleUrls: ['./property-overview.component.scss'],
  standalone: true,
  imports: [NgIf, NgFor, LowerCasePipe, DatePipe, TranslatePipe]
})
export class PropertyOverviewComponent implements OnChanges {
  @Input() property: PropertyModel | null = null;
  @Input() propertyId: string | null = null;
  @Input() units: RoomModel[] = [];
  @Input() tenants: LocataireModel[] = [];
  @Input() locations: LocationModel[] = [];
  @Input() history: HistoryItem[] = [];
  @Input() loading: boolean = false;

  @Output() quickAction = new EventEmitter<string>();

  metrics: PropertyMetrics | null = null;
  financialSummary: FinancialSummary | null = null;
  /** Clés de traduction des équipements du bien et de ses unités. */
  amenities: string[] = [];
  activeTenants = 0;

  /** Unités au loyer réellement dû par leur locataire. */
  private leasedUnits: RoomModel[] = [];

  // Propriété Math pour les templates
  Math = Math;

  constructor(
    private propertyMetricsService: PropertyMetricsService,
    private translationService: PropertyDetailsTranslationService,
    private translate: TranslationService,
    public propertyAccessService: PropertyAccessService
  ) { }

  ngOnChanges(): void {
    this.leasedUnits = withLeaseRents(this.units, this.locations);
    this.initializeData();
  }

  private initializeData(): void {
    if (!this.property) return;
    this.metrics = this.propertyMetricsService.calculatePropertyMetrics(this.property, this.leasedUnits, this.history ?? []);
    this.financialSummary = this.propertyMetricsService.calculateFinancialSummary(this.metrics, this.property);
    // Locataires qui occupent une unité aujourd'hui, et non tous ceux enregistrés
    this.activeTenants = new Set((this.locations || []).filter((l) => l.isRunning).map((l) => String(l.locataire))).size;
    this.amenities = this.listAmenities();
  }

  private listAmenities(): string[] {
    const p = this.property;
    const units = this.units || [];
    const all: [string, boolean][] = [
      ['CLOSURE', !!p?.hasClosure], ['ELEVATOR', !!p?.hasElevator], ['INTERNET', !!p?.hasInternet], ['GENERATOR', !!p?.hasGenerator],
      ['GARDEN', !!p?.hasGarden], ['POOL', !!p?.hasPool], ['GYM', !!p?.hasGym],
      ['KITCHENS', units.some((unit) => unit.specifity?.hasKitchen)], ['PRIVATE_SHOWERS', units.some((unit) => unit.specifity?.isInternalShower)]
    ];
    return all.filter(([, present]) => present).map(([key]) => `PROPERTY_OVERVIEW.AMENITIES.${key}`);
  }

  private get notProvided(): string {
    return this.translate.instant('PROPERTY_OVERVIEW.NOT_PROVIDED');
  }

  getPropertyType(): string {
    return this.property?.propertyType ? this.translate.instant(`PROPERTY_TYPES.${this.property.propertyType}`) : this.notProvided;
  }

  /** Âge du bâtiment, connu seulement si l'année de construction est renseignée. */
  getPropertyAge(): string {
    if (!this.property?.buildingYear) return this.notProvided;
    const age = Math.max(0, new Date().getFullYear() - this.property.buildingYear);
    return age === 0 ? this.translate.instant('PROPERTY_OVERVIEW.NEW_BUILDING') : this.translate.instant('PROPERTY_OVERVIEW.YEARS', { count: age });
  }

  getCurrentDate(): Date {
    return new Date();
  }

  getPropertyStatus(): string {
    const occupancyRate = this.metrics?.occupancyRate || 0;
    const key = occupancyRate >= 90 ? 'EXCELLENT' : occupancyRate >= 75 ? 'GOOD' : occupancyRate >= 50 ? 'AVERAGE' : 'TO_IMPROVE';
    return this.translate.instant(`PROPERTY_DETAILS.OVERVIEW.HARD_CODED_TEXTS.${key}`);
  }

  getTotalUnitsCount(): number {
    return this.metrics?.totalUnits || 0;
  }

  // ── Helpers pour les blocs empty-state ────────────────────────────────────

  /** true si aucune unité n'existe → afficher le bloc "Ajouter une unité" */
  get showNoUnitsBlock(): boolean {
    return (this.units || []).length === 0;
  }

  /** true si des unités existent mais aucun locataire → afficher le bloc "Ajouter un locataire" */
  get showNoTenantsBlock(): boolean {
    return (this.units || []).length > 0 && (this.tenants || []).length === 0;
  }

  /** true si unités + locataires existent mais aucun contrat actif → afficher le bloc "Assigner" */
  get showNoLocationsBlock(): boolean {
    const hasUnits   = (this.units   || []).length > 0;
    const hasTenants = (this.tenants || []).length > 0;
    const hasActiveLocation = (this.locations || []).some(loc => loc.isRunning);
    return hasUnits && hasTenants && !hasActiveLocation;
  }

  /** true si au moins un bloc empty-state est actif → masquer le dashboard */
  get showEmptyState(): boolean {
    return this.showNoUnitsBlock || this.showNoTenantsBlock || this.showNoLocationsBlock;
  }

  getYieldStatus(): string {
    const yield_ = this.financialSummary?.annualYield ?? 0;
    if (yield_ >= 8) return this.translate.instant('PROPERTY_DETAILS.OVERVIEW.HARD_CODED_TEXTS.EXCELLENT_YIELD');
    if (yield_ >= 6) return this.translate.instant('PROPERTY_DETAILS.OVERVIEW.HARD_CODED_TEXTS.GOOD_YIELD');
    if (yield_ >= 4) return this.translate.instant('PROPERTY_DETAILS.OVERVIEW.HARD_CODED_TEXTS.CORRECT_YIELD');
    return this.translate.instant('PROPERTY_DETAILS.OVERVIEW.HARD_CODED_TEXTS.LOW_YIELD');
  }

  getRentRange(): { min: number; max: number } {
    return this.propertyMetricsService.getRentRange(this.leasedUnits);
  }


  formatPrice(price: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  formatPercentage(value: number): string {
    return `${value}%`;
  }

  formatDate(date: Date | string | undefined): string {

    if (!date) return this.translate.instant('PROPERTY_OVERVIEW.NOT_PROVIDED');

    try {
      const dateObj = typeof date === 'string' ? new Date(date) : date;
      return new Intl.DateTimeFormat(appLocale(), {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }).format(dateObj);
    } catch (error) {
      return this.translate.instant('ERRORS.INVALID_DATE');
    }
  }

  // Méthodes pour les actions rapides
  onQuickAction(actionType: string): void {
    this.quickAction.emit(actionType);
  }

  onEditProperty()
  {
    this.quickAction.emit('edit_property');
  }

  getConditionLabel(condition: string): string {
    const conditionLabels = this.translationService.getConditionLabels();
    const translationKey = conditionLabels[condition];
    return translationKey ? this.translationService.instant(translationKey) : condition;
  }

  getFurnishingLabel(status: string): string {
    const furnishingLabels = this.translationService.getFurnishingLabels();
    const translationKey = furnishingLabels[status];
    return translationKey ? this.translationService.instant(translationKey) : status;
  }

}
