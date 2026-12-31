import { Component, DestroyRef, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Store } from '@ngxs/store';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { forkJoin, fromEvent, of, Subscription, timer } from 'rxjs';
import { catchError, debounceTime, exhaustMap, finalize, take } from 'rxjs/operators';
import { PublicConfigService } from '../../../../shared/services/public-config/public-config.service';
import { UserProfileState } from '../../../../shared/store/user-profile/user-profile.state';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { AdminAccessService } from '../../services/admin-access.service';
import { AdminCurrencyService } from '../../services/admin-currency.service';
import {
  AdminPlatformFinanceService, PlatformBalance, PlatformFinanceConfig, PlatformKpis, PlatformRevenuePeriod,
  PlatformTransaction, PlatformWithdrawal, TransactionFilters,
} from '../../services/admin-platform-finance.service';
import { serverMessage } from '../../utils/server-message';
import { FinanceSettingsComponent } from './components/finance-settings/finance-settings.component';
import { NewWithdrawalComponent } from './components/new-withdrawal/new-withdrawal.component';
import { OwnerWithdrawalsComponent } from './components/owner-withdrawals/owner-withdrawals.component';
import { PfPieSlice } from './components/pie-chart/pie-chart.component';
import { PfPieTooltipComponent } from './components/pie-tooltip/pie-tooltip.component';
import { WithdrawalDecision, WithdrawalDecisionComponent } from './components/withdrawal-decision/withdrawal-decision.component';

type Tab = 'overview' | 'transactions' | 'withdrawals';
type Period = 'monthly' | 'quarterly' | 'semester';

/** Un retrait envoyé à l'opérateur est suivi pendant cinq minutes. */
const FOLLOW_EVERY_MS = 10_000;
const FOLLOW_TIMES = 30;
const PAGE_SIZE = 20;

const STATUS_CLASS: Record<string, string> = {
  PENDING: 'adm-pill--warning',
  APPROVED: 'adm-pill--info',
  PROCESSING: 'adm-pill--info',
  CONFIRMED: 'adm-pill--success',
  FAILED: 'adm-pill--danger',
};

const noFilters = (): TransactionFilters => ({ type: 'all', dateFrom: '', dateTo: '', page: 1, limit: PAGE_SIZE });

