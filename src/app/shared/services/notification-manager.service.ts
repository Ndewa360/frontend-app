import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, combineLatest, of } from 'rxjs';
import { map, catchError, debounceTime, distinctUntilChanged, startWith } from 'rxjs/operators';
import { TranslateService } from '@ngx-translate/core';
import { environment } from 'src/environments/environment';
import { AuthTokenState } from '../store/auth-token';
import { silentHttp } from '../http/http-error-context';
import { RealtimeEvent, RealtimeService } from '../../core/realtime';
import { Store } from '@ngxs/store';
import { ToastrService } from 'ngx-toastr';
import { LocataireState, LocationState, PropertyState, RoomState } from '../store';
import { LocationModel } from '../store/location/location.model';
import { PropertyModel } from '../store/properties/property.model';
import { appLocale } from './localization/app-locale';

export interface SmartNotification {
  id: string;
  type: 'payment_overdue' | 'lease_expiring' | 'server';
  /** `server` : notification persistée par le backend (lecture synchronisée). */
  source?: 'local' | 'server';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  actionLabel?: string;
  actionRoute?: string;
  data?: any;
  createdAt: Date;
  isRead: boolean;
}

/** Ce qu'on retient d'une alerte calculée : première apparition, lue, supprimée. */
interface AlertMemory { at: number; read?: boolean; removed?: boolean }

@Injectable({
  providedIn: 'root'
})
export class NotificationManagerService {
  private notifications$ = new BehaviorSubject<SmartNotification[]>([]);

  constructor(
    private store: Store,
    private toastr: ToastrService,
    private http: HttpClient,
    private translate: TranslateService,
    private realtime: RealtimeService,
    @Inject(PLATFORM_ID) private platformId: object,
  ) {
    if (isPlatformBrowser(this.platformId)) {
      this.initializeAlerts();
      this.initializeServerNotifications();
    }
  }

  // ─── Notifications persistées par le backend ──────────────────────────────

  private readonly api = `${environment.apiUrl}/notifications`;

  /**
   * Le backend enregistre les notifications (paiement reçu, retrait,
   * abonnement…). Elles sont chargées à la connexion et ajoutées en direct
   * via le temps réel ; auparavant le web ne les affichait jamais.
   */
  private initializeServerNotifications(): void {
    this.store.select(AuthTokenState.selectStateUserIsLogin)
      .pipe(distinctUntilChanged())
      .subscribe((isLoggedIn) => {
        if (isLoggedIn) {
          this.loadServerNotifications();
        } else {
          this.notifications$.next(this.notifications$.value.filter(n => n.source !== 'server'));
        }
      });

    this.realtime.on(RealtimeEvent.NotificationCreated).subscribe((n) => {
      this.mergeServerNotifications([this.fromServer({ ...n, _id: n.id, isRead: false })], true);
    });
    this.realtime.on(RealtimeEvent.NotificationsChanged).subscribe(() => this.loadServerNotifications());
  }

