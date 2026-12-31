import { ChangeDetectionStrategy, Component, Input, OnChanges, OnInit, SimpleChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ConfirmDeleteComponent, ConfirmDeleteDetail } from '../../../../../shared/components/confirm-delete/confirm-delete.component';
import { AdminCity, AdminCountry, GeographyQuery } from '../../../services/admin-geography.service';
import { GeographyList } from '../geography-list';
import { CityDialogComponent } from './city-dialog.component';
import { CityImportDialogComponent } from './city-import-dialog.component';
import { CitySearchDialogComponent } from './city-search-dialog.component';

@Component({
  selector: 'app-cities-tab',
  standalone: true,
  imports: [
    NgIf, NgFor, DecimalPipe, FormsModule, TranslateModule, ConfirmDeleteComponent,
    CityDialogComponent, CityImportDialogComponent, CitySearchDialogComponent,
  ],
  templateUrl: './cities-tab.component.html',
  styleUrls: ['../geography-tab.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CitiesTabComponent extends GeographyList<AdminCity> implements OnInit, OnChanges {
  protected readonly kind = 'cities' as const;

  /** Pays affiché au départ (lien depuis l'onglet Pays). */
  @Input() countryId = '';

  countries: AdminCountry[] = [];
  searching = false;
  importing = false;
  /** Saisie d'une ville : fiche, modification, ou création si `city` est absente. */
  form: { city: AdminCity | null; editing: boolean } | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['countryId'] && !changes['countryId'].firstChange) this.onFilter();
  }

  override ngOnInit(): void {
    super.ngOnInit();
    this.api.listAll<AdminCountry>('countries', { sortBy: 'name' }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (countries) => { this.countries = countries; this.cdr.markForCheck(); },
      error: () => undefined,
    });
  }

  protected extraFilters(): GeographyQuery {
    return { countryId: this.countryId };
  }

  protected override resetExtraFilters(): void {
    this.countryId = '';
  }

  protected needsConfirmation(city: AdminCity): boolean {
    return city.propertyCount > 0;
  }

  protected csvColumns(): Array<[string, (c: AdminCity) => unknown]> {
    return [
      ['COL.CITY', (c) => c.name],
      ['COL.COUNTRY', (c) => c.country?.name],
      ['FIELD.REGION', (c) => c.region],
      ['FIELD.POPULATION', (c) => c.population],
      ['FIELD.LATITUDE', (c) => c.coordinates?.latitude],
      ['FIELD.LONGITUDE', (c) => c.coordinates?.longitude],
      ['CAPITAL_CITY', (c) => this.yesNo(c.isCapital)],
      ['COL.PROPERTIES', (c) => c.propertyCount],
      ['COL.STATUS', (c) => this.statusLabel(c.isActive)],
    ];
  }

  confirmDetails(city: AdminCity): ConfirmDeleteDetail[] {
    return [
      { label: this.text('COL.COUNTRY'), value: city.country?.name },
      { label: this.text('COL.PROPERTIES'), value: city.propertyCount },
    ];
  }

  confirmNote(action: 'delete' | 'disable', city: AdminCity): string {
    if (action === 'disable') return this.text('CONFIRM.DISABLE_CITY_NOTE');
    return city.propertyCount ? this.text('CONFIRM.BLOCKED_BY_PROPERTIES') : '';
  }

  onSaved(city: AdminCity): void {
    const created = !this.form?.city;
    this.form = null;
    this.done(created ? 'ADDED' : 'UPDATED', city);
  }

  onSearchClosed(added: number): void {
    this.searching = false;
    if (added) this.reload(true);
  }

  onImported(): void {
    this.importing = false;
    this.reload(true);
  }

  openManual(): void {
    this.searching = false;
    this.form = { city: null, editing: true };
  }
}