/** Solde, revenus, transactions et retraits de la plateforme. */
@Component({
  selector: 'app-platform-finance',
  standalone: true,
  imports: [
    NgIf, NgFor, DecimalPipe, DatePipe, FormsModule, TranslateModule, PfPieTooltipComponent, OwnerWithdrawalsComponent,
    NewWithdrawalComponent, WithdrawalDecisionComponent, FinanceSettingsComponent,
  ],
  templateUrl: './platform-finance.component.html',
  styleUrls: ['./platform-finance.component.scss'],
})
export class PlatformFinanceComponent implements OnInit {
  private readonly api = inject(AdminPlatformFinanceService);
  private readonly currency = inject(AdminCurrencyService);
  private readonly translate = inject(TranslateService);
  private readonly toastr = inject(ToastrService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly publicConfig = inject(PublicConfigService);
  private readonly myId = inject(Store).selectSnapshot(UserProfileState.selectStateUserProfile)?._id;
  /** Les sorties d'argent et les réglages sont réservés au super-administrateur. */
  readonly canManage = inject(AdminAccessService).isSuperAdmin;

  readonly trackByFn = trackByFn;
  readonly tabs: ReadonlyArray<{ id: Tab; icon: string; label: string }> = [
    { id: 'overview', icon: 'fas fa-chart-bar', label: 'ADMIN.FINANCE.REVENUS' },
    { id: 'transactions', icon: 'fas fa-list', label: 'ADMIN.FINANCE.TRANSACTIONS' },
    { id: 'withdrawals', icon: 'fas fa-arrow-up', label: 'ADMIN.FINANCE.RETRAITS' },
  ];
  readonly periods: ReadonlyArray<{ id: Period; label: string }> = [
    { id: 'monthly', label: 'ADMIN.FINANCE.MENSUEL' },
    { id: 'quarterly', label: 'ADMIN.FINANCE.TRIMESTRIEL' },
    { id: 'semester', label: 'ADMIN.FINANCE.SEMESTRIEL' },
  ];
  readonly statuses = ['PENDING', 'APPROVED', 'PROCESSING', 'CONFIRMED', 'FAILED', 'CANCELLED'];
  readonly years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

  tab: Tab = 'overview';
  period: Period = 'monthly';
  year = new Date().getFullYear();

  balance: PlatformBalance | null = null;
  kpis: PlatformKpis | null = null;
  config: PlatformFinanceConfig | null = null;
  loadingSummary = false;
  summaryError = '';

  revenue: PlatformRevenuePeriod[] = [];
  maxRevenue = 0;
  loadingRevenue = false;
  revenueError = '';

  transactions: PlatformTransaction[] = [];
  transactionsTotal = 0;
  filters = noFilters();
  loadingTransactions = false;
  transactionsError = '';

  withdrawals: PlatformWithdrawal[] = [];
  withdrawalsTotal = 0;
  withdrawalsPage = 1;
  withdrawalStatus = '';
  loadingWithdrawals = false;
  withdrawalsError = '';
  private following?: Subscription;

  creating = false;
  editingSettings = false;
  decision: { action: WithdrawalDecision; withdrawal: PlatformWithdrawal } | null = null;

  /** Détail d'une barre du graphique, au survol ou au clavier. */
  detail: { slices: PfPieSlice[]; title: string } | null = null;
  tooltip: { left: number; top: number; placement: 'above' | 'below' } = { left: 0, top: 0, placement: 'above' };
  private detailEl: HTMLElement | null = null;
  @ViewChild('pfTooltip', { read: ElementRef }) private tooltipRef?: ElementRef<HTMLElement>;

  ngOnInit(): void {
    if (this.canManage) void this.publicConfig.refresh();
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const previous = this.tab;
      this.tab = this.tabs.find((t) => t.id === params.get('tab'))?.id || 'overview';
      if (this.tab === 'transactions' && previous !== 'transactions') this.loadTransactions();
    });
    fromEvent(window, 'resize').pipe(debounceTime(100), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.placeTooltip());
    this.loadSummary();
    this.loadRevenue();
    this.loadWithdrawals();
  }

  // ── Chargement ───────────────────────────────────────────────────────────

  refresh(): void {
    this.loadSummary();
    this.loadRevenue();
    this.loadWithdrawals();
    if (this.tab === 'transactions') this.loadTransactions();
  }

  loadSummary(): void {
    this.loadingSummary = true;
    this.summaryError = '';
    forkJoin({
      balance: this.api.getBalance(),
      kpis: this.api.getKpis(),
      // Les réglages ne servent qu'aux retraits ; leur absence ne masque pas les chiffres.
      config: this.canManage ? this.api.getConfig().pipe(catchError(() => of(null))) : of(null),
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loadingSummary = false))).subscribe({
      next: ({ balance, kpis, config }) => {
        this.balance = balance;
        this.kpis = kpis;
        this.config = config;
      },
      error: (error) => (this.summaryError = this.message(error)),
    });
  }

  loadRevenue(): void {
    this.loadingRevenue = true;
    this.revenueError = '';
    this.api.getRevenue(this.period, this.year)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loadingRevenue = false)))
      .subscribe({
        next: (revenue) => {
          this.revenue = revenue;
          this.maxRevenue = Math.max(0, ...revenue.map((d) => d.total));
        },
        error: (error) => (this.revenueError = this.message(error)),
      });
  }

  loadTransactions(page = this.filters.page): void {
    this.filters.page = page;
    this.loadingTransactions = true;
    this.transactionsError = '';
    this.api.getTransactions(this.filters)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loadingTransactions = false)))
      .subscribe({
        next: ({ data, total }) => {
          this.transactions = data;
          this.transactionsTotal = total;
        },
        error: (error) => (this.transactionsError = this.message(error)),
      });
  }

  loadWithdrawals(page = this.withdrawalsPage): void {
    this.withdrawalsPage = page;
    this.loadingWithdrawals = true;
    this.withdrawalsError = '';
    this.api.getWithdrawals({ status: this.withdrawalStatus, page, limit: PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.loadingWithdrawals = false)))
      .subscribe({
        next: ({ data, total }) => {
          this.withdrawals = data;
          this.withdrawalsTotal = total;
          const sent = data.find((w) => w.status === 'PROCESSING');
          if (sent) this.follow(sent._id);
        },
        error: (error) => (this.withdrawalsError = this.message(error)),
      });
  }

  // ── Onglets et filtres ───────────────────────────────────────────────────

  /** L'onglet reste dans l'adresse : un rechargement ou un retour arrière le retrouve. */
  openTab(tab: Tab): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab } });
  }

  onTabKey(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = (index + step + this.tabs.length) % this.tabs.length;
    this.openTab(this.tabs[next].id);
    ((event.currentTarget as HTMLElement).parentElement?.children[next] as HTMLElement)?.focus();
  }

  get hasFilters(): boolean {
    return this.filters.type !== 'all' || !!this.filters.dateFrom || !!this.filters.dateTo;
  }

  clearFilters(): void {
    this.filters = noFilters();
    this.loadTransactions();
  }

  pages(total: number): number {
    return Math.max(1, Math.ceil(total / PAGE_SIZE));
  }

  // ── Retraits ─────────────────────────────────────────────────────────────

  /** Le serveur refuse qu'une personne approuve sa propre demande. */
  isMine(withdrawal: PlatformWithdrawal): boolean {
    return !!this.myId && withdrawal.requestedBy?._id === this.myId;
  }

  onCreated(): void {
    this.creating = false;
    this.toastr.success(this.translate.instant('ADMIN.FINANCE.DONE.CREATED'));
    this.withdrawalStatus = '';
    this.openTab('withdrawals');
    this.loadWithdrawals(1);
    this.loadSummary();
  }

  onDecided(withdrawal: PlatformWithdrawal): void {
    this.decision = null;
    this.announce(withdrawal);
    this.loadWithdrawals();
    this.loadSummary();
  }

  onSettingsSaved(config: PlatformFinanceConfig): void {
    this.config = config;
    this.editingSettings = false;
    this.toastr.success(this.translate.instant('ADMIN.FINANCE.DONE.SETTINGS'));
  }

  private follow(id: string): void {
    if (this.following && !this.following.closed) return;
    this.following = timer(FOLLOW_EVERY_MS, FOLLOW_EVERY_MS).pipe(
      take(FOLLOW_TIMES),
      exhaustMap(() => this.api.checkWithdrawalStatus(id).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((withdrawal) => {
      if (!withdrawal || withdrawal.status === 'PROCESSING') return;
      this.following?.unsubscribe();
      this.announce(withdrawal);
      this.loadWithdrawals();
      this.loadSummary();
    });
  }

  private announce(withdrawal: PlatformWithdrawal): void {
    const text = this.translate.instant(`ADMIN.FINANCE.DONE.${withdrawal.status}`, {
      reference: withdrawal.reference,
      reason: withdrawal.failureReason || '—',
    });
    if (withdrawal.status === 'FAILED') this.toastr.warning(text);
    else if (withdrawal.status === 'PROCESSING') this.toastr.info(text);
    else this.toastr.success(text);
  }

  // ── Affichage ────────────────────────────────────────────────────────────

  /** Montant du serveur (toujours en XAF) dans la devise d'affichage choisie. */
  money(amountInXaf: number | undefined): string {
    return this.currency.format(amountInXaf || 0);
  }

  get growth(): number {
    return this.kpis?.monthOverMonthGrowth || 0;
  }

  statusClass(status: string): string {
    return `adm-pill ${STATUS_CLASS[status] || ''}`;
  }

  periodLabel(period: number): string {
    if (this.period === 'monthly') {
      return new Intl.DateTimeFormat(this.translate.currentLang === 'en' ? 'en-US' : 'fr-FR', { month: 'short' }).format(new Date(2000, period - 1, 1));
    }
    return this.translate.instant(this.period === 'quarterly' ? 'ADMIN.FINANCE.TS.QUARTER' : 'ADMIN.FINANCE.TS.SEMESTER', { n: period });
  }

  barHeight(value: number): number {
    return value > 0 ? Math.max(2, (value / this.maxRevenue) * 100) : 0;
  }

  showDetail(event: Event, d: PlatformRevenuePeriod): void {
    const slices = [
      { label: 'ADMIN.FINANCE.TS.CAT_SUBSCRIPTIONS', value: d.subscriptions.revenue, color: 'var(--pf-subscriptions)' },
      { label: 'ADMIN.FINANCE.TS.CAT_PREMIUM', value: d.premiumAccess.revenue, color: 'var(--pf-premium)' },
      { label: 'ADMIN.FINANCE.TS.CAT_FEES', value: d.withdrawalFees.revenue, color: 'var(--pf-fees)' },
    ].filter((s) => s.value > 0).map((s) => ({ ...s, label: this.translate.instant(s.label), formattedValue: this.money(s.value) }));
    this.detailEl = event.currentTarget as HTMLElement;
    this.detail = slices.length ? { slices, title: `${this.periodLabel(d.period)} ${this.year}` } : null;
    this.placeTooltip();
    requestAnimationFrame(() => this.placeTooltip());
  }

  hideDetail(): void {
    this.detailEl = null;
    this.detail = null;
  }

  /** Au-dessus de la barre, ou dessous si la place manque, sans sortir de l'écran. */
  placeTooltip(): void {
    if (!this.detailEl) return;
    const rect = this.detailEl.getBoundingClientRect();
    const box = this.tooltipRef?.nativeElement.firstElementChild as HTMLElement | null | undefined;
    const width = box?.offsetWidth || 240;
    const above = rect.top - (box?.offsetHeight || 250) - 14 >= 8;
    this.tooltip = {
      placement: above ? 'above' : 'below',
      top: above ? rect.top - 14 : rect.bottom + 14,
      left: Math.min(Math.max(rect.left + rect.width / 2, width / 2 + 8), window.innerWidth - width / 2 - 8),
    };
  }

  private message(error: unknown): string {
    return serverMessage(error, this.translate.instant('ADMIN.COMMON.GENERIC_ERROR'));
  }
}
