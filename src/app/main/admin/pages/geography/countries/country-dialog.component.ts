import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../components/admin-dialog/admin-dialog.component';
import { AdminAccessService } from '../../../services/admin-access.service';
import { AdminCity, AdminCountry, AdminCurrency, AdminGeographyService, CONTINENTS } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';
import { completeCoordinates, toCoordinates } from '../coordinates';

const TIMEZONES = [
  'UTC-10', 'UTC-9', 'UTC-8', 'UTC-7', 'UTC-6', 'UTC-5', 'UTC-4', 'UTC-3', 'UTC-2', 'UTC-1', 'UTC', 'UTC+1', 'UTC+2', 'UTC+3',
  'UTC+4', 'UTC+5', 'UTC+5:30', 'UTC+6', 'UTC+7', 'UTC+8', 'UTC+9', 'UTC+10', 'UTC+11', 'UTC+12',
];

/** Fiche d'un pays, avec passage à la modification. */
@Component({
  selector: 'app-country-dialog',
  standalone: true,
  imports: [NgIf, NgFor, DatePipe, DecimalPipe, ReactiveFormsModule, TranslateModule, AdminDialogComponent],
  templateUrl: './country-dialog.component.html',
  styleUrls: ['../geography-dialogs.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountryDialogComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  @Input({ required: true }) country!: AdminCountry;
  @Input() editing = false;
  @Input() currencies: AdminCurrency[] = [];
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<AdminCountry>();
  @Output() showCities = new EventEmitter<void>();

  readonly canManage = inject(AdminAccessService).can('geography.manage');
  readonly timezones = TIMEZONES;
  continents: string[] = [...CONTINENTS];
  cities: AdminCity[] | null = null;
  saving = false;
  completing = false;
  completed = false;
  error = '';

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    capital: [''],
    continent: [''],
    region: [''],
    currency: ['', Validators.required],
    phoneCode: ['', Validators.pattern(/^\+?[0-9 -]{1,10}$/)],
    timezone: [''],
    languages: [''],
    population: [0, Validators.min(0)],
    area: [0, Validators.min(0)],
    latitude: [null as number | null, [Validators.min(-90), Validators.max(90)]],
    longitude: [null as number | null, [Validators.min(-180), Validators.max(180)]],
  }, { validators: completeCoordinates });

  ngOnInit(): void {
    const c = this.country;
    // Une ancienne valeur (« America ») reste proposée : enregistrer ne doit pas l'effacer.
    if (c.continent && !this.continents.includes(c.continent)) this.continents.push(c.continent);
    this.form.setValue({
      name: c.name, capital: c.capital || '', continent: c.continent || '', region: c.region || '',
      currency: c.currency || '', phoneCode: c.phoneCode || '', timezone: c.timezone || '',
      languages: c.languages.join(', '), population: c.population, area: c.area,
      latitude: c.coordinates?.latitude ?? null, longitude: c.coordinates?.longitude ?? null,
    });
    if (!this.editing) this.loadCities();
  }

  private loadCities(): void {
    this.api.list<AdminCity>('cities', { countryId: this.country._id, sortBy: 'population', sortOrder: 'desc', limit: 12 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => { this.cities = page.rows; this.cdr.markForCheck(); },
        error: () => { this.cities = []; this.cdr.markForCheck(); },
      });
  }

  continentLabel(continent?: string): string {
    return (CONTINENTS as readonly string[]).includes(continent || '')
      ? this.translate.instant(`ADMIN.REGIONS.${continent!.toUpperCase()}`)
      : continent || '—';
  }

  get unknownCurrency(): boolean {
    const code = this.form.controls.currency.value;
    return !!code && !this.currencies.some((c) => c.code === code);
  }

  /** Reprend les informations du service externe ; rien n'est enregistré avant « Enregistrer ». */
  complete(): void {
    this.completing = true;
    this.error = '';
    this.api.catalog().pipe(
      finalize(() => { this.completing = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ countries }) => {
        const found = countries.find((c) => c.iso2 === this.country.code);
        if (!found) {
          this.error = this.translate.instant('ADMIN.GEOGRAPHY.CATALOG.NOT_FOUND');
          return;
        }
        const knownCurrency = this.currencies.some((c) => c.code === found.currency.code);
        this.form.patchValue({
          capital: found.capital, continent: found.continent, region: found.region, phoneCode: found.phoneCode,
          timezone: found.timezone, languages: found.languages.join(', '), population: found.population, area: found.area,
          latitude: found.latitude, longitude: found.longitude,
          ...(knownCurrency ? { currency: found.currency.code } : {}),
        });
        this.completed = true;
      },
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.CATALOG.ERROR'))),
    });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { latitude, longitude, languages, population, area, name, ...rest } = this.form.getRawValue();
    this.saving = true;
    this.error = '';
    this.api.update<AdminCountry>('countries', this.country._id, {
      ...rest,
      name: name.trim(),
      languages: languages.split(',').map((l) => l.trim()).filter(Boolean),
      population: population || 0,
      area: area || 0,
      ...toCoordinates(latitude, longitude),
    }).pipe(
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (country) => this.saved.emit(country),
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.SAVE_ERROR'))),
    });
  }
}
