import { ChangeDetectionStrategy, Component } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { finalize } from 'rxjs/operators';
import { ConfirmDeleteComponent, ConfirmDeleteDetail } from '../../../../../shared/components/confirm-delete/confirm-delete.component';
import { AdminCurrency, GeographyQuery } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';
import { GeographyList } from '../geography-list';
import { CurrencyDialogComponent } from './currency-dialog.component';

@Component({
  selector: 'app-currencies-tab',
  standalone: true,
  imports: [NgIf, NgFor, DecimalPipe, FormsModule, TranslateModule, ConfirmDeleteComponent, CurrencyDialogComponent],
  templateUrl: './currencies-tab.component.html',
  styleUrls: ['../geography-tab.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CurrenciesTabComponent extends GeographyList<AdminCurrency> {
  protected readonly kind = 'currencies' as const;

  form: { currency: AdminCurrency | null } | null = null;

  protected extraFilters(): GeographyQuery {
    return {};
  }

  protected needsConfirmation(currency: AdminCurrency): boolean {
    return currency.countryCount > 0;
  }

  protected csvColumns(): Array<[string, (c: AdminCurrency) => unknown]> {
    return [
      ['COL.CODE', (c) => c.code],
      ['FIELD.NAME', (c) => c.name],
      ['FIELD.SYMBOL', (c) => c.symbol],
      ['FIELD.DECIMALS', (c) => c.decimals],
      ['COL.VALUE', (c) => (c.valueInXaf ? Math.round(c.valueInXaf * 10000) / 10000 : '')],
      ['COL.COUNTRIES', (c) => c.countryCount],
      ['DEFAULT', (c) => this.yesNo(c.isDefault)],
      ['COL.STATUS', (c) => this.statusLabel(c.isActive)],
    ];
  }

  confirmDetails(currency: AdminCurrency): ConfirmDeleteDetail[] {
    return [
      { label: this.text('COL.CODE'), value: currency.code },
      { label: this.text('COL.COUNTRIES'), value: currency.countryCount },
    ];
  }

  confirmNote(action: 'delete' | 'disable', currency: AdminCurrency): string {
    if (action === 'disable') return this.text('CONFIRM.DISABLE_CURRENCY_NOTE');
    return currency.countryCount ? this.text('CONFIRM.BLOCKED_BY_COUNTRIES') : '';
  }

  setDefault(currency: AdminCurrency): void {
    this.busyId = currency._id;
    this.api.setDefaultCurrency(currency._id).pipe(
      finalize(() => { this.busyId = ''; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => this.done('DEFAULT_SET', currency),
      error: (error) => this.toastr.error(serverMessage(error, this.text('SAVE_ERROR'))),
    });
  }

  onSaved(currency: AdminCurrency): void {
    const created = !this.form?.currency;
    this.form = null;
    this.done(created ? 'ADDED' : 'UPDATED', currency);
  }
}
