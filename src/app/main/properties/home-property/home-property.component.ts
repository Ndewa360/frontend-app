import { Component, ViewEncapsulation, OnInit, OnDestroy } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Store, Select } from '@ngxs/store';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AddPropertyComponent } from '../add-property/add-property.component';
import { PropertyState, PropertyAction } from 'src/app/shared/store';
import { PropertyModel } from 'src/app/shared/store/properties/property.model';
import { LoadingStateService, LoadingState } from 'src/app/shared/services/loading-state.service';
import { DataDrivenLoaderService } from 'src/app/shared/services/data-driven-loader.service';
import { PropertyManagerState, PropertyManagerAction, ManagedPropertyItem } from 'src/app/shared/store/property-manager';
import { Router } from '@angular/router';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { ModernFinancialDashboardComponent } from '../components/modern-financial-dashboard/modern-financial-dashboard.component';
import { ListPropertyComponent } from '../list-property/list-property.component';
import { NgIf } from '@angular/common';
import { LoadingOverlayComponent } from '../../../shared/components/loading-overlay/loading-overlay.component';

type ViewType = 'properties' | 'dashboard';

@Component({
  selector: 'home-property',
  templateUrl: './home-property.component.html',
  styleUrls: ['./home-property.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [LoadingOverlayComponent, NgIf, ListPropertyComponent, ModernFinancialDashboardComponent, TranslatePipe]
})
export class HomePropertyComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private addPropertyDialogRef: MatDialogRef<AddPropertyComponent> | null = null;

  // Gestion des vues
  currentView: ViewType = 'properties';

  // Données
  propertyCount = 0;
  /** Biens confiés par d'autres propriétaires (gérant). */
  managedCount = 0;
  managedLoading = false;
  isLoading = false;

  @Select(PropertyState.selectStateProperties)
    properties$!: Observable<PropertyModel[]>;

  @Select(PropertyState.selectStateLoading)
    loading$!: Observable<boolean>;

  // État de chargement global
  globalLoadingState$: Observable<LoadingState>;

  @Select(PropertyManagerState.selectManagedProperties)
    managedProperties$!: Observable<ManagedPropertyItem[]>;

  constructor(
    private dialog: MatDialog,
    private _store: Store,
    private loadingStateService: LoadingStateService,
    private dataDrivenLoader: DataDrivenLoaderService,
    private translate: TranslateService,
    private router: Router,
    private languageUrlService: LanguageUrlService
  ) { }

  ngOnInit(): void {
    this.globalLoadingState$ = this.loadingStateService.getGlobalLoadingState();

    this.properties$
      .pipe(takeUntil(this.destroy$))
      .subscribe(properties => {
        this.propertyCount = properties ? properties.length : 0;
      });

    // Biens confiés : ils n'étaient chargés que par la liste, qui ne s'affiche
    // pas tant qu'aucun bien n'est connu. Un gérant sans bien à lui restait
    // devant « Ajoutez votre premier bien ».
    this.managedLoading = true;
    this._store.dispatch(new PropertyManagerAction.LoadMyAssignments())
      .pipe(takeUntil(this.destroy$))
      .subscribe({ complete: () => this.managedLoading = false, error: () => this.managedLoading = false });

    this.managedProperties$
      .pipe(takeUntil(this.destroy$))
      .subscribe(managed => this.managedCount = managed?.length ?? 0);

    this.loading$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => {
        this.isLoading = loading;
      });
  }

  ngOnDestroy(): void {
    // Fermer la dialog si elle est ouverte
    if (this.addPropertyDialogRef) {
      this.addPropertyDialogRef.close();
    }

    this.destroy$.next();
    this.destroy$.complete();
  }

  // Navigation entre les vues
  switchView(view: ViewType): void {
    this.currentView = view;
  }

  // Création d'une nouvelle propriété
  onCreate(): void {
    // Éviter d'ouvrir plusieurs dialogs
    if (this.addPropertyDialogRef) {
      return;
    }

    this.addPropertyDialogRef = this.dialog.open(AddPropertyComponent, {
      viewContainerRef: null,
      disableClose: true,
      role: 'alertdialog',
      width: '900px',
      maxWidth: '95vw',
      height: '90vh',
      maxHeight: '90vh',
      panelClass: 'property-form-dialog'
    });

    // Après création, revenir à la vue propriétés
    this.addPropertyDialogRef.afterClosed()
      .pipe(takeUntil(this.destroy$))
      .subscribe(result => {
        this.addPropertyDialogRef = null;
        if (result) {
          this.switchView('properties');
          this._store.dispatch(new PropertyAction.FetchProperties());
        }
      });
  }

  // Méthodes utilitaires pour le template
  isPropertiesView(): boolean {
    return this.currentView === 'properties';
  }

  isDashboardView(): boolean {
    return this.currentView === 'dashboard';
  }

  // Méthode pour rafraîchir les données
  refreshData(): void {
    this._store.dispatch(new PropertyAction.FetchProperties());
  }

  // Méthode pour vérifier si des propriétés existent
  hasProperties(): boolean {
    return this.propertyCount + this.managedCount > 0;
  }

  // Méthode pour obtenir le texte du compteur
  getPropertyCountText(): string {
    if (this.propertyCount === 0) {
      return this.translate.instant('PROPERTY_PANELS.NO_PROPERTY');
    } else if (this.propertyCount === 1) {
      return this.translate.instant('PROPERTY_PANELS.1_PROPERTY');
    } else {
      return this.translate.instant('PROPERTY_PANELS.PROPERTIES', { p0: this.propertyCount });
    }
  }
}
