import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { currentRent } from 'src/app/shared/utils/lease-rent';
import { ScheduledLeaseEndComponent } from '../scheduled-lease-end/scheduled-lease-end.component';
import { UpcomingRentComponent } from '../upcoming-rent/upcoming-rent.component';
import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, OnChanges, SimpleChanges } from '@angular/core';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { LocataireModel, RoomModel, LocationModel, LocationState, RoomState, LocationPaymentModel, LocationPaymentState, HistoryLocationPaymentState, PropertyDetailsAction } from 'src/app/shared/store';
import { ModernPaymentModalComponent } from '../modern-payment-modal/modern-payment-modal.component';
import { ModernDeletePaymentModalComponent } from '../modern-delete-payment-modal/modern-delete-payment-modal.component';
import { PaymentReceiptModalComponent } from '../payment-receipt-modal/payment-receipt-modal.component';
import { PaymentDetailsModalComponent } from '../payment-details-modal/payment-details-modal.component';
import { AssignLocationModalService } from 'src/app/main/assign-location/services/assign-location-modal.service';
import { GeneratePaymentLinkModalComponent } from '../generate-payment-link-modal/generate-payment-link-modal.component';
import { NgIf, NgFor } from '@angular/common';
import { toLocalIsoDate } from 'src/app/shared/utils/local-date';

interface Tab {
  label: string;
  icon: string;
}

interface TenantPaymentGroup {
  roomName: string;
  roomId: string;
  payments: LocationPaymentModel[];
  total: number;
  dateRange: {
    start: Date;
    end: Date;
  };
}

@Component({
  selector: 'app-tenant-details-panel',
  templateUrl: './tenant-details-panel.component.html',
  styleUrls: ['./tenant-details-panel.component.scss'],
  animations: [
    trigger('slideIn', [
      state('false', style({
        transform: 'translateX(100%)',
        visibility: 'hidden'
      })),
      state('true', style({
        transform: 'translateX(0)',
        visibility: 'visible'
      })),
      transition('false => true', [
        style({ visibility: 'visible' }),
        animate('300ms cubic-bezier(0.4, 0, 0.2, 1)')
      ]),
      transition('true => false', [
        animate('300ms cubic-bezier(0.4, 0, 0.2, 1)'),
        style({ visibility: 'hidden' })
      ])
    ]),
    trigger('contentFade', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateY(10px)' }),
        animate('200ms 100ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
      ])
    ])
  ],
  standalone: true,
  imports: [ScheduledLeaseEndComponent, UpcomingRentComponent, NgIf, NgFor, TranslatePipe]
})
export class TenantDetailsPanelComponent implements OnInit, OnDestroy, OnChanges {
  @Input() isOpen: boolean = false;
  @Input() tenant: LocataireModel | null = null;
  @Input() propertyId: string = '';
  
  @Output() closePanel = new EventEmitter<void>();
  @Output() editTenant = new EventEmitter<LocataireModel>();
  @Output() assignRoom = new EventEmitter<LocataireModel>();
  @Output() viewContract = new EventEmitter<LocataireModel>();
  @Output() cancelContract = new EventEmitter<LocataireModel>();
  @Output() addPayment = new EventEmitter<LocataireModel>();

  // État des onglets
  activeTabIndex: number = 0;
  isContentVisible: boolean = false;
  
  // Données liées
  currentRoom: RoomModel | null = null;
  currentLocation: LocationModel | null = null;
  tenantPayments: LocationPaymentModel[] = [];
  /** Tous les baux du locataire, terminés compris (une unité peut changer de locataire). */
  tenantHistories: any[] = [];

  // Subject pour la gestion des observables
  private destroy$ = new Subject<void>();
  
  // Configuration des onglets
  tabs: Tab[] = [];

  constructor(
    private store: Store,
    private router: Router,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private translate: TranslateService,
    private assignLocationModalService: AssignLocationModalService
    
  ) {}

  ngOnInit(): void {
    this.initializeTabs();
    this.loadTenantData();
  }

