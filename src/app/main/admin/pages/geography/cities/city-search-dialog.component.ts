import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EMPTY, merge, Subject } from 'rxjs';
import { catchError, debounceTime, finalize, map, switchMap } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../components/admin-dialog/admin-dialog.component';
import { AdminCity, AdminCountry, AdminGeographyService, GeonamesCity } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';

/** Ajout de villes à partir de GeoNames, une ou plusieurs à la suite. */
@Component({
  selector: 'app-city-search-dialog',
  standalone: true,
  imports: [NgIf, NgFor, DecimalPipe, FormsModule, TranslateModule, AdminDialogComponent],
  templateUrl: './city-search-dialog.component.html',
  styleUrls: ['../geography-dialogs.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CitySearchDialogComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  @Input() countries: AdminCountry[] = [];
  @Input() countryId = '';
  /** Fermeture, avec le nombre de villes ajoutées. */
  @Output() closed = new EventEmitter<number>();
  /** L'administrateur préfère saisir la ville lui-même. */
  @Output() manual = new EventEmitter<void>();

  name = '';
  activate = true;
  cities: GeonamesCity[] = [];
  total = 0;
  loading = false;
  error = '';
  addError = '';
  adding = 0;
  addedCount = 0;

  private readonly typed$ = new Subject<void>();
  private readonly search$ = new Subject<number>();

  ngOnInit(): void {
    if (!this.countryId && this.countries.length === 1) this.countryId = this.countries[0]._id;
    merge(this.search$, this.typed$.pipe(debounceTime(450), map(() => 0))).pipe(
      switchMap((startRow) => {
        if (!this.countryId) return EMPTY;
        this.loading = true;
        this.error = '';
        if (!startRow) this.cities = [];
        this.cdr.markForCheck();
        return this.api.searchGeonames(this.countryId, this.name.trim(), startRow).pipe(
          map((result) => ({ ...result, startRow })),
          catchError((error) => {
            this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.CITY_SEARCH.ERROR'));
            this.loading = false;
            this.cdr.markForCheck();
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ cities, total, startRow }) => {
      this.cities = startRow ? this.cities.concat(cities) : cities;
      this.total = total;
      this.loading = false;
      this.cdr.markForCheck();
    });
    this.search();
  }

  onType(): void {
    this.typed$.next();
  }

  search(): void {
    this.search$.next(0);
  }

  more(): void {
    this.search$.next(this.cities.length);
  }

  add(city: GeonamesCity): void {
    this.adding = city.geonameId;
    this.addError = '';
    this.api.create<AdminCity>('cities', {
      name: city.name, countryId: this.countryId, region: city.region || '', population: city.population || 0,
      coordinates: { latitude: city.latitude, longitude: city.longitude },
      ...(city.timezone ? { timezone: city.timezone } : {}),
      ...(city.elevation ? { elevation: city.elevation } : {}),
      isCapital: city.isCapital, isActive: this.activate,
    }).pipe(
      finalize(() => { this.adding = 0; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        city.added = true;
        this.addedCount++;
      },
      error: (error) => (this.addError = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.SAVE_ERROR'))),
    });
  }

  trackByCity(_: number, city: GeonamesCity): number {
    return city.geonameId;
  }
}
