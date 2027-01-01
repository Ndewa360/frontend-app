import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Component, OnInit, Input, Output, EventEmitter, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser, NgIf, NgFor } from '@angular/common';
import { Router } from '@angular/router';
import { Observable, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { appLocale, currentAppLanguage } from '../../services/localization/app-locale';

import { BaseComponent } from '../../utils/base-component';
import { NotificationManagerService, SmartNotification } from '../../services/notification-manager.service';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonModule } from 'carbon-components-angular/button';
import { IbmIconComponent } from '../../../../@youpez/components/ibm-icon/ibm-icon.component';

interface QuickFilter {
  type: string;
  label: string;
  icon: string;
  count: number;
}

@Component({
  selector: 'app-smart-notifications',
  templateUrl: './smart-notifications.component.html',
  styleUrls: ['./smart-notifications.component.scss'],
  standalone: true,
  imports: [IbmIconComponent, NgIf, ButtonModule, NgbTooltip, NgFor, TranslatePipe]
})
export class SmartNotificationsComponent extends BaseComponent implements OnInit {
  @Input() isOpen: boolean = false;
  @Output() closeRequested = new EventEmitter<void>();

  notifications: SmartNotification[] = [];
  filteredNotifications: SmartNotification[] = [];
  unreadCount: number = 0;
  activeFilter: string = 'all';
  relativeTimes: { [notificationId: string]: string } = {};

  quickFilters: QuickFilter[] = [
    { type: 'all', label: 'ALERTS.FILTER_ALL', icon: 'notification', count: 0 },
    { type: 'server', label: 'ALERTS.FILTER_ACCOUNT', icon: 'information', count: 0 },
    { type: 'payment_overdue', label: 'ALERTS.FILTER_RENT', icon: 'currency--dollar', count: 0 },
    { type: 'lease_expiring', label: 'ALERTS.FILTER_LEASES', icon: 'calendar', count: 0 },
  ];

  constructor(
    private translate: TranslateService,
    private notificationManager: NotificationManagerService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    super();
  }

  private currentLang(): string {
    return currentAppLanguage();
  }

  /**
   * Ouvre la page liée à une notification : préfixe de langue ajouté et
   * fragment (#finances…) conservé. `router.navigate([route])` encodait le
   * « # » et ne préfixait pas la langue : la page était introuvable.
   */
  private openRoute(route: string): void {
    const lang = this.currentLang();
    const url = route.startsWith(`/${lang}/`) ? route : `/${lang}${route.startsWith('/') ? '' : '/'}${route}`;
    this.router.navigateByUrl(url);
  }

  ngOnInit(): void {
    this.loadNotifications();
    if (isPlatformBrowser(this.platformId)) {
      this.setupRelativeTimeRefresh();
    }
  }

  private loadNotifications(): void {
    this.notificationManager.getNotifications()
      .pipe(takeUntil(this.destroy$))
      .subscribe(notifications => {
        this.notifications = notifications;
        this.updateFilteredNotifications();
        this.updateFilterCounts();
        this.refreshRelativeTimes();
      });

    this.notificationManager.getUnreadCount()
      .pipe(takeUntil(this.destroy$))
      .subscribe(count => {
        this.unreadCount = count;
      });
  }

  private setupRelativeTimeRefresh(): void {
    // Les libellés relatifs ("5m", "1h"...) sont précalculés hors détection de
    // changements puis rafraîchis par intervalle : évite NG0100
    // (ExpressionChangedAfterItHasBeenCheckedError) quand la minute bascule
    // pendant un cycle de détection.
    interval(30_000)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => this.refreshRelativeTimes());
  }

  private refreshRelativeTimes(): void {
    const times: { [notificationId: string]: string } = {};
    for (const notification of this.notifications) {
      times[notification.id] = this.computeRelativeTime(notification.createdAt);
    }
    this.relativeTimes = times;
  }

  private updateFilteredNotifications(): void {
    if (this.activeFilter === 'all') {
      this.filteredNotifications = [...this.notifications];
    } else {
      this.filteredNotifications = this.notifications.filter(
        notification => notification.type === this.activeFilter
      );
    }
  }

  private updateFilterCounts(): void {
    this.quickFilters.forEach(filter => {
      if (filter.type === 'all') {
        filter.count = this.notifications.length;
      } else {
        filter.count = this.notifications.filter(n => n.type === filter.type).length;
      }
    });
  }

  setActiveFilter(filterType: string): void {
    this.activeFilter = filterType;
    this.updateFilteredNotifications();
  }

  getFilterButtonClass(filter: QuickFilter): string {
    const baseClass = 'px-3 py-1 text-sm border border-gray-300 rounded-md hover:bg-gray-50 transition-colors';
    const activeClass = 'bg-blue-500 text-white border-blue-500';
    
    return this.activeFilter === filter.type ? `${baseClass} ${activeClass}` : baseClass;
  }

  onNotificationClick(notification: SmartNotification): void {
    // Marquer comme lu
    if (!notification.isRead) {
      this.notificationManager.markAsRead(notification.id);
    }

    // Naviguer vers l'action si définie
    if (notification.actionRoute) {
      this.openRoute(notification.actionRoute);
      this.close();
    }
  }

  onActionClick(notification: SmartNotification, event: Event): void {
    event.stopPropagation();
    
    if (notification.actionRoute) {
      this.openRoute(notification.actionRoute);
      this.close();
    }
  }

  markAsRead(notification: SmartNotification, event: Event): void {
    event.stopPropagation();
    this.notificationManager.markAsRead(notification.id);
  }

  removeNotification(notification: SmartNotification, event: Event): void {
    event.stopPropagation();
    this.notificationManager.removeNotification(notification.id);
  }

  markAllAsRead(): void {
    this.notifications
      .filter(n => !n.isRead)
      .forEach(n => this.notificationManager.markAsRead(n.id));
  }

  close(): void {
    this.closeRequested.emit();
  }

  openSettings(): void {
    // Rapport mensuel et messages WhatsApp se règlent dans le profil.
    this.router.navigate([`/${this.currentLang()}/app/profile`]);
    this.close();
  }

  // Méthodes utilitaires pour le template
  trackByNotificationId(index: number, notification: SmartNotification): string {
    return notification.id;
  }

  getNotificationIcon(type: string): string {
    const iconMap = {
      'payment_overdue': 'currency--dollar',
      'lease_expiring': 'calendar',
    };
    
    return iconMap[type] || 'notification';
  }

  getNotificationIconClass(priority: string): string {
    const classMap = {
      'critical': 'text-red-600',
      'high': 'text-orange-600',
      'medium': 'text-yellow-600',
      'low': 'text-green-600'
    };
    
    return classMap[priority] || 'text-gray-600';
  }

  private computeRelativeTime(date: Date): string {
    const now = new Date();
    const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    const ago = (key: string, n?: number) => this.translate.instant(`ALERTS.${key}`, { n });
    if (diffInMinutes < 1) return ago('NOW');
    if (diffInMinutes < 60) return ago('MINUTES', diffInMinutes);

    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return ago('HOURS', diffInHours);

    const diffInDays = Math.floor(diffInHours / 24);
    if (diffInDays < 7) return ago('DAYS', diffInDays);

    return date.toLocaleDateString(appLocale(), { day: 'numeric', month: 'short' });
  }

  getEmptyStateMessage(): string {
    if (this.activeFilter === 'all') {
      return this.translate.instant('APP_ERRORS.NO_NOTIFICATION');
    }
    
    return this.translate.instant('ALERTS.NONE_FOR_FILTER');
  }
}
