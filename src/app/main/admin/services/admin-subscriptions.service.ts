import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

// Models
import { AdminUserSubscription, SubscriptionFilters, SubscriptionStats } from '../store/subscriptions/admin-subscriptions.model';

// Shared Models
import { ApiResultFormat } from '../../../shared/store/global/api-result-format.model';
import { silentHttp } from '../../../shared/http/http-error-context';
import { CsvExport } from '../utils/csv-download';
import { ReminderChannels } from '../utils/reminder-message';

@Injectable({
  providedIn: 'root'
})
export class AdminSubscriptionsService {
  private readonly apiUrl = `${environment.apiUrl}/admin/subscriptions`;

  constructor(private http: HttpClient) {}

  /**
   * Obtenir les statistiques des souscriptions
   */
  getSubscriptionsStats(): Observable<SubscriptionStats> {
    return this.http.get<ApiResultFormat<SubscriptionStats>>(`${this.apiUrl}/stats`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir la liste des souscriptions avec filtres
   */
  getSubscriptions(filters: SubscriptionFilters = {}): Observable<{ subscriptions: AdminUserSubscription[], total: number, meta: any }> {
    let params = new HttpParams();
    Object.keys(filters).forEach(key => {
      const value = (filters as any)[key];
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, value instanceof Date ? value.toISOString() : value.toString());
      }
    });
    return this.http.get<any>(`${this.apiUrl}`, { params, context: silentHttp() }).pipe(
      map(response => ({
        subscriptions: response.data || [],
        total: response.meta?.total || 0,
        meta: response.meta || { page: 1, limit: 20, totalPages: 0 }
      }))
    );
  }

  /**
   * Obtenir une souscription par ID
   */
  getSubscriptionById(subscriptionId: string): Observable<AdminUserSubscription> {
    return this.http.get<ApiResultFormat<AdminUserSubscription>>(`${this.apiUrl}/${subscriptionId}`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Montant Gold négocié pour ce compte (null pour revenir au prix par défaut)
   */
  setCustomAmount(subscriptionId: string, amount: number | null, reason?: string): Observable<any> {
    return this.http.patch<ApiResultFormat<any>>(`${this.apiUrl}/${subscriptionId}/custom-amount`, { amount, reason }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Suspendre un compte
   */
  suspendAccount(subscriptionId: string, reason: string): Observable<unknown> {
    return this.http.patch<ApiResultFormat<unknown>>(`${this.apiUrl}/${subscriptionId}/suspend`, { reason }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Réactiver un compte
   */
  reactivateAccount(subscriptionId: string): Observable<unknown> {
    return this.http.patch<ApiResultFormat<unknown>>(`${this.apiUrl}/${subscriptionId}/reactivate`, {}, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Envoyer un rappel de paiement
   */
  sendPaymentReminder(subscriptionId: string): Observable<{ sent: boolean; channels: ReminderChannels }> {
    return this.http.post<ApiResultFormat<{ sent: boolean; channels: ReminderChannels }>>(`${this.apiUrl}/${subscriptionId}/payment-reminder`, {}, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Marquer un paiement comme payé
   */
  markPaymentAsPaid(subscriptionId: string, periodId: string, paymentReference: string): Observable<unknown> {
    return this.http.post<ApiResultFormat<unknown>>(`${this.apiUrl}/${subscriptionId}/mark-paid`, {
      periodId,
      paymentReference
    }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Exporter les souscriptions
   */
  exportSubscriptions(filters: SubscriptionFilters = {}): Observable<CsvExport> {
    // Le backend lit les filtres dans le corps et renvoie le CSV complet.
    const body = Object.fromEntries(
      Object.entries(filters || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    return this.http.post<ApiResultFormat<CsvExport>>(`${this.apiUrl}/export`, body, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir les métriques de conversion
   */
  getConversionMetrics(timeRange: string = '30d'): Observable<any> {
    const params = new HttpParams().set('timeRange', timeRange);
    return this.http.get<ApiResultFormat<any>>(`${this.apiUrl}/analytics/conversion-metrics`, { params, context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  getRevenueTrends(timeRange: string = '30d'): Observable<any> {
    const params = new HttpParams().set('timeRange', timeRange);
    return this.http.get<ApiResultFormat<any>>(`${this.apiUrl}/analytics/revenue-trends`, { params, context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  getChurnRiskUsers(): Observable<AdminUserSubscription[]> {
    return this.http.get<ApiResultFormat<AdminUserSubscription[]>>(`${this.apiUrl}/analytics/churn-risk`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  getUpgradeOpportunities(): Observable<AdminUserSubscription[]> {
    return this.http.get<ApiResultFormat<AdminUserSubscription[]>>(`${this.apiUrl}/analytics/upgrade-opportunities`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

}