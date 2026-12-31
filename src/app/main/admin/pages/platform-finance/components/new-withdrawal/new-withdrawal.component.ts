import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgFor, NgIf } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs/operators';
import { LanguageUrlService } from '../../../../../../shared/services/language-url.service';
import { PublicConfigService } from '../../../../../../shared/services/public-config/public-config.service';
import { AdminDialogComponent } from '../../../../components/admin-dialog/admin-dialog.component';
import {
  AdminPlatformFinanceService, PlatformFinanceConfig, PlatformWithdrawal, PlatformWithdrawalMethod,
} from '../../../../services/admin-platform-finance.service';
import { serverMessage } from '../../../../utils/server-message';

/** Plafond de l'agrégateur pour un retrait Mobile Money. */
const MOBILE_MONEY_MAX = 500_000;
const METHODS: ReadonlyArray<{ value: PlatformWithdrawalMethod; icon: string; account: RegExp }> = [
  { value: 'ORANGE_MONEY', icon: 'fas fa-mobile-alt', account: /^((69|66)\d{7}|65[5-9]\d{6})$/ },
  { value: 'MTN_MONEY', icon: 'fas fa-mobile-alt', account: /^((67|68)\d{7}|65[0-4]\d{6})$/ },
  { value: 'BANK_TRANSFER', icon: 'fas fa-university', account: /^[A-Za-z0-9][A-Za-z0-9 -]{4,38}[A-Za-z0-9]$/ },
];

/** Demande de retrait du solde de la plateforme : Mobile Money ou virement bancaire. */
@Component({
  selector: 'app-new-withdrawal',
  standalone: true,
  imports: [NgIf, NgFor, ReactiveFormsModule, RouterLink, TranslateModule, AdminDialogComponent],
  templateUrl: './new-withdrawal.component.html',
  styleUrls: ['./new-withdrawal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewWithdrawalComponent implements OnInit {
  private readonly api = inject(AdminPlatformFinanceService);
  private readonly publicConfig = inject(PublicConfigService);
  private readonly translate = inject(TranslateService);
  private readonly language = inject(LanguageUrlService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  @Input() available = 0;
  @Input() config: PlatformFinanceConfig | null = null;
  @Output() closed = new EventEmitter<void>();
  @Output() created = new EventEmitter<PlatformWithdrawal>();

  saving = false;
  error = '';
  /** Le Mobile Money n'est proposé que si l'agrégateur des retraits est configuré ; le virement l'est toujours. */
  methods = METHODS;

  readonly form = new FormGroup({
    method: new FormControl<PlatformWithdrawalMethod>('BANK_TRANSFER', { nonNullable: true }),
    requestedAmount: new FormControl<number | null>(null),
    recipientName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    recipientAccount: new FormControl('', { nonNullable: true }),
    bankName: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
  });

  get isBank(): boolean {
    return this.form.controls.method.value === 'BANK_TRANSFER';
  }

  get min(): number {
    return this.config?.minWithdrawalAmount || 1;
  }

  get max(): number {
    const limits = [this.available, this.config?.maxWithdrawalAmount || Infinity];
    if (!this.isBank) limits.push(MOBILE_MONEY_MAX);
    return Math.floor(Math.min(...limits));
  }

  get settingsRoute(): string {
    return `/${this.language.getCurrentLanguage()}/admin/settings`;
  }

  ngOnInit(): void {
    const { orange, mtn } = this.publicConfig.value().payment.withdrawals;
    this.methods = METHODS.filter((m) => m.value === 'BANK_TRANSFER' || (m.value === 'ORANGE_MONEY' ? orange : mtn));
    this.form.controls.method.setValue(this.methods[0].value);
    this.applyMethod();
    this.form.controls.method.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.form.controls.recipientAccount.reset('');
      this.applyMethod();
    });
  }

  useMax(): void {
    this.form.controls.requestedAmount.setValue(this.max);
  }

  fcfa(amount: number): string {
    return `${new Intl.NumberFormat(this.translate.currentLang === 'en' ? 'en-US' : 'fr-FR').format(amount)} FCFA`;
  }

  submit(): void {
    if (this.saving) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { method, requestedAmount, recipientName, recipientAccount, bankName, notes } = this.form.getRawValue();
    this.saving = true;
    this.error = '';
    this.api.createWithdrawal({
      method,
      requestedAmount: requestedAmount!,
      recipientName: recipientName.trim(),
      recipientAccount: recipientAccount.trim(),
      bankName: this.isBank ? bankName.trim() : undefined,
      notes: notes.trim() || undefined,
    }).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => { this.saving = false; this.cdr.markForCheck(); })).subscribe({
      next: (withdrawal) => this.created.emit(withdrawal),
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.COMMON.GENERIC_ERROR'))),
    });
  }

  private applyMethod(): void {
    const { method, requestedAmount, recipientAccount, bankName } = this.form.controls;
    recipientAccount.setValidators([Validators.required, Validators.pattern(METHODS.find((m) => m.value === method.value)!.account)]);
    requestedAmount.setValidators([Validators.required, Validators.pattern(/^\d+$/), Validators.min(this.min), Validators.max(this.max)]);
    bankName.setValidators(this.isBank ? [Validators.required, Validators.maxLength(120)] : []);
    [recipientAccount, requestedAmount, bankName].forEach((control) => control.updateValueAndValidity());
  }
}
