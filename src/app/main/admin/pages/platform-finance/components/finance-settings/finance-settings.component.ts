import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgIf } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../../components/admin-dialog/admin-dialog.component';
import { AdminPlatformFinanceService, PlatformFinanceConfig } from '../../../../services/admin-platform-finance.service';
import { serverMessage } from '../../../../utils/server-message';

const splitEmails = (text: string | null): string[] => (text || '').split(/[\s,;]+/).filter(Boolean);

function emailList(control: AbstractControl): ValidationErrors | null {
  return splitEmails(control.value).some((email) => Validators.email(new FormControl(email))) ? { emails: true } : null;
}

function minBelowMax(group: AbstractControl): ValidationErrors | null {
  const { minWithdrawalAmount, maxWithdrawalAmount } = group.value;
  return Number(minWithdrawalAmount) > Number(maxWithdrawalAmount) ? { range: true } : null;
}

/** Frais de retrait des propriétaires, limites et avis par e-mail des retraits de la plateforme. */
@Component({
  selector: 'app-finance-settings',
  standalone: true,
  imports: [NgIf, ReactiveFormsModule, TranslateModule, AdminDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ['form { display: flex; flex-direction: column; gap: 14px; }'],
  template: `
    <app-admin-dialog [busy]="saving" (closed)="closed.emit()" [title]="'ADMIN.FINANCE.CONFIGURATION_DU_WALLET_PLATEFORME' | translate">
      <form id="finance-settings" [formGroup]="form" (ngSubmit)="submit()">
        <div class="adm-notice adm-notice--danger" role="alert" *ngIf="error">
          <i class="fas fa-exclamation-circle" aria-hidden="true"></i><span>{{ error }}</span>
        </div>
        <div class="adm-form">
          <label class="adm-field adm-field--full">{{ 'ADMIN.FINANCE.FRAIS_RETRAIT_UTILISATEURS' | translate }}
            <input type="number" formControlName="userWithdrawalFeePercent" min="0" max="100" step="any">
            <small>{{ 'ADMIN.FINANCE.0_POUR_LES_ADMINS_NON' | translate }}</small>
            <small class="adm-field__error" *ngIf="form.controls.userWithdrawalFeePercent.invalid">{{ 'ADMIN.FINANCE.FEE_INVALID' | translate }}</small>
          </label>
          <label class="adm-field">{{ 'ADMIN.FINANCE.MONTANT_MINIMUM_RETRAIT' | translate }} (FCFA)
            <input type="number" formControlName="minWithdrawalAmount" min="1">
          </label>
          <label class="adm-field">{{ 'ADMIN.FINANCE.MONTANT_MAXIMUM_RETRAIT' | translate }} (FCFA)
            <input type="number" formControlName="maxWithdrawalAmount" min="1">
          </label>
          <small class="adm-field adm-field--full adm-field__error" role="alert"
                 *ngIf="form.errors || form.controls.minWithdrawalAmount.invalid || form.controls.maxWithdrawalAmount.invalid">{{ 'ADMIN.FINANCE.RANGE_INVALID' | translate }}</small>
        </div>
        <label class="adm-check"><input type="checkbox" formControlName="notifyOnWithdrawal"><span>{{ 'ADMIN.FINANCE.ACTIVER_LES_NOTIFICATIONS' | translate }}</span></label>
        <label class="adm-field" *ngIf="form.value.notifyOnWithdrawal">{{ 'ADMIN.FINANCE.NOTIFY_EMAILS' | translate }}
          <input type="text" formControlName="notifyEmails" autocomplete="off">
          <small [class.adm-field__error]="form.controls.notifyEmails.invalid">{{ (form.controls.notifyEmails.invalid ? 'ADMIN.FINANCE.NOTIFY_EMAILS_INVALID' : 'ADMIN.FINANCE.NOTIFY_EMAILS_HELP') | translate }}</small>
        </label>
        <div class="adm-notice"><i class="fas fa-user-check" aria-hidden="true"></i><span>{{ 'ADMIN.FINANCE.TWO_PEOPLE' | translate }}</span></div>
      </form>
      <ng-container dialogFooter>
        <button type="button" class="adm-btn" (click)="closed.emit()" [disabled]="saving">{{ 'ADMIN.COMMON.CANCEL' | translate }}</button>
        <button type="submit" form="finance-settings" class="adm-btn adm-btn--primary" [disabled]="saving || form.invalid">
          <i class="fas fa-spinner fa-spin" *ngIf="saving" aria-hidden="true"></i> {{ 'ADMIN.COMMON.SAVE' | translate }}
        </button>
      </ng-container>
    </app-admin-dialog>
  `,
})
export class FinanceSettingsComponent implements OnInit {
  private readonly api = inject(AdminPlatformFinanceService);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  @Input({ required: true }) config!: PlatformFinanceConfig;
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<PlatformFinanceConfig>();

  saving = false;
  error = '';

  readonly form = new FormGroup({
    userWithdrawalFeePercent: new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(100)] }),
    minWithdrawalAmount: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    maxWithdrawalAmount: new FormControl(1, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    notifyOnWithdrawal: new FormControl(true, { nonNullable: true }),
    notifyEmails: new FormControl('', { nonNullable: true, validators: emailList }),
  }, { validators: minBelowMax });

  ngOnInit(): void {
    this.form.patchValue({ ...this.config, notifyEmails: (this.config.notifyEmails || []).join(', ') });
  }

  submit(): void {
    if (this.saving || this.form.invalid) return;
    const value = this.form.getRawValue();
    this.saving = true;
    this.error = '';
    this.api.updateConfig({ ...value, notifyEmails: splitEmails(value.notifyEmails) })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.saving = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: (config) => this.saved.emit(config),
        error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.COMMON.GENERIC_ERROR'))),
      });
  }
}
