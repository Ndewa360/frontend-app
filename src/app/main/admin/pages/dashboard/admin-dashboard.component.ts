import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Observable, Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, finalize, takeUntil, tap } from 'rxjs/operators';

import { LanguageUrlService } from '../../../../shared/services/language-url.service';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { AdminAccessService } from '../../services/admin-access.service';
import { AdminCurrencyService } from '../../services/admin-currency.service';
import { YearSelectComponent } from '../../components/year-select/year-select.component';
import { AnnualFinance, financeOf } from '../../utils/annual-finance';
import {
  AdminDashboardService, DashboardStats, FinancialDashboard, GlobalStatsResponse, RecentActivity, SystemHealth
} from '../../services/admin-dashboard.service';

interface DashboardAlert {
  type: 'warning' | 'info' | 'success';
  icon: string;
  title: string;
  message: string;
  page: string;
}

/**
 * Accueil de l'administration. « Actualiser » recharge tout l'écran, sans
 * l'effacer pendant le chargement ; une partie en échec n'empêche pas les autres.
 */
@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.scss'],
  standalone: true,
  imports: [NgIf, NgFor, RouterLink, DecimalPipe, DatePipe, TranslateModule, YearSelectComponent]
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;
  private destroy$ = new Subject<void>();

  stats: DashboardStats | null = null;
  globalStats: GlobalStatsResponse | null = null;
  financialData: FinancialDashboard | null = null;
  health: SystemHealth | null = null;
  activities: RecentActivity[] | null = null;
  alerts: DashboardAlert[] = [];

  /** Année des chiffres de finance ; `null` : depuis le début. */
  year: number | null = new Date().getFullYear();
  years: number[] = [new Date().getFullYear()];
  finance: AnnualFinance = financeOf([], this.year);

  isLoading = false;
  /** Au moins une partie de l'écran n'a pas pu être chargée. */
  hasFailure = false;

  readonly quickLinks = [
    { page: 'users', icon: 'fa-users', label: 'USERS' },
    { page: 'subscriptions', icon: 'fa-crown', label: 'SUBSCRIPTIONS' },
    { page: 'payments', icon: 'fa-credit-card', label: 'PAYMENTS' },
    { page: 'agents', icon: 'fa-user-tie', label: 'AGENTS' }
  ].filter((link) => this.access.canOpen(link.page));

  constructor(
    private dashboard: AdminDashboardService,
    private access: AdminAccessService,
    private currency: AdminCurrencyService,
    private languageUrl: LanguageUrlService,
    private translate: TranslateService
  ) {}

  ngOnInit(): void {
    this.load();
    this.translate.onLangChange.pipe(takeUntil(this.destroy$)).subscribe(() => this.buildAlerts());
    this.currency.currencyChange$.pipe(takeUntil(this.destroy$)).subscribe(() => this.buildAlerts());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    if (this.isLoading) return;
    this.isLoading = true;
    this.hasFailure = false;
    forkJoin([
      this.part(this.dashboard.getDashboardStats(), (v) => { this.stats = v; this.buildAlerts(); }),
      this.part(this.dashboard.getGlobalStats(), (v) => (this.globalStats = v)),
      this.part(this.dashboard.getFinancialDashboard(this.year), (v) => this.showFinance(v)),
      this.part(this.dashboard.getSystemHealth(), (v) => (this.health = v)),
      this.part(this.dashboard.getRecentActivities(20), (v) => (this.activities = v))
    ]).pipe(finalize(() => (this.isLoading = false)), takeUntil(this.destroy$)).subscribe();
  }

  selectYear(year: number | null): void {
    this.year = year;
    this.finance = financeOf(this.financialData?.annual || [], year);
    this.yearRequest?.unsubscribe();
    this.yearRequest = this.part(this.dashboard.getFinancialDashboard(year), (v) => this.showFinance(v)).pipe(takeUntil(this.destroy$)).subscribe();
  }

  private yearRequest?: Subscription;

  private showFinance(data: FinancialDashboard): void {
    this.financialData = data;
    this.years = (data.annual || []).map((a) => a.year);
    this.finance = financeOf(data.annual || [], this.year);
  }

  /** « en 2026 » ou « depuis le début ». */
  get yearLabel(): string {
    return this.translate.instant(this.year ? 'ADMIN.COMMON.IN_YEAR' : 'ADMIN.COMMON.SINCE_START', { year: this.year });
  }

  get activity() {
    return this.stats?.users.activity?.find((a) => a.days === 30);
  }

  /** Chaque partie s'affiche dès qu'elle arrive ; en échec, les anciennes valeurs restent. */
  private part<T>(request: Observable<T>, apply: (value: T) => void): Observable<T | null> {
    return request.pipe(
      tap(apply),
      catchError(() => {
        this.hasFailure = true;
        return of(null);
      })
    );
  }

  /** Lien vers une page, ou null si le compte n'a pas le droit de l'ouvrir. */
  link(page: string): string | null {
    return this.access.canOpen(page) ? `/${this.languageUrl.getCurrentLanguage()}/admin/${page}` : null;
  }

  private buildAlerts(): void {
    const { subscriptions: sub, users } = this.stats || ({} as Partial<DashboardStats>);
    const text = (key: string, params?: object) => this.translate.instant(`ADMIN.DASHBOARD.ALERTS.${key}`, params);
    this.alerts = [];
    if (sub && sub.unpaidAmount > 0) {
      this.alerts.push({ type: 'warning', icon: 'fa-exclamation-triangle', page: 'subscriptions', title: text('UNPAID_TITLE'),
        message: text('UNPAID_TEXT', { count: sub.unpaidCount, amount: this.formatCurrency(sub.unpaidAmount) }) });
    }
    if (sub && sub.suspended > 0) {
      this.alerts.push({ type: 'info', icon: 'fa-info-circle', page: 'subscriptions', title: text('SUSPENDED_TITLE'), message: text('SUSPENDED_TEXT', { count: sub.suspended }) });
    }
    if (users && users.newThisMonth > 0) {
      this.alerts.push({ type: 'success', icon: 'fa-check-circle', page: 'users', title: text('NEW_USERS_TITLE'), message: text('NEW_USERS_TEXT', { count: users.newThisMonth }) });
    }
  }

  // ── Affichage ─────────────────────────────────────────────────────────────

  getBarHeight(value: number): number {
    const max = Math.max(0, ...(this.financialData?.monthlyRevenue || []).map((d) => d.revenue || 0));
    return max ? Math.max(4, Math.round(((value || 0) / max) * 100)) : 0;
  }

  /** Mois abrégé dans la langue de l'interface. */
  getMonthLabel(month: number): string {
    return new Intl.DateTimeFormat(this.isEnglish ? 'en-GB' : 'fr-FR', { month: 'short' }).format(new Date(2000, (month - 1) % 12, 1));
  }

  formatUptime(seconds: number): string {
    if (!seconds) return '—';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return `${d}${this.isEnglish ? 'd' : 'j'} ${h}h ${m}m`;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  /** Le serveur renvoie la mémoire en mégaoctets. */
  formatMemory(memory?: { heapUsed: number; heapTotal: number } | null): string {
    if (!memory?.heapUsed) return '—';
    const unit = this.isEnglish ? 'MB' : 'Mo';
    return memory.heapTotal ? `${memory.heapUsed} / ${memory.heapTotal} ${unit}` : `${memory.heapUsed} ${unit}`;
  }

  healthClass(status: string): string {
    return `adm-pill ${status === 'healthy' ? 'adm-pill--success' : status === 'warning' ? 'adm-pill--warning' : 'adm-pill--danger'}`;
  }

  healthKey(status: string): string {
    return `ADMIN.DASHBOARD.HEALTH.${status === 'healthy' || status === 'warning' ? status.toUpperCase() : 'CRITICAL'}`;
  }

  formatCurrency(amount?: number | null): string {
    return this.currency.format(amount || 0);
  }

  private get isEnglish(): boolean {
    return this.translate.currentLang === 'en';
  }
}
