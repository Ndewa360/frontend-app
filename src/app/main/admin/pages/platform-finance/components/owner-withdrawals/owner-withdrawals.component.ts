import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngxs/store';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import { UserProfileState } from '../../../../../../shared/store/user-profile/user-profile.state';
import { trackByFn } from '../../../../../../shared/utils/track-by.util';
import { AdminPlatformFinanceService, OwnerWithdrawal } from '../../../../services/admin-platform-finance.service';
import { isSuperAdmin } from '../../../../utils/admin-roles';

/**
 * Retraits de propriétaires dont l'opérateur n'a pas confirmé l'issue. Ils ne
 * sont jamais remboursés automatiquement (l'argent a pu partir) : un
 * super-administrateur tranche après vérification chez l'agrégateur.
 */
@Component({
  selector: 'app-owner-withdrawals',
  standalone: true,
  imports: [NgIf, NgFor, DatePipe, DecimalPipe, FormsModule, TranslateModule],
  templateUrl: './owner-withdrawals.component.html',
  styleUrls: ['./owner-withdrawals.component.scss'],
})
export class OwnerWithdrawalsComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;
  private readonly destroy$ = new Subject<void>();

  withdrawals: OwnerWithdrawal[] = [];
  loading = false;
  loadError = false;
  canSettle = false;

  selected: OwnerWithdrawal | null = null;
  outcome: 'PAID' | 'NOT_PAID' | null = null;
  providerRef = '';
  reason = '';
  saving = false;

  constructor(
    private finance: AdminPlatformFinanceService,
    private store: Store,
    private toastr: ToastrService,
    private translate: TranslateService,
  ) {}

  ngOnInit(): void {
    this.canSettle = isSuperAdmin(this.store.selectSnapshot(UserProfileState.selectStateUserProfile));
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    this.loading = true;
    this.loadError = false;
    this.finance.getOwnerWithdrawals().pipe(takeUntil(this.destroy$), finalize(() => (this.loading = false))).subscribe({
      next: (withdrawals) => (this.withdrawals = withdrawals),
      error: () => (this.loadError = true),
    });
  }

  open(withdrawal: OwnerWithdrawal): void {
    this.selected = withdrawal;
    this.outcome = null;
    this.providerRef = withdrawal.providerRef || '';
    this.reason = '';
  }

  close(): void {
    if (!this.saving) this.selected = null;
  }

  settle(): void {
    if (!this.selected || !this.outcome || this.saving) return;
    this.saving = true;
    const details = this.outcome === 'PAID'
      ? { providerRef: this.providerRef.trim() || undefined }
      : { reason: this.reason.trim() || undefined };
    this.finance.settleOwnerWithdrawal(this.selected._id, { outcome: this.outcome, ...details })
      .pipe(takeUntil(this.destroy$), finalize(() => (this.saving = false)))
      .subscribe({
        next: () => {
          this.selected = null;
          this.toastr.success(this.translate.instant('ADMIN.OWNER_WITHDRAWALS.DONE'));
          this.load();
        },
        error: (error) => {
          const message = error?.error?.message;
          this.toastr.error((Array.isArray(message) ? message[0] : message) || this.translate.instant('ADMIN.OWNER_WITHDRAWALS.ERROR'));
          this.selected = null;
          // Le retrait a pu être confirmé entre-temps par l'opérateur.
          this.load();
        },
      });
  }
}
