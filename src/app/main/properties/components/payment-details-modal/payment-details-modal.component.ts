import { Component, Inject } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { LocationPaymentModel, LocationPaymentType, PaymentMethod } from 'src/app/shared/store';

export interface PaymentDetailsData {
  payment: LocationPaymentModel;
  tenantName?: string | null;
  roomName?: string | null;
}

interface DetailLine {
  label: string;
  value?: string | null;
  /** Clé de traduction, quand la valeur n'est pas une donnée brute. */
  valueKey?: string;
}

const METHOD_KEYS: Record<PaymentMethod, string> = {
  [PaymentMethod.CASH]: 'PROPERTY_PANELS.CASH',
  [PaymentMethod.BANK_TRANSFER]: 'PROPERTY_PANELS.BANK_TRANSFER',
  [PaymentMethod.MOBILE_MONEY]: 'Mobile Money',
  [PaymentMethod.CHECK]: 'PROPERTY_PANELS.CHEQUE',
  [PaymentMethod.CARD]: 'PROPERTY_PANELS.BANK_CARD',
  [PaymentMethod.OTHER]: 'PROPERTY_PANELS.OTHER'
};

/** Détails d'un paiement ; se ferme avec 'receipt' quand le reçu est demandé. */
@Component({
  selector: 'app-payment-details-modal',
  templateUrl: './payment-details-modal.component.html',
  standalone: true,
  imports: [NgFor, NgIf, TranslatePipe]
})
export class PaymentDetailsModalComponent {

  readonly amount: string;
  readonly lines: DetailLine[];

  constructor(
    private dialogRef: MatDialogRef<PaymentDetailsModalComponent, 'receipt'>,
    @Inject(MAT_DIALOG_DATA) public data: PaymentDetailsData
  ) {
    const p = data.payment;
    this.amount = new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'XAF', minimumFractionDigits: 0 })
      .format(p.locationPaymentPrice || 0);

    const lines: DetailLine[] = [
      {
        label: 'PAYMENT_TYPE',
        valueKey: p.paymentLocationType === LocationPaymentType.CAUTION
          ? 'PROPERTY_PANELS.SECURITY_DEPOSIT' : 'PROPERTY_PANELS.MONTHLY_RENT'
      },
      { label: 'PAYMENT_DATE', value: this.formatDate(p.datePayment) },
      { label: 'PAYMENT_METHOD', valueKey: (p.paymentMethod && METHOD_KEYS[p.paymentMethod]) || 'PROPERTY_PANELS.NOT_SPECIFIED' },
      { label: 'TENANT', value: data.tenantName },
      { label: 'UNIT_3', value: data.roomName },
      { label: 'PAYMENT_REFERENCE', value: p.billingRef },
      { label: 'ONLINE_TRANSACTION', value: p.paymentTransactionRef },
      { label: 'PAYMENT_ID', value: p._id },
      { label: 'RECORDED_ON', value: this.formatDate(p.createdAt) },
      { label: 'PAYMENT_REASON', value: p.reason },
      { label: 'PAYMENT_NOTES', value: p.notes }
    ];
    this.lines = lines.filter(line => line.value || line.valueKey);
  }

  close(): void {
    this.dialogRef.close();
  }

  openReceipt(): void {
    this.dialogRef.close('receipt');
  }

  private formatDate(date?: Date | string): string | null {
    return date
      ? new Date(date).toLocaleDateString(appLocale(), { year: 'numeric', month: 'long', day: 'numeric' })
      : null;
  }
}
