import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { currentRent, openLeaseOfRoom, withLeaseRents } from 'src/app/shared/utils/lease-rent';
import { Component, Input, OnInit, OnDestroy, OnChanges } from '@angular/core';
import { LocataireModel, RoomModel, LocationModel, LocationState, LocataireState, HistoryLocationPaymentState, PropertyState, PropertyModel } from 'src/app/shared/store';
import { HistoryLocationPaymentAction } from 'src/app/shared/store/history-payment-location';
import { Store } from '@ngxs/store';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AssignLocationModalService } from 'src/app/main/assign-location/services/assign-location-modal.service';
// Nouveaux modals modernes
import { ModernTenantModalComponent } from '../modern-tenant-modal/modern-tenant-modal.component';
import { ModernPaymentModalComponent } from '../modern-payment-modal/modern-payment-modal.component';
import { ModernDeletePaymentModalComponent } from '../modern-delete-payment-modal/modern-delete-payment-modal.component';
import { ModernContractTerminationModalComponent } from '../modern-contract-termination-modal/modern-contract-termination-modal.component';
import { ModernDeleteTenantModalComponent } from '../modern-delete-tenant-modal/modern-delete-tenant-modal.component';

// Anciens modals (à garder temporairement)
import { ContractViewerModalComponent } from '../contract-viewer-modal/contract-viewer-modal.component';

// Services
import { TenantAvatarService } from 'src/app/shared/services/tenant-avatar.service';
import { ExportService, ExportColumn } from '../../services/export.service';
import { PropertyAccessService } from 'src/app/shared/services/property-access.service';
import { TenantDetailsPanelComponent } from '../tenant-details-panel/tenant-details-panel.component';
import { SelectModule } from 'carbon-components-angular';
import { FormsModule } from '@angular/forms';
import { NgIf, NgFor } from '@angular/common';

@Component({
  selector: 'app-property-tenants',
  templateUrl: './property-tenants.component.html',
  styleUrls: ['./property-tenants.component.scss'],
  standalone: true,
  imports: [NgIf, FormsModule, SelectModule, NgFor, TenantDetailsPanelComponent, TranslatePipe]
})
export class PropertyTenantsComponent implements OnInit, OnDestroy, OnChanges {
  @Input() propertyId: string = '';
  @Input() tenants: LocataireModel[] = [];
  @Input() units: RoomModel[] = [];
  @Input() loading: boolean = false;

  filteredTenants: LocataireModel[] = [];
  searchTerm: string = '';
  statusFilter: string = '';
  sortBy: string = 'name';
  activeTenantMenu: string | null = null;
  property: PropertyModel | null = null;

  // Données de location pour récupérer les vraies dates d'entrée
  locations: LocationModel[] = [];

  // Locataire sélectionné pour le panneau de détails
  selectedTenant: LocataireModel | null = null;

  constructor(
    private store: Store,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private translate: TranslateService,
    private tenantAvatarService: TenantAvatarService,
    private exportService: ExportService,
    private assignLocationModalService: AssignLocationModalService,
    public propertyAccessService: PropertyAccessService
  ) {}

  ngOnInit(): void {
    this.filteredTenants = [...this.tenants];
    this.loadLocations();
    this.loadPropertyData();
    this.filterTenants();
    // Paiements du bien : chargés par la fiche du bien (PropertyDetailsAction.Fetch) avec le reste de l'écran
  }

  /**
   * Charger les données de la propriété
   */
  private loadPropertyData(): void {
    if (this.propertyId) {
      this.property = this.store.selectSnapshot(PropertyState.selectStateProperty(this.propertyId));
    }
  }

  ngOnChanges(): void {
    this.filteredTenants = [...this.tenants];
    this.loadLocations();
    this.filterTenants();
  }

  private loadLocations(): void {
    if (!this.propertyId) return;
    // Baux en cours + baux terminés : un locataire résilié reste dans
    // l'historique de l'unité et doit garder son statut correct.
    const active = this.store.selectSnapshot(LocationState.selectStateLocationByPropertyId(this.propertyId)) || [];
    const histories = this.store.selectSnapshot(HistoryLocationPaymentState.selectStateHistoryLocationPaymentByPropertyId(this.propertyId)) || [];
    const all: LocationModel[] = [...active];
    for (const history of histories) {
      const location = (history as any)?.location as LocationModel;
      if (location && !all.some(l => this.refOf(l) === this.refOf(location))) {
        all.push(location);
      }
    }
    this.locations = all;
  }

