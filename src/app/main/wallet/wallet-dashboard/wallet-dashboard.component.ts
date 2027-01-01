import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { trackByFn } from '../../../shared/utils/track-by.util';
import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Store, Select } from '@ngxs/store';
import { Observable, Subject } from 'rxjs';
import { takeUntil, filter, take } from 'rxjs/operators';
import { MatDialog } from '@angular/material/dialog';
import { WalletState, WalletAction, WalletSummary, WalletTransaction, WithdrawalRequest, RecentMovement } from 'src/app/shared/store/wallet';
import { WithdrawalModalComponent } from '../components/withdrawal-modal/withdrawal-modal.component';
import { DepositModalComponent } from '../components/deposit-modal/deposit-modal.component';
import { NgIf, NgFor, AsyncPipe } from '@angular/common';
import { ConfirmDeleteComponent } from 'src/app/shared/components/confirm-delete/confirm-delete.component';
@Component({
  selector: 'app-wallet-dashboard',
  templateUrl: './wallet-dashboard.component.html',
  styleUrls: ['./wallet-dashboard.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [
    NgIf,
    NgFor,
    AsyncPipe, ConfirmDeleteComponent, TranslatePipe]
})
export class WalletDashboardComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;

  private destroy$ = new Subject<void>();

  @Select(WalletState.summary)         summary$: Observable<WalletSummary | null>;
  @Select(WalletState.rentPayments)    rentPayments$: Observable<WalletTransaction[]>;
  @Select(WalletState.deposits)        deposits$: Observable<WalletTransaction[]>;
  @Select(WalletState.withdrawals)     withdrawals$: Observable<WithdrawalRequest[]>;
  @Select(WalletState.loading)         loading$: Observable<boolean>;
  @Select(WalletState.error)           error$: Observable<string | null>;
  @Select(WalletState.totalRentPayments) totalRentPayments$: Observable<number>;
  @Select(WalletState.totalDeposits)   totalDeposits$: Observable<number>;
  @Select(WalletState.pollingWithdrawalId) pollingWithdrawalId$: Observable<string | null>;
  @Select(WalletState.deletingWithdrawalId) deletingWithdrawalId$: Observable<string | null>;
  @Select(WalletState.recentMovements) recentMovements$: Observable<RecentMovement[]>;

  /** ID du retrait pour lequel le modal de confirmation est ouvert */
  confirmDeleteId: string | null = null;

  /** Transaction loyer sélectionnée pour le modal de détail */
  selectedRentTx: WalletTransaction | null = null;

  activeTab: 'overview' | 'rent' | 'deposits' | 'withdrawals' = 'overview';
  rentPage = 1;
  depositPage = 1;
  withdrawalPage = 1;
  readonly pageSize = 10;
  readonly MIN_WITHDRAWAL = 500;
  readonly MAX_WITHDRAWAL = 500_000; // plafond Mobile Money par retrait

  constructor(private translate: TranslateService, 
    private store: Store,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadAll();
    this.handleDepositCallback();
    this.resumePendingPolling();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private resumePendingPolling(): void {
    this.summary$.pipe(
      takeUntil(this.destroy$),
      filter(s => !!s),
      take(1)
    ).subscribe(summary => {
      const currentPollingId = this.store.selectSnapshot(WalletState.pollingWithdrawalId);
      if (
        summary?.hasPendingWithdrawal &&
        summary.pendingWithdrawal?._id &&
        !currentPollingId
      ) {
        this.store.dispatch(new WalletAction.PollWithdrawalStatus(summary.pendingWithdrawal._id));
      }
    });
  }

  private loadAll(): void {
    this.store.dispatch(new WalletAction.LoadAll(this.rentPage, this.depositPage, this.withdrawalPage, this.pageSize));
  }

  private handleDepositCallback(): void {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['deposit'] === 'success') {
        this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
        this.loadAll();
        this.activeTab = 'deposits';
        this.cdr.markForCheck();
      }
    });
  }

  refresh(): void { this.loadAll(); }

  openWithdrawalModal(): void {
    this.store.dispatch(new WalletAction.LoadSummary()).subscribe(() => {
      const freshSummary = this.store.selectSnapshot(WalletState.summary);
      const ref = this.dialog.open(WithdrawalModalComponent, {
        width: '480px',
        disableClose: false,
        data: { balance: freshSummary?.balance || 0 }
      });
      ref.afterClosed().subscribe(result => {
        if (result?.success) this.loadAll();
      });
    });
  }

  openDepositModal(): void {
    const ref = this.dialog.open(DepositModalComponent, {
      width: '480px',
      disableClose: false
    });
    ref.afterClosed().subscribe(result => {
      if (result?.success) this.loadAll();
    });
  }

  changeRentPage(page: number): void {
    this.rentPage = page;
    this.store.dispatch(new WalletAction.LoadRentPayments(page, this.pageSize));
  }

  changeDepositPage(page: number): void {
    this.depositPage = page;
    this.store.dispatch(new WalletAction.LoadDeposits(page, this.pageSize));
  }

  changeWithdrawalPage(page: number): void {
    this.withdrawalPage = page;
    this.store.dispatch(new WalletAction.LoadWithdrawals(page, this.pageSize));
  }

  // ── Suppression d'un retrait échoué ───────────────────────────────────────

  /** Ouvre le modal de confirmation pour un retrait échoué/annulé */
  openDeleteConfirm(withdrawalId: string): void {
    this.confirmDeleteId = withdrawalId;
  }

  // ── Modal détail loyer ────────────────────────────────────────────────────

  openRentDetail(tx: WalletTransaction): void { this.selectedRentTx = tx; }
  closeRentDetail(): void { this.selectedRentTx = null; }

  getRentTypeLabel(type: string | null): string {
    return type === 'CAUTION' ? this.translate.instant('WALLET_PAGE.DEPOSIT_3') : type === 'MIXED' ? this.translate.instant('WALLET_PAGE.RENT_DEPOSIT') : this.translate.instant('WALLET_PAGE.RENT');
  }

  getPaymentMethodLabel(method: string | null): string {
    const labels: Record<string, string> = {
      MOBILE_MONEY: 'Mobile Money', CARD: this.translate.instant('WALLET_PAGE.BANK_CARD'), CASH: this.translate.instant('WALLET_PAGE.CASH'), WALLET: 'Wallet'
    };
    return labels[method] || method || '—';
  }

  /** Annule la suppression */
  cancelDelete(): void {
    this.confirmDeleteId = null;
  }

  /** Confirme et exécute la suppression */
  confirmDelete(): void {
    if (!this.confirmDeleteId) return;
    this.store.dispatch(new WalletAction.DeleteWithdrawal(this.confirmDeleteId));
    this.confirmDeleteId = null;
  }

  /** Retourne true si le retrait peut être supprimé (FAILED ou CANCELLED uniquement) */
  isDeletable(status: string): boolean {
    return status === 'FAILED' || status === 'CANCELLED';
  }

  get rentTotalPages(): number { return Math.ceil((this.store.selectSnapshot(WalletState.totalRentPayments) || 0) / this.pageSize) || 1; }
  get depositTotalPages(): number { return Math.ceil((this.store.selectSnapshot(WalletState.totalDeposits) || 0) / this.pageSize) || 1; }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'XAF', minimumFractionDigits: 0 }).format(amount || 0);
  }

  formatDate(d: any): string {
    if (!d) return 'N/A';
    return new Date(d).toLocaleDateString(appLocale(), { day: '2-digit', month: 'short', year: 'numeric' });
  }

  getTxLabel(type: string): string {
    const labels: Record<string, string> = {
      CREDIT_RENT: this.translate.instant('WALLET_PAGE.RENT_RECEIVED_2'), CREDIT_DEPOSIT: this.translate.instant('WALLET_PAGE.DEPOSIT_2'), DEBIT_WITHDRAWAL: this.translate.instant('WALLET_PAGE.WITHDRAWAL'),
      DEBIT_FEE: this.translate.instant('WALLET_PAGE.FEES'), DEBIT_SUBSCRIPTION: this.translate.instant('WALLET_PAGE.SUBSCRIPTION'), REFUND: this.translate.instant('WALLET_PAGE.REFUND')
    };
    return labels[type] || type;
  }

  getTxColor(type: string): string {
    return ['CREDIT_RENT', 'CREDIT_DEPOSIT', 'REFUND'].includes(type) ? 'credit' : 'debit';
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      PENDING: this.translate.instant('WALLET_PAGE.PENDING'), PROCESSING: this.translate.instant('WALLET_PAGE.IN_PROGRESS'), COMPLETED: this.translate.instant('WALLET_PAGE.COMPLETED'), FAILED: this.translate.instant('WALLET_PAGE.FAILED'), CANCELLED: this.translate.instant('WALLET_PAGE.CANCELLED')
    };
    return labels[status] || status;
  }

  getStatusClass(status: string): string {
    const classes: Record<string, string> = {
      PENDING: 'warning', PROCESSING: 'info', COMPLETED: 'success', FAILED: 'danger', CANCELLED: 'secondary'
    };
    return classes[status] || 'secondary';
  }

  getMethodLabel(method: string): string {
    const labels: Record<string, string> = {
      MTN_MONEY: 'MTN Mobile Money', ORANGE_MONEY: 'Orange Money',
      EASY_TRANSACT: 'Easy Transact', FLUTTERWAVE: 'Flutterwave', BANK: this.translate.instant('WALLET_PAGE.BANK_TRANSFER'), WALLET: 'Wallet'
    };
    return labels[method] || method;
  }
}
