import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { Component, Inject, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Store, Actions, ofActionSuccessful, ofActionErrored } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { WalletAction, WalletState, WithdrawalMethod } from 'src/app/shared/store/wallet';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { NgIf, NgFor, NgClass } from '@angular/common';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';

const FEE_RATE  = 0.015; // frais Mobile Money refacturés au coût (agrégateur), sans marge Ndewa360
const MIN_AMOUNT = 500;
const MAX_AMOUNT = 500_000; // plafond de l'agrégateur Mobile Money par retrait

// Cameroun — 9 chiffres sans indicatif pays (+237 non inclus)
// Orange : 69X (prefixe 2 chiffres + 7) | 655-659 (prefixe 3 chiffres + 6) | 66X (prefixe 2 chiffres + 7)
// MTN    : 67X (prefixe 2 chiffres + 7) | 68X (prefixe 2 chiffres + 7)    | 650-654 (prefixe 3 chiffres + 6)
const ORANGE_REGEX = /^(69|66)\d{7}$|^65[5-9]\d{6}$/;
const MTN_REGEX    = /^(67|68)\d{7}$|^65[0-4]\d{6}$/;

export interface WithdrawalMethodDef {
  value: WithdrawalMethod;
  label: string;
  description: string;
  badge: string;
  badgeClass: string;
  placeholder: string;
  inputType: 'phone' | 'text';
}