  /** Identifiant d'une référence, peuplée ({ _id }) ou non. */
  private refOf(value: any): string {
    return value == null ? '' : String(value?._id ?? value);
  }

  ngOnDestroy(): void {
    // Cleanup si nécessaire
  }

  // === MÉTHODES DE FILTRAGE ET RECHERCHE ===

  filterTenants(): void {
    let filtered = [...this.tenants];

    // Filtre par recherche
    if (this.searchTerm.trim()) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(tenant =>
        (tenant.fullName || '').toLowerCase().includes(term) ||
        (tenant.email || '').toLowerCase().includes(term) ||
        (tenant.phoneNumber || '').toLowerCase().includes(term)
      );
    }

    // Filtre par statut
    if (this.statusFilter) {
      filtered = filtered.filter(tenant => this.getTenantStatus(tenant) === this.statusFilter);
    }

    this.filteredTenants = filtered;
    this.sortTenants();
  }

  sortTenants(): void {
    this.filteredTenants.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (this.sortBy) {
      case 'name':
        aValue = a.fullName || '';
        bValue = b.fullName || '';
        break;
      case 'unit':
        aValue = this.getTenantUnit(a) || '';
        bValue = this.getTenantUnit(b) || '';
        break;
      case 'rent':
        aValue = this.getTenantRent(a) || 0;
        bValue = this.getTenantRent(b) || 0;
        break;
      case 'lease_end':
        aValue = new Date(a.createdAt || 0);
        bValue = new Date(b.createdAt || 0);
        break;
      default:
        aValue = a.fullName || '';
        bValue = b.fullName || '';
      }

      if (typeof aValue === 'string') {
        aValue = aValue.toLowerCase();
        bValue = bValue.toLowerCase();
      }

      if (aValue < bValue) return -1;
      if (aValue > bValue) return 1;
      return 0;
    });
  }

  // === MÉTHODES DE STATISTIQUES ===

  getTotalTenants(): number {
    return this.tenants.length;
  }

  getActiveTenants(): number {
    // Un locataire est actif s'il a une unité assignée (room)
    return this.tenants.filter(tenant => tenant.room && tenant.room.trim() !== '').length;
  }

  getTotalRevenue(): number {
    // Calculer le revenu total basé sur les unités occupées
    return withLeaseRents(this.units, this.locations)
      .filter(unit => !unit.isFree)
      .reduce((sum, unit) => sum + (unit.price || 0), 0);
  }

  getOccupancyRate(): number {
    if (this.units.length === 0) return 0;
    const occupiedUnits = this.units.filter(unit => !unit.isFree).length;
    return Math.round((occupiedUnits / this.units.length) * 100);
  }

  // === MÉTHODES UTILITAIRES POUR LES LOCATAIRES ===

  trackByTenantId(_: number, tenant: LocataireModel): string {
    return tenant._id || '';
  }

  getTenantInitials(tenant: LocataireModel): string {
    return this.tenantAvatarService.getTenantInitials(tenant);
  }

  getTenantAvatarColor(tenant: LocataireModel): string {
    return this.tenantAvatarService.getTenantAvatarColor(tenant);
  }

  getTenantStatus(tenant: LocataireModel): 'active' | 'planned' | 'inactive' {
    const tenantId = this.refOf(tenant);
    const roomId = this.refOf(tenant.room);
    if (!roomId) return 'inactive';

    const location = this.locations.find(loc =>
      this.refOf(loc.locataire) === tenantId && this.refOf(loc.room) === roomId && !loc.endedAt
    );
    if (location) return location.isRunning ? 'active' : 'planned';

    // Chambre renseignée mais uniquement des baux terminés : le locataire
    // n'occupe plus l'unité, il reste seulement dans l'historique.
    const hasEndedLease = this.locations.some(loc =>
      this.refOf(loc.locataire) === tenantId && this.refOf(loc.room) === roomId && !!loc.endedAt
    );
    return hasEndedLease ? 'inactive' : 'active';
  }

  getTenantStatusLabel(tenant: LocataireModel): string {
    const status = this.getTenantStatus(tenant);
    switch (status) {
    case 'active':   return this.translate.instant('PROPERTY_PANELS.ACTIVE');
    case 'planned':  return this.translate.instant('PROPERTY_PANELS.SCHEDULED');
    case 'inactive': return this.translate.instant('PROPERTY_PANELS.INACTIVE');
    default:         return this.translate.instant('PROPERTY_PANELS.UNKNOWN');
    }
  }

  getTenantUnit(tenant: LocataireModel): string | null {
    if (!tenant.room) return null;
    const room = this.units.find(r => this.refOf(r) === this.refOf(tenant.room));
    return room ? (room.code || this.translate.instant('PROPERTY_PANELS.UNIT_2', { p0: room._id?.substring(0, 8) })) : null;
  }

  getTenantRent(tenant: LocataireModel): number | null {
    if (!tenant.room) return null;
    const room = this.units.find(r => this.refOf(r) === this.refOf(tenant.room));
    return room ? currentRent(openLeaseOfRoom(room._id, this.locations), room) : null;
  }

  getTenantLeaseStart(tenant: LocataireModel): Date | null {
    return tenant.createdAt ? new Date(tenant.createdAt) : null;
  }

  // Récupère la vraie date d'entrée depuis LocationModel (active ou future)
  getTenantLeaseStartDate(tenant: LocataireModel): Date | null {
    if (!tenant.room) return null;
    const location = this.locations.find(loc =>
      this.refOf(loc.locataire) === this.refOf(tenant) && this.refOf(loc.room) === this.refOf(tenant.room) && !loc.endedAt
    );
    if (location?.startedAt) return new Date(location.startedAt);
    return tenant.createdAt ? new Date(tenant.createdAt) : null;
  }

  /** Vrai si la location du locataire est planifiée (date d'entrée future) */
  isTenantLocationFuture(tenant: LocataireModel): boolean {
    if (!tenant.room) return false;
    const location = this.locations.find(loc =>
      this.refOf(loc.locataire) === this.refOf(tenant) && this.refOf(loc.room) === this.refOf(tenant.room) && !loc.endedAt
    );
    return !!location && !location.isRunning && new Date(location.startedAt) > new Date();
  }

  /** Coordonnées du locataire lui-même (et non de sa personne de référence). */
  getTenantEmail(tenant: LocataireModel): string {
    return tenant.email || '';
  }

  getTenantPhone(tenant: LocataireModel): string {
    return tenant.phoneNumber || '';
  }

  // === MÉTHODES DE FORMATAGE ===

  formatPrice(price: number | null): string {
    if (!price) return '0 FCFA';
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  formatDate(date: Date | string | undefined): string {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString(appLocale(), {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  // === MÉTHODES D'ACTIONS ===

  addTenant(): void {

    if (!this.dialog) {
      return;
    }

    // Récupérer les données de la propriété depuis le store
    const property = this.store.selectSnapshot(PropertyState.selectStateProperty(this.propertyId));

    if (!property) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.PROPERTY_NOT_FOUND'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    try {
      const dialogRef = this.dialog.open(ModernTenantModalComponent, {
        width: '100%',
        maxWidth: '800px',
        disableClose: true,
        data: {
          mode: 'create',
          property
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.toastr.success(this.translate.instant('NOTIFICATIONS.TENANT_ADDED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
          // Les données seront automatiquement mises à jour via les observables
        }
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  onTenantClick(tenant: LocataireModel): void {
    this.selectedTenant = tenant;
  }

  onViewTenantDetails(tenant: LocataireModel, event: Event): void {
    event.stopPropagation();
    this.selectedTenant = tenant;
  }

  onEditTenant(tenant: LocataireModel, event: Event): void {
    event.stopPropagation();

    if (!this.dialog) {
      return;
    }

    // Récupérer la propriété via l'ID
    const property = { _id: this.propertyId };

    try {
      const dialogRef = this.dialog.open(ModernTenantModalComponent, {
        width: '100%',
        maxWidth: '800px',
        disableClose: true,
        data: {
          mode: 'edit',
          property,
          tenant
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.toastr.success(this.translate.instant('NOTIFICATIONS.TENANT_MODIFIED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
          // Les données seront automatiquement mises à jour via les observables
        }
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  onAddPayment(tenant: LocataireModel, event: Event): void {
    event.stopPropagation();

    if (!this.dialog) {
      return;
    }

    // Charger les données nécessaires
    this.loadPaymentDataForTenant(tenant)
      .then(({ location, room }) => {

        const dialogRef = this.dialog.open(ModernPaymentModalComponent, {
          width: '100%',
          maxWidth: '700px',
          disableClose: true,
          data: {
            mode: 'create',
            room,
            tenant,
            location
          }
        });

        dialogRef.afterClosed().subscribe(result => {
          if (result) {
            this.toastr.success(this.translate.instant('NOTIFICATIONS.PAYMENT_ADDED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
          }
        });
      })
      .catch(error => {
        this.toastr.error(error, this.translate.instant('COMMON.ERROR'));
      });
  }

  onAssignUnit(tenant: LocataireModel, event: Event): void {
    event.stopPropagation();
    this.openAssignment(tenant);
  }

  private openAssignment(tenant: LocataireModel): void {
    if (!this.assignLocationModalService) {
      return;
    }

    // Ouvrir le modal d'assignation avec le locataire pré-sélectionné
    this.assignLocationModalService.openAssignLocationModal({
      propertyId: this.propertyId,
      locataireId: tenant._id,  // ← Correction: locataireId au lieu de tenantId
      assistant: true
    }).subscribe(result => {

      if (result && result.success) {
        // Les données seront automatiquement mises à jour par le state
        this.toastr.success(this.translate.instant('NOTIFICATIONS.TENANT_ASSIGNED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
      } else if (result && result.success === false) {
        // Erreur réelle d'assignation
        this.toastr.error(this.translate.instant('NOTIFICATIONS.TENANT_ASSIGN_ERROR'), this.translate.instant('COMMON.ERROR'));
      } else {
        // Annulation par l'utilisateur (result === null)
        // Pas de message pour une annulation normale
      }
    });
  }

  // === MÉTHODES DE GESTION DU PANNEAU DE DÉTAILS ===

  onCloseTenantDetails(): void {
    this.selectedTenant = null;
  }

  onEditTenantFromPanel(tenant: LocataireModel): void {

    if (!this.dialog) {
      return;
    }

    // Récupérer la propriété via l'ID
    const property = { _id: this.propertyId };

    try {
      const dialogRef = this.dialog.open(ModernTenantModalComponent, {
        width: '100%',
        maxWidth: '800px',
        disableClose: true,
        data: {
          mode: 'edit',
          property,
          tenant
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.toastr.success(this.translate.instant('NOTIFICATIONS.TENANT_MODIFIED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
        }
        this.selectedTenant = null;
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
      this.selectedTenant = null;
    }
  }

  /** Ferme le panneau puis ouvre l'assistant d'assignation, locataire présélectionné. */
  onAssignRoomFromPanel(tenant: LocataireModel): void {
    this.selectedTenant = null;
    this.openAssignment(tenant);
  }

  onViewContractFromPanel(tenant: LocataireModel): void {
    if (!this.dialog) return;
    const room = this.units.find(r => r._id === tenant.room);
    if (!room) { this.toastr.error(this.translate.instant('NOTIFICATIONS.UNIT_NOT_FOUND'), this.translate.instant('COMMON.ERROR')); return; }
    // Accepter location active OU future
    const location = this.locations.find(loc =>
      loc.locataire === tenant._id && loc.room === tenant.room && !loc.endedAt
    );
    if (!location) { this.toastr.error(this.translate.instant('NOTIFICATIONS.NO_LOCATION_FOUND'), this.translate.instant('COMMON.ERROR')); return; }

    try {
      const dialogRef = this.dialog.open(ContractViewerModalComponent, {
        width: '90vw',
        height: '90vh',
        maxWidth: '1400px',
        maxHeight: '900px',
        disableClose: false,
        panelClass: 'contract-viewer-dialog',
        data: {
          room,
          location,
          tenant
        }
      });

      dialogRef.afterClosed().subscribe(() => {
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.CONTRACT_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  onCancelContractFromPanel(tenant: LocataireModel): void {
    if (!this.dialog) return;
    // Accepter location active OU future
    const location = this.locations.find(loc =>
      loc.locataire === tenant._id && loc.room === tenant.room && !loc.endedAt
    );
    if (!location) { this.toastr.error(this.translate.instant('NOTIFICATIONS.NO_LOCATION_FOUND'), this.translate.instant('COMMON.ERROR')); return; }

    // Récupérer la chambre pour ce locataire via la location
    const room = this.units.find((unit) => unit._id === location.room) ?? (location.room ? { _id: location.room } : null);

    try {
      const dialogRef = this.dialog.open(ModernContractTerminationModalComponent, {
        width: '100%',
        maxWidth: '900px',
        disableClose: true,
        data: {
          location,
          tenant,
          room
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.selectedTenant = null;
          // Les données seront automatiquement mises à jour via les observables
        }
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.CONTRACT_TERMINATION_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  /**
   * Charge les données de paiement nécessaires pour un locataire
   */
  private loadPaymentDataForTenant(tenant: LocataireModel): Promise<{location: LocationModel, room: RoomModel}> {
    return new Promise((resolve, reject) => {
      const room = this.units.find(r => r._id === tenant.room);
      if (!room) { reject(this.translate.instant('PROPERTY_PANELS.UNIT_NOT_FOUND_FOR_THIS_TENANT')); return; }
      // Accepter location active OU future
      const location = this.locations.find(loc =>
        loc.locataire === tenant._id && loc.room === tenant.room && !loc.endedAt
      );
      if (!location) { reject(this.translate.instant('PROPERTY_PANELS.NO_LEASE_FOUND_FOR_THIS_TENANT')); return; }
      resolve({ location, room });
    });
  }

  onAddPaymentFromPanel(tenant: LocataireModel): void {

    if (!this.dialog) {
      return;
    }

    // Charger les données nécessaires
    this.loadPaymentDataForTenant(tenant)
      .then(({ location, room }) => {

        const dialogRef = this.dialog.open(ModernPaymentModalComponent, {
          width: '100%',
          maxWidth: '700px',
          disableClose: true,
          data: {
            mode: 'create',
            room,
            tenant,
            location
          }
        });

        dialogRef.afterClosed().subscribe(result => {
          if (result) {
            this.toastr.success(this.translate.instant('NOTIFICATIONS.PAYMENT_ADDED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
          }
          this.selectedTenant = null;
        });
      })
      .catch(error => {
        this.toastr.error(error, this.translate.instant('COMMON.ERROR'));
      });
  }

  /**
   * Ouvre le modal de modification d'un paiement
   */
  onEditPayment(payment: any): void {
    if (!payment?.transaction || !payment?.history) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_MISSING'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    if (!this.dialog) return;

    // Résoudre room et tenant depuis history ou depuis le store
    const room = (typeof payment.history?.room === 'object' && payment.history?.room?._id)
      ? payment.history.room
      : this.units.find(r => r._id === (payment.history?.room || payment.transaction?.room)) || null;

    const tenant = (typeof payment.history?.locataire === 'object' && payment.history?.locataire?._id)
      ? payment.history.locataire
      : this.tenants.find(t => t._id === (payment.history?.locataire || payment.transaction?.locataire)) || null;

    const location = payment.history?.location
      || this.locations.find(loc =>
        loc.locataire === tenant?._id &&
          loc.room === room?._id &&
          !loc.endedAt
      ) || null;

    try {
      const dialogRef = this.dialog.open(ModernPaymentModalComponent, {
        width: '100%',
        maxWidth: '700px',
        disableClose: true,
        data: {
          mode: 'edit',
          room,
          tenant,
          location,
          transaction: payment.transaction
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) this.toastr.success(this.translate.instant('NOTIFICATIONS.PAYMENT_MODIFIED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  /**
   * Ouvre le modal de suppression d'un paiement
   */
  onDeletePayment(payment: any): void {

    if (!payment?.transaction || !payment?.history) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_MISSING'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    if (!this.dialog) {
      return;
    }

    try {
      const dialogRef = this.dialog.open(ModernDeletePaymentModalComponent, {
        width: '100%',
        maxWidth: '600px',
        disableClose: true,
        data: {
          transaction: payment.transaction,
          history: payment.history
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.toastr.success(this.translate.instant('NOTIFICATIONS.PAYMENT_DELETED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
        }
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  // === MÉTHODES D'EXPORT ===

  /**
   * Prépare les colonnes et les lignes enrichies pour l'export des locataires.
   */
  private buildTenantsExport(): { columns: ExportColumn[]; data: any[]; totalRent: number } {
    const data = this.filteredTenants.map(tenant => {
      const start = this.getTenantLeaseStartDate(tenant);
      const tenureMonths = start
        ? Math.max(0, Math.floor((Date.now() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.44)))
        : null;

      return {
        fullName: tenant.fullName || '—',
        email: this.getTenantEmail(tenant),
        phoneNumber: this.getTenantPhone(tenant),
        unit: this.getTenantUnit(tenant) || this.translate.instant('PROPERTY_PANELS.NOT_ASSIGNED'),
        rent: this.getTenantRent(tenant) ?? 0,
        entryDate: start,
        tenureMonths,
        status: this.getTenantStatusLabel(tenant)
      };
    });

    const columns: ExportColumn[] = [
      { key: 'fullName', label: this.translate.instant('PROPERTY_PANELS.FULL_NAME'), width: 24 },
      { key: 'email', label: 'Email', width: 28 },
      { key: 'phoneNumber', label: this.translate.instant('PROPERTY_PANELS.PHONE'), width: 18 },
      { key: 'unit', label: this.translate.instant('PROPERTY_PANELS.OCCUPIED_UNIT'), width: 16 },
      { key: 'rent', label: this.translate.instant('PROPERTY_PANELS.MONTHLY_RENT'), formatter: ExportService.formatters.currency, total: true, width: 16 },
      { key: 'entryDate', label: this.translate.instant('PROPERTY_PANELS.MOVE_IN_DATE'), formatter: ExportService.formatters.date, width: 14 },
      { key: 'tenureMonths', label: this.translate.instant('PROPERTY_PANELS.LENGTH_OF_STAY_MONTHS'), formatter: ExportService.formatters.number, width: 16 },
      { key: 'status', label: this.translate.instant('PROPERTY_PANELS.STATUS'), width: 12 }
    ];

    const totalRent = data.reduce((sum, row) => sum + (Number(row.rent) || 0), 0);
    return { columns, data, totalRent };
  }

  private getTenantsExportMetadata(count: number, totalRent: number): { propertyName: string; metadata: { label: string; value: any }[] } {
    const propertyName = this.property?.name || `Propriete_${this.propertyId}`;
    return {
      propertyName,
      metadata: [
        { label: this.translate.instant('PROPERTY_PANELS.EXPORTED_TENANTS'), value: count },
        { label: this.translate.instant('PROPERTY_PANELS.ACTIVE_TENANTS'), value: this.getActiveTenants() },
        { label: this.translate.instant('PROPERTY_PANELS.TOTAL_MONTHLY_RENT'), value: ExportService.formatters.currency(totalRent) }
      ]
    };
  }

  /**
   * Exporter la liste des locataires en CSV
   */
  exportTenantsToCSV(): void {
    const { columns, data, totalRent } = this.buildTenantsExport();
    const { propertyName, metadata } = this.getTenantsExportMetadata(data.length, totalRent);

    this.exportService.exportToCSV({
      filename: this.translate.instant('PROPERTY_PANELS.TENANTS'),
      propertyName,
      title: this.translate.instant('PROPERTY_PANELS.TENANT_LIST'),
      subtitle: this.translate.instant('PROPERTY_PANELS.PROPERTY', { p0: propertyName }),
      metadata,
      columns,
      data
    });
  }

  /**
   * Exporter la liste des locataires en Excel
   */
  exportTenantsToExcel(): void {
    const { columns, data, totalRent } = this.buildTenantsExport();
    const { propertyName, metadata } = this.getTenantsExportMetadata(data.length, totalRent);

    this.exportService.exportToExcel({
      filename: this.translate.instant('PROPERTY_PANELS.TENANTS'),
      sheetName: this.translate.instant('PROPERTY_PANELS.TENANTS'),
      propertyName,
      title: this.translate.instant('PROPERTY_PANELS.TENANT_LIST'),
      subtitle: this.translate.instant('PROPERTY_PANELS.PROPERTY', { p0: propertyName }),
      metadata,
      columns,
      data
    });
  }

  /**
   * Supprimer un locataire
   */
  onDeleteTenant(tenant: LocataireModel, event: Event): void {
    event.stopPropagation();

    if (!this.dialog) {
      return;
    }

    // Vérifier que le locataire n'est pas assigné à une unité
    if (this.getTenantUnit(tenant)) {
      this.toastr.warning(this.translate.instant('NOTIFICATIONS.CANNOT_DELETE_ASSIGNED_TENANT'), this.translate.instant('COMMON.WARNING'));
      return;
    }

    const dialogRef = this.dialog.open(ModernDeleteTenantModalComponent, {
      width: '100%',
      maxWidth: '600px',
      disableClose: true,
      data: {
        tenant,
        propertyName: this.property?.name
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        // Les données sont automatiquement mises à jour par le state
        // Pas besoin de recharger manuellement
      }
    });
  }
}
