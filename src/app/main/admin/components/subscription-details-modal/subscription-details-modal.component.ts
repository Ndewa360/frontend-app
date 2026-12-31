import { trackByFn } from '../../../../shared/utils/track-by.util';
import { tierLabel } from '../../../../shared/pricing/pricing-grid';
import { Component, Inject, OnInit, inject } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Store } from '@ngxs/store';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslateModule } from '@ngx-translate/core';
import { AdminSubscriptionsAction } from '../../store/subscriptions/admin-subscriptions.actions';
import { AdminUserSubscription, SubscriptionPeriod } from '../../store/subscriptions/admin-subscriptions.model';
import { AdminAccessService } from '../../services/admin-access.service';
import { serverMessage } from '../../utils/server-message';
import { AdminCurrencyService } from '../../services/admin-currency.service';
import { AdminSubscriptionsService } from '../../services/admin-subscriptions.service';
import { FormsModule } from '@angular/forms';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { NgClass, NgIf, NgFor } from '@angular/common';

export interface SubscriptionDetailsModalData {
  subscription: AdminUserSubscription;
}

@Component({
  selector: 'app-subscription-details-modal',
  templateUrl: './subscription-details-modal.component.html',
  styleUrls: ['./subscription-details-modal.component.scss'],
  standalone: true,
  imports: [TranslateModule, NgClass, ExtendedModule, NgIf, NgFor, FormsModule]
})
export class SubscriptionDetailsModalComponent implements OnInit {
  /** Traductions (textes construits dans le code). */
  private readonly i18n = inject(TranslateService);
  trackByFn = trackByFn;


  activeTab: 'overview' | 'periods' | 'actions' = 'overview';
  actionReason = '';
  showReasonInput = false;
  pendingAction: string | null = null;
  customAmount: number | null = null;
  savingAmount = false;
  /** Factures de l'abonnement, relues à l'ouverture (la liste ne les contient pas). */
  periods: SubscriptionPeriod[] = [];
  periodsState: 'loading' | 'ready' | 'error' = 'loading';

  constructor(
    public dialogRef: MatDialogRef<SubscriptionDetailsModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SubscriptionDetailsModalData,
    private store: Store,
    private toastr: ToastrService,
    private translate: TranslateService,
    private currencyService: AdminCurrencyService,
    private subscriptionsService: AdminSubscriptionsService,
    private access: AdminAccessService
  ) {}

  get canManage(): boolean {
    return this.access.can('subscriptions.manage');
  }

  ngOnInit(): void {
    this.customAmount = this.subscription.customMonthlyAmount ?? null;
    this.loadPeriods();
  }

  loadPeriods(): void {
    this.periodsState = 'loading';
    this.subscriptionsService.getSubscriptionById(this.subscription._id).subscribe({
      next: (details) => {
        this.periods = [...(details?.periods || [])].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
        this.periodsState = 'ready';
      },
      error: () => this.periodsState = 'error'
    });
  }

  get subscription(): AdminUserSubscription {
    return this.data.subscription;
  }

  get userName(): string {
    const { firstName, lastName, name, email } = this.subscription.user || ({} as AdminUserSubscription['user']);
    return `${firstName || ''} ${lastName || ''}`.trim() || name || email || '—';
  }

  setTab(tab: 'overview' | 'periods' | 'actions'): void {
    this.activeTab = tab;
  }

  // ── Actions ──────────────────────────────────────────────────────────────

  /** Ouvre la saisie du montant Gold négocié pour ce compte. */
  onCustomAmount(): void {
    this.pendingAction = 'custom-amount';
    this.showReasonInput = true;
  }

