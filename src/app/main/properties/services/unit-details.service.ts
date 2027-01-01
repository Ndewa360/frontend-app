import { TranslateService } from '@ngx-translate/core';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { anniversaryDate, coveredMonths, leaseRentSchedule } from 'src/app/shared/utils/lease-rent';
import { Injectable } from '@angular/core';
import { Store } from '@ngxs/store';
import { Observable, BehaviorSubject, combineLatest } from 'rxjs';
import { takeUntil, map, switchMap } from 'rxjs/operators';
import { 
  RoomModel, 
  LocataireModel, 
  LocataireState,
  LocataireAction,
  HistoryLocationPaymentState,
  HistoryLocationPaymentAction,
  LocationPaymentModel,
  HistoryLocationPaymentModel,
  LocationModel,
  LocationState
} from 'src/app/shared/store';

export interface UnitDetailsData {
  room: RoomModel;
  tenant: LocataireModel | null;
  payments: LocationPaymentModel[];
  paymentHistory: HistoryLocationPaymentModel | null;
  /** Tous les baux de l'unité, terminés compris (historique des locataires). */
  roomHistories: HistoryLocationPaymentModel[];
  location: LocationModel | null;
  // ✅ Dates de paiement calculées
  lastPaymentDate: Date | null;
  nextPaymentDate: Date | null;
}

@Injectable({
  providedIn: 'root'
})
export class UnitDetailsService {
  private currentUnitSubject = new BehaviorSubject<UnitDetailsData | null>(null);
  public currentUnit$ = this.currentUnitSubject.asObservable();

  constructor(private translate: TranslateService, private store: Store) {}

  /**
   * Charge toutes les données nécessaires pour une unité
   */
  loadUnitDetails(room: RoomModel, propertyId: string): Observable<UnitDetailsData> {
    return combineLatest([
      this.store.select(LocataireState.selectStateLocataires),
      this.store.select(HistoryLocationPaymentState.selectStateHistoryLocationPayments),
      this.store.select(LocationState.selectStateLocations)
    ]).pipe(
      map(([locataires, paymentHistory, locations]) => {
        const unitData: UnitDetailsData = {
          room,
          tenant: null,
          payments: [],
          paymentHistory: null,
          roomHistories: [],
          location: null,
          lastPaymentDate: null,
          nextPaymentDate: null
        };

        if (room.locataire) {
          const locataireId = typeof room.locataire === 'object'
            ? (room.locataire as any)?._id?.toString()
            : room.locataire?.toString();
          unitData.tenant = locataires.find(l => l._id?.toString() === locataireId) || null;
        }

        const roomId = room._id?.toString();
        // Fusionner toutes les locations de cette chambre (une chambre peut avoir plusieurs locations historiques)
        const allRoomHistories = paymentHistory.filter(h => {
          const hRoomId = typeof h.room === 'object' ? h.room?._id?.toString() : h.room;
          return hRoomId === roomId;
        });
        unitData.roomHistories = allRoomHistories;
        // Prendre la location active en priorite, sinon la plus recente
        unitData.paymentHistory = allRoomHistories.find(h =>
          (h.location as any)?.isRunning === true
        ) || allRoomHistories[allRoomHistories.length - 1] || null;
        // Fusionner les transactions de toutes les locations
        unitData.payments = allRoomHistories.flatMap(h => h.transactions || []);

        const roomIdStr = room._id?.toString();
        const allRoomLocations = locations.filter(loc => {
          const locRoomId = typeof loc.room === 'object' ? (loc.room as any)?._id?.toString() : loc.room?.toString();
          return locRoomId === roomIdStr;
        });
        // Location active en priorite, sinon future (non terminée), sinon la plus recente
        unitData.location = allRoomLocations.find(l => l.isRunning)
          || allRoomLocations.find(l => !l.endedAt)
          || allRoomLocations[allRoomLocations.length - 1] || null;

        // ✅ Calcul des dates de paiement
        unitData.lastPaymentDate = this.computeLastPaymentDate(unitData.payments);
        unitData.nextPaymentDate = this.computeNextPaymentDate(
          unitData.location,
          unitData.payments,
          room
        );

        this.updateCurrentUnit(unitData);
        return unitData;
      })
    );
  }

  /**
   * Calcule la date du dernier paiement de loyer
   */
  computeLastPaymentDate(payments: LocationPaymentModel[]): Date | null {
    // Filtrer uniquement les paiements de loyer (exclure les cautions)
    const rentPayments = payments.filter(p => (p as any).paymentLocationType === 'LOCATION');
    if (rentPayments.length === 0) return null;
    const sorted = [...rentPayments].sort((a, b) =>
      new Date(b.datePayment).getTime() - new Date(a.datePayment).getTime()
    );
    return sorted[0]?.datePayment ? new Date(sorted[0].datePayment) : null;
  }

