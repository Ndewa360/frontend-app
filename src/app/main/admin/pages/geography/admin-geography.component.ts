import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { AdminGeographyService, GeographyKind, GeographyStats } from '../../services/admin-geography.service';
import { CountriesTabComponent } from './countries/countries-tab.component';
import { CitiesTabComponent } from './cities/cities-tab.component';
import { CurrenciesTabComponent } from './currencies/currencies-tab.component';

const TABS: GeographyKind[] = ['countries', 'cities', 'currencies'];

/** Pays, villes et devises proposés dans l'application. */
@Component({
  selector: 'app-admin-geography',
  standalone: true,
  imports: [NgIf, NgFor, DecimalPipe, TranslateModule, CountriesTabComponent, CitiesTabComponent, CurrenciesTabComponent],
  templateUrl: './admin-geography.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminGeographyComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly tabs = TABS;
  readonly icons: Record<GeographyKind, string> = {
    countries: 'fas fa-flag',
    cities: 'fas fa-city',
    currencies: 'fas fa-coins',
  };
  tab: GeographyKind = 'countries';
  /** Pays choisi dans l'onglet Pays, dont on veut voir les villes. */
  countryId = '';
  stats: GeographyStats | null = null;

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const tab = params.get('tab') as GeographyKind;
      this.tab = TABS.includes(tab) ? tab : 'countries';
      this.countryId = params.get('country') || '';
      this.cdr.markForCheck();
    });
    this.loadStats();
  }

  /** L'onglet reste dans l'adresse : un rechargement ou un retour arrière le retrouve. */
  open(tab: GeographyKind, country?: string): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab, country: country || null } });
  }

  onTabKey(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = (index + step + TABS.length) % TABS.length;
    this.open(TABS[next]);
    ((event.currentTarget as HTMLElement).parentElement?.children[next] as HTMLElement)?.focus();
  }

  loadStats(): void {
    this.api.stats().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (stats) => {
        this.stats = stats;
        this.cdr.markForCheck();
      },
      // Les listes affichent leur propre erreur ; les chiffres restent simplement absents.
      error: () => undefined,
    });
  }
}
