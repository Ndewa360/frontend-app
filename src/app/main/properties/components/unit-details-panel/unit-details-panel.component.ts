import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, OnChanges, SimpleChanges, HostListener } from '@angular/core';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { trigger, state, style, transition, animate, keyframes } from '@angular/animations';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import {
  RoomModel,
  LocataireModel,
  LocataireState,
  RoomType,
  RoomState,
  UserProfileState
} from 'src/app/shared/store';
import { UtilsString } from 'src/app/shared/utils';
import { UnitDetailsService, UnitDetailsData } from '../../services/unit-details.service';
import { PaymentAction } from './components/unit-payments-tab/unit-payments-tab.component';
import { ModernPaymentModalComponent } from '../modern-payment-modal/modern-payment-modal.component';
import { ModernDeletePaymentModalComponent } from '../modern-delete-payment-modal/modern-delete-payment-modal.component';
import { PaymentReceiptModalComponent } from '../payment-receipt-modal/payment-receipt-modal.component';
import { PropertyAccessService } from 'src/app/shared/services/property-access.service';
import { MonthlyReportService } from 'src/app/main/user-profile/components/monthly-reports/monthly-reports.service';
import { AddPaymentModalComponent } from './components/add-payment-modal/add-payment-modal.component';
import { NgIf, NgFor } from '@angular/common';

export interface UnitPanelAction {
  type: 'edit' | 'assign_tenant' | 'terminate_lease' | 'add_payment' | 'view_contract' | 'view_image' | 'edit_tenant' |
        'view_payment' | 'edit_payment' | 'delete_payment' | 'generate_payment_link' | 'edit_gallery' | 'view_media' | 'delete_media';
  room: RoomModel;
  data?: any;
}

@Component({
  selector: 'app-unit-details-panel',
  templateUrl: './unit-details-panel.component.html',
  styleUrls: ['./unit-details-panel.component.scss'],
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
      state('in', style({ opacity: 1, transform: 'translateY(0)' })),
      transition('void => *', [
        style({ opacity: 0, transform: 'translateY(20px)' }),
        animate('300ms 100ms ease-out')
      ]),
      transition('* => void', [
        animate('200ms ease-in', style({ opacity: 0, transform: 'translateY(-10px)' }))
      ])
    ])
  ],
  standalone: true,
  imports: [NgIf, NgFor, AddPaymentModalComponent, TranslatePipe]
})
export class UnitDetailsPanelComponent implements OnInit, OnDestroy, OnChanges {
  @Input() room: RoomModel | null = null;
  @Input() propertyId: string = '';
  @Input() isOpen: boolean = false;
  @Output() close = new EventEmitter<void>();
  @Output() action = new EventEmitter<UnitPanelAction>();

  unitData: UnitDetailsData | null = null;
  activeTabIndex: number = 0;
  showAddPaymentModal: boolean = false;
  isContentVisible: boolean = true;
  exportingSituation = false;
  private previousRoomId: string | null = null;

  tabs: any[] = [];

  private destroy$ = new Subject<void>();

  // Utilisateur actuel et permissions
  currentUser: any = null;
  isAgent = false;

  constructor(
    private store: Store,
    private unitDetailsService: UnitDetailsService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private translate: TranslateService,
    private monthlyReportService: MonthlyReportService,
    public propertyAccessService: PropertyAccessService
  ) {}

  ngOnInit(): void {
    // Récupérer l'utilisateur actuel depuis le store UserProfile
    this.currentUser = this.store.selectSnapshot(UserProfileState.selectStateUserProfile);
    this.isAgent = this.currentUser?.userType === 'AGENT';
    
    // Initialiser les onglets avec les traductions et filtrer selon le rôle
    this.initializeTabs();
    this.updateTabsForUserRole();
    
    // S'abonner aux changements du profil utilisateur
    this.store.select(UserProfileState.selectStateUserProfile)
      .pipe(takeUntil(this.destroy$))
      .subscribe(userProfile => {
        if (userProfile !== this.currentUser) {
          this.currentUser = userProfile;
          this.isAgent = this.currentUser?.userType === 'AGENT';
          this.updateTabsForUserRole();
        }
      });
    
    this.loadUnitData();
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Détecter le changement d'unité pour animer la transition
    if (changes['room'] && !changes['room'].firstChange) {
      const currentRoomId = this.room?._id;
      const previousRoomId = changes['room'].previousValue?._id;

      if (currentRoomId !== previousRoomId && currentRoomId && previousRoomId) {
        // Nouvelle unité sélectionnée - animer la transition
        this.animateContentChange();
      } else if (currentRoomId === previousRoomId && currentRoomId) {
        // Même unité mais données mises à jour (ex: après modification de galerie)
        this.loadUnitData();
      }
    }

    // Gestion du scroll du body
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

    // Charger les données si la room ou propertyId change
    if ((changes['room'] || changes['propertyId']) && this.room && this.propertyId) {
      this.loadUnitData();
    }
  }

