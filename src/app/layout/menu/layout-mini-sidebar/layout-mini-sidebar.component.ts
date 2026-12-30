import {Component, EventEmitter, OnInit, OnDestroy, Output} from '@angular/core';
import { Router, NavigationEnd, NavigationCancel, NavigationError, RouterLink } from '@angular/router';
import { Select, Store } from '@ngxs/store';
import { Observable } from 'rxjs';
import { UserProfileState, UserProfileModel, UserProfileAction } from 'src/app/shared/store';
import { AgentStatusService } from 'src/app/shared/services/agent-status.service';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { LanguagePreservationService } from 'src/app/shared/services/language-preservation.service';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { filter, takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { SkeletonModule, TagModule } from 'carbon-components-angular';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { IbmIconComponent } from '../../../../@youpez/components/ibm-icon/ibm-icon.component';
import { NgbTooltip, NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem } from '@ng-bootstrap/ng-bootstrap';
import { NgIf, NgClass, NgFor, AsyncPipe, DatePipe } from '@angular/common';
import { NotificationManagerService, SmartNotification } from 'src/app/shared/services/notification-manager.service';
import { AppLogoComponent } from '../../../../@youpez/components/app-logo/app-logo.component';
import { NgScrollbar } from 'ngx-scrollbar';
import { FlexModule } from '@angular/flex-layout/flex';
import { MatDialog } from '@angular/material/dialog';
import { NotificationDetailModalComponent } from 'src/app/shared/components/notification-detail-modal/notification-detail-modal.component';

@Component({
  selector: 'app-layout-mini-sidebar',
  templateUrl: './layout-mini-sidebar.component.html',
  styleUrls: ['./layout-mini-sidebar.component.scss'],
  standalone: true,
  imports: [FlexModule, NgScrollbar, RouterLink, AppLogoComponent, NgIf, NgbTooltip, IbmIconComponent, NgClass, ExtendedModule, NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem, SkeletonModule, NgFor, TagModule, AsyncPipe, DatePipe, TranslatePipe]
})
export class LayoutMiniSidebarComponent implements OnInit, OnDestroy {

  @Output() itemClick: EventEmitter<any> = new EventEmitter();
  @Select(UserProfileState.selectStateUserProfile) userProfile$:Observable<UserProfileModel>;
  isAdmin=false;
  isAgent=false;
  canAccessProperties=true;
  routerLinkRoute='/support/home';
  currentRoute = '';
  private destroy$ = new Subject<void>();

  /** Notifications réelles (serveur + alertes calculées), les plus récentes d'abord. */
  public notifications: SmartNotification[] = [];
  public unreadCount = 0;

  public loading: boolean = false;
  public loadingAdmin: boolean = false;

  constructor(
    private _store:Store,
    private _router:Router,
    private agentStatusService: AgentStatusService,
    private languageUrlService: LanguageUrlService,
    private languagePreservation: LanguagePreservationService,
    private translate: TranslateService,
    private notificationManager: NotificationManagerService,
    private dialog: MatDialog,
  ) {
  }

  ngOnInit(): void {
    this.userProfile$.subscribe((user) => {

      if(user) {
        // ✅ CORRECTION: Vérifier le rôle super-admin au lieu de l'email spécifique
        this.isAdmin = this.checkIfUserIsAdmin(user);
        this.isAgent = user.userType === 'AGENT';
        this.canAccessProperties = this.agentStatusService.canAccessProperties();

        const currentLang = this.languageUrlService.getCurrentLanguage();
        this.routerLinkRoute=`/${currentLang}/app/welcome`;
      }
    });

    // Écouter les changements de statut d'agent
    this.agentStatusService.agentStatus$.subscribe(() => {
      this.canAccessProperties = this.agentStatusService.canAccessProperties();
    });

    // Écouter les changements de route pour mettre à jour l'état actif
    this._router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        takeUntil(this.destroy$)
      )
      .subscribe((event: NavigationEnd) => {
        this.currentRoute = event.url;
      });

    // Initialiser la route courante
    this.currentRoute = this._router.url;

    this.notificationManager.getNotifications()
      .pipe(takeUntil(this.destroy$))
      .subscribe((items) => {
        this.notifications = [...(items || [])]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 30);
        this.unreadCount = (items || []).filter((n) => !n.isRead).length;
      });
  }

  trackByNotification(_: number, item: SmartNotification): string {
    return item.id;
  }

  /**
   * Ouvre le détail de la notification : message complet, contexte et actions
   * (marquer comme lue, ouvrir la page liée, supprimer). Auparavant, un clic
   * sur une notification sans page liée ne faisait rien.
   */
  openNotification(item: SmartNotification): void {
    this.dialog.open(NotificationDetailModalComponent, {
      data: item,
      width: '520px',
      maxWidth: '95vw',
      autoFocus: false,
      panelClass: 'notification-detail-dialog',
    });
  }

  markAllNotificationsAsRead(): void {
    this.notifications.filter((n) => !n.isRead).forEach((n) => this.notificationManager.markAsRead(n.id));
  }

  /**
   * Vérifier si l'utilisateur a le rôle admin ou super-admin
   */
  private checkIfUserIsAdmin(user: any): boolean {
    // Vérifier uniquement les rôles de l'utilisateur (plus de vérification par email)
    if (!user.roles || !Array.isArray(user.roles)) {
      return false;
    }

    const hasAdminRole = user.roles.some((role: any) => {
      // Vérifier différentes variantes du nom de rôle
      const roleName = typeof role === 'string' ? role : role.name;
      return roleName === 'super-admin' || roleName === 'admin';
    });

    if (hasAdminRole) {
      return true;
    }

    return false;
  }

  onItemClick(event) {
    this.itemClick.next(event);
  }



  logout()
  {
    // Préserver la langue avant la déconnexion
    this.languagePreservation.preserveCurrentLanguage();
    this._store.dispatch(new UserProfileAction.LogoutUserProfile(true));
  }
  goToSearchPage()
  {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate(
      [`/${currentLang}/search/index`],
      { queryParams: { minPrice: 0,maxPrix:100000,  ville:'Bangangté'} }
    );
  }

  navigateToProperties(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/app/properties/home`]);
  }

  navigateToAgentDashboard(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/app/agent/dashboard`]);
  }

  navigateToBilling(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/app/facturation/plan`]);
  }

  navigateToWallet(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/app/portefeuille`]);
  }

  navigateToContractTemplates(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/app/contract-templates`]);
  }

  navigateToAdmin(): void {
    this.loadingAdmin = true;
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/admin/dashboard`])
      .catch(() => { this.loadingAdmin = false; });
    // Le resolver LoadingAdminDataResolver signale la fin via NavigationEnd
    // On remet loadingAdmin a false apres la navigation
    this._router.events.pipe(
      filter(event => event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError),
      takeUntil(this.destroy$)
    ).subscribe(() => { this.loadingAdmin = false; });
  }

  navigateToProfile(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/app/profile`]);
  }

  navigateToSupport(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/support/welcome`]);
  }

  navigateToAbout(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/home/about`]);
  }

  /** Page publique des tarifs par profil (« plan-list » est l'historique des factures). */
  navigateToPricing(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/home/tarifs`]);
  }

  navigateToHome(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/`]);
  }

  navigateToLogin(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this._router.navigate([`/${currentLang}/auth/signin`]);
  }

  isRouteActive(route: string): boolean {
    if (!route) return false;
    const normalizedCurrentRoute = this.currentRoute
      .replace(/^\/[a-z]{2}(\/|$)/, '/')
      .replace(/\/$/, '')
      .replace(/\?.*$/, '')
      .replace(/#.*$/, '');
    const normalizedRoute = route
      .replace(/^\/[a-z]{2}(\/|$)/, '/')
      .replace(/\/$/, '');
    return normalizedCurrentRoute.startsWith(normalizedRoute) && normalizedRoute !== '/';
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
