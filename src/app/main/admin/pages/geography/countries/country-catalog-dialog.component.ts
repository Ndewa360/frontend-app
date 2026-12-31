import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { from } from 'rxjs';
import { concatMap, finalize, reduce } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../components/admin-dialog/admin-dialog.component';
import { AdminGeographyService, CatalogCountry, CONTINENTS, CountryCatalog } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';

/** Nombre de pays accepté par le serveur en un envoi. */
const BATCH = 100;

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Choix de pays dans la liste du service externe. */
@Component({
  selector: 'app-country-catalog-dialog',
  standalone: true,
  imports: [NgIf, NgFor, DatePipe, FormsModule, TranslateModule, AdminDialogComponent],
  templateUrl: './country-catalog-dialog.component.html',
  styleUrls: ['../geography-dialogs.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountryCatalogDialogComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  @Output() closed = new EventEmitter<void>();
  /** Noms des pays réellement ajoutés. */
  @Output() added = new EventEmitter<string[]>();

  readonly continents = CONTINENTS;
  catalog: CountryCatalog | null = null;
  visible: CatalogCountry[] = [];
  readonly selected = new Set<string>();
  search = '';
  continent = '';
  loading = false;
  saving = false;
  error = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.api.catalog().pipe(
      finalize(() => { this.loading = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (catalog) => {
        catalog.countries.sort((a, b) => this.nameOf(a).localeCompare(this.nameOf(b)));
        this.catalog = catalog;
        this.filter();
      },
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.CATALOG.ERROR'))),
    });
  }

  nameOf(country: CatalogCountry): string {
    return this.translate.currentLang === 'en' ? country.nameEn : country.name;
  }

  filter(): void {
    const term = plain(this.search.trim());
    this.visible = (this.catalog?.countries || []).filter((c) =>
      (!this.continent || c.continent === this.continent)
      && (!term || plain(`${c.name} ${c.nameEn} ${c.iso2} ${c.iso3} ${c.capital} ${c.currency.code} ${c.phoneCode}`).includes(term)));
  }

  toggle(country: CatalogCountry): void {
    if (country.status !== 'available') return;
    if (!this.selected.delete(country.iso2)) this.selected.add(country.iso2);
  }

  get selectable(): CatalogCountry[] {
    return this.visible.filter((c) => c.status === 'available');
  }

  get allSelected(): boolean {
    const countries = this.selectable;
    return countries.length > 0 && countries.every((c) => this.selected.has(c.iso2));
  }

  toggleAll(): void {
    const select = !this.allSelected;
    this.selectable.forEach((c) => (select ? this.selected.add(c.iso2) : this.selected.delete(c.iso2)));
  }

  save(): void {
    const codes = [...this.selected];
    const batches = Array.from({ length: Math.ceil(codes.length / BATCH) }, (_, i) => codes.slice(i * BATCH, (i + 1) * BATCH));
    this.saving = true;
    this.error = '';
    from(batches).pipe(
      concatMap((batch) => this.api.addCountries(batch)),
      reduce((names, result) => names.concat(result.added), [] as string[]),
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (names) => this.added.emit(names),
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.SAVE_ERROR'))),
    });
  }

  trackByCode(_: number, country: CatalogCountry): string {
    return country.iso2;
  }
}