  ngOnDestroy(): void {
    // Restaurer le scroll du body au cas où le composant serait détruit avec le panneau ouvert
    document.body.style.overflow = 'auto';
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(_event: KeyboardEvent): void {
    if (this.isOpen) {
      this.closePanel();
    }
  }

  private loadUnitData(): void {
    if (!this.room || !this.propertyId) return;

    // Écouter les changements de la room dans le store
    this.store.select(RoomState.selectStateRoom(this.room._id))
      .pipe(takeUntil(this.destroy$))
      .subscribe(updatedRoom => {
        if (updatedRoom && updatedRoom._id === this.room._id) {
          // Mettre à jour la room locale
          this.room = updatedRoom as RoomModel;
          
          // Recharger les données détaillées
          this.unitDetailsService.loadUnitDetails(updatedRoom as RoomModel, this.propertyId)
            .pipe(takeUntil(this.destroy$))
            .subscribe(unitData => {
              this.unitData = unitData;
            });
        }
      });

    // Chargement initial
    this.unitDetailsService.loadUnitDetails(this.room, this.propertyId)
      .pipe(takeUntil(this.destroy$))
      .subscribe(unitData => {
        this.unitData = unitData;
      });
  }

  private animateContentChange(): void {
    // Masquer le contenu avec animation
    this.isContentVisible = false;

    // Attendre la fin de l'animation de sortie puis recharger et réafficher
    setTimeout(() => {
      this.loadUnitData();
      this.activeTabIndex = 0; // Revenir au premier onglet
      this.isContentVisible = true;
    }, 200);
  }

  downloadSituationPdf(): void {
    if (!this.room || !this.propertyId || this.exportingSituation) return;

    this.exportingSituation = true;
    this.monthlyReportService.getPropertySituationPdf(this.propertyId, this.room._id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const unitName = (this.room?.code || this.room?._id || 'unite')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .toLowerCase();
        link.href = url;
        link.download = `etat-locataires-unite-${unitName || 'unite'}.pdf`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.exportingSituation = false;
      },
      error: () => {
        this.exportingSituation = false;
        this.toastr.error('Impossible de générer l\'état PDF de cette unité.');
      }
    });
  }

  closePanel(): void {
    this.close.emit();
  }

  setActiveTab(index: number): void {
    this.activeTabIndex = index;
  }
  
  isTabActive(tabId: string): boolean {
    const currentTab = this.tabs[this.activeTabIndex];
    return currentTab?.id === tabId;
  }

  getRoomName(): string {
    return this.room?.code || `${this.translate.instant('UNIT_DETAILS_PANEL.UNIT')} ${this.room?._id?.substring(0, 8)}`;
  }

  getRoomTypeLabel(): string {
    if (!this.room?.type) return this.translate.instant('UNIT_DETAILS_PANEL.UNKNOWN_TYPE');
    return UtilsString.getStringOfRoomType(this.room.type);
  }

  getRoomStatus(): 'occupied' | 'available' | 'maintenance' {
    if (!this.room) return 'maintenance';
    if (this.room.isFree === true) return 'available';
    if (this.room.isFree === false && this.room.locataire) return 'occupied';
    return 'maintenance';
  }

  getRoomStatusLabel(): string {
    const status = this.getRoomStatus();
    switch (status) {
    case 'available': return this.translate.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.AVAILABLE');
    case 'occupied': return this.translate.instant('UNIT_DETAILS_PANEL.OCCUPIED');
    case 'maintenance': return this.translate.instant('PROPERTY_DETAILS.UNIT_CARD.STATUS.MAINTENANCE');
    default: return this.translate.instant('UNIT_DETAILS_PANEL.UNKNOWN_STATUS');
    }
  }

  getTenantName(): string {
    return this.unitData?.tenant?.fullName || this.unitData?.tenant?.name || this.translate.instant('UNIT_DETAILS_PANEL.UNKNOWN_TENANT');
  }

  /** Identifiant d'une référence, peuplée ({ _id }) ou non. */
  refOf(value: any): string {
    return value == null ? '' : String(value?._id ?? value);
  }

  /** Bail auquel appartient un paiement (une unité peut avoir plusieurs baux). */
  getHistoryForPayment(payment: any): any {
    if (!payment || !this.unitData?.roomHistories) return null;
    const paymentId = this.refOf(payment);
    return this.unitData.roomHistories.find(h =>
      h.transactions?.some(t => t === payment || (paymentId && this.refOf(t) === paymentId))
    ) || null;
  }

  /** Baux terminés de l'unité : le locataire reste visible après résiliation. */
  getPastTenantHistories(): any[] {
    return (this.unitData?.roomHistories || [])
      .filter(h => !h.location?.isRunning)
      .sort((a, b) => new Date(b.location?.startedAt ?? 0).getTime() - new Date(a.location?.startedAt ?? 0).getTime());
  }

  getHistoryTenantName(history: any): string {
    const tenant = history?.locataire;
    if (tenant) return tenant.fullName || tenant.name || this.translate.instant('UNIT_DETAILS_PANEL.UNKNOWN_TENANT');
    return this.getTenantNameById(this.refOf(history?.location?.locataire));
  }

  getHistoryPeriod(history: any): string {
    const start = history?.location?.startedAt ? this.formatDate(history.location.startedAt) : 'N/A';
    const end = history?.location?.endedAt
      ? this.formatDate(history.location.endedAt)
      : this.translate.instant('UNIT_DETAILS_PANEL.ACTIVE');
    return `${start} - ${end}`;
  }

  getHistoryReason(history: any): string | null {
    return history?.location?.removeReason || history?.location?.description || null;
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat('fr-CM', {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  formatDate(date: Date | string | undefined | null): string {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  // Actions
  onEditRoom(): void {
    if (this.room) {
      this.action.emit({
        type: 'edit',
        room: this.room
      });
    }
  }

  onAssignTenant(): void {
    if (this.room) {
      this.action.emit({
        type: 'assign_tenant',
        room: this.room
      });
    }
  }

  onEditTenant(): void {
    if (this.room && this.unitData?.tenant) {
      this.action.emit({
        type: 'edit_tenant',
        room: this.room,
        data: { tenant: this.unitData.tenant }
      });
    }
  }

  // Méthode supprimée - dupliquée plus bas

  onAddPayment(): void {
    if (this.room) {
      this.action.emit({
        type: 'add_payment',
        room: this.room
      });
    }
  }

  onViewContract(event?: any): void {
    if (this.room) {
      this.action.emit({
        type: 'view_contract',
        room: this.room,
        data: event
      });
    }
  }

  onCancelContract(event?: any): void {
    if (this.room) {
      this.action.emit({
        type: 'terminate_lease',
        room: this.room,
        data: event
      });
    }
  }

  onViewPayment(event: any): void {
    if (this.room) {
      this.action.emit({
        type: 'view_payment',
        room: this.room,
        data: event
      });
    }
  }

  onEditGallery(): void {
    if (this.room) {
      this.action.emit({
        type: 'edit_gallery',
        room: this.room
      });
    }
  }

  /**
   * Méthode pour recharger les données de l'unité après modification de la galerie
   */
  refreshUnitData(): void {
    if (this.room && this.propertyId) {
      this.loadUnitData();
    }
  }

  onViewMedia(event: any): void {
    if (this.room) {
      this.action.emit({
        type: 'view_media',
        room: this.room,
        data: event
      });
    }
  }

  onDeleteMedia(event: any): void {
    if (this.room) {
      this.action.emit({
        type: 'delete_media',
        room: this.room,
        data: event
      });
    }
  }

  onDeletePayment(payment: any): void {
    // Appeler directement onDeletePaymentModal qui gère tous les formats
    this.onDeletePaymentModal(payment);
  }

  onGeneratePaymentLink(): void {
    if (this.room) {
      this.action.emit({
        type: 'generate_payment_link',
        room: this.room,
        data: {
          tenant: this.unitData?.tenant,
          location: this.unitData?.location
        }
      });
    }
  }

  trackByPaymentId(index: number, payment: any): string {
    return payment._id || payment.billingRef || index.toString();
  }

  /**
   * Construit les données de paiement nécessaires pour les modals
   */
  private buildPaymentModalData(payment: any): {transaction: any, history: any} {

    // Le bail du paiement est prioritaire : l'unité peut avoir changé de
    // locataire, ou être libre après une résiliation.
    const existingHistory = this.getHistoryForPayment(payment);
    const tenant = existingHistory?.locataire
      || this.unitData?.tenant
      || (typeof payment.locataire === 'object' ? payment.locataire : null);

    if (!tenant) {
      throw new Error('Aucun locataire trouvé pour ce paiement');
    }

    // Construire l'objet history avec les données nécessaires
    const history = existingHistory || {
      locataire: tenant,
      room: this.room,
      property: { _id: this.propertyId },
      location: this.unitData?.location || null,
      transactions: [payment]
    };

    return {
      transaction: payment,
      history
    };
  }

  /**
   * Ouvre le modal de reçu d'un paiement
   */
  onViewReceipt(payment: any): void {
    if (!payment || !this.dialog) return;
    const transaction = payment.transaction || payment;
    const history = this.getHistoryForPayment(transaction);
    const tenant = history?.locataire || this.unitData?.tenant || null;
    const owner = this.store.selectSnapshot((state: any) => state.userprofile?.userProfile);
    // Passer la location et tous les paiements du même bail (pas ceux de
    // l'ancien locataire de l'unité).
    const roomForReceipt = history?.room || this.room;
    const allPayments = history?.transactions?.length
      ? history.transactions
      : this.getPayments().filter((p: any) =>
          this.refOf(p.room) === this.refOf(roomForReceipt)
        );
    this.dialog.open(PaymentReceiptModalComponent, {
      width: '700px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      data: {
        payment: transaction,
        tenant: tenant ? { fullName: tenant.fullName, email: tenant.email || tenant.emailRef, phoneNumber: tenant.phoneNumber || tenant.phoneNumberRef } : null,
        room: roomForReceipt ? { code: roomForReceipt.code, price: roomForReceipt.price, type: roomForReceipt.type } : null,
        owner: owner ? { name: owner.name || owner.fullName, email: owner.email, phoneNumber: owner.phoneNumber } : null,
        location: history?.location || this.unitData?.location || null,
        allPayments
      }
    });
  }

  /**
   * Ouvrir le modal de modification d'un paiement
   */
  onEditPayment(payment: any): void {

    // Vérifier si les données ont la structure correcte
    if (!payment) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.NO_PAYMENT_DATA'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    // Si les données ont déjà la structure {transaction, history}
    if (payment.transaction && payment.history) {
      this.openUpdatePaymentModal(payment.transaction, payment.history);
      return;
    }

    // Si c'est un objet LocationPaymentModel direct, construire la structure
    if (payment._id || payment.locationPaymentPrice) {

      try {
        const paymentData = this.buildPaymentModalData(payment);
        this.openUpdatePaymentModal(paymentData.transaction, paymentData.history);
        return;
      } catch (error) {
        this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_BUILD_ERROR') + error.message, this.translate.instant('COMMON.ERROR'));
        return;
      }
    }

    this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_UNRECOGNIZED'), this.translate.instant('COMMON.ERROR'));
  }

  /**
   * Méthode utilitaire pour ouvrir le modal de modification
   */
  private openUpdatePaymentModal(transaction: any, history: any): void {
    if (!this.dialog) {
      return;
    }

    try {
      const dialogRef = this.dialog.open(ModernPaymentModalComponent, {
        width: '100%',
        maxWidth: '800px',
        disableClose: true,
        data: {
          mode: 'edit',
          transaction,
          history,
          // ✅ Fournir room, tenant et location pour que le modal fonctionne correctement
          room: history?.room || this.room,
          tenant: history?.locataire || this.unitData?.tenant || null,
          location: history?.location || this.unitData?.location || null
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.loadUnitData();
        }
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  /**
   * Ouvrir le modal de suppression d'un paiement
   */
  onDeletePaymentModal(payment: any): void {

    // Vérifier si les données ont la structure correcte
    if (!payment) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.NO_PAYMENT_DATA'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    // Si les données ont déjà la structure {transaction, history}

    if (payment.transaction && payment.history) {
      this.openDeletePaymentModal(payment.transaction, payment.history);
      return;
    }

    // Si c'est un objet LocationPaymentModel direct, construire la structure
    if (payment._id || payment.locationPaymentPrice) {

      try {
        const paymentData = this.buildPaymentModalData(payment);
        this.openDeletePaymentModal(paymentData.transaction, paymentData.history);
        return;
      } catch (error) {
        this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_BUILD_ERROR') + error.message, this.translate.instant('COMMON.ERROR'));
        return;
      }
    }

    this.toastr.error(this.translate.instant('NOTIFICATIONS.PAYMENT_DATA_UNRECOGNIZED'), this.translate.instant('COMMON.ERROR'));
  }

  /**
   * Méthode utilitaire pour ouvrir le modal de suppression
   */
  private openDeletePaymentModal(transaction: any, history: any): void {
    if (!this.dialog) {
      return;
    }

    try {
      const dialogRef = this.dialog.open(ModernDeletePaymentModalComponent, {
        width: '500px',
        maxWidth: '95vw',
        panelClass: 'delete-payment-modal-dialog',
        disableClose: true,
        data: {
          transaction,
          history
        }
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result) {
          this.toastr.success(this.translate.instant('NOTIFICATIONS.PAYMENT_DELETED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));
          // Recharger les données de l'unité
          this.loadUnitData();
        }
      });
    } catch (error) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.MODAL_OPEN_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  // Nouvelle méthode pour gérer les actions de paiement
  onPaymentAction(paymentAction: PaymentAction): void {
    switch (paymentAction.type) {
    case 'add':
      this.showAddPaymentModal = true;
      break;
    case 'view':
      break;
    case 'receipt':
      this.onViewReceipt(paymentAction.data);
      break;
    case 'edit':
      this.onEditPayment(paymentAction.data);
      break;
    case 'delete':
      this.onDeletePaymentModal(paymentAction.data);
      break;
    case 'export':
      break;
    }
  }

  onPaymentAdded(payment: any): void {
    // Recharger les données de l'unité
    if (this.room && this.propertyId) {
      this.loadUnitData();
    }
  }

  closeAddPaymentModal(): void {
    this.showAddPaymentModal = false;
  }

  // Nouvelles méthodes pour les 4 sections

  // === SECTION PAIEMENTS ===
  private getPayments(): any[] {
    // Vérifier d'abord dans payments, puis dans paymentHistory.transactions
    let payments = this.unitData?.payments || [];

    if (payments.length === 0 && this.unitData?.paymentHistory?.transactions) {
      payments = this.unitData.paymentHistory.transactions;
    }

    return payments;
  }

  getPaymentCount(): number {
    return this.getPayments().length;
  }

  getTotalPayments(): number {
    const payments = this.getPayments();
    return payments.reduce((total, payment) => total + (payment.locationPaymentPrice || 0), 0);
  }

  getAveragePayment(): number {
    const count = this.getPaymentCount();
    return count > 0 ? this.getTotalPayments() / count : 0;
  }

  getPaymentsByTenant(): any[] {
    const payments = this.getPayments();

    if (payments.length === 0) {
      return [];
    }

    // Grouper les paiements par locataire
    const grouped = payments.reduce((groups: any, payment: any) => {
      const tenantId = this.refOf(payment.locataire) || 'unknown';
      if (!groups[tenantId]) {
        groups[tenantId] = {
          tenantId,
          tenantName: this.getTenantNameById(tenantId),
          payments: [],
          total: 0,
          dateRange: { start: null, end: null }
        };
      }
      groups[tenantId].payments.push(payment);
      groups[tenantId].total += payment.locationPaymentPrice || 0;

      // Calculer la plage de dates
      const paymentDate = new Date(payment.datePayment);
      if (!groups[tenantId].dateRange.start || paymentDate < groups[tenantId].dateRange.start) {
        groups[tenantId].dateRange.start = paymentDate;
      }
      if (!groups[tenantId].dateRange.end || paymentDate > groups[tenantId].dateRange.end) {
        groups[tenantId].dateRange.end = paymentDate;
      }

      return groups;
    }, {});

    // Convertir en tableau, trier les paiements dans chaque groupe par date décroissante,
    // puis trier les groupes par date du paiement le plus récent
    return Object.values(grouped)
      .map((group: any) => ({
        ...group,
        payments: [...group.payments].sort((a: any, b: any) =>
          new Date(b.datePayment).getTime() - new Date(a.datePayment).getTime()
        )
      }))
      .sort((a: any, b: any) =>
        new Date(b.dateRange.end).getTime() - new Date(a.dateRange.end).getTime()
      );
  }

  getTenantNameById(tenantId: string): string {
    const id = this.refOf(tenantId);
    if (!id || id === 'unknown') return this.translate.instant('UNIT_DETAILS_PANEL.UNKNOWN_TENANT');
    // Locataire actuel
    const tenant = this.unitData?.tenant;
    if (tenant && this.refOf(tenant) === id) {
      return tenant.fullName || tenant.name || this.translate.instant('UNIT_DETAILS_PANEL.TENANT');
    }
    // Ancien locataire de l'unité : son bail est dans l'historique.
    const history = (this.unitData?.roomHistories || []).find(h => this.refOf(h.locataire) === id);
    if (history?.locataire) {
      return history.locataire.fullName || history.locataire.name || this.translate.instant('UNIT_DETAILS_PANEL.TENANT');
    }
    // Paiement peuplé avec l'objet locataire
    const payment = this.getPayments().find((p: any) => this.refOf(p.locataire) === id && typeof p.locataire === 'object');
    if (payment?.locataire) {
      return payment.locataire.fullName || payment.locataire.name || this.translate.instant('UNIT_DETAILS_PANEL.TENANT');
    }
    return this.translate.instant('UNIT_DETAILS_PANEL.TENANT_NOT_FOUND');
  }

  formatPaymentDate(date: string | Date): string {
    return new Date(date).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  formatPaymentTime(date: string | Date): string {
    return new Date(date).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  formatDateRange(range: { start: Date, end: Date }): string {
    if (!range.start || !range.end) return '';
    const start = this.formatPaymentDate(range.start);
    const end = this.formatPaymentDate(range.end);
    return start === end ? start : `${start} - ${end}`;
  }

  getPaymentTypeLabel(type: string): string {
    switch (type) {
    case 'LOCATION': return this.translate.instant('UNIT_PAYMENTS.PAYMENT_TYPE.LOCATION');
    case 'CAUTION': return this.translate.instant('UNIT_PAYMENTS.PAYMENT_TYPE.CAUTION');
    default: return type || this.translate.instant('UNIT_DETAILS_PANEL.OTHER');
    }
  }

  trackByTenantId(_: number, item: any): string {
    return item.tenantId;
  }

  // === SECTION GALERIE ===
  getMediaItems(): string[] {
    return this.room?.medias || [];
  }

  getTotalMediaCount(): number {
    return this.getMediaItems().length;
  }

  getMediaCount(type?: string): number {
    if (!type) return this.getTotalMediaCount();

    const items = this.getMediaItems();
    return items.filter(media => this.getMediaType(media) === type).length;
  }

  getMediaType(mediaUrl: string): 'image' | 'video' | '360' {
    if (!mediaUrl) return 'image';

    const url = mediaUrl.toLowerCase();
    if (url.includes('360') || url.includes('panorama') || url.includes('pano')) {
      return '360';
    }
    if (url.includes('.mp4') || url.includes('.webm') || url.includes('.mov') || url.includes('video')) {
      return 'video';
    }
    return 'image';
  }

  getMediaTypeLabel(mediaUrl: string): string {
    const type = this.getMediaType(mediaUrl);
    switch (type) {
    case 'image': return this.translate.instant('PROPERTY_DETAILS.UNIT_DETAILS.IMAGE');
    case 'video': return this.translate.instant('PROPERTY_DETAILS.UNIT_DETAILS.VIDEO');
    case '360': return this.translate.instant('PROPERTY_DETAILS.UNIT_DETAILS.TOUR_360');
    default: return this.translate.instant('UNIT_DETAILS_PANEL.MEDIA');
    }
  }

  trackByMediaUrl(_: number, media: string): string {
    return media;
  }

  getMediaQualityScore(): number {
    const totalMedia = this.getTotalMediaCount();
    if (totalMedia === 0) return 0;

    // Score basé sur la diversité des types de médias
    const hasImages = this.getMediaCount('image') > 0;
    const hasVideos = this.getMediaCount('video') > 0;
    const has360 = this.getMediaCount('360') > 0;

    let score = 0;
    if (hasImages) score += 40;
    if (hasVideos) score += 30;
    if (has360) score += 30;

    // Bonus pour la quantité
    if (totalMedia >= 5) score += 10;
    else if (totalMedia >= 3) score += 5;

    return Math.min(score, 100);
  }

  getMediaVariety(): string {
    const types = [];
    if (this.getMediaCount('image') > 0) types.push(this.translate.instant('PROPERTY_DETAILS.UNIT_DETAILS.PHOTOS'));
    if (this.getMediaCount('video') > 0) types.push(this.translate.instant('PROPERTY_DETAILS.UNIT_DETAILS.VIDEOS'));
    if (this.getMediaCount('360') > 0) types.push(this.translate.instant('PROPERTY_DETAILS.UNIT_DETAILS.TOUR_360'));

    if (types.length === 0) return this.translate.instant('UNIT_DETAILS_PANEL.NONE');
    if (types.length === 1) return this.translate.instant('UNIT_DETAILS_PANEL.BASIC');
    if (types.length === 2) return this.translate.instant('UNIT_DETAILS_PANEL.GOOD');
    return this.translate.instant('UNIT_DETAILS_PANEL.EXCELLENT');
  }

  getRoomMainImage(): string | null {
    const medias = this.getMediaItems();
    if (medias.length > 0) {
      // Retourner la première image trouvée
      const firstImage = medias.find(media => this.getMediaType(media) === 'image');
      return firstImage || medias[0];
    }
    return null;
  }

  getLastPaymentDate(): Date | null {
    // Priorité 1 : date calculée par le service (depuis le store)
    if (this.unitData?.lastPaymentDate) return new Date(this.unitData.lastPaymentDate);
    // Priorité 2 : calcul local depuis les paiements
    const payments = this.getPayments();
    if (payments.length === 0) return null;
    const sorted = [...payments].sort((a, b) =>
      new Date(b.datePayment || b.createdAt).getTime() - new Date(a.datePayment || a.createdAt).getTime()
    );
    const d = sorted[0]?.datePayment || sorted[0]?.createdAt;
    return d ? new Date(d) : null;
  }

  getNextPaymentDate(): Date | null {
    // Priorité 1 : date calculée par le service
    if (this.unitData?.nextPaymentDate) return new Date(this.unitData.nextPaymentDate);
    // Priorité 2 : calcul local depuis la location
    const location = this.unitData?.location;
    if (!location?.startedAt) return null;
    if (location.endedAt && new Date(location.endedAt) < new Date()) return null;
    // Si pas de paiements chargés, retourner le jour d'entrée du mois prochain
    const payments = this.getPayments();
    if (payments.length === 0) {
      const now = new Date();
      const entry = new Date(location.isKnowExactDateEntry ? location.startedAt : (location.createdAt || location.startedAt));
      return new Date(now.getFullYear(), now.getMonth() + 1, entry.getDate());
    }
    return this.unitDetailsService.computeNextPaymentDate(
      location,
      payments,
      this.room?.price || 0
    );
  }

  isPaymentOverdue(): boolean {
    const next = this.getNextPaymentDate();
    return next ? next < new Date() : false;
  }

  // ✅ Vrai si l'unité est occupée
  // Se base sur unitData.location (plus fiable) ou room.isFree
  isOccupied(): boolean {
    if (this.unitData?.location) return true;
    if (this.unitData?.tenant) return true;
    return this.room?.isFree === false;
  }

  /**
   * Vrai si la location existe mais que la date d'entrée est dans le futur
   * (isRunning=false, endedAt=null, startedAt > today)
   */
  isFutureLocation(): boolean {
    const loc = this.unitData?.location;
    if (!loc?.startedAt) return false;
    return !loc.isRunning && !loc.endedAt && new Date(loc.startedAt) > new Date();
  }

  viewPaymentDetails(payment: any): void {
    // Émettre l'action pour voir les détails du paiement
    this.action.emit({
      type: 'edit', // Utiliser un type existant
      room: this.room,
      data: { payment, action: 'view_payment' }
    });
  }

  editPayment(payment: any): void {
    // Émettre l'action pour modifier le paiement
    this.action.emit({
      type: 'edit', // Utiliser un type existant
      room: this.room,
      data: { payment, action: 'edit_payment' }
    });
  }

  is360Media(media: any): boolean {
    if (typeof media === 'string') {
      return false; // Les strings ne peuvent pas être des 360°
    }
    return media.type === '360' || media.is360 === true;
  }

  getMediaUrl(media: any): string {
    if (typeof media === 'string') {
      return media;
    }
    return media.url || media.src || '';
  }

  getMediaName(media: any): string {
    if (typeof media === 'string') {
      return media.split('/').pop() || '';
    }
    return media.name || media.title || '';
  }

  trackByMediaId(index: number, media: any): string {
    if (typeof media === 'string') {
      return media;
    }
    return media.id || media._id || index.toString();
  }

  openImageViewer(url: string): void {
    // Ouvrir le visualiseur d'image
    this.action.emit({
      type: 'view_image',
      room: this.room,
      data: { url }
    });
  }

  /**
   * Initialiser les onglets avec les traductions
   */
  private initializeTabs(): void {
    this.tabs = [
      {
        id: 'overview',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.OVERVIEW'),
        icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'
      },
      {
        id: 'tenant',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.TENANTS'),
        icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'
      },
      {
        id: 'payments',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.FINANCES'),
        icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1'
      },
      {
        id: 'gallery',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.GALLERY'),
        icon: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z'
      }
    ];
  }

  /**
   * Mettre à jour les onglets selon le rôle utilisateur
   */
  private updateTabsForUserRole(): void {
    const baseTabs = [
      {
        id: 'overview',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.OVERVIEW'),
        icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'
      },
      {
        id: 'gallery',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.GALLERY'),
        icon: 'M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z'
      }
    ];

    const tabs = [baseTabs[0]]; // Vue d'ensemble toujours visible

    // Onglet locataire : si MANAGE_TENANTS ou propriétaire
    if (!this.propertyId || this.propertyAccessService.canManageTenants(this.propertyId) || this.propertyAccessService.isOwner(this.propertyId)) {
      tabs.push({
        id: 'tenant',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.TENANTS'),
        icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z'
      });
    }

    // Onglet paiements : si MANAGE_PAYMENTS ou VIEW_FINANCES ou propriétaire
    if (!this.propertyId || this.propertyAccessService.canManagePayments(this.propertyId) || this.propertyAccessService.canViewFinances(this.propertyId) || this.propertyAccessService.isOwner(this.propertyId)) {
      tabs.push({
        id: 'payments',
        label: this.translate.instant('PROPERTY_DETAILS.TABS.FINANCES'),
        icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1'
      });
    }

    tabs.push(baseTabs[1]); // Galerie toujours visible
    this.tabs = tabs;
  }

  openVideoViewer(url: string): void {
    // Ouvrir le lecteur vidéo
    this.action.emit({
      type: 'view_image', // Utiliser un type existant
      room: this.room,
      data: { url, mediaType: 'video' }
    });
  }

  open360Viewer(url: string): void {
    // Ouvrir le visualiseur 360°
    this.action.emit({
      type: 'view_image', // Utiliser un type existant
      room: this.room,
      data: { url, mediaType: '360' }
    });
  }

  deleteMedia(media: any): void {
    // Émettre l'action pour supprimer le média
    this.action.emit({
      type: 'edit', // Utiliser un type existant
      room: this.room,
      data: { media, action: 'delete_media' }
    });
  }

  // === ACTIONS SUPPLÉMENTAIRES ===
  onTerminateLease(): void {
    this.action.emit({
      type: 'terminate_lease',
      room: this.room
    });
  }

  /**
   * Ouvrir le modal d'édition de l'unité
   */
  onEditUnit(): void {
    if (!this.room) {
      return;
    }

    this.action.emit({
      type: 'edit',
      room: this.room,
      data: { action: 'edit_unit' }
    });
  }
}