@Component({
  selector: 'app-withdrawal-modal',
  templateUrl: './withdrawal-modal.component.html',
  styleUrls: ['./withdrawal-modal.component.scss'],
  standalone: true,
  imports: [
    NgIf,
    FormsModule,
    ReactiveFormsModule,
    NgFor,
    NgClass,
    ExtendedModule, TranslatePipe]
})
export class WithdrawalModalComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;


  step: 'method' | 'details' = 'method';
  selectedMethodDef: WithdrawalMethodDef | null = null;

  form: FormGroup;
  loading = false;
  error: string | null = null;
  private destroy$ = new Subject<void>();

  private readonly allMethods: WithdrawalMethodDef[] = [
    {
      value:       'ORANGE_MONEY',
      label:       'Orange Money',
      description: this.translate.instant('WALLET_PAGE.WITHDRAWAL_TO_YOUR_ORANGE_MONEY_ACCOUNT'),
      badge:       'OM',
      badgeClass:  'badge--orange',
      placeholder: '6XXXXXXXX',
      inputType:   'phone'
    },
    {
      value:       'MTN_MONEY',
      label:       'MTN Mobile Money',
      description: this.translate.instant('WALLET_PAGE.WITHDRAWAL_TO_YOUR_MTN_MOMO_ACCOUNT'),
      badge:       'MTN',
      badgeClass:  'badge--mtn',
      placeholder: '6XXXXXXXX',
      inputType:   'phone'
    }
  ];

  constructor(
    private translate: TranslateService,
    private dialogRef: MatDialogRef<WithdrawalModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: { balance: number },
    private fb: FormBuilder,
    private store: Store,
    private actions: Actions,
    private publicConfig: PublicConfigService,
  ) {
    this.form = this.fb.group({
      amount:    [null, [Validators.required, Validators.min(MIN_AMOUNT), Validators.max(Math.min(data.balance, MAX_AMOUNT))]],
      method:    ['', Validators.required],
      recipient: ['', [Validators.required, Validators.minLength(9), Validators.maxLength(9)]]
    });
  }

  /** Retraits possibles selon l'agrégateur réglé dans l'administration. */
  get methods(): WithdrawalMethodDef[] {
    const available = this.publicConfig.value().payment.withdrawals;
    return this.allMethods.filter((m) => (m.value === 'ORANGE_MONEY' ? available.orange : available.mtn));
  }

  ngOnInit(): void {
    void this.publicConfig.refresh();
    this.store.select(WalletState.withdrawLoading)
      .pipe(takeUntil(this.destroy$))
      .subscribe(l => this.loading = l);

    this.actions.pipe(ofActionSuccessful(WalletAction.RequestWithdrawal), takeUntil(this.destroy$))
      .subscribe(() => this.dialogRef.close({ success: true }));

    this.actions.pipe(ofActionErrored(WalletAction.RequestWithdrawal), takeUntil(this.destroy$))
      .subscribe((ctx: any) => {
        this.error = ctx?.error?.error?.message?.[0]
          || ctx?.error?.error?.message
          || this.translate.instant('APP_ERRORS.GENERIC');
      });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  get fees(): number      { return Math.round((this.form.value.amount || 0) * FEE_RATE); }
  get netAmount(): number { return (this.form.value.amount || 0) - this.fees; }
  get minAmount(): number { return MIN_AMOUNT; }
  get maxAmount(): number { return Math.min(this.data.balance, MAX_AMOUNT); }
  get isPhone(): boolean  { return this.selectedMethodDef?.inputType === 'phone'; }

  selectMethod(m: WithdrawalMethodDef): void {
    this.selectedMethodDef = m;
    this.form.patchValue({ method: m.value, recipient: '' });
    this.error = null;
    this.updateRecipientValidator(m.value);
    this.step = 'details';
  }

  backToMethod(): void {
    this.step = 'method';
    this.selectedMethodDef = null;
    this.error = null;
    this.form.patchValue({ method: '', recipient: '' });
    this.form.get('recipient')?.setValidators([Validators.required, Validators.minLength(9), Validators.maxLength(9)]);
    this.form.get('recipient')?.updateValueAndValidity();
  }

  setMaxAmount(): void {
    this.form.patchValue({ amount: this.maxAmount });
  }

  private updateRecipientValidator(method: WithdrawalMethod): void {
    const ctrl = this.form.get('recipient');
    if (method === 'ORANGE_MONEY') {
      ctrl?.setValidators([
        Validators.required,
        Validators.minLength(9),
        Validators.maxLength(9),
        Validators.pattern(ORANGE_REGEX)
      ]);
    } else if (method === 'MTN_MONEY') {
      ctrl?.setValidators([
        Validators.required,
        Validators.minLength(9),
        Validators.maxLength(9),
        Validators.pattern(MTN_REGEX)
      ]);
    } else {
      // BANK : IBAN ou numéro de compte (6 à 34 caractères)
      ctrl?.setValidators([Validators.required, Validators.minLength(6), Validators.maxLength(34)]);
    }
    ctrl?.updateValueAndValidity();
  }

  get phoneError(): string | null {
    const ctrl = this.form.get('recipient');
    if (!ctrl?.invalid || !ctrl?.touched) return null;
    if (ctrl.errors?.['required']) return this.translate.instant('WALLET_PAGE.THIS_FIELD_IS_REQUIRED');
    if (ctrl.errors?.['minlength'] || ctrl.errors?.['maxlength'])
      return this.translate.instant('WALLET_PAGE.THE_NUMBER_MUST_HAVE_EXACTLY_9');
    if (ctrl.errors?.['pattern']) {
      if (this.selectedMethodDef?.value === 'ORANGE_MONEY')
        return this.translate.instant('WALLET_PAGE.INVALID_ORANGE_MONEY_NUMBER_ORANGE_NUMBERS');
      if (this.selectedMethodDef?.value === 'MTN_MONEY')
        return this.translate.instant('WALLET_PAGE.INVALID_MTN_MOMO_NUMBER_MTN_NUMBERS');
    }
    return this.translate.instant('WALLET_PAGE.INVALID_NUMBER');
  }

  submit(): void {
    if (this.form.invalid || this.loading) return;
    this.error = null;
    const { amount, method, recipient } = this.form.value;
    this.store.dispatch(new WalletAction.RequestWithdrawal(amount, method, recipient, this.requestId));
  }

  /** Une clé par ouverture de la fenêtre : un nouvel essai après une erreur réseau ne crée pas un second retrait. */
  private readonly requestId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '')
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

  close(): void { this.dialogRef.close(); }

  formatCurrency(n: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency', currency: 'XAF', minimumFractionDigits: 0
    }).format(n || 0);
  }
}
