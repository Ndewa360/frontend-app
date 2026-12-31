import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../components/admin-dialog/admin-dialog.component';
import { AdminCurrency, AdminGeographyService } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';

/** Création et modification d'une devise. */
@Component({
  selector: 'app-currency-dialog',
  standalone: true,
  imports: [NgIf, ReactiveFormsModule, TranslateModule, AdminDialogComponent],
  templateUrl: './currency-dialog.component.html',
  styleUrls: ['../geography-dialogs.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CurrencyDialogComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  /** Absente : création. */
  @Input() currency: AdminCurrency | null = null;
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<AdminCurrency>();

  saving = false;
  error = '';

  readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)]],
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    symbol: ['', [Validators.required, Validators.maxLength(6)]],
    decimals: [2, [Validators.required, Validators.min(0), Validators.max(4)]],
    symbolPosition: ['after' as 'before' | 'after'],
    isActive: [true],
    isDefault: [false],
  });

  ngOnInit(): void {
    const c = this.currency;
    if (!c) return;
    this.form.setValue({
      code: c.code, name: c.name, symbol: c.symbol, decimals: c.decimals,
      symbolPosition: c.symbolPosition, isActive: c.isActive, isDefault: c.isDefault,
    });
    // Mêmes règles que le serveur.
    if (c.countryCount > 0) this.form.controls.code.disable();
    if (c.isDefault) {
      this.form.controls.isActive.disable();
      this.form.controls.isDefault.disable();
    }
  }

  /** Propose le nom, le symbole et les décimales d'un code connu, sans écraser une saisie. */
  onCode(): void {
    const { code, name, symbol, decimals } = this.form.controls;
    const value = code.value.trim().toUpperCase();
    code.setValue(value);
    if (!/^[A-Z]{3}$/.test(value)) return;
    try {
      const known = new Intl.DisplayNames([this.translate.currentLang || 'fr'], { type: 'currency', fallback: 'none' }).of(value);
      if (!known) return;
      const format = new Intl.NumberFormat('fr', { style: 'currency', currency: value, currencyDisplay: 'narrowSymbol' });
      if (!name.value) name.setValue(known.charAt(0).toUpperCase() + known.slice(1));
      if (!symbol.value) symbol.setValue(format.formatToParts(1).find((p) => p.type === 'currency')?.value || value);
      if (!decimals.dirty) decimals.setValue(format.resolvedOptions().maximumFractionDigits ?? 2);
    } catch {
      // Code inconnu du navigateur : la saisie reste libre.
    }
  }

  get preview(): string {
    const { symbol, decimals, symbolPosition } = this.form.getRawValue();
    const digits = Math.min(4, Math.max(0, Number(decimals) || 0));
    const amount = new Intl.NumberFormat(this.translate.currentLang || 'fr', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(125000);
    return symbolPosition === 'before' ? `${symbol} ${amount}` : `${amount} ${symbol}`;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    // Les champs verrouillés ne sont pas envoyés.
    const { name, symbol, ...rest } = this.form.value;
    const body = { ...rest, name: name!.trim(), symbol: symbol!.trim() };
    this.saving = true;
    this.error = '';
    const call = this.currency
      ? this.api.update<AdminCurrency>('currencies', this.currency._id, body)
      : this.api.create<AdminCurrency>('currencies', body);
    call.pipe(
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (currency) => this.saved.emit(currency),
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.SAVE_ERROR'))),
    });
  }
}
