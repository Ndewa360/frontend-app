import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { Router } from '@angular/router';
import { UserProfileState } from 'src/app/shared/store/user-profile';
import { PaymentSessionService } from 'src/app/shared/services/payment-session.service';
import { NgIf } from '@angular/common';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';

const MIN_AMOUNT = 500;

@Component({
  selector: 'app-deposit-modal',
  templateUrl: './deposit-modal.component.html',
  styleUrls: ['./deposit-modal.component.scss'],
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NgIf, TranslatePipe]
})
export class DepositModalComponent implements OnInit, OnDestroy {
  form: FormGroup;
  loading = false;
  error: string | null = null;
  private destroy$ = new Subject<void>();

  constructor(
    private translate: TranslateService,
    private dialogRef: MatDialogRef<DepositModalComponent>,
    private fb: FormBuilder,
    private store: Store,
    private paymentSessionService: PaymentSessionService,
    private router: Router,
    private publicConfig: PublicConfigService,
  ) {
    this.form = this.fb.group({
      amount: [null, [Validators.required, Validators.min(MIN_AMOUNT)]]
    });
  }

  /** Moyens activés dans l'administration. */
  get methods() { return this.publicConfig.value().payment.methods; }

  ngOnInit(): void { void this.publicConfig.refresh(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  get minAmount(): number { return MIN_AMOUNT; }

  submit(): void {
    if (this.form.invalid || this.loading) return;
    this.loading = true;
    this.error = null;

    const { amount } = this.form.value;
    const profile = this.store.selectSnapshot(UserProfileState.selectStateUserProfile);
    const lang = window.location.pathname.split('/')[1] || 'fr';
    const returnPath = window.location.pathname;

    this.paymentSessionService.createSession({
      context: 'WALLET_DEPOSIT',
      amount,
      amountEditable: false,
      currency: 'XAF',
      description: this.translate.instant('WALLET_PAGE.NDEWA360_WALLET_DEPOSIT_FCFA', { p0: amount.toLocaleString(appLocale()) }),
      userId: profile?._id || '',
      userEmail: profile?.email || '',
      metadata: { lang },
      successRedirectPath: `${returnPath}?deposit=success`,
      cancelRedirectPath: returnPath
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.loading = false;
        this.dialogRef.close();
        this.router.navigate([`/${lang}/payment/${res.data.token}`]);
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message?.[0] || err?.error?.message || this.translate.instant('APP_ERRORS.PAYMENT_SESSION');
      }
    });
  }

  close(): void {
    if (this.loading) return;
    this.dialogRef.close();
  }

  formatCurrency(n: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'XAF', minimumFractionDigits: 0 }).format(n || 0);
  }
}
