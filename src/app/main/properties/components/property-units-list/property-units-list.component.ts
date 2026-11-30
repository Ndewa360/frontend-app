import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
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
import { AddPaymentModalComponent } from '../unit-details-panel/components/add-payment-modal/add-payment-modal.component';
import { UnitPaymentsTabComponent } from '../unit-details-panel/components/unit-payments-tab/unit-payments-tab.component';
import { UnitDetailsPanelComponent } from '../unit-details-panel/unit-details-panel.component';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'carbon-components-angular';
import { NgIf, NgFor, DatePipe } from '@angular/common';
import { toLocalIsoDate } from 'src/app/shared/utils/local-date';

export interface UnitAction {
  type: 'view' | 'edit' | 'assign_tenant' | 'terminate_lease' | 'manage_media' | 'toggle_status' | 'edit_galery' | 'edit_tenant';
  room: RoomModel;
  data?: any;
}

@Component({
  selector: 'app-property-units-list',
  templateUrl: './property-units-list.component.html',
  styleUrls: ['./property-units-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [NgIf, SelectModule, FormsModule, NgFor, UnitDetailsPanelComponent, UnitPaymentsTabComponent, AddPaymentModalComponent, DatePipe, TranslatePipe]
})
export class PropertyUnitsListComponent implements OnInit, OnDestroy {
  @Input() propertyId: string | null = null;
  @Output() unitAction = new EventEmitter<UnitAction>();
  @Output() addUnit = new EventEmitter<void>();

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

  // États des modals
  showAssignTenantModal: boolean = false;
  showTerminateLeaseModal: boolean = false;
  showUnitDetailsModal: boolean = false;
  selectedRoom: RoomModel | null = null;
  selectedTenantId: string = '';
  leaseStartDate: string = '';

  // Panneau latéral
  activePanelTab: string = 'details';
  panelTabs: { id: string; label: string }[] = [];

  // Données des paiements
  roomPayments: LocationPaymentModel[] = [];
  paymentHistory: HistoryLocationPaymentModel | null = null;
  loadingPayments: boolean = false;

  // Utilitaires pour le template
  Math = Math;
  leaseEndDate: string = '';
  terminationReason: string = '';
  availableTenants: LocataireModel[] = [];

  private destroy$ = new Subject<void>();
  private roomPaymentsSub?: Subscription;

  // Options de filtrage
  statusOptions = [
    { value: 'all', label: 'Tous les statuts', count: 0 },
    { value: 'available', label: 'Disponibles', count: 0 },
    { value: 'occupied', label: 'Occupées', count: 0 },
    { value: 'maintenance', label: 'En maintenance', count: 0 }
  ];

  typeOptions: { value: string; label: string; count: number }[] = [];

  sortOptions = [
    { value: 'name', label: 'Nom' },
    { value: 'price', label: 'Prix' },
    { value: 'type', label: 'Type' },
    { value: 'status', label: 'Statut' }
  ];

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

    // Attendre que les traductions soient chargées avant d'initialiser les onglets
    this.translateService.get('PROPERTY_DETAILS.UNIT_DETAILS.TABS.DETAILS').subscribe(() => {
      this.panelTabs = [
        { id: 'details', label: this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.TABS.DETAILS') },
        { id: 'tenant', label: this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.TABS.TENANT') },
        { id: 'payments', label: this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.TABS.PAYMENTS') },
        { id: 'actions', label: this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.TABS.ACTIONS') },
        { id: 'contract', label: this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.TABS.CONTRACT') },
        { id: 'gallery', label: this.translateService.instant('PROPERTY_DETAILS.UNIT_DETAILS.TABS.GALLERY') }
      ];
    });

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

    // Charger l'historique des paiements pour la propriété
    this.loadPaymentHistory();
    
    // Debug: Tester le service de traduction
    this.debugTranslationService();
  }
  
  private debugTranslationService(): void {
    
    // Test d'une traduction simple
    const testKey = 'COMMON.EDIT';
    const translation = this.translateService.instant(testKey);
    
    // Test avec observable
    this.translateService.get(testKey).subscribe(result => {
    });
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
      { value: 'all', label: 'Tous les types', count: this.rooms.length },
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
        aValue = a.price || 0;
        bValue = b.price || 0;
        break;
      case 'type':
        aValue = a.type || '';
        bValue = b.type || '';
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
    return room.code || `Unité ${room._id?.substring(0, 8)}`;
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
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.OCCUPIED') || 'Occupée';
    case 'available': 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.AVAILABLE') || 'Disponible';
    case 'maintenance': 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.MAINTENANCE') || 'En maintenance';
    default: 
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.AVAILABLE') || 'Disponible';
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

  getTenantStartDate(room: RoomModel): string {
    if (!room.locataire) return '';

    // Chercher le locataire par son ID dans le store
    const locataire = this.locataires.find(l => l._id === room.locataire);
    if (locataire && locataire.createdAt) {
      return new Date(locataire.createdAt).toLocaleDateString('fr-FR');
    }
    return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.UNKNOWN_DATE');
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

    // Charger les paiements pour cette unité
    this.updateRoomPayments();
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

    // Émettre l'événement pour compatibilité
    this.unitAction.emit({ type: 'edit', room });
  }

  onManageMedia(room: RoomModel): void {
    this.unitAction.emit({ type: 'manage_media', room });
  }

  onToggleStatus(room: RoomModel): void {
    this.unitAction.emit({ type: 'toggle_status', room });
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
      alert('Impossible d\'ajouter un paiement : cette unité est libre et n\'a pas de locataire assigné.');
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
        monthlyRent: room.price || 0,
        deposit: 0,
        status: 'active',
        isRunning: true,
        createdAt: new Date(),
        updatedAt: new Date()
      } as LocationModel;
    }

    return null;
  }

  // Méthodes pour les statistiques basées sur RoomModel
  getOccupiedUnitsCount(): number {
    return this.rooms.filter(room => room.isFree === false).length;
  }

  getAvailableUnitsCount(): number {
    return this.rooms.filter(room => room.isFree === true).length;
  }

  getVacantSince(room: RoomModel): string {
    if (!room) return 'Date inconnue';

    // Vérifier si l'unité est actuellement occupée
    if (!room.isFree) {
      // Unité occupée (ou assignée future) - chercher la location par room, active ou future
      const roomLocations = this.locations
        .filter(loc => loc.room === room._id && !loc.endedAt)
        .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());

      const location = roomLocations[0];
      if (location?.startedAt) {
        return new Date(location.startedAt).toLocaleDateString('fr-FR');
      }

      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.UNKNOWN_DATE');
    }

    // Unité libre - récupérer toutes les locations pour cette unité
    const roomLocations = this.locations.filter(loc => loc.room === room._id);

    if (roomLocations.length === 0) {
      // Jamais occupé - utiliser la date de création de l'unité
      if (room.createdAt) {
        return new Date(room.createdAt).toLocaleDateString('fr-FR');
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
        return new Date(lastEndDate).toLocaleDateString('fr-FR');
      }
    }

    // Si pas de location terminée mais des locations existent,
    // utiliser la date de création de l'unité
    if (room.createdAt) {
      return new Date(room.createdAt).toLocaleDateString('fr-FR');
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
      return this.translateService.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.ENTRY_PLANNED') || 'Entrée prévue le';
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

    return this.unitDetailsService.computeNextPaymentDate(location, payments, room.price || 0);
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
          this.toastr.success(this.translateService.instant('NOTIFICATIONS.CONTRACT_TERMINATED_SUCCESS'), this.translateService.instant('COMMON.SUCCESS'));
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

  closeAssignTenantModal(): void {
    this.showAssignTenantModal = false;
    this.selectedRoom = null;
    this.selectedTenantId = '';
    this.leaseStartDate = '';
  }

  closeUnitDetailsModal(): void {
    this.showUnitDetailsModal = false;
    this.selectedRoom = null;
  }

  onUnitDetailsAction(action: { type: string; room: RoomModel; data?: any }): void {
    // Gérer les actions depuis le modal de détails
    switch (action.type) {
    case 'edit':
      this.onEditUnit(action.room);
      break;
    case 'assign_tenant':
      this.onAssignTenant(action.room);
      break;
    case 'terminate_lease':
      this.onTerminateLease(action.room);
      break;
    case 'media_updated':
      // Rafraîchir les données si nécessaire
      break;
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
      || 'Supprimer définitivement ce média ?';
    if (!window.confirm(message)) return;
    this.store.dispatch(new UploadFilesAction.RemoveUploadedFile({
      contentType: FileUploadContentType.FOR_ROOM_FILE,
      contentID: room._id,
      fileUrl: mediaUrl,
      contentRoomType: ContentUploadRoomType.FOR_ROOM,
    }));
  }

  // Méthodes pour le panneau simplifié
  getSelectedRoomName(): string {
    const room = this.viewService.getSelectedRoom();
    return room?.code || `Unité ${room?._id?.substring(0, 8)}`;
  }

  getSelectedRoomType(): string {
    const room = this.viewService.getSelectedRoom();
    if (!room?.type) return 'Type inconnu';
    return UtilsString.getStringOfRoomType(room.type);
  }

  getSelectedRoomStatus(): string {
    const room = this.viewService.getSelectedRoom();
    if (!room) return 'Statut inconnu';
    if (room.isFree === true) return 'Disponible';
    if (room.isFree === false) return 'Occupée';
    return 'En maintenance';
  }

  getSelectedTenant(): LocataireModel | null {
    const room = this.viewService.getSelectedRoom();
    if (!room?.locataire) return null;

    // Chercher le locataire dans la liste des locataires chargés
    return this.locataires.find(locataire => locataire._id === room.locataire) || null;
  }

  formatDate(date: Date | string | undefined): string {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  // Nouvelles méthodes pour les fonctionnalités
  openAssignTenantModal(): void {
    const room = this.viewService.getSelectedRoom();
    if (room) {
      this.selectedRoom = room;
      this.showAssignTenantModal = true;
      // Fermer le panneau pour afficher le modal
      this.viewService.closeUnitDetails();
    }
  }

  showTerminateLeaseConfirmation(): void {
    const room = this.viewService.getSelectedRoom();
    if (room) {
      this.selectedRoom = room;
      this.showTerminateLeaseModal = true;
      // Fermer le panneau pour afficher le modal
      this.viewService.closeUnitDetails();
    }
  }

  showContractModal(): void {
    // TODO: Implémenter l'affichage du contrat
  }

  contactTenant(): void {
    const tenant = this.getSelectedTenant();
    if (tenant?.email) {
      window.open(`mailto:${tenant.email}`, '_blank');
    } else if (tenant?.phoneNumber) {
      window.open(`tel:${tenant.phoneNumber}`, '_blank');
    } else {
    }
  }

  // Méthodes pour la gestion des paiements
  loadPaymentHistory(): void {
    if (!this.propertyId) {
      return;
    }

    this.loadingPayments = true;
    // Historique chargé par la fiche du bien (PropertyDetailsAction.Fetch) avec le reste de l'écran

    // S'abonner aux paiements
    this.store.select(HistoryLocationPaymentState.selectStateHistoryLocationPayments)
      .pipe(takeUntil(this.destroy$))
      .subscribe((payments) => {
        this.loadingPayments = false;
        // Filtrer les paiements pour la chambre sélectionnée si une chambre est déjà sélectionnée
        if (this.viewService.getSelectedRoom()) {
          this.updateRoomPayments();
        }
      });
  }

  updateRoomPayments(): void {
    const selectedRoom = this.viewService.getSelectedRoom();
    if (!selectedRoom) {
      return;
    }

    // Un seul abonnement : chaque appel en ajoutait un, lié à l'unité de ce
    // moment, et les anciens réécrivaient les paiements d'une autre unité.
    this.roomPaymentsSub?.unsubscribe();
    this.roomPaymentsSub = this.store.select(HistoryLocationPaymentState.selectStateHistoryLocationPayments)
      .pipe(takeUntil(this.destroy$))
      .subscribe(allPaymentHistory => {

        if (!allPaymentHistory || allPaymentHistory.length === 0) {
          this.paymentHistory = null;
          this.roomPayments = [];
          return;
        }

        // Historique de l'unité, bail en cours de préférence (une entrée par bail)
        const histories = allPaymentHistory.filter(history => this.isHistoryOfRoom(history, selectedRoom._id));
        this.paymentHistory = histories.find(h => !(h.location as any)?.endedAt) ?? histories[0] ?? null;

        // Extraire les paiements individuels
        this.roomPayments = this.paymentHistory?.transactions || [];

      });
  }

  getRoomPayments(): LocationPaymentModel[] {
    return this.roomPayments.sort((a, b) =>
      new Date(b.datePayment).getTime() - new Date(a.datePayment).getTime()
    );
  }

  getTotalPayments(): number {
    return this.roomPayments.reduce((total, payment) => total + (payment.locationPaymentPrice || 0), 0);
  }

  getPaymentCount(): number {
    return this.roomPayments.length;
  }

  getPaymentStatusClass(payment: LocationPaymentModel): string {
    const paymentDate = new Date(payment.datePayment);
    const now = new Date();
    const daysDiff = Math.floor((now.getTime() - paymentDate.getTime()) / (1000 * 3600 * 24));

    if (daysDiff <= 5) return 'bg-green-100 border-green-200';
    if (daysDiff <= 30) return 'bg-blue-100 border-blue-200';
    return 'bg-yellow-100 border-yellow-200';
  }

  getPaymentStatusIcon(payment: LocationPaymentModel): string {
    const paymentDate = new Date(payment.datePayment);
    const now = new Date();
    const daysDiff = Math.floor((now.getTime() - paymentDate.getTime()) / (1000 * 3600 * 24));

    if (daysDiff <= 5) return 'text-green-600';
    if (daysDiff <= 30) return 'text-blue-600';
    return 'text-yellow-600';
  }

  formatPaymentDate(date: Date | string): string {
    return new Date(date).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  formatPaymentMonth(date: Date | string): string {
    return new Date(date).toLocaleDateString('fr-FR', {
      month: 'long',
      year: 'numeric'
    });
  }

  trackByPaymentId(index: number, payment: any): string {
    return payment.transaction?._id || payment._id || index.toString();
  }

  // Méthodes pour formater les données comme dans details-payment-locataire
  getFormattedPayments(): any[] {
    if (!this.paymentHistory) return [];

    const tenant = (this.paymentHistory as any).locataire;
    const location = (this.paymentHistory as any).location;
    const room = this.paymentHistory.room;

    // Transformer les données comme dans le composant existant
    const formattedData = this.paymentHistory.transactions.map((transaction) => ({
      chambre: this.getRoomString(room),
      tenantName: tenant?.fullName || tenant?.name || 'Locataire non renseigné',
      tenantEmail: tenant?.email || '',
      tenantPhone: tenant?.phoneNumber || '',
      unitCode: room?.code || '',
      unitType: room?.type ? this.getRoomTypeLabel(room.type) : '',
      unitRent: room?.price || 0,
      unitStatus: this.getSelectedRoomStatus(),
      entryDate: location?.startedAt ? new Date(location.startedAt).toLocaleDateString('fr-FR') : '',
      date_paiement: this.formatPaymentDateLong(transaction.datePayment),
      time: this.formatPaymentTime(transaction.datePayment),
      price: this.formatPrice(transaction.locationPaymentPrice || 0),
      rawAmount: transaction.locationPaymentPrice || 0,
      date: new Date(transaction.datePayment),
      history: this.paymentHistory,
      transaction
    }));

    // Trier par date décroissante comme dans le composant existant
    return formattedData.sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  getRoomString(room: RoomModel): string {
    let str = '';
    switch (room.type) {
    case 'room':
      str = `Chambre #${room.code}`;
      break;
    case 'studio':
      str = `Studio #${room.code}`;
      break;
    case 'simple_apartment':
      str = `Appartement #${room.code}`;
      break;
    case 'furnished_apartment':
      str = `Appartement Meublé #${room.code}`;
      break;
    default:
      str = `Unité #${room.code}`;
      break;
    }
    return str;
  }

  formatPaymentDateLong(date: Date | string): string {
    // Utiliser moment comme dans le composant existant
    return new Date(date).toLocaleDateString('fr-FR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  formatPaymentTime(date: Date | string): string {
    return new Date(date).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  // Actions pour les paiements
  viewPaymentDetails(payment: any): void {
    // TODO: Implémenter la visualisation des détails
  }

  editPayment(payment: any): void {

    if (!payment?.transaction || !payment?.history) {
      return;
    }

    // Récupérer les données nécessaires
    const room = this.rooms.find(r => r._id === payment.transaction.room);
    const tenant = payment.history?.locataire;
    const location = this.getLocationForRoom(room);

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
      if (result) {
        // Recharger les données de l'unité
        if (payment.transaction?.roomId) {
          this.refreshUnitData(payment.transaction.roomId);
        }
      }
    });
  }

  // Export CSV comme dans le composant existant
  exportPaymentsToCSV(): void {
    const payments = this.getFormattedPayments();
    if (payments.length === 0) return;

      const csvHeaders = [
        '#', 'Unité', 'Code unité', 'Type d\'unité', 'Statut unité', 'Locataire', 'Téléphone', 'Email',
        'Date d\'entrée', 'Date de paiement', 'Heure', 'Montant (XAF)', 'Mode de paiement',
        'Type', 'Référence', 'Motif', 'Loyer unité (XAF)'
      ];
      const csvData = payments.map((payment, index) => [
        index + 1,
        payment.chambre,
        payment.unitCode,
        payment.unitType,
        payment.unitStatus,
        payment.tenantName,
        payment.tenantPhone,
        payment.tenantEmail,
        payment.entryDate,
        payment.date_paiement,
        payment.time,
        payment.rawAmount,
        payment.transaction.paymentMethod || '',
        payment.transaction.paymentLocationType || 'LOCATION',
        payment.transaction.billingRef || '',
        payment.transaction.reason || '',
        payment.unitRent
      ]);

      const escape = (value: any): string => {
        if (value === null || value === undefined) return '';
        const text = String(value);
        return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
      };
  
      const csvContent = `\uFEFF${[
        csvHeaders.map(escape).join(','),
        ...csvData.map(row => row.map(escape).join(',')),
        '',
        [escape('Total encaissé'), escape(this.formatPrice(this.getTotalPayments()))].join(','),
        [escape('Nombre de paiements'), escape(payments.length)].join(','),
        [escape('Loyer unité'), escape(this.formatPrice(payments[0]?.unitRent || 0))].join(','),
        [escape('Généré le'), escape(new Date().toLocaleString('fr-FR'))].join(',')
      ].join('\r\n')}`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `Historique_paiements_${this.getSelectedRoomName()}_${toLocalIsoDate()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Méthode pour forcer le rechargement des paiements (debug)
  forceReloadPayments(): void {
    this.reloadPropertyDetails();
  }

  confirmAssignTenant(): void {
    if (this.selectedRoom && this.selectedTenantId && this.leaseStartDate) {
      this.unitAction.emit({
        type: 'assign_tenant',
        room: this.selectedRoom,
        data: {
          tenantId: this.selectedTenantId,
          startDate: this.leaseStartDate
        }
      });
      this.closeAssignTenantModal();
    }
  }

  loadAvailableTenants(): void {
    // Charger les locataires disponibles depuis le store
    // Un locataire est disponible s'il n'a pas de room assignée (room === null ou undefined)
    this.availableTenants = this.locataires.filter(locataire =>
      !locataire.room || locataire.room === null
    );
  }

  // Méthodes utilitaires
  formatPrice(price: number): string {
    return new Intl.NumberFormat('fr-CM', {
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

  // Méthodes pour les statistiques rapides basées sur RoomModel
  getOccupancyRate(): number {
    if (this.rooms.length === 0) return 0;
    const occupied = this.rooms.filter(room => room.isFree === false).length;
    return Math.round((occupied / this.rooms.length) * 100);
  }

  getTotalRevenue(): number {
    return this.rooms
      .filter(room => room.isFree === false)
      .reduce((sum, room) => sum + (room.price || 0), 0);
  }

  getAverageRent(): number {
    if (this.rooms.length === 0) return 0;
    const totalRent = this.rooms.reduce((sum, room) => sum + (room.price || 0), 0);
    return totalRent / this.rooms.length;
  }

  // Méthode pour créer les données d'unité pour le nouveau composant
  getCurrentUnitData(): any {
    const selectedRoom = this.viewService.getSelectedRoom();
    if (!selectedRoom) return null;

    const tenant = this.getSelectedTenant();

    return {
      room: selectedRoom,
      tenant,
      payments: this.roomPayments,
      paymentHistory: this.paymentHistory,
      location: null // TODO: Récupérer la location si elle existe
    };
  }

  // Variable pour contrôler l'affichage du modal
  showPaymentModal: boolean = false;

  // Gestion des actions de paiement du nouveau composant
  onPaymentAction(action: any): void {
    switch (action.type) {
    case 'add':
      // Vérifier si la chambre est libre avant d'autoriser l'ajout
      const selectedRoom = this.viewService.getSelectedRoom();
      if (!selectedRoom || selectedRoom.isFree === true) {
        alert('Impossible d\'ajouter un paiement : cette unité est libre et n\'a pas de locataire assigné.');
        return;
      }
      this.showAddPaymentModal();
      break;
    case 'view':
      break;
    case 'edit':
      this.editPayment(action.data);
      break;
    case 'delete':
      this.openDeletePaymentModal(action.data);
      break;
    case 'export':
      break;
    }
  }

  // Méthode pour afficher le modal d'ajout de paiement
  showAddPaymentModal(): void {
    const selectedRoom = this.viewService.getSelectedRoom();

    // Vérifier si la chambre est libre
    if (!selectedRoom || selectedRoom.isFree === true) {
      alert('Impossible d\'ajouter un paiement : cette unité est libre et n\'a pas de locataire assigné.');
      return;
    }

    // Vérifier si un locataire est assigné
    const tenant = this.getSelectedTenant();
    if (!tenant) {
      alert('Impossible d\'ajouter un paiement : aucun locataire n\'est assigné à cette unité.');
      return;
    }

    this.showPaymentModal = true;
  }

  // Méthode pour fermer le modal
  closePaymentModal(): void {
    this.showPaymentModal = false;
  }

  // Méthode appelée quand un paiement est ajouté
  onPaymentAdded(payment: any): void {
    this.closePaymentModal();

    // Recharger les données de paiement
    this.reloadPropertyDetails();
  }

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
    this.store.dispatch(new PropertyDetailsAction.Fetch(this.propertyId))
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.updateRoomPayments());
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
        tenantName: this.getTenantName(room) || 'Libre',
        entryDate: currentLocation?.startedAt || null,
        leaseRent: currentLocation?.locationPriceUnit || room.price || 0
      };
    });
  }

  private getUnitsExportColumns(): ExportColumn[] {
    return [
      { key: 'code', label: 'Code', width: 12 },
      { key: 'type', label: 'Type', formatter: (value) => this.getRoomTypeLabel(value), width: 18 },
      { key: 'price', label: 'Loyer unité', formatter: ExportService.formatters.currency, total: true, width: 16 },
      { key: 'leaseRent', label: 'Loyer du bail', formatter: ExportService.formatters.currency, width: 16 },
      { key: 'statusLabel', label: 'Statut', width: 14 },
      { key: 'tenantName', label: 'Locataire actuel', width: 24 },
      { key: 'entryDate', label: 'Date d\'entrée', formatter: ExportService.formatters.date, width: 14 },
      { key: 'description', label: 'Description', width: 28 },
      { key: 'cautionPrice', label: 'Caution', formatter: ExportService.formatters.currency, width: 14 },
      { key: 'specifity.numberOfBathroom', label: 'Salles de bain', width: 14 },
      { key: 'specifity.numberOfShower', label: 'Douches', width: 12 },
      { key: 'specifity.hasKitchen', label: 'Cuisine', formatter: ExportService.formatters.boolean, width: 10 },
      { key: 'isActiveForSouscription', label: 'Actif pour location', formatter: ExportService.formatters.boolean, width: 16 },
      { key: 'isShowToPublic', label: 'Visible au public', formatter: ExportService.formatters.boolean, width: 14 },
      { key: 'createdAt', label: 'Date de création', formatter: ExportService.formatters.date, width: 14 }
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
      title: 'Liste des unités',
      subtitle: `Bien : ${propertyName}`,
      metadata: [
        { label: 'Unités exportées', value: data.length },
        { label: 'Unités occupées', value: data.filter(row => row.statusLabel === 'Occupée').length },
        { label: 'Loyer mensuel total', value: ExportService.formatters.currency(data.reduce((sum, row) => sum + (Number(row.price) || 0), 0)) }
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
      sheetName: 'Unités',
      propertyName,
      title: 'Liste des unités',
      subtitle: `Bien : ${propertyName}`,
      metadata: [
        { label: 'Unités exportées', value: data.length },
        { label: 'Unités occupées', value: data.filter(row => row.statusLabel === 'Occupée').length },
        { label: 'Loyer mensuel total', value: ExportService.formatters.currency(data.reduce((sum, row) => sum + (Number(row.price) || 0), 0)) }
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
