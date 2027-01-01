import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';
import { silentHttp } from '../http/http-error-context';

export interface InvoiceData {
  invoiceNumber: string;
  subscriptionId: string;
  periodId: string;
  userInfo: { name: string; email: string };
  period: { startDate: Date; endDate: Date; billingRef: string };
  amount: number;
  plan: string;
  status: string;
  paymentMethod: string | null;
  paidAt: Date | null;
  occupiedUnits: number;
  totalRevenue: number;
  transaction: { externalRef: string; provider: string; status: string; processedAt: Date } | null;
  createdAt: Date;
  unitsDetails: Array<{
    unitCode: string;
    unitPrice: number;
    occupiedDays: number;
    isEligible: boolean;
    revenue: number;
    propertyName: string;
  }>;
}

@Injectable({ providedIn: 'root' })
export class InvoiceDownloadService {

  private readonly api = `${environment.apiUrl}/subscription-payment`;

  constructor(
    private http: HttpClient,
    private toastr: ToastrService,
    private translate: TranslateService,
  ) {}

  // ─── Récupérer les données de la facture depuis le backend ────────────────
  getInvoice(periodId: string): Observable<{ data: InvoiceData }> {
    return this.http.get<{ data: InvoiceData }>(`${this.api}/invoice/${periodId}`);
  }

  // ─── Télécharger la facture en PDF via le backend ────────────────────────
  // Utilise l'endpoint GET /subscription-payment/invoice/:periodId/pdf
  // (PDF généré par InvoiceGeneratorService). Passe par HttpClient : le jeton
  // est ajouté par l'intercepteur, avec rafraîchissement si besoin.
  // Pas de version locale de secours : elle différait de la facture officielle.
  downloadInvoicePdf(periodId: string): void {
    this.http.get(`${this.api}/invoice/${periodId}/pdf`, {
      responseType: 'blob',
      context: silentHttp(),
    }).subscribe({
      next: (blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = `facture_${periodId}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      },
      error: () => this.toastr.error(
        this.translate.instant('NOTIFICATIONS.PDF_GENERATION_ERROR'),
        this.translate.instant('COMMON.ERROR'),
      ),
    });
  }
}
