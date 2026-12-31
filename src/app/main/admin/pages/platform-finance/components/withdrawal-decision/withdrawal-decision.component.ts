import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../../components/admin-dialog/admin-dialog.component';
import { AdminPlatformFinanceService, PlatformWithdrawal } from '../../../../services/admin-platform-finance.service';
import { serverMessage } from '../../../../utils/server-message';

export type WithdrawalDecision = 'approve' | 'confirm' | 'fail' | 'cancel';

/** Décision sur un retrait de la plateforme : approuver, verser, déclarer échoué ou annuler. */
@Component({
  selector: 'app-withdrawal-decision',
  standalone: true,
  imports: [NgIf, FormsModule, TranslateModule, AdminDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    form { display: flex; flex-direction: column; gap: 14px; }
    dl { margin: 0; }
  `],
  template: `
    <app-admin-dialog [busy]="saving" (closed)="closed.emit()" [title]="text('TITLE') | translate" [subtitle]="withdrawal.reference">
      <form id="decision-form" (ngSubmit)="submit()">
        <div class="adm-notice adm-notice--danger" role="alert" *ngIf="error">
          <i class="fas fa-exclamation-circle" aria-hidden="true"></i><span>{{ error }}</span>
        </div>
        <dl class="adm-detail">
          <div><dt>{{ 'ADMIN.FINANCE.MONTANT' | translate }}</dt><dd><strong>{{ amount }}</strong></dd></div>
          <div><dt>{{ 'ADMIN.FINANCE.METHODE' | translate }}</dt><dd>{{ 'ADMIN.FINANCE.METHOD.' + withdrawal.method | translate }}</dd></div>
          <div><dt>{{ 'ADMIN.FINANCE.BENEFICIAIRE' | translate }}</dt><dd>{{ withdrawal.recipientName }}<br>{{ withdrawal.recipientAccount }}<ng-container *ngIf="withdrawal.bankName"><br>{{ withdrawal.bankName }}</ng-container></dd></div>
        </dl>
        <div class="adm-notice" [class.adm-notice--warning]="action !== 'approve'">
          <i class="fas fa-info-circle" aria-hidden="true"></i><span>{{ text('TEXT') | translate }}</span>
        </div>
        <label class="adm-field" *ngIf="needsReference">{{ 'ADMIN.FINANCE.BANK_REFERENCE' | translate }}
          <input type="text" name="reference" maxlength="120" autocomplete="off" [(ngModel)]="reference">
          <small class="adm-field__error" *ngIf="tried && !valid">{{ 'ADMIN.FINANCE.BANK_REFERENCE_REQUIRED' | translate }}</small>
        </label>
        <label class="adm-field">{{ noteLabel | translate }}
          <input type="text" name="note" maxlength="500" autocomplete="off" [(ngModel)]="note">
          <small class="adm-field__error" *ngIf="action === 'fail' && tried && !valid">{{ 'ADMIN.FINANCE.FAIL_REASON_REQUIRED' | translate }}</small>
        </label>
      </form>
      <ng-container dialogFooter>
        <button type="button" class="adm-btn" (click)="closed.emit()" [disabled]="saving">{{ 'ADMIN.COMMON.CLOSE' | translate }}</button>
        <button type="submit" form="decision-form" class="adm-btn" [disabled]="saving"
                [class.adm-btn--primary]="action === 'approve' || action === 'confirm'" [class.adm-btn--danger]="action === 'fail' || action === 'cancel'">
          <i class="fas fa-spinner fa-spin" *ngIf="saving" aria-hidden="true"></i> {{ text('ACTION') | translate }}
        </button>
      </ng-container>
    </app-admin-dialog>
  `,
})
export class WithdrawalDecisionComponent {
  private readonly api = inject(AdminPlatformFinanceService);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  @Input({ required: true }) withdrawal!: PlatformWithdrawal;
  @Input({ required: true }) action!: WithdrawalDecision;
  @Input() amount = '';
  @Output() closed = new EventEmitter<void>();
  @Output() done = new EventEmitter<PlatformWithdrawal>();

  reference = '';
  note = '';
  saving = false;
  tried = false;
  error = '';

  /** Un virement est fait à la main : sa référence bancaire en est la preuve. */
  get needsReference(): boolean {
    return this.action === 'confirm' && this.withdrawal.method === 'BANK_TRANSFER';
  }

  get valid(): boolean {
    if (this.needsReference) return this.reference.trim().length >= 3;
    return this.action !== 'fail' || !!this.note.trim();
  }

  get noteLabel(): string {
    if (this.action === 'fail') return 'ADMIN.FINANCE.FAIL_REASON';
    return this.action === 'cancel' ? 'ADMIN.FINANCE.RAISON_OPTIONNEL' : 'ADMIN.FINANCE.NOTES_OPTIONNEL';
  }

  text(part: 'TITLE' | 'TEXT' | 'ACTION'): string {
    const action = this.needsReference ? 'CONFIRM_BANK' : this.action.toUpperCase();
    return `ADMIN.FINANCE.DECISION.${action}_${part}`;
  }

  submit(): void {
    this.tried = true;
    if (this.saving || !this.valid) return;
    this.saving = true;
    this.error = '';
    this.request().pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.saving = false; this.cdr.markForCheck(); })).subscribe({
      next: (withdrawal) => this.done.emit(withdrawal),
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.COMMON.GENERIC_ERROR'))),
    });
  }

  private request(): Observable<PlatformWithdrawal> {
    const note = this.note.trim() || undefined;
    const id = this.withdrawal._id;
    switch (this.action) {
      case 'approve': return this.api.approveWithdrawal(id, note);
      case 'confirm': return this.api.confirmWithdrawal(id, this.reference.trim() || undefined, note);
      case 'fail': return this.api.failWithdrawal(id, note!);
      case 'cancel': return this.api.cancelWithdrawal(id, note);
    }
  }
}
