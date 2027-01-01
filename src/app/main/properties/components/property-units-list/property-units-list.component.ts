import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { formatDay } from 'src/app/shared/utils/local-date';
import { currentRent, openLeaseOfRoom } from 'src/app/shared/utils/lease-rent';
import { Component, Input, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { MatDialog } from '@angular/material/dialog';
import { AssignLocationModalService } from 'src/app/main/assign-location/services/assign-location-modal.service';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
// Nouveaux modals modernes
import { ModernTenantModalComponent } from '../modern-tenant-modal/modern-tenant-modal.component';
import { ModernUnitModalComponent } from '../modern-unit-modal/modern-unit-modal.component';
import { ModernPaymentModalComponent } from '../modern-payment-modal/modern-payment-modal.component';
import { ModernDeletePaymentModalComponent } from '../modern-delete-payment-modal/modern-delete-payment-modal.component';
import { ModernContractTerminationModalComponent } from '../modern-contract-termination-modal/modern-contract-termination-modal.component';
import { ModernDeleteUnitModalComponent } from '../modern-delete-unit-modal/modern-delete-unit-modal.component';

// Anciens modals (à garder temporairement pour certaines fonctionnalités)
import { ContractViewerModalComponent } from '../contract-viewer-modal/contract-viewer-modal.component';
import { Observable, Subject, Subscription, combineLatest } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  RoomModel,
  LocataireModel,
  PropertyModel,
  RoomState,
  RoomAction,
  LocataireState,
  PropertyState,
  RoomType,
  HistoryLocationPaymentState,
  PropertyDetailsAction,
  LocationPaymentModel,
  HistoryLocationPaymentModel,
  LocationModel,
  LocationState,
  UserProfileState
} from 'src/app/shared/store';
import { UtilsString, MediaUtil } from 'src/app/shared/utils';
import { UnitDetailsViewService } from '../../services/unit-details-view.service';
import { UnitDetailsService } from '../../services/unit-details.service';
import { GaleryComponent } from '../../../room/components/galery/galery.component';
import { ImageModalComponent } from 'src/app/fundraising/image-modal/image-modal.component';
import { FileUploadContentType, UploadFilesAction, ContentUploadRoomType } from 'src/app/shared/store/files-upload';
import { GeneratePaymentLinkModalComponent } from '../generate-payment-link-modal/generate-payment-link-modal.component';
import { ExportService, ExportColumn } from '../../services/export.service';
import { PropertyAccessService } from 'src/app/shared/services/property-access.service';
import { UpcomingRentComponent } from '../upcoming-rent/upcoming-rent.component';
import { UnitDetailsPanelComponent } from '../unit-details-panel/unit-details-panel.component';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'carbon-components-angular';
import { NgIf, NgFor, DatePipe } from '@angular/common';
import { toLocalIsoDate } from 'src/app/shared/utils/local-date';

