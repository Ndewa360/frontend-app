import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface MonthlyReportSummary {
  _id: string;
  year: number;
  month: number;
  status: 'PENDING' | 'GENERATED' | 'SENT' | 'FAILED' | 'SKIPPED';
  pdfUrl: string;
  sentAt: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class MonthlyReportService {
  private base = `${environment.apiUrl}/monthly-report`;

  constructor(private http: HttpClient) {}

  getMyReports(): Observable<{ data: MonthlyReportSummary[] }> {
    return this.http.get<{ data: MonthlyReportSummary[] }>(`${this.base}/my-reports`);
  }

  /**
   * Génère le PDF « État des locataires » à la demande :
   * situation de chaque locataire (mois de retard, arriérés, avances),
   * récapitulatif global et détail par bien.
   */
  getTenantSituationPdf(year?: number, month?: number): Observable<Blob> {
    let params = new HttpParams();
    if (year) params = params.set('year', String(year));
    if (month) params = params.set('month', String(month));
    return this.http.get(`${this.base}/tenant-situation`, { params, responseType: 'blob' });
  }

  /**
   * État des locataires d'un bien, ou d'une unité précise avec roomId.
   * Inclut le locataire actuel, l'historique, les dates de paiement,
   * les mois de retard et le total des arriérés.
   */
  getPropertySituationPdf(propertyId: string, roomId?: string, year?: number, month?: number): Observable<Blob> {
    let params = new HttpParams();
    if (roomId) params = params.set('roomId', roomId);
    if (year) params = params.set('year', String(year));
    if (month) params = params.set('month', String(month));
    return this.http.get(`${this.base}/property/${propertyId}/situation`, { params, responseType: 'blob' });
  }
}
