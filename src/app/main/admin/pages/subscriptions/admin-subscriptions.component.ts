import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { MatDialog } from '@angular/material/dialog';
import { SubscriptionDetailsModalComponent } from '../../components/subscription-details-modal/subscription-details-modal.component';
import { AdminSubscriptionsAction } from '../../store/subscriptions/admin-subscriptions.actions';
import { AdminSubscriptionsState } from '../../store/subscriptions/admin-subscriptions.state';
import { AdminUserSubscription, SubscriptionFilters } from '../../store/subscriptions/admin-subscriptions.model';
import { AdminSubscriptionsService } from '../../services/admin-subscriptions.service';
import { AdminAccessService } from '../../services/admin-access.service';
import { AdminCurrencyService } from '../../services/admin-currency.service';
import { tierLabel, TIER_LABELS } from '../../../../shared/pricing/pricing-grid';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { SelectModule } from 'carbon-components-angular';
import { FormsModule } from '@angular/forms';
import { NgIf, NgFor, NgClass, AsyncPipe, DecimalPipe } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-admin-subscriptions',
  templateUrl: './admin-subscriptions.component.html',
  styleUrls: ['./admin-subscriptions.component.scss'],
  standalone: true,
  imports: [NgIf, FormsModule, NgFor, SelectModule, NgClass, ExtendedModule, AsyncPipe, DecimalPipe, TranslateModule]
})
export class AdminSubscriptionsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  subscriptions$ = this.store.select(AdminSubscriptionsState.selectSubscriptions);
  stats$         = this.store.select(AdminSubscriptionsState.selectStats);
  isLoading$     = this.store.select(AdminSubscriptionsState.selectIsLoading);
  loadFailed$    = this.store.select(AdminSubscriptionsState.selectLoadFailed);
  pagination$    = this.store.select(AdminSubscriptionsState.selectPagination);
  filters$       = this.store.select(AdminSubscriptionsState.selectFilters);

  selectedTab  = 'overview';
  showFilters  = false;
  isRefreshing = false;
  openMenuId: string | null = null;

  // Analytics — toutes les propriétés requises par le HTML
  analyticsData: any        = null;
  revenueTrends: any[]      = [];
  churnRiskUsers: any[]     = [];
  upgradeOpportunities: any[] = [];
  isLoadingAnalytics        = false;
  analyticsTimeRange        = '30d';
  readonly analyticsRanges  = ['7d', '30d', '90d'];

  /** Colonnes de la liste (sort : champ de tri accepté par le serveur). */
  readonly columns: ReadonlyArray<{ label: string; sort?: string }> = [
    { label: 'UTILISATEUR', sort: 'user.firstName' },
    { label: 'PALIER', sort: 'currentTier' },
    { label: 'MONTANT_MOIS', sort: 'monthlyAmount' },
    { label: 'STATUT', sort: 'accountStatus' },
    { label: 'PAIEMENTS' },
    { label: 'BIENS_FACTURES', sort: 'propertyCount' },
    { label: 'CREE_LE', sort: 'createdAt' }
  ];

  planOptions = [
    { value: '', label: 'ADMIN.SUBSCRIPTIONS.TS.ALL_PLANS' },
    { value: 'free', label: 'ADMIN.SUBSCRIPTIONS.TS.FREE' },
    { value: 'premium', label: 'ADMIN.SUBSCRIPTIONS.TS.PAYING' }
  ];

  tierOptions = [
    { value: '', label: 'ADMIN.SUBSCRIPTIONS.TS.ALL_TIERS' },
    ...Object.entries(TIER_LABELS).map(([value, label]) => ({ value, label: value === 'FREE' ? 'ADMIN.SUBSCRIPTIONS.TS.FREE' : label }))
  ];

  /** Confirmation d'une suspension ou d'une réactivation (motif obligatoire pour suspendre). */
  confirmAction: { type: 'suspend' | 'reactivate'; sub: AdminUserSubscription } | null = null;
  confirmReason = '';
  readonly minReasonLength = 10;

  statusOptions = [
    { value: '', label: 'ADMIN.SUBSCRIPTIONS.TS.ALL_STATUSES' },
    { value: 'active', label: 'ADMIN.SUBSCRIPTIONS.TS.STATUS_active' },
    { value: 'suspended', label: 'ADMIN.SUBSCRIPTIONS.TS.STATUS_suspended' },
    { value: 'disabled', label: 'ADMIN.SUBSCRIPTIONS.TS.STATUS_disabled' }
  ];

  paymentStatusOptions = [
    { value: '', label: 'ADMIN.SUBSCRIPTIONS.TS.ALL_PAYMENTS' },
    { value: 'up_to_date', label: 'ADMIN.SUBSCRIPTIONS.TS.UP_TO_DATE' },
    { value: 'overdue', label: 'ADMIN.SUBSCRIPTIONS.TS.OVERDUE' },
    { value: 'unpaid', label: 'ADMIN.SUBSCRIPTIONS.TS.UNPAID' }
  ];

  currentFilters: SubscriptionFilters = {
    page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc'
  };

  constructor(
    private store: Store,
    private dialog: MatDialog,
    private subscriptionsService: AdminSubscriptionsService,
    private currencyService: AdminCurrencyService,
    private access: AdminAccessService,
    private translate: TranslateService
  ) {}

  /** Suspension, réactivation, montant Gold et rappels (même droit que le serveur). */
  get canManage(): boolean {
    return this.access.can('subscriptions.manage');
  }

  /** Nombre de jours de la période d'analyse. */
  get analyticsDays(): number {
    return parseInt(this.analyticsTimeRange, 10);
  }

  ngOnInit(): void {
    this.loadData();
    this.setupSubscriptions();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadData(): void {
    this.store.dispatch([
      new AdminSubscriptionsAction.LoadSubscriptions(this.currentFilters),
      new AdminSubscriptionsAction.LoadStats()
    ]);
  }

  private setupSubscriptions(): void {
    this.filters$.pipe(takeUntil(this.destroy$)).subscribe(f => {
      this.currentFilters = { ...f };
    });
  }

  onTabChange(tab: string): void {
    this.selectedTab = tab;
    if (tab === 'analytics' && !this.analyticsData) {
      this.loadAnalytics();
    }
  }

  onToggleFilters(): void { this.showFilters = !this.showFilters; }

  onApplyFilters(filters: SubscriptionFilters): void {
    this.currentFilters = { ...this.currentFilters, ...filters, page: 1 };
    this.store.dispatch(new AdminSubscriptionsAction.LoadSubscriptions(this.currentFilters));
  }

  onClearFilters(): void {
    this.currentFilters = { page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' };
    this.store.dispatch(new AdminSubscriptionsAction.LoadSubscriptions(this.currentFilters));
  }

  onPageChange(page: number): void {
    this.currentFilters = { ...this.currentFilters, page };
    this.store.dispatch(new AdminSubscriptionsAction.LoadSubscriptions(this.currentFilters));
  }

  onSortChange(sortBy: string): void {
    const sortOrder = this.currentFilters.sortBy === sortBy && this.currentFilters.sortOrder === 'asc' ? 'desc' : 'asc';
    this.currentFilters = { ...this.currentFilters, sortBy, sortOrder, page: 1 };
    this.store.dispatch(new AdminSubscriptionsAction.LoadSubscriptions(this.currentFilters));
  }

  ariaSort(sortBy: string): 'ascending' | 'descending' | 'none' {
    if (this.currentFilters.sortBy !== sortBy) return 'none';
    return this.currentFilters.sortOrder === 'asc' ? 'ascending' : 'descending';
  }

  onViewDetails(subscription: AdminUserSubscription): void {
    this.openMenuId = null;
    this.dialog.open(SubscriptionDetailsModalComponent, {
      width: '640px', maxWidth: '100vw', panelClass: 'admin-dialog', data: { subscription }
    }).afterClosed().subscribe(result => {
      if (result?.refresh) this.onRefreshData();
    });
  }

  onSuspendAccount(subscription: AdminUserSubscription): void {
    this.openMenuId = null;
    this.confirmReason = '';
    this.confirmAction = { type: 'suspend', sub: subscription };
  }

  onReactivateAccount(subscription: AdminUserSubscription): void {
    this.openMenuId = null;
    this.confirmAction = { type: 'reactivate', sub: subscription };
  }

  get canConfirm(): boolean {
    if (!this.confirmAction) return false;
    return this.confirmAction.type === 'reactivate' || this.confirmReason.trim().length >= this.minReasonLength;
  }

  onConfirmAction(): void {
    if (!this.canConfirm || !this.confirmAction) return;
    const { type, sub } = this.confirmAction;
    this.confirmAction = null;
    this.store.dispatch(type === 'suspend'
      ? new AdminSubscriptionsAction.SuspendAccount(sub._id, this.confirmReason.trim())
      : new AdminSubscriptionsAction.ReactivateAccount(sub._id));
  }

  onCancelAction(): void {
    this.confirmAction = null;
  }

  onSendPaymentReminder(subscription: any): void {
    this.openMenuId = null;
    this.store.dispatch(new AdminSubscriptionsAction.SendPaymentReminder(subscription._id));
  }

  onRefreshData(): void {
    this.isRefreshing = true;
    this.store.dispatch(new AdminSubscriptionsAction.RefreshData())
      .pipe(takeUntil(this.destroy$))
      .subscribe({ complete: () => this.isRefreshing = false, error: () => this.isRefreshing = false });
    if (this.selectedTab === 'analytics') this.loadAnalytics();
  }

  onExportData(): void {
    this.store.dispatch(new AdminSubscriptionsAction.ExportSubscriptions(this.currentFilters));
  }

  toggleSubscriptionMenu(id: string): void {
    this.openMenuId = this.openMenuId === id ? null : id;
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  private loadAnalytics(): void {
    this.isLoadingAnalytics = true;

    this.subscriptionsService.getConversionMetrics(this.analyticsTimeRange)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) => { this.analyticsData = data; this.isLoadingAnalytics = false; },
        error: () => { this.isLoadingAnalytics = false; }
      });

    this.subscriptionsService.getRevenueTrends(this.analyticsTimeRange)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data: any) => { this.revenueTrends = Array.isArray(data) ? data : []; },
        error: () => { this.revenueTrends = []; }
      });

    this.subscriptionsService.getChurnRiskUsers()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (users) => { this.churnRiskUsers = users || []; },
        error: () => { this.churnRiskUsers = []; }
      });

    this.subscriptionsService.getUpgradeOpportunities()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (users) => { this.upgradeOpportunities = users || []; },
        error: () => { this.upgradeOpportunities = []; }
      });
  }

  onAnalyticsTimeRangeChange(range: string): void {
    this.analyticsTimeRange = range;
    this.loadAnalytics();
  }

  getMaxRevenue(): number {
    if (!this.revenueTrends.length) return 1;
    return Math.max(...this.revenueTrends.map((d: any) => d.revenue || 0), 1);
  }

  getBarHeightPercent(value: number): number {
    return Math.round((value / this.getMaxRevenue()) * 100);
  }

  formatTrendDate(item: any): string {
    if (!item) return '';
    if (item._id) return item._id;
    return `${item.year || ''}-${String(item.month || '').padStart(2, '0')}`;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  getUserInitials(user: any): string {
    if (!user) return '?';
    const first = (user.firstName || user.name?.split(' ')[0] || '').charAt(0);
    const last  = (user.lastName  || user.name?.split(' ')[1] || '').charAt(0);
    return (first + last).toUpperCase() || '?';
  }

  getUserFullName(user: any): string {
    const unknown = this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.UNKNOWN_USER');
    if (!user) return unknown;
    if (user.firstName || user.lastName) {
      return `${user.firstName || ''} ${user.lastName || ''}`.trim();
    }
    return user.name || user.email || unknown;
  }

  getPaginationEnd(pagination: any): number {
    return Math.min(pagination.page * pagination.limit, pagination.total);
  }

  getAccountStatusColor(status: string): string {
    const map: Record<string, string> = {
      active: 'success', suspended: 'warning', disabled: 'danger'
    };
    return map[status] || 'secondary';
  }

  getAccountStatusLabel(status: string): string {
    const map: Record<string, string> = {
      active: 'active', suspended: 'suspended', disabled: 'disabled'
    };
    return map[status] ? this.translate.instant(`ADMIN.SUBSCRIPTIONS.TS.STATUS_${map[status]}`) : status;
  }

  getPlanColor(plan: string, tier?: string | null): string {
    if (tier === 'GOLD') return 'warning';
    if (tier && tier !== 'FREE') return 'success';
    return plan === 'premium' ? 'success' : plan === 'free' ? 'info' : 'secondary';
  }

  getPlanLabel(plan: string, tier?: string | null): string {
    return tierLabel(tier, plan, this.translate.currentLang);
  }

  isPaid(sub: { plan?: string; currentTier?: string | null }): boolean {
    return sub.currentTier ? sub.currentTier !== 'FREE' : sub.plan === 'premium';
  }

  /** Montant facturé chaque mois (montant Gold négocié s'il existe). */
  getMonthlyAmount(sub: AdminUserSubscription): number {
    return sub.customMonthlyAmount ?? sub.monthlyAmount ?? 0;
  }

  tierDistributionLabel(id: string | undefined): string {
    return id === 'NON_EVALUE' ? this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.NOT_EVALUATED') : tierLabel(id, null, this.translate.currentLang);
  }

  getPaymentStatusColor(hasUnpaid: boolean, totalUnpaid: number): string {
    if (!hasUnpaid) return 'success';
    return totalUnpaid > 0 ? 'danger' : 'warning';
  }

  getPaymentStatusLabel(hasUnpaid: boolean, totalUnpaid: number): string {
    if (!hasUnpaid) return this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.UP_TO_DATE');
    return totalUnpaid > 0
      ? this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.AMOUNT_UNPAID', { amount: this.formatCurrency(totalUnpaid) })
      : this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.OVERDUE');
  }

  formatCurrency(amount: number): string {
    return this.currencyService.format(amount);
  }

  formatDate(date: any): string {
    if (!date) return '—';
    return new Date(date).toLocaleDateString(this.translate.currentLang === 'en' ? 'en-GB' : 'fr-FR');
  }

  trackBySubscriptionId(_: number, s: AdminUserSubscription): string {
    return s._id;
  }
}