  /**
   * Calcule la date du prochain paiement
   * Logique : date d'entrée + nombre de mois couverts par les paiements
   * Si la date calculée est passée, retourne le 1er du mois prochain
   */
  computeNextPaymentDate(
    location: LocationModel | null,
    payments: LocationPaymentModel[],
    room: { price?: number } | null | undefined
  ): Date | null {
    if (!location?.startedAt) return null;
    if (location.endedAt && new Date(location.endedAt) < new Date()) return null;
    // Location future : le prochain paiement est la date d'entrée elle-même
    if (new Date(location.startedAt) > new Date()) return new Date(location.startedAt);

    const entryDate = location.isKnowExactDateEntry && location.startedAt
      ? new Date(location.startedAt)
      : new Date(location.createdAt || location.startedAt);

    // Filtrer uniquement les paiements de loyer (exclure les cautions)
    const rentPayments = payments.filter(p => (p as any).paymentLocationType === 'LOCATION');
    const totalPaid = rentPayments.reduce((sum, p) => sum + (p.locationPaymentPrice || 0), 0);
    const monthsCovered = coveredMonths(entryDate, leaseRentSchedule(location, room), totalPaid);

    // Prochaine date = même jour d'entrée + mois couverts
    // Ex: entrée le 15 jan + 1 mois couvert = 15 fév
    const nextDate = anniversaryDate(entryDate, monthsCovered);

    const now = new Date();
    if (nextDate <= now) {
      // Avancer mois par mois en gardant le même jour d'entrée
      let future = new Date(nextDate);
      while (future <= now) {
        future = new Date(future.getFullYear(), future.getMonth() + 1, entryDate.getDate());
      }
      return future;
    }
    return nextDate;
  }

  /**
   * Expose computeNextPaymentDate pour les composants qui l'appellent directement
   */
  computeNextPaymentDatePublic = this.computeNextPaymentDate.bind(this);

  private updateCurrentUnit(unitData: UnitDetailsData): void {
    this.currentUnitSubject.next(unitData);
  }

  getCurrentUnit(): UnitDetailsData | null {
    return this.currentUnitSubject.value;
  }

  /**
   * Formate les paiements pour l'affichage
   */
  getFormattedPayments(unitData: UnitDetailsData): any[] {
    if (!unitData.payments || unitData.payments.length === 0) return [];

    return unitData.payments.map((transaction) => ({
      chambre: this.getRoomString(unitData.room),
      date_paiement: this.formatPaymentDateLong(transaction.datePayment),
      price: this.formatPrice(transaction.locationPaymentPrice || 0),
      date: new Date(transaction.datePayment),
      history: this.findHistoryForPayment(unitData, transaction) || unitData.paymentHistory,
      transaction: transaction
    })).sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  /** Bail auquel appartient un paiement (une unité peut avoir plusieurs baux). */
  findHistoryForPayment(unitData: UnitDetailsData, payment: LocationPaymentModel): HistoryLocationPaymentModel | null {
    if (!payment) return null;
    const paymentId = (payment as any)._id?.toString();
    return unitData.roomHistories.find(h =>
      h.transactions?.some(t => t === payment || (paymentId && (t as any)._id?.toString() === paymentId))
    ) || null;
  }

  private getRoomString(room: RoomModel): string {
    let str = "";
    switch (room.type) {
      case 'room':
        str = this.translate.instant('UNIT_LABELS.ROOM', { p0: room.code });
        break;
      case 'studio':
        str = this.translate.instant('UNIT_LABELS.STUDIO', { p0: room.code });
        break;
      case 'simple_apartment':
        str = this.translate.instant('UNIT_LABELS.APARTMENT', { p0: room.code });
        break;
      case 'furnished_apartment':
        str = this.translate.instant('UNIT_LABELS.FURNISHED_APARTMENT', { p0: room.code });
        break;    
      default:
        str = this.translate.instant('UNIT_LABELS.UNIT', { p0: room.code });
        break;
    }
    return str;
  }

  private formatPaymentDateLong(date: Date | string): string {
    return new Date(date).toLocaleDateString(appLocale(), {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  private formatPrice(price: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  /**
   * Calculs financiers
   */
  getTotalPayments(unitData: UnitDetailsData): number {
    return unitData.payments.reduce((total, payment) => total + (payment.locationPaymentPrice || 0), 0);
  }

  getPaymentCount(unitData: UnitDetailsData): number {
    return unitData.payments.length;
  }

  /**
   * Statuts et formatage
   */
  getRoomStatus(room: RoomModel): 'occupied' | 'available' | 'maintenance' {
    if (!room) return 'maintenance';
    if (room.isFree === true) return 'available';
    if (room.isFree === false) return 'occupied';
    return 'maintenance';
  }

  getRoomStatusLabel(room: RoomModel): string {
    const status = this.getRoomStatus(room);
    switch (status) {
      case 'available': return this.translate.instant('UNIT_LABELS.AVAILABLE');
      case 'occupied': return this.translate.instant('UNIT_LABELS.OCCUPIED');
      case 'maintenance': return this.translate.instant('UNIT_LABELS.UNDER_MAINTENANCE');
      default: return this.translate.instant('UNIT_LABELS.UNKNOWN_STATUS');
    }
  }
}