  private loadServerNotifications(): void {
    this.http.get<{ data?: { data?: any[] } }>(this.api, { params: { limit: 20 }, context: silentHttp() })
      .pipe(catchError(() => of(null)))
      .subscribe((res) => {
        const items = (res?.data?.data || []).map((n) => this.fromServer(n));
        const local = this.notifications$.value.filter(n => n.source !== 'server');
        this.notifications$.next([...items, ...local].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()));
      });
  }

  private mergeServerNotifications(items: SmartNotification[], showToast: boolean): void {
    const current = this.notifications$.value;
    const fresh = items.filter(i => !current.some(n => n.id === i.id));
    if (fresh.length === 0) return;
    this.notifications$.next([...fresh, ...current]);
    if (showToast) fresh.forEach(n => this.showToastNotification(n));
  }

  private fromServer(n: any): SmartNotification {
    const serverType: string = n.type || 'GENERAL';
    const link = NotificationManagerService.linkFor(serverType, n);
    return {
      id: String(n._id ?? n.id),
      source: 'server',
      type: 'server',
      priority: NotificationManagerService.URGENT_TYPES.includes(serverType) ? 'high' : 'medium',
      title: n.title,
      message: n.message,
      actionLabel: link?.labelKey,
      actionRoute: link?.route,
      // Contexte affiché dans le détail de la notification (sans requête supplémentaire).
      data: {
        serverType,
        amount: n.amount || 0,
        currency: n.currency || 'XAF',
        propertyName: n.propertyName || '',
        roomLabel: n.roomLabel || '',
        locataireName: n.locataireName || '',
        period: n.period || '',
        paymentMethod: n.paymentMethod || '',
        reference: n.reference || n.billingRef || n.docRef || '',
        docUrl: n.docUrl || '',
      },
      createdAt: n.createdAt ? new Date(n.createdAt) : new Date(),
      isRead: !!n.isRead,
    };
  }

  /** Types qui demandent une action rapide (impayé, suspension, échec). */
  private static readonly URGENT_TYPES = ['ACCOUNT_SUSPENSION', 'PRE_SUSPENSION', 'SUBSCRIPTION_REMINDER', 'INSUFFICIENT_BALANCE', 'WITHDRAWAL_FAILED', 'RENT_REMINDER'];

  /** Page de l'application liée à une notification du serveur (route sans la langue). */
  private static linkFor(type: string, n: any): { route: string; labelKey: string } | null {
    switch (type) {
      case 'PAYMENT_RECEIVED':
      case 'PAYMENT_RECEIPT':
      case 'RENT_REMINDER':
        return n.propertyId
          ? { route: `/app/properties/details/${n.propertyId}`, labelKey: 'NOTIFICATION_DETAIL.ACTIONS.OPEN_PROPERTY' }
          : { route: '/app/properties/home', labelKey: 'NOTIFICATION_DETAIL.ACTIONS.OPEN_PROPERTIES' };
      case 'SUBSCRIPTION_REMINDER':
      case 'ACCOUNT_SUSPENSION':
      case 'PRE_SUSPENSION':
        return { route: '/app/facturation/plan/facture', labelKey: 'NOTIFICATION_DETAIL.ACTIONS.PAY_INVOICES' };
      case 'SUBSCRIPTION_PAYMENT':
      case 'SUBSCRIPTION_TIER_CHANGED':
        return { route: '/app/facturation/plan/dashboard', labelKey: 'NOTIFICATION_DETAIL.ACTIONS.OPEN_BILLING' };
      case 'WALLET_DEPOSIT':
      case 'WITHDRAWAL_CONFIRMED':
      case 'WITHDRAWAL_FAILED':
      case 'INSUFFICIENT_BALANCE':
        return { route: '/app/portefeuille', labelKey: 'NOTIFICATION_DETAIL.ACTIONS.OPEN_WALLET' };
      default:
        return null;
    }
  }

  // ─── Alertes calculées à partir des données affichées ─────────────────────

  private static readonly ALERTS_KEY = 'ndewa360.alerts';
  private static readonly LEASE_END_DAYS = 30;

  /**
   * Loyers en retard (chiffre du serveur, une alerte par bien) et baux dont la
   * fin prévue approche. Elles s'ajoutent à la cloche sans ouvrir de fenêtre,
   * suivent les données et la langue, et restent lues ou supprimées après un
   * rechargement.
   */
  private initializeAlerts(): void {
    combineLatest([
      this.store.select(PropertyState.selectStateProperties),
      this.store.select(LocationState.selectStateLocations),
      this.store.select(RoomState.selectStateRooms),
      this.store.select(LocataireState.selectStateLocataires),
      this.translate.onLangChange.pipe(startWith(null)),
    ]).pipe(debounceTime(300)).subscribe(([properties, leases, rooms, tenants]) => {
      const alerts = [
        ...(properties || []).map((property) => this.overdueAlert(property)),
        ...(leases || []).map((lease) => this.leaseEndAlert(
          lease,
          (rooms || []).find((room) => room._id === String(lease.room))?.code || '',
          (tenants || []).find((tenant) => tenant._id === String(lease.locataire))?.fullName || '',
        )),
      ].filter((alert): alert is SmartNotification => !!alert);
      this.publishAlerts(alerts);
    });
  }

  private overdueAlert(property: PropertyModel): SmartNotification | null {
    const count = property.overduePayments || 0;
    if (!count) return null;
    return this.alert({
      // Le nombre fait partie de l'identité : un retard de plus redevient « non lu ».
      id: `overdue:${property._id}:${count}`,
      type: 'payment_overdue',
      priority: 'high',
      title: this.translate.instant('ALERTS.OVERDUE_TITLE', { property: property.name }),
      message: this.translate.instant(count > 1 ? 'ALERTS.OVERDUE_MANY' : 'ALERTS.OVERDUE_ONE', { n: count }),
      actionRoute: `/app/properties/details/${property._id}`,
      data: { propertyName: property.name },
    });
  }

  private leaseEndAlert(lease: LocationModel, unit: string, tenant: string): SmartNotification | null {
    if (!lease.scheduledEndAt || lease.endedAt || !lease.isRunning) return null;
    const end = new Date(lease.scheduledEndAt);
    const days = Math.ceil((end.getTime() - Date.now()) / 86_400_000);
    if (days < 0 || days > NotificationManagerService.LEASE_END_DAYS) return null;
    const date = end.toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
    return this.alert({
      id: `lease-end:${lease._id}:${end.toISOString().slice(0, 10)}`,
      type: 'lease_expiring',
      priority: days <= 7 ? 'high' : 'medium',
      title: this.translate.instant('ALERTS.LEASE_END_TITLE', { unit }),
      message: this.translate.instant('ALERTS.LEASE_END', { date }),
      actionRoute: `/app/properties/details/${lease.property}`,
      data: { roomLabel: unit, locataireName: tenant },
    });
  }

  private alert(content: Omit<SmartNotification, 'createdAt' | 'isRead'>): SmartNotification {
    return { source: 'local', actionLabel: 'NOTIFICATION_DETAIL.ACTIONS.OPEN_PROPERTY', createdAt: new Date(), isRead: false, ...content };
  }

  private publishAlerts(alerts: SmartNotification[]): void {
    const known = this.readAlerts();
    for (const { id } of alerts) known[id] ??= { at: Date.now() };
    this.saveAlerts(known);
    const visible = alerts
      .filter((alert) => !known[alert.id].removed)
      .map((alert) => ({ ...alert, createdAt: new Date(known[alert.id].at), isRead: !!known[alert.id].read }));
    const server = this.notifications$.value.filter((n) => n.source === 'server');
    this.notifications$.next([...server, ...visible].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()));
  }

  private readAlerts(): Record<string, AlertMemory> {
    try {
      return JSON.parse(localStorage.getItem(NotificationManagerService.ALERTS_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  private saveAlerts(known: Record<string, AlertMemory>): void {
    // Les 200 plus récentes suffisent : les anciennes ne correspondent plus à rien.
    const kept = Object.entries(known).sort((a, b) => b[1].at - a[1].at).slice(0, 200);
    try {
      localStorage.setItem(NotificationManagerService.ALERTS_KEY, JSON.stringify(Object.fromEntries(kept)));
    } catch { /* stockage indisponible : l'alerte sera de nouveau non lue */ }
  }

  private rememberAlert(id: string, change: Partial<AlertMemory>): void {
    const known = this.readAlerts();
    known[id] = { ...(known[id] || { at: Date.now() }), ...change };
    this.saveAlerts(known);
  }

  /**
   * Affiche une notification toast
   */
  private showToastNotification(notification: SmartNotification): void {
    const toastConfig = {
      timeOut: 5000,
      closeButton: true,
      progressBar: true,
      tapToDismiss: true
    };

    switch (notification.priority) {
      case 'critical':
        this.toastr.error(notification.message, notification.title, toastConfig);
        break;
      case 'high':
        this.toastr.warning(notification.message, notification.title, toastConfig);
        break;
      case 'medium':
        this.toastr.info(notification.message, notification.title, toastConfig);
        break;
      case 'low':
        this.toastr.success(notification.message, notification.title, toastConfig);
        break;
    }
  }

  /**
   * Marque une notification comme lue
   */
  markAsRead(notificationId: string): void {
    const target = this.notifications$.value.find(n => n.id === notificationId);
    const notifications = this.notifications$.value.map(n =>
      n.id === notificationId ? { ...n, isRead: true } : n
    );
    this.notifications$.next(notifications);
    if (target && target.source !== 'server') this.rememberAlert(notificationId, { read: true });
    if (target?.source === 'server' && !target.isRead) {
      this.http.put(`${this.api}/${notificationId}/read`, {}, { context: silentHttp() })
        .pipe(catchError(() => of(null))).subscribe();
    }
  }

  /**
   * Supprime une notification (archivée côté serveur, donc récupérable).
   */
  removeNotification(notificationId: string): void {
    const target = this.notifications$.value.find(n => n.id === notificationId);
    const notifications = this.notifications$.value.filter(n => n.id !== notificationId);
    this.notifications$.next(notifications);
    if (target && target.source !== 'server') this.rememberAlert(notificationId, { removed: true });
    if (target?.source === 'server') {
      this.http.put(`${this.api}/${notificationId}/archive`, {}, { context: silentHttp() })
        .pipe(catchError(() => of(null))).subscribe();
    }
  }

  /**
   * Obtient toutes les notifications
   */
  getNotifications(): Observable<SmartNotification[]> {
    return this.notifications$.asObservable();
  }

  /**
   * Obtient les notifications non lues
   */
  getUnreadNotifications(): Observable<SmartNotification[]> {
    return this.notifications$.pipe(
      map(notifications => notifications.filter(n => !n.isRead))
    );
  }

  /**
   * Obtient le nombre de notifications non lues
   */
  getUnreadCount(): Observable<number> {
    return this.getUnreadNotifications().pipe(
      map(notifications => notifications.length)
    );
  }
}