@Component({
  selector: 'app-property-units-list',
  templateUrl: './property-units-list.component.html',
  styleUrls: ['./property-units-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [NgIf, SelectModule, FormsModule, NgFor, UnitDetailsPanelComponent, UpcomingRentComponent, DatePipe, TranslatePipe]
})
export class PropertyUnitsListComponent implements OnInit, OnDestroy {
  @Input() propertyId: string | null = null;

  // Données du store
  rooms$: Observable<RoomModel[]> | undefined;
  locataires$: Observable<LocataireModel[]> | undefined;
  locations$: Observable<LocationModel[]> | undefined;
  property$: Observable<PropertyModel> | undefined;
  loading$: Observable<boolean> | undefined;

  // États locaux
  rooms: RoomModel[] = [];
  locataires: LocataireModel[] = [];
  locations: LocationModel[] = [];
  property: PropertyModel | null = null;
  loading: boolean = false;

  // États du composant
  filteredRooms: RoomModel[] = [];
  searchTerm: string = '';
  statusFilter: string = '';
  typeFilter: string = '';
  sortBy: string = 'code';
  sortDirection: 'asc' | 'desc' = 'asc';
  viewMode: 'grid' | 'list' = 'grid';


  // Utilitaires pour le template
  Math = Math;

  private destroy$ = new Subject<void>();

  // Options de filtrage
  statusOptions = [
    { value: 'all', label: this.translateService.instant('PROPERTY_PANELS.ALL_STATUSES'), count: 0 },
    { value: 'available', label: this.translateService.instant('PROPERTY_PANELS.AVAILABLE'), count: 0 },
    { value: 'occupied', label: this.translateService.instant('PROPERTY_PANELS.OCCUPIED'), count: 0 },
    { value: 'maintenance', label: this.translateService.instant('PROPERTY_PANELS.UNDER_MAINTENANCE'), count: 0 }
  ];

  typeOptions: { value: string; label: string; count: number }[] = [];

  // Utilisateur actuel et permissions
  currentUser: any = null;
  isAgent = false;

  constructor(
    private store: Store,
    public viewService: UnitDetailsViewService,
    private unitDetailsService: UnitDetailsService,
    private router: Router,
    private dialog: MatDialog,
    private assignLocationModalService: AssignLocationModalService,
    private toastr: ToastrService,
    private exportService: ExportService,
    private translateService: TranslateService,
    public propertyAccessService: PropertyAccessService
  ) { }

  ngOnInit(): void {
    if (!this.propertyId) return;

    // Récupérer l'utilisateur actuel depuis le store UserProfile
    this.currentUser = this.store.selectSnapshot(UserProfileState.selectStateUserProfile);
    this.isAgent = this.currentUser?.userType === 'AGENT';
    
    // Les locataires sont déjà chargés par LoadingPropertyDataResolver
    // Initialiser les observables
    this.rooms$ = this.store.select(RoomState.selectStateRoomByPropertyId(this.propertyId));
    this.locataires$ = this.store.select(LocataireState.selectStateLocataireByPropertyId(this.propertyId)); // Tous les locataires
    this.locations$ = this.store.select(LocationState.selectStateLocations);
    this.property$ = this.store.select(PropertyState.selectStateProperty(this.propertyId));
    this.loading$ = this.store.select(RoomState.selectStateLoading);

    // S'abonner aux données incluant le profil utilisateur
    if (this.rooms$ && this.locataires$ && this.locations$ && this.property$ && this.loading$) {
      combineLatest([
        this.rooms$,
        this.locataires$,
        this.locations$,
        this.property$,
        this.loading$,
        this.store.select(UserProfileState.selectStateUserProfile)
      ]).pipe(
        takeUntil(this.destroy$)
      ).subscribe(([rooms, locataires, locations, property, loading, userProfile]) => {
        // Mettre à jour les données utilisateur si elles changent
        if (userProfile !== this.currentUser) {
          this.currentUser = userProfile;
          this.isAgent = this.currentUser?.userType === 'AGENT';
        }
        const previousRooms = this.rooms;
        this.rooms = rooms || [];
        this.locataires = locataires || [];
        this.locations = locations || [];
        this.property = property;
        this.loading = loading;
        
        // Vérifier si l'unité sélectionnée a été mise à jour
        const selectedRoom = this.viewService.getSelectedRoom();
        if (selectedRoom) {
          const updatedRoom = this.rooms.find(r => r._id === selectedRoom._id);
          if (updatedRoom && JSON.stringify(updatedRoom) !== JSON.stringify(selectedRoom)) {
            this.viewService.refreshSelectedRoom(updatedRoom);
          }
        }
        
        this.updateFilters();
      });
    }

    
  }
  
  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private updateFilters(): void {
    // Mettre à jour les compteurs de statut
    this.statusOptions.forEach(option => {
      if (option.value === 'all') {
        option.count = this.rooms.length;
      } else if (option.value === 'available') {
        option.count = this.rooms.filter(room => room.isFree === true).length;
      } else if (option.value === 'occupied') {
        option.count = this.rooms.filter(room => room.isFree === false).length;
      } else if (option.value === 'maintenance') {
        option.count = this.rooms.filter(room => room.isFree === null || room.isFree === undefined).length;
      }
    });

    // Mettre à jour les types disponibles
    const types = [...new Set(this.rooms.map(room => room.type))];
    this.typeOptions = [
      { value: 'all', label: this.translateService.instant('PROPERTY_PANELS.ALL_TYPES'), count: this.rooms.length },
      ...types.map(type => ({
        value: type,
        label: this.getRoomTypeLabel(type),
        count: this.rooms.filter(room => room.type === type).length
      }))
    ];

    this.applyFilters();
  }

  applyFilters(): void {
    let filtered = [...this.rooms];

    // Filtre par recherche
    if (this.searchTerm.trim()) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter(room =>
        (room.code || '').toLowerCase().includes(term) ||
        (this.getRoomName(room) || '').toLowerCase().includes(term) ||
        (room.type || '').toLowerCase().includes(term) ||
        (this.getTenantName(room) || '').toLowerCase().includes(term)
      );
    }

    // Filtre par statut
    if (this.statusFilter && this.statusFilter !== '') {
      if (this.statusFilter === 'available') {
        filtered = filtered.filter(room => room.isFree === true);
      } else if (this.statusFilter === 'occupied') {
        filtered = filtered.filter(room => room.isFree === false);
      } else if (this.statusFilter === 'maintenance') {
        filtered = filtered.filter(room => room.isFree === null || room.isFree === undefined);
      }
    }

    // Filtre par type
    if (this.typeFilter && this.typeFilter !== '') {
      filtered = filtered.filter(room => room.type === this.typeFilter);
    }

    // Tri
    filtered.sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (this.sortBy) {
      case 'code':
        aValue = a.code || '';
        bValue = b.code || '';
        break;
      case 'price':
        aValue = this.getRoomRent(a);
        bValue = this.getRoomRent(b);
        break;
      case 'type':
        aValue = a.type || '';
        bValue = b.type || '';
        break;
      case 'status':
        aValue = this.getRoomStatus(a);
        bValue = this.getRoomStatus(b);
        break;
      default:
        aValue = a.code || '';
        bValue = b.code || '';
      }

      if (typeof aValue === 'string') {
        aValue = aValue.toLowerCase();
        bValue = bValue.toLowerCase();
      }

      if (aValue < bValue) return this.sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return this.sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    this.filteredRooms = filtered;
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onStatusFilterChange(): void {
    this.applyFilters();
  }

  onTypeFilterChange(): void {
    this.applyFilters();
  }

  onSortChange(): void {
    this.applyFilters();
  }

  toggleSortDirection(): void {
    this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    this.applyFilters();
  }

  toggleViewMode(): void {
    this.viewMode = this.viewMode === 'grid' ? 'list' : 'grid';
  }

  // Méthodes utilitaires pour RoomModel
  getRoomName(room: RoomModel): string {
    return room.code || this.translateService.instant('PROPERTY_PANELS.UNIT_2', { p0: room._id?.substring(0, 8) });
  }

  getRoomTypeLabel(type: RoomType): string {
    return UtilsString.getStringOfRoomType(type);
  }

  getRoomStatus(room: RoomModel): 'occupied' | 'available' | 'maintenance' {
    if (room.isFree === true) return 'available';
    if (room.isFree === false) return 'occupied';
    return 'maintenance';
  }

  getRoomStatusLabel(room: RoomModel): string {
    const status = this.getRoomStatus(room);
    // Utiliser des valeurs par défaut si les traductions ne sont pas encore chargées
    switch (status) {
    case 'occupied': 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.OCCUPIED');
    case 'available': 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.AVAILABLE');
    case 'maintenance': 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.MAINTENANCE');
    default: 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.AVAILABLE');
    }
  }

  getTenantName(room: RoomModel): string {
    if (!room.locataire) return '';

    // Chercher le locataire par son ID dans le store (déjà chargé par le resolver)
    const locataire = this.locataires.find(l => l._id === room.locataire);
    if (locataire) {
      return locataire.fullName || locataire.name || this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.TENANT_NOT_SPECIFIED');
    }
    
    // Si le locataire n'est pas trouvé, c'est probablement une erreur de données
    return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.TENANT_NOT_SPECIFIED');
  }

  getRoomImage(room: RoomModel): string {
    // Vérifier si room.medias existe et contient des éléments
    if (room.medias && Array.isArray(room.medias) && room.medias.length > 0) {
      // Retourner la première image du tableau medias
      return room.medias[0];
    }

    // Fallback sur room.image si medias est vide
    if (room.image) {
      return room.image;
    }

    // Image par défaut
    return this.getDefaultImage();
  }

  getRoomSurface(_room: RoomModel): string | null {
    // La surface n'est pas dans RoomModel, on peut simuler ou l'ajouter plus tard
    return null;
  }

  getRoomBathrooms(room: RoomModel): number | null {
    return room.specifity?.numberOfBathroom || null;
  }

  hasKitchen(room: RoomModel): boolean {
    return room.specifity?.hasKitchen || false;
  }

  hasInternalShower(room: RoomModel): boolean {
    return room.specifity?.isInternalShower || false;
  }

  /**
   * Indique si le type d'unité est un appartement (affiche le nombre de chambres)
   */
  isApartmentType(room: RoomModel): boolean {
    return room.type === RoomType.SIMPLE_APARTMENT || room.type === RoomType.FURNISHED_APARTMENT;
  }

  // Actions sur les unités
  onViewUnit(room: RoomModel): void {
    this.viewService.openUnitDetails(room);
  }

  onEditUnit(room: RoomModel): void {

    if (!this.dialog) {
      return;
    }

    if (!room) {
      return;
    }

    try {
      const dialogRef = this.dialog.open(ModernUnitModalComponent, {
        width: '100%',
        maxWidth: '900px',
        disableClose: true,
        data: {
          mode: 'edit',
          property: this.property || { _id: this.propertyId },
          unit: room
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          // Recharger les données après modification
          this.reloadData();
          this.toastr.success(this.translateService.instant('NOTIFICATIONS.UNIT_MODIFIED_SUCCESS'), this.translateService.instant('COMMON.SUCCESS'));
        }
      });
    } catch (error) {
    }
  }

  getRoomLease(room: RoomModel): LocationModel | null {
    return room.isFree ? null : openLeaseOfRoom(room._id, this.locations);
  }

  /** Loyer du locataire en place ; prix de l'unité si elle est libre. */
  getRoomRent(room: RoomModel): number {
    return currentRent(this.getRoomLease(room), room);
  }

  onEditGaleryUnit(room: RoomModel): void {
    const dialogRef = this.dialog.open(GaleryComponent, {
      width: '900px',
      maxWidth: '95vw',
      height: '90vh',
      maxHeight: '90vh',
      panelClass: 'gallery-modal-dialog',
      disableClose: true,
      data: { room }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result?.mediaUpdated) {
        // Recharger les données de l'unité pour synchroniser les médias
        this.refreshUnitData(room._id);
      }
    });
  }

  private refreshUnitData(roomId: string): void {
    
    // Recharger les données de l'unité depuis le serveur
    this.store.dispatch(new RoomAction.FetchRoom(roomId));
  }

  // Méthodes pour les modals de paiement
  openAddPaymentModal(room: RoomModel): void {

    // Vérifier si la chambre est libre
    if (!room || room.isFree === true) {
      alert(this.translateService.instant('APP_ERRORS.PAYMENT_FREE_UNIT'));
      return;
    }

    // Récupérer les données du locataire et de la location
    const tenant = this.getTenantForRoom(room);
    const location = this.getLocationForRoom(room);

    // Ouvrir le nouveau modal moderne de paiement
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
        // Recharger les données de l'unité
        this.refreshUnitData(room._id);
      }
    });
  }

  openDeletePaymentModal(paymentData: any): void {
    if (!paymentData?.transaction || !paymentData?.history) {
      return;
    }

    const dialogRef = this.dialog.open(ModernDeletePaymentModalComponent, {
      width: '100%',
      maxWidth: '600px',
      disableClose: true,
      data: {
        transaction: paymentData.transaction,
        history: paymentData.history
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        // Recharger les données de l'unité
        if (paymentData.transaction?.roomId) {
          this.refreshUnitData(paymentData.transaction.roomId);
        }
      }
    });
  }

  openGeneratePaymentLinkModal(room: RoomModel, data: any): void {

    const dialogRef = this.dialog.open(GeneratePaymentLinkModalComponent, {
      width: '800px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'generate-payment-link-modal-dialog',
      disableClose: true,
      data: {
        room,
        tenant: data?.tenant,
        location: data?.location
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        // Optionnel: Recharger les données si nécessaire
      }
    });
  }

  private getTenantForRoom(room: RoomModel): LocataireModel | null {
    // Essayer de récupérer depuis le service de vue
    const selectedTenant = this.getSelectedTenant();
    if (selectedTenant && this.viewService.getSelectedRoom()?._id === room._id) {
      return selectedTenant;
    }

    // Rechercher dans les locataires du store par ID
    if (!room || room.isFree || !room.locataire) {
      return null;
    }

    const tenants = this.store.selectSnapshot(LocataireState.selectStateLocataireByPropertyId(this.propertyId));

    if (tenants && tenants.length > 0) {
      const tenant = tenants.find(t => t._id === room.locataire);
      if (tenant) {
        return tenant;
      }
    }

    return null;
  }

  private getLocationForRoom(room: RoomModel): LocationModel | null {
    if (!room || room.isFree) {
      return null;
    }

    // Rechercher dans les locations du store
    const locations = this.store.selectSnapshot(LocationState.selectStateLocationByPropertyId(this.propertyId));

    if (locations && locations.length > 0) {
      // Chercher une location active ou future (non terminée) pour cette chambre
      const location = locations.find(loc =>
        loc.room === room._id &&
        !loc.endedAt
      );

      if (location) {
        return location;
      }
    }

    // Si pas de location trouvée dans le store, créer une location temporaire

    const tenant = this.getTenantForRoom(room);
    if (tenant) {
      return {
        _id: null, // Pas d'ID - sera géré par le backend
        room: room._id,
        locataire: tenant._id,
        property: this.propertyId,
        startDate: new Date(),
        endDate: null,
        locationPriceUnit: room.price || 0,
        deposit: 0,
        status: 'active',
        isRunning: true,
        createdAt: new Date(),
        updatedAt: new Date()
      } as LocationModel;
    }

    return null;
  }

  /** Fin programmée du bail en cours, s'il y en a une. */
  getScheduledEnd(room: RoomModel): string | null {
    const end = room?.isFree ? null : openLeaseOfRoom(room?._id, this.locations)?.scheduledEndAt;
    return end ? formatDay(end) : null;
  }

  getVacantSince(room: RoomModel): string {
    if (!room) return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.UNKNOWN_DATE');

    // Vérifier si l'unité est actuellement occupée
    if (!room.isFree) {
      // Unité occupée (ou assignée future) - chercher la location par room, active ou future
      const roomLocations = this.locations
        .filter(loc => loc.room === room._id && !loc.endedAt)
        .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());

      const location = roomLocations[0];
      if (location?.startedAt) {
        return formatDay(location.startedAt);
      }

      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.UNKNOWN_DATE');
    }

    // Unité libre - récupérer toutes les locations pour cette unité
    const roomLocations = this.locations.filter(loc => loc.room === room._id);

    if (roomLocations.length === 0) {
      // Jamais occupé - utiliser la date de création de l'unité
      if (room.createdAt) {
        return formatDay(room.createdAt);
      }
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.UNKNOWN_DATE');
    }

    // Trouver la dernière location terminée (endedAt défini)
    const terminatedLocations = roomLocations
      .filter(loc => loc.endedAt && !loc.isRunning)
      .sort((a, b) => new Date(b.endedAt!).getTime() - new Date(a.endedAt!).getTime());

    if (terminatedLocations.length > 0) {
      // Utiliser la date de fin de la dernière location terminée
      const lastEndDate = terminatedLocations[0].endedAt;
      if (lastEndDate) {
        return formatDay(lastEndDate);
      }
    }

    // Si pas de location terminée mais des locations existent,
    // utiliser la date de création de l'unité
    if (room.createdAt) {
      return formatDay(room.createdAt);
    }

    return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.UNKNOWN_DATE');
  }

  /**
   * Obtenir le libellé selon le statut de l'unité
   * Pour une assignation future : "Entrée prévue le" au lieu de "Occupé depuis le"
   */
  getOccupancyLabel(room: RoomModel): string {
    if (!room) return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.SINCE');
    if (room.isFree) {
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.FREE_SINCE');
    }
    // Vérifier si la date d'entrée est dans le futur
    const location = this.locations
      .filter(loc => loc.room === room._id && !loc.endedAt)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime())[0];

    if (location?.startedAt && new Date(location.startedAt) > new Date()) {
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.ENTRY_PLANNED');
    }
    return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.OCCUPIED_SINCE');
  }

  /**
   * Calcule la date du prochain paiement pour une unité occupée
   * Réutilise la même logique que UnitDetailsService
   */
  /**
   * Historique rattaché à l'unité. `room` peut être peuplé, un simple id, ou
   * absent (unité supprimée) : `h.room._id` faisait planter l'affichage.
   */
  private isHistoryOfRoom(history: any, roomId: string): boolean {
    const room = history?.room;
    const id = typeof room === 'object' ? room?._id : room;
    return !!id && String(id) === String(roomId);
  }

  getNextPaymentDate(room: RoomModel): Date | null {
    if (!room || room.isFree !== false) return null;

    const location = this.locations.find(loc => loc.room === room._id && !loc.endedAt);
    if (!location?.startedAt) return null;

    const allPaymentHistory = this.store.selectSnapshot(HistoryLocationPaymentState.selectStateHistoryLocationPayments);
    // Historique du bail en cours (une entrée par bail : la première trouvée
    // pour l'unité pouvait être celle de l'ancien locataire)
    const roomHistory = allPaymentHistory?.find(h => String((h.location as any)?._id ?? h.location) === String(location._id))
      ?? allPaymentHistory?.find(h => this.isHistoryOfRoom(h, room._id));
    const payments = roomHistory?.transactions || [];

    return this.unitDetailsService.computeNextPaymentDate(location, payments, room);
  }

  /**
   * Indique si le prochain paiement est en retard
   */
  isNextPaymentOverdue(room: RoomModel): boolean {
    const next = this.getNextPaymentDate(room);
    return next ? next < new Date() : false;
  }

  // Méthodes pour les modals
  onAssignTenant(room: RoomModel): void {
    // Ouvrir le modal d'assignation avec la chambre pré-sélectionnée
    this.assignLocationModalService.openAssignLocationModal({
      propertyId: this.propertyId,
      roomId: room._id,
      assistant: true,
      returnUrl: this.router.url
    }).subscribe(result => {

      if (result && result.success) {
        // Recharger les données après succès
        this.reloadData();
        this.toastr.success(this.translateService.instant('NOTIFICATIONS.ASSIGNATION_SUCCESS'), this.translateService.instant('COMMON.SUCCESS'));
      } else if (result && result.success === false) {
        // Erreur réelle d'assignation
        this.toastr.error(this.translateService.instant('NOTIFICATIONS.ASSIGNATION_ERROR'), this.translateService.instant('COMMON.ERROR'));
      } else {
        // Annulation par l'utilisateur (result === null)
        // Pas de message pour une annulation normale
      }
    });
  }
  // Méthodes pour les modals
  onEditenant(tenant: LocataireModel): void {
    // Trouver la propriété et la chambre du locataire
    const property = this.property;
    if (!property) {
      this.toastr.error(this.translateService.instant('NOTIFICATIONS.PROPERTY_NOT_FOUND'), this.translateService.instant('COMMON.ERROR'));
      return;
    }

    // Ouvrir le nouveau modal moderne de modification de locataire
    this.dialog.open(ModernTenantModalComponent, {
      width: '100%',
      maxWidth: '800px',
      disableClose: true,
      data: {
        mode: 'edit',
        property,
        tenant
      }
    }).afterClosed().subscribe(result => {
      if (result) {
        // Recharger les données après modification
        this.reloadData();
        this.toastr.success(this.translateService.instant('NOTIFICATIONS.TENANT_MODIFIED_SUCCESS'), this.translateService.instant('COMMON.SUCCESS'));
      }
    });
  }

  onTerminateLease(room: RoomModel): void {

    if (!this.dialog) {
      return;
    }

    // Récupérer la location active ou future pour cette chambre depuis le store
    const locations = this.store.selectSnapshot(LocationState.selectStateLocations) as LocationModel[];
    const location = locations?.find((loc: LocationModel) => loc.room === room._id && !loc.endedAt);

    if (!location) {
      this.toastr.error(this.translateService.instant('NOTIFICATIONS.NO_LOCATION_FOUND'), this.translateService.instant('COMMON.ERROR'));
      return;
    }

    const tenant = this.getTenantForRoom(room);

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
          this.reloadData();
        }
      });
    } catch (error) {
    }
  }

  /**
   * Ouvre le modal de visualisation du contrat
   */
  onViewContract(room: RoomModel): void {

    if (!this.dialog) {
      return;
    }

    // Récupérer la location active ou future pour cette chambre depuis le store
    const locations = this.store.selectSnapshot(LocationState.selectStateLocations) as LocationModel[];
    const location = locations?.find((loc: LocationModel) => loc.room === room._id && !loc.endedAt);

    if (!location) {
      this.toastr.error(this.translateService.instant('NOTIFICATIONS.NO_LOCATION_FOUND'), this.translateService.instant('COMMON.ERROR'));
      return;
    }

    // Récupérer le locataire
    const tenants = this.store.selectSnapshot(LocataireState.selectStateLocataires) as LocataireModel[];
    const tenant = tenants?.find((t: LocataireModel) => t._id === location.locataire);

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

      dialogRef.afterClosed().subscribe(result => {
      });
    } catch (error) {
      this.toastr.error(this.translateService.instant('NOTIFICATIONS.CONTRACT_OPEN_ERROR'), this.translateService.instant('COMMON.ERROR'));
    }
  }

  onUnitPanelAction(action: { type: string; room: RoomModel; data?: any }): void {
    // Gérer les actions depuis le panneau de détails
    switch (action.type) {
    case 'edit':
      this.onEditUnit(action.room);
      break;
    case 'assign_tenant':
      this.onAssignTenant(action.room);
      break;
    case 'edit_tenant':
      this.onEditenant(action.data.tenant);
      break;
    case 'terminate_lease':
      this.onTerminateLease(action.room);
      break;
    case 'view_contract':
      this.onViewContract(action.room);
      break;
    case 'view_image':
    case 'view_media':
      this.openUnitMediaViewer(action.room, action.data?.url);
      break;
    case 'delete_media':
      this.deleteUnitMedia(action.room, action.data?.url);
      break;
    case 'edit_gallery':
      this.onEditGaleryUnit(action.room);
      // Notifier le panel de détail pour qu'il se mette à jour après fermeture du modal
      break;
    case 'add_payment':
      this.openAddPaymentModal(action.room);
      break;
    case 'delete_payment':
      this.openDeletePaymentModal(action.data);
      break;
    case 'generate_payment_link':
      this.openGeneratePaymentLinkModal(action.room, action.data);
      break;
    }
  }

  /** Visionneuse plein écran des photos de l'unité (navigation entre images). */
  private openUnitMediaViewer(room: RoomModel, mediaUrl?: string): void {
    const images = (room.medias || [])
      .filter(url => MediaUtil.classifyUrlSync(url) === 'image');
    const urls = mediaUrl && !images.includes(mediaUrl) ? [mediaUrl, ...images] : images;
    if (urls.length === 0) return;
    const currentIndex = Math.max(0, mediaUrl ? urls.indexOf(mediaUrl) : 0);
    this.dialog.open(ImageModalComponent, {
      width: '95vw',
      maxWidth: '1200px',
      maxHeight: '95vh',
      panelClass: 'image-viewer-dialog',
      data: {
        images: urls.map(url => ({ src: url, title: room.code || '', description: '' })),
        currentIndex,
      },
    });
  }

  /** Supprime un média de l'unité (GCS + référence dans la chambre). */
  private deleteUnitMedia(room: RoomModel, mediaUrl?: string): void {
    if (!mediaUrl) return;
    const message = this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.CONFIRM_DELETE_MEDIA')
      || this.translateService.instant('PROPERTY_PANELS.PERMANENTLY_DELETE_THIS_MEDIA_FILE');
    if (!window.confirm(message)) return;
    this.store.dispatch(new UploadFilesAction.RemoveUploadedFile({
      contentType: FileUploadContentType.FOR_ROOM_FILE,
      contentID: room._id,
      fileUrl: mediaUrl,
      contentRoomType: ContentUploadRoomType.FOR_ROOM,
    }));
  }

  getSelectedTenant(): LocataireModel | null {
    const room = this.viewService.getSelectedRoom();
    if (!room?.locataire) return null;

    // Chercher le locataire dans la liste des locataires chargés
    return this.locataires.find(locataire => locataire._id === room.locataire) || null;
  }

  // Méthodes utilitaires
  formatPrice(price: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  getDefaultImage(): string {
    // Image par défaut pour les unités sans image
    return 'assets/img/utils/house.png';
  }

  trackByRoomId(_index: number, room: RoomModel): string {
    return room._id;
  }

  // Variable pour contrôler l'affichage du modal

  /**
   * Obtenir la version mise à jour de l'unité sélectionnée depuis le store
   */
  getUpdatedSelectedRoom(): RoomModel | null {
    const selectedRoom = this.viewService.getSelectedRoom();
    if (!selectedRoom) return null;
    
    // Chercher la version mise à jour dans la liste locale
    const updatedRoom = this.rooms.find(r => r._id === selectedRoom._id);
    return updatedRoom || selectedRoom;
  }

  /**
   * Recharger les données après une assignation réussie
   */
  private reloadData(): void {
    this.reloadPropertyDetails();
  }

  /**
   * Recharge tout l'écran du bien (unités, locataires, baux, paiements,
   * historique) en une requête, puis les paiements de l'unité affichée.
   */
  private reloadPropertyDetails(): void {
    if (!this.propertyId) return;
    this.store.dispatch(new PropertyDetailsAction.Fetch(this.propertyId));
  }

  /**
   * Ouvrir le modal d'ajout d'une nouvelle unité
   */
  onAddUnit(): void {

    if (!this.dialog) {
      return;
    }

    if (this.propertyId) {

      try {
        const dialogRef = this.dialog.open(ModernUnitModalComponent, {
          width: '100%',
          maxWidth: '900px',
          disableClose: true,
          data: {
            mode: 'create',
            property: this.property || { _id: this.propertyId }
          }
        });

        dialogRef.afterClosed().subscribe(result => {
          if (result) {
            // Recharger les données après création
            this.reloadData();
            this.toastr.success(this.translateService.instant('NOTIFICATIONS.UNIT_CREATED_SUCCESS'), this.translateService.instant('COMMON.SUCCESS'));
          }
        });
      } catch (error) {
      }
    } else {
    }
  }

  // === MÉTHODES D'EXPORT ===

  private buildUnitsExportData(): any[] {
    return this.filteredRooms.map((room) => {
      const currentLocation = this.locations.find((location) => {
        const locationRoom = (location as any).room;
        const roomId = locationRoom?._id ?? locationRoom;
        return String(roomId) === String(room._id) && !(location as any).endedAt;
      });
      return {
        ...room,
        statusLabel: this.getRoomStatusLabel(room),
        occupied: this.getRoomStatus(room) === 'occupied',
        tenantName: this.getTenantName(room) || this.translateService.instant('PROPERTY_PANELS.VACANT'),
        entryDate: currentLocation?.startedAt || null,
        leaseRent: currentRent(currentLocation as LocationModel, room)
      };
    });
  }

  private getUnitsExportColumns(): ExportColumn[] {
    return [
      { key: 'code', label: 'Code', width: 12 },
      { key: 'type', label: this.translateService.instant('PROPERTY_PANELS.TYPE'), formatter: (value) => this.getRoomTypeLabel(value), width: 18 },
      { key: 'price', label: this.translateService.instant('PROPERTY_PANELS.UNIT_RENT'), formatter: ExportService.formatters.currency, total: true, width: 16 },
      { key: 'leaseRent', label: this.translateService.instant('PROPERTY_PANELS.LEASE_RENT'), formatter: ExportService.formatters.currency, width: 16 },
      { key: 'statusLabel', label: this.translateService.instant('PROPERTY_PANELS.STATUS'), width: 14 },
      { key: 'tenantName', label: this.translateService.instant('PROPERTY_PANELS.CURRENT_TENANT'), width: 24 },
      { key: 'entryDate', label: this.translateService.instant('PROPERTY_PANELS.MOVE_IN_DATE'), formatter: ExportService.formatters.date, width: 14 },
      { key: 'description', label: 'Description', width: 28 },
      { key: 'cautionPrice', label: this.translateService.instant('PROPERTY_PANELS.DEPOSIT'), formatter: ExportService.formatters.currency, width: 14 },
      { key: 'specifity.numberOfBathroom', label: this.translateService.instant('PROPERTY_PANELS.BATHROOMS'), width: 14 },
      { key: 'specifity.numberOfShower', label: this.translateService.instant('PROPERTY_PANELS.SHOWERS'), width: 12 },
      { key: 'specifity.hasKitchen', label: this.translateService.instant('PROPERTY_PANELS.KITCHEN'), formatter: ExportService.formatters.boolean, width: 10 },
      { key: 'isActiveForSouscription', label: this.translateService.instant('PROPERTY_PANELS.ACTIVE_FOR_RENTAL'), formatter: ExportService.formatters.boolean, width: 16 },
      { key: 'isShowToPublic', label: this.translateService.instant('PROPERTY_PANELS.VISIBLE_TO_THE_PUBLIC'), formatter: ExportService.formatters.boolean, width: 14 },
      { key: 'createdAt', label: this.translateService.instant('PROPERTY_PANELS.CREATED_ON'), formatter: ExportService.formatters.date, width: 14 }
    ];
  }

  /**
   * Exporter la liste des unités en CSV
   */
  exportUnitsToCSV(): void {
    const data = this.buildUnitsExportData();
    const propertyName = this.property?.name || `Propriete_${this.propertyId}`;
    this.exportService.exportToCSV({
      filename: 'Unites',
      propertyName,
      title: this.translateService.instant('PROPERTY_PANELS.UNIT_LIST'),
      subtitle: this.translateService.instant('PROPERTY_PANELS.PROPERTY', { p0: propertyName }),
      metadata: [
        { label: this.translateService.instant('PROPERTY_PANELS.EXPORTED_UNITS'), value: data.length },
        { label: this.translateService.instant('PROPERTY_PANELS.OCCUPIED_UNITS'), value: data.filter(row => row.occupied).length },
        { label: this.translateService.instant('PROPERTY_PANELS.TOTAL_MONTHLY_RENT'), value: ExportService.formatters.currency(data.reduce((sum, row) => sum + (Number(row.price) || 0), 0)) }
      ],
      columns: this.getUnitsExportColumns(),
      data
    });
  }

  /**
   * Exporter la liste des unités en Excel
   */
  exportUnitsToExcel(): void {
    const data = this.buildUnitsExportData();
    const propertyName = this.property?.name || `Propriete_${this.propertyId}`;
    this.exportService.exportToExcel({
      filename: 'Unites',
      sheetName: this.translateService.instant('PROPERTY_PANELS.UNITS'),
      propertyName,
      title: this.translateService.instant('PROPERTY_PANELS.UNIT_LIST'),
      subtitle: this.translateService.instant('PROPERTY_PANELS.PROPERTY', { p0: propertyName }),
      metadata: [
        { label: this.translateService.instant('PROPERTY_PANELS.EXPORTED_UNITS'), value: data.length },
        { label: this.translateService.instant('PROPERTY_PANELS.OCCUPIED_UNITS'), value: data.filter(row => row.occupied).length },
        { label: this.translateService.instant('PROPERTY_PANELS.TOTAL_MONTHLY_RENT'), value: ExportService.formatters.currency(data.reduce((sum, row) => sum + (Number(row.price) || 0), 0)) }
      ],
      columns: this.getUnitsExportColumns(),
      data
    });
  }

  /**
   * Supprimer une unité
   */
  onDeleteUnit(unit: RoomModel): void {

    if (!this.dialog) {
      return;
    }

    // Vérifier que l'unité n'est pas occupée
    if (!unit.isFree) {
      this.toastr.warning(this.translateService.instant('NOTIFICATIONS.CANNOT_DELETE_OCCUPIED_UNIT'), this.translateService.instant('COMMON.WARNING'));
      return;
    }

    const dialogRef = this.dialog.open(ModernDeleteUnitModalComponent, {
      width: '100%',
      maxWidth: '600px',
      disableClose: true,
      data: {
        unit,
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

  /**
   * Vérifier si l'utilisateur peut assigner des locataires
   * Utilise PropertyAccessService pour les gérants
   */
  canAssignTenant(): boolean {
    if (!this.propertyId) return false;
    return this.propertyAccessService.canManageTenants(this.propertyId);
  }

  /**
   * Vérifier si l'utilisateur peut résilier des contrats
   */
  canTerminateLease(): boolean {
    if (!this.propertyId) return false;
    return this.propertyAccessService.canManageContracts(this.propertyId);
  }

  /**
   * Vérifier si l'utilisateur peut gérer les unités (ajouter, modifier, supprimer)
   */
  canManageUnits(): boolean {
    if (!this.propertyId) return false;
    return this.propertyAccessService.canManageUnits(this.propertyId);
  }

  /**
   * Vérifier si l'utilisateur peut gérer les paiements
   */
  canManagePayments(): boolean {
    if (!this.propertyId) return false;
    return this.propertyAccessService.canManagePayments(this.propertyId);
  }

  /**
   * Vérifier si l'utilisateur est propriétaire
   */
  isOwner(): boolean {
    if (!this.propertyId) return false;
    return this.propertyAccessService.isOwner(this.propertyId);
  }

}