  private initializeTabs(): void {
    this.tabs = [
      {
        label: this.translate.instant('TENANT_DETAILS.TABS.OVERVIEW'),
        icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'
      },
      {
        label: this.translate.instant('TENANT_DETAILS.TABS.ROOM'),
        icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'
      },
      {
        label: this.translate.instant('TENANT_DETAILS.TABS.PAYMENT_HISTORY'),
        icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1'
      }
    ];
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tenant'] || changes['isOpen']) {
      this.loadTenantData();
    }

    if (changes['isOpen']) {
      if (this.isOpen) {
        // Empêcher le scroll du body
        document.body.style.overflow = 'hidden';
        setTimeout(() => {
          this.isContentVisible = true;
        }, 100);
      } else {
        // Restaurer le scroll du body
        document.body.style.overflow = 'auto';
        this.isContentVisible = false;
      }
    }
  }

  ngOnDestroy(): void {
    // Restaurer le scroll du body au cas où le composant serait détruit avec le panneau ouvert
    document.body.style.overflow = 'auto';
    // Nettoyer les observables
    this.destroy$.next();
    this.destroy$.complete();
  }

  // === MÉTHODES DE CHARGEMENT DES DONNÉES ===

  private loadTenantData(): void {
    if (!this.tenant || !this.propertyId) return;

    // Charger la chambre actuelle
    this.loadCurrentRoom();

    // Charger tous les baux (historique des chambres) puis la location actuelle
    this.loadTenantHistories();
    this.loadCurrentLocation();

    // Charger l'historique des paiements
    this.loadTenantPayments();
  }

  /** Identifiant d'une référence, peuplée ({ _id }) ou non. */
  private refOf(value: any): string {
    return value == null ? '' : String(value?._id ?? value);
  }

  private loadTenantHistories(): void {
    if (!this.tenant?._id || !this.propertyId) {
      this.tenantHistories = [];
      return;
    }
    const tenantId = this.tenant._id.toString();
    this.store.select(HistoryLocationPaymentState.selectStateHistoryLocationPaymentByPropertyId(this.propertyId))
      .pipe(takeUntil(this.destroy$))
      .subscribe((histories: any[]) => {
        this.tenantHistories = (histories || [])
          .filter(h =>
            this.refOf(h.locataire) === tenantId ||
            this.refOf(h.location?.locataire) === tenantId
          )
          .sort((a, b) =>
            new Date(b.location?.startedAt ?? 0).getTime() - new Date(a.location?.startedAt ?? 0).getTime()
          );
        // La chambre et la location actuelles peuvent dépendre de ces baux.
        this.loadCurrentLocation();
        this.loadCurrentRoom();
      });
  }

  private loadCurrentRoom(): void {
    const roomRef = this.tenant?.room ?? this.currentLocation?.room;
    if (!roomRef) {
      this.currentRoom = null;
      return;
    }
    const tenantRoomId = typeof roomRef === 'object'
      ? (roomRef as any)?._id?.toString()
      : roomRef?.toString();
    const rooms = this.store.selectSnapshot(RoomState.selectStateRoomByPropertyId(this.propertyId));
    this.currentRoom = rooms?.find((room: RoomModel) => room._id?.toString() === tenantRoomId) || null;
  }

  private loadCurrentLocation(): void {
    if (!this.tenant?._id) {
      this.currentLocation = null;
      return;
    }
    // Le bail en cours vient de l'historique complet (les baux terminés n'y
    // sont plus confondus avec l'occupation actuelle).
    const running = this.tenantHistories.find(h => h.location?.isRunning)
      ?? this.tenantHistories.find(h => !h.location?.endedAt);
    if (running?.location) {
      this.currentLocation = running.location;
      return;
    }
    const tenantId = this.tenant._id.toString();
    const locations = this.store.selectSnapshot(LocationState.selectStateLocationByPropertyId(this.propertyId));
    this.currentLocation = locations?.find((location: LocationModel) => {
      const locTenantId = typeof location.locataire === 'object'
        ? (location.locataire as any)?._id?.toString()
        : location.locataire?.toString();
      return locTenantId === tenantId && location.isRunning === true;
    }) || null;
  }

  private loadTenantPayments(): void {
    if (!this.tenant?._id || !this.propertyId) {
      this.tenantPayments = [];
      return;
    }

    // Utiliser un observable pour s'assurer que les données sont à jour
    this.store.select(LocationPaymentState.selectStateLocationPaymentByPropertyId(this.propertyId))
      .pipe(takeUntil(this.destroy$))
      .subscribe((payments: LocationPaymentModel[]) => {
        if (payments && this.tenant?._id) {
          const tenantId = this.tenant._id.toString();
          this.tenantPayments = payments.filter((payment: LocationPaymentModel) => {
            const payLocataireId = typeof payment.locataire === 'object'
              ? (payment.locataire as any)?._id?.toString()
              : payment.locataire?.toString();
            return payLocataireId === tenantId;
          });
        } else {
          this.tenantPayments = [];
        }
      });
  }

  // === MÉTHODES DE NAVIGATION ===

  setActiveTab(index: number): void {
    this.activeTabIndex = index;
  }

  onClosePanel(): void {
    this.closePanel.emit();
  }

  // === MÉTHODES D'INFORMATION DU LOCATAIRE ===

  getTenantName(): string {
    return this.tenant?.fullName || this.translate.instant('TENANT_DETAILS.DEFAULTS.NO_NAME');
  }

  getTenantEmail(): string {
    return this.tenant?.email || this.translate.instant('TENANT_DETAILS.DEFAULTS.NO_EMAIL');
  }

  getTenantPhone(): string {
    return this.tenant?.phoneNumber || this.translate.instant('TENANT_DETAILS.DEFAULTS.NO_PHONE');
  }

  getTenantStatus(): 'active' | 'inactive' | 'pending' {
    if (this.currentLocation?.isRunning) {
      return 'active';
    }
    return 'inactive';
  }

  // === HISTORIQUE DES CHAMBRES (baux terminés) ===

  getPastLeaseHistories(): any[] {
    return this.tenantHistories.filter(h => h.location && !h.location.isRunning);
  }

  getLeaseRoomName(history: any): string {
    const room = history?.room || this.store.selectSnapshot(RoomState.selectStateRoom(this.refOf(history?.location?.room)));
    return room ? (room.code || this.translate.instant('TENANT_DETAILS.DEFAULTS.UNKNOWN_ROOM')) : this.translate.instant('TENANT_DETAILS.DEFAULTS.UNKNOWN_ROOM');
  }

  getLeasePeriod(history: any): string {
    const start = history?.location?.startedAt ? this.formatDate(history.location.startedAt) : this.translate.instant('TENANT_DETAILS.DEFAULTS.DATE_NA');
    const end = history?.location?.endedAt ? this.formatDate(history.location.endedAt) : this.translate.instant('TENANT_DETAILS.STATUS_LABELS.ACTIVE');
    return `${start} - ${end}`;
  }

  getLeaseReason(history: any): string | null {
    return history?.location?.removeReason || history?.location?.description || null;
  }

  getTenantStatusLabel(): string {
    const status = this.getTenantStatus();
    switch (status) {
    case 'active': return this.translate.instant('TENANT_DETAILS.STATUS_LABELS.ACTIVE');
    case 'inactive': return this.translate.instant('TENANT_DETAILS.STATUS_LABELS.INACTIVE');
    case 'pending': return this.translate.instant('TENANT_DETAILS.STATUS_LABELS.PENDING');
    default: return this.translate.instant('TENANT_DETAILS.STATUS_LABELS.UNKNOWN');
    }
  }

  // === MÉTHODES D'INFORMATION DE LA CHAMBRE ===

  getCurrentRoomName(): string {
    return this.currentRoom?.code || this.translate.instant('TENANT_DETAILS.DEFAULTS.NO_ROOM');
  }

  getCurrentRoomType(): string {
    if (!this.currentRoom) return '';

    switch (this.currentRoom.type) {
    case 'room': return this.translate.instant('TENANT_DETAILS.ROOM_TYPES.ROOM');
    case 'studio': return this.translate.instant('TENANT_DETAILS.ROOM_TYPES.STUDIO');
    case 'simple_apartment': return this.translate.instant('TENANT_DETAILS.ROOM_TYPES.SIMPLE_APARTMENT');
    case 'furnished_apartment': return this.translate.instant('TENANT_DETAILS.ROOM_TYPES.FURNISHED_APARTMENT');
    default: return this.currentRoom.type || '';
    }
  }

  get monthlyRent(): number {
    return currentRent(this.currentLocation, this.currentRoom);
  }

  hasAssignedRoom(): boolean {
    return !!this.tenant?.room && !!this.currentRoom;
  }

  // === MÉTHODES DE FORMATAGE ===

  formatPrice(price: number | null | undefined): string {
    if (!price) return this.translate.instant('TENANT_DETAILS.DEFAULTS.PRICE_ZERO');
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  formatDate(date: Date | string | null | undefined): string {
    if (!date) return this.translate.instant('TENANT_DETAILS.DEFAULTS.DATE_NA');
    return new Date(date).toLocaleDateString(appLocale(), {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  // === MÉTHODES D'ACTIONS ===

  onEditTenant(): void {
    if (this.tenant) {
      this.editTenant.emit(this.tenant);
    }
  }

  onAssignRoom(): void {
    if (this.tenant) {
      // propertyId: this.propertyId,
      this.assignLocationModalService.openAssignLocationModal({
        propertyId: this.propertyId,
        locataireId: this.tenant._id,
        assistant: true,
        returnUrl: this.router.url
      }).subscribe(result => {

        if (result && result.success) {
          // Recharger les données après succès
          this.reloadData();
          this.toastr.success(this.translate.instant('NOTIFICATIONS.ASSIGNATION_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
        } else if (result && result.success === false) {
          // Erreur réelle d'assignation
          this.toastr.error(this.translate.instant('NOTIFICATIONS.ASSIGNATION_ERROR'), this.translate.instant('COMMON.ERROR'));
        } else {
          // Annulation par l'utilisateur (result === null)
          // Pas de message pour une annulation normale
        }
      });
    }
  }

  /** Bail ouvert du locataire, lu dans l'état (à jour après une programmation ou une annulation de fin). */
  get openLease(): LocationModel | null {
    return (this.store.selectSnapshot(LocationState.selectStateLocations) as LocationModel[] || [])
      .find((lease) => !lease.endedAt && lease._id === this.currentLocation?._id) ?? null;
  }

  onViewContract(): void {
    if (this.tenant) {
      this.viewContract.emit(this.tenant);
    }
  }

  onCancelContract(): void {
    if (this.tenant) {
      this.cancelContract.emit(this.tenant);
    }
  }

  onAddPayment(): void {
    if (this.tenant) {
      this.addPayment.emit(this.tenant);
    }
  }

  onGeneratePaymentLink(): void {
    if (!this.currentRoom || !this.currentLocation || !this.dialog) return;
    this.dialog.open(GeneratePaymentLinkModalComponent, {
      width: '800px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      disableClose: true,
      data: {
        room: this.currentRoom,
        tenant: this.tenant,
        location: this.currentLocation
      }
    });
  }

  // === MÉTHODES DE PAIEMENTS ===

  getTotalPayments(): number {
    return this.tenantPayments.reduce((total, payment) => total + (payment.locationPaymentPrice || 0), 0);
  }

  getPaymentCount(): number {
    return this.tenantPayments.length;
  }

  getAveragePayment(): number {
    if (this.tenantPayments.length === 0) return 0;
    return this.getTotalPayments() / this.tenantPayments.length;
  }

  getLastPaymentDate(): Date | null {
    if (this.tenantPayments.length === 0) return null;
    
    const sortedPayments = [...this.tenantPayments].sort((a, b) => 
      new Date(b.datePayment).getTime() - new Date(a.datePayment).getTime()
    );
    
    return new Date(sortedPayments[0].datePayment);
  }

  getPaymentsByRoom(): TenantPaymentGroup[] {
    const groupedPayments: { [roomId: string]: TenantPaymentGroup } = {};

    this.tenantPayments.forEach(payment => {
      const roomId = this.refOf(payment.room) || 'unknown';
      
      if (!groupedPayments[roomId]) {
        const room = this.store.selectSnapshot(RoomState.selectStateRoom(roomId));
        groupedPayments[roomId] = {
          roomId,
          roomName: room?.code || this.translate.instant('TENANT_DETAILS.DEFAULTS.UNKNOWN_ROOM'),
          payments: [],
          total: 0,
          dateRange: {
            start: new Date(payment.datePayment),
            end: new Date(payment.datePayment)
          }
        };
      }

      groupedPayments[roomId].payments.push(payment);
      groupedPayments[roomId].total += payment.locationPaymentPrice || 0;

      // Mettre à jour la plage de dates
      const paymentDate = new Date(payment.datePayment);
      if (paymentDate < groupedPayments[roomId].dateRange.start) {
        groupedPayments[roomId].dateRange.start = paymentDate;
      }
      if (paymentDate > groupedPayments[roomId].dateRange.end) {
        groupedPayments[roomId].dateRange.end = paymentDate;
      }
    });

    // Trier les paiements dans chaque groupe par date décroissante
    Object.values(groupedPayments).forEach(group => {
      group.payments.sort((a, b) => new Date(b.datePayment).getTime() - new Date(a.datePayment).getTime());
    });

    // Trier les groupes par date du paiement le plus récent (décroissant)
    return Object.values(groupedPayments).sort((a, b) =>
      b.dateRange.end.getTime() - a.dateRange.end.getTime()
    );
  }

  // === MÉTHODES DE TRACKING ===

  trackByRoomId(_: number, group: TenantPaymentGroup): string {
    return group.roomId;
  }

  trackByPaymentId(index: number, payment: LocationPaymentModel): string {
    return payment._id || index.toString();
  }

  // === MÉTHODES UTILITAIRES ===
  /**
     * Recharger les données après une assignation réussie
     */
  private reloadData(): void {
    if (!this.propertyId) return;
    // Tout l'écran du bien en une requête, puis les paiements du locataire
    this.store.dispatch(new PropertyDetailsAction.Fetch(this.propertyId))
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.loadTenantPayments());
  }
    
  getUniquePaymentIdentifier(payment: LocationPaymentModel): string {
    // Créer un identifiant unique basé sur plusieurs propriétés
    const date = new Date(payment.datePayment).getTime();
    const amount = payment.locationPaymentPrice || 0;
    const id = payment._id?.substring(0, 8) || 'unknown';
    return `${id}-${date}-${amount}`;
  }

  getPaymentDisplayRef(payment: LocationPaymentModel): string {
    // Si les billingRef sont identiques, utiliser un identifiant alternatif
    if (payment.billingRef) {
      return payment.billingRef;
    }
    // Fallback: créer une référence basée sur la date et le montant
    const date = new Date(payment.datePayment);
    const dateStr = toLocalIsoDate(date).replace(/-/g, '');
    const amount = payment.locationPaymentPrice || 0;
    return `PAY-${dateStr}-${amount}`;
  }

  isDuplicateRef(payment: LocationPaymentModel): boolean {
    // Vérifier si cette référence apparaît plusieurs fois
    const sameRefCount = this.tenantPayments.filter(p => p.billingRef === payment.billingRef).length;
    return sameRefCount > 1;
  }

  // === MÉTHODES POUR LES MODALS DE PAIEMENT ===

  /**
   * Construit les données de paiement nécessaires pour les modals
   */
  /** Bail auquel appartient un paiement (l'unité peut avoir plusieurs baux). */
  getHistoryForPayment(payment: LocationPaymentModel): any {
    if (!payment) return null;
    const paymentId = this.refOf(payment);
    const locationId = this.refOf((payment as any).location);
    return this.tenantHistories.find(h =>
      (paymentId && h.transactions?.some((t: any) => this.refOf(t) === paymentId)) ||
      (locationId && this.refOf(h.location) === locationId)
    ) || null;
  }

  getLocationForPayment(payment: LocationPaymentModel): LocationModel | null {
    return this.getHistoryForPayment(payment)?.location ?? this.currentLocation;
  }

  private buildPaymentModalData(payment: LocationPaymentModel): {transaction: any, history: any} {
    // Le bail du paiement est prioritaire : le locataire a pu changer de
    // chambre, ou le bail a été résilié (l'unité peut être libre aujourd'hui).
    const existingHistory = this.getHistoryForPayment(payment);
    const room = existingHistory?.room
      ?? this.store.selectSnapshot(RoomState.selectStateRoom(this.refOf(payment.room)));

    // Construire l'objet history avec les données nécessaires
    const history = existingHistory || {
      locataire: this.tenant,
      room,
      property: { _id: this.propertyId },
      location: this.currentLocation || null,
      transactions: [payment]
    };

    return {
      transaction: payment,
      history
    };
  }

  /**
   * Ouvre les détails d'un paiement (avec accès au reçu)
   */
  onViewPayment(payment: LocationPaymentModel): void {
    if (!payment) return;
    const room = this.getHistoryForPayment(payment)?.room
      ?? this.store.selectSnapshot(RoomState.selectStateRoom(this.refOf(payment.room)));
    this.dialog.open(PaymentDetailsModalComponent, {
      width: '520px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        payment,
        tenantName: this.tenant?.fullName,
        roomName: room?.code
      }
    }).afterClosed().subscribe(result => {
      if (result === 'receipt') this.onViewReceipt(payment);
    });
  }

  /**
   * Ouvre le modal de reçu d'un paiement
   */
  onViewReceipt(payment: LocationPaymentModel): void {
    if (!payment || !this.dialog) return;
    const history = this.getHistoryForPayment(payment);
    const room = history?.room
      ?? this.store.selectSnapshot(RoomState.selectStateRoom(this.refOf(payment.room)));
    const owner = this.store.selectSnapshot((state: any) => state.userprofile?.userProfile);
    // Passer la location et les paiements du même bail pour la période exacte
    const allPayments = history?.transactions?.length
      ? history.transactions
      : this.tenantPayments.filter(p => this.refOf(p.room) === this.refOf(payment.room));
    this.dialog.open(PaymentReceiptModalComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        payment,
        tenant: this.tenant ? { fullName: this.tenant.fullName, email: this.tenant.email, phoneNumber: this.tenant.phoneNumber } : null,
        room: room ? { code: room.code, price: room.price, type: room.type } : null,
        owner: owner ? { name: owner.name || owner.fullName, email: owner.email, phoneNumber: owner.phoneNumber } : null,
        location: history?.location ?? this.currentLocation,
        allPayments
      }
    });
  }

  /**
   * Ouvre le modal de modification d'un paiement
   */
  onEditPayment(payment: LocationPaymentModel): void {
    if (!payment || !this.tenant || !this.dialog) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_MISSING'), this.translate.instant('COMMON.ERROR'));
      return;
    }
    const historyForPayment = this.getHistoryForPayment(payment);
    const room = historyForPayment?.room
      ?? this.store.selectSnapshot(RoomState.selectStateRoom(this.refOf(payment.room)));
    try {
      const dialogRef = this.dialog.open(ModernPaymentModalComponent, {
        width: '100%',
        maxWidth: '800px',
        disableClose: true,
        data: {
          mode: 'edit',
          transaction: payment,
          room: room || null,
          tenant: historyForPayment?.locataire || this.tenant,
          location: historyForPayment?.location || this.currentLocation || null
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
  onDeletePayment(payment: LocationPaymentModel): void {
    if (!payment || !this.tenant || !this.dialog) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_MISSING'), this.translate.instant('COMMON.ERROR'));
      return;
    }
    const paymentData = this.buildPaymentModalData(payment);
    try {
      const dialogRef = this.dialog.open(ModernDeletePaymentModalComponent, {
        width: '500px',
        maxWidth: '95vw',
        disableClose: true,
        data: { transaction: paymentData.transaction, history: paymentData.history }
      });
      dialogRef.afterClosed().subscribe(result => {
        if (result) this.toastr.success(this.translate.instant('NOTIFICATIONS.PAYMENT_DELETED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }
}