  private saveCustomAmount(): void {
    const amount = this.customAmount === null || (this.customAmount as any) === '' ? null : Math.round(Number(this.customAmount));
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      this.toastr.warning(this.translate.instant('ADMIN.TOASTS.INVALID_AMOUNT'));
      return;
    }
    this.savingAmount = true;
    this.subscriptionsService.setCustomAmount(this.subscription._id, amount, this.actionReason || undefined).subscribe({
      next: (res) => {
        this.savingAmount = false;
        this.toastr.success(res?.appliesNow
          ? this.i18n.instant('ADMIN.SUB_MODAL.TS.GOLD_APPLIED')
          : this.i18n.instant('ADMIN.SUB_MODAL.TS.GOLD_SAVED'));
        this.dialogRef.close({ refresh: true });
      },
      error: (error) => {
        this.savingAmount = false;
        this.toastr.error(serverMessage(error, this.translate.instant('ADMIN.TOASTS.AMOUNT_SAVE_FAILED')));
      }
    });
  }

  onSuspend(): void {
    this.pendingAction = 'suspend';
    this.showReasonInput = true;
  }

  onReactivate(): void {
    this.store.dispatch(new AdminSubscriptionsAction.ReactivateAccount(this.subscription._id));
    this.dialogRef.close();
  }

  onSendReminder(): void {
    this.store.dispatch(new AdminSubscriptionsAction.SendPaymentReminder(this.subscription._id));
    this.dialogRef.close();
  }

  confirmAction(): void {
    if (!this.pendingAction) return;

    switch (this.pendingAction) {
    case 'custom-amount':
      this.saveCustomAmount();
      return;
    case 'suspend':
      // Même règle que le serveur : motif journalisé de 10 caractères minimum.
      if (this.actionReason.trim().length < 10) {
        this.toastr.warning(this.i18n.instant('ADMIN.SUB_MODAL.TS.REASON_MIN'));
        return;
      }
      this.store.dispatch(new AdminSubscriptionsAction.SuspendAccount(
        this.subscription._id, this.actionReason.trim()
      ));
      this.dialogRef.close();
      break;
    }

    this.cancelAction();
  }

  cancelAction(): void {
    this.pendingAction = null;
    this.showReasonInput = false;
    this.actionReason = '';
  }

  close(): void {
    this.dialogRef.close();
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  getPlanLabel(plan: string): string {
    if (plan === 'trial' && !this.subscription.currentTier) return this.i18n.instant('ADMIN.SUB_MODAL.TS.TRIAL');
    return tierLabel(this.subscription.currentTier, plan, this.i18n.currentLang);
  }

  getPlanClass(plan: string): string {
    return plan === 'premium' ? 'badge-premium' : 'badge-free';
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      active: this.i18n.instant('ADMIN.SUB_MODAL.TS.STATUS_ACTIVE'), suspended: this.i18n.instant('ADMIN.SUB_MODAL.TS.STATUS_SUSPENDED'), disabled: this.i18n.instant('ADMIN.SUB_MODAL.TS.STATUS_DISABLED')
    };
    return labels[status] || status;
  }

  getStatusClass(status: string): string {
    const classes: Record<string, string> = {
      active: 'badge-success', suspended: 'badge-warning', disabled: 'badge-danger'
    };
    return classes[status] || 'badge-secondary';
  }

  getPeriodStateLabel(state: string): string {
    const labels: Record<string, string> = {
      payed: this.i18n.instant('ADMIN.SUB_MODAL.TS.PAID'), unpaid: this.i18n.instant('ADMIN.SUB_MODAL.TS.UNPAID'), waiting: this.i18n.instant('ADMIN.SUB_MODAL.TS.WAITING'), should_not_payed: this.i18n.instant('ADMIN.SUB_MODAL.TS.NOTHING_DUE')
    };
    return labels[state] || state;
  }

  getPeriodStateClass(state: string): string {
    const classes: Record<string, string> = {
      payed: 'badge-success', unpaid: 'badge-danger',
      waiting: 'badge-warning', should_not_payed: 'badge-secondary'
    };
    return classes[state] || 'badge-secondary';
  }

  formatCurrency(amount: number): string {
    return this.currencyService.format(amount);
  }

  formatDate(date: any): string {
    if (!date) return '—';
    return new Date(date).toLocaleDateString(this.i18n.currentLang === 'en' ? 'en-GB' : 'fr-FR', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  }
}
