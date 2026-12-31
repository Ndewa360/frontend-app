import { ChangeDetectionStrategy, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ConfirmDeleteComponent, ConfirmDeleteDetail } from '../../../../../shared/components/confirm-delete/confirm-delete.component';
import { AdminCountry, AdminCurrency, CONTINENTS, GeographyQuery } from '../../../services/admin-geography.service';
import { GeographyList } from '../geography-list';
import { CityImportDialogComponent } from '../cities/city-import-dialog.component';
import { CountryCatalogDialogComponent } from './country-catalog-dialog.component';
import { CountryDialogComponent } from './country-dialog.component';

@Component({
  selector: 'app-countries-tab',
  standalone: true,
  imports: [
    NgIf, NgFor, DecimalPipe, FormsModule, TranslateModule, ConfirmDeleteComponent,
    CountryCatalogDialogComponent, CountryDialogComponent, CityImportDialogComponent,
  ],
  templateUrl: './countries-tab.component.html',
  styleUrls: ['../geography-tab.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountriesTabComponent extends GeographyList<AdminCountry> implements OnInit {
  protected readonly kind = 'countries' as const;

  @Output() showCities = new EventEmitter<string>();

  readonly continents = CONTINENTS;
  continent = '';
  currency = '';
  currencies: AdminCurrency[] = [];

  adding = false;
  importFor: AdminCountry | null = null;
  opened: { country: AdminCountry; editing: boolean } | null = null;

  override ngOnInit(): void {
    super.ngOnInit();
    this.loadCurrencies();
  }

  /** Devises du filtre et de la fenêtre de modification. */
  private loadCurrencies(): void {
    this.api.listAll<AdminCurrency>('currencies', { sortBy: 'code' }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (currencies) => {
        this.currencies = currencies;
        this.cdr.markForCheck();
      },
      error: () => undefined,
    });
  }

  protected extraFilters(): GeographyQuery {
    return { continent: this.continent, currency: this.currency };
  }

  protected override resetExtraFilters(): void {
    this.continent = '';
    this.currency = '';
  }

  protected needsConfirmation(country: AdminCountry): boolean {
    return country.propertyCount > 0 || country.cityCount > 0;
  }

  protected csvColumns(): Array<[string, (c: AdminCountry) => unknown]> {
    return [
      ['COL.COUNTRY', (c) => c.name],
      ['COL.CODE', (c) => c.code],
      ['FIELD.CONTINENT', (c) => this.continentLabel(c.continent)],
      ['FIELD.REGION', (c) => c.region],
      ['FIELD.CAPITAL', (c) => c.capital],
      ['COL.CURRENCY', (c) => c.currency],
      ['FIELD.PHONE_CODE', (c) => c.phoneCode?.replace('+', '')],
      ['FIELD.POPULATION', (c) => c.population],
      ['COL.CITIES', (c) => c.cityCount],
      ['COL.PROPERTIES', (c) => c.propertyCount],
      ['COL.USERS', (c) => c.userCount],
      ['COL.STATUS', (c) => this.statusLabel(c.isActive)],
    ];
  }

  continentLabel(continent?: string): string {
    return (CONTINENTS as readonly string[]).includes(continent || '')
      ? this.translate.instant(`ADMIN.REGIONS.${continent!.toUpperCase()}`)
      : continent || '—';
  }

  confirmDetails(country: AdminCountry): ConfirmDeleteDetail[] {
    return [
      { label: this.text('COL.CITIES'), value: country.cityCount },
      { label: this.text('COL.PROPERTIES'), value: country.propertyCount },
    ];
  }

  confirmNote(action: 'delete' | 'disable', country: AdminCountry): string {
    if (action === 'disable') return this.text('CONFIRM.DISABLE_COUNTRY_NOTE');
    if (country.propertyCount) return this.text('CONFIRM.BLOCKED_BY_PROPERTIES');
    return country.cityCount ? this.text('CONFIRM.DELETE_COUNTRY_NOTE') : '';
  }

  onAdded(names: string[]): void {
    this.adding = false;
    if (names.length) {
      this.toastr.success(this.text('TOAST.COUNTRIES_ADDED', { count: names.length, names: names.slice(0, 5).join(', ') + (names.length > 5 ? '…' : '') }));
    } else {
      this.toastr.info(this.text('TOAST.COUNTRIES_ALREADY'));
    }
    this.loadCurrencies();
    this.reload(true);
  }

  onSaved(country: AdminCountry): void {
    this.opened = null;
    this.done('UPDATED', country);
  }

  onImported(): void {
    this.importFor = null;
    this.reload(true);
  }
}
