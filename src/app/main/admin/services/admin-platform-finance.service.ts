import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { silentHttp } from '../../../shared/http/http-error-context';
import { AnnualFinance } from '../utils/annual-finance';

const API = `${environment.apiUrl}/admin/platform-finance`;
const OWNER_WITHDRAWALS_API = `${environment.apiUrl}/admin/wallet-withdrawals`;

export interface PlatformBalance {
  currency: string;
  grossRevenue: number;
  /** `manualSubscriptions` : part réglée hors de la plateforme, donc non retirable. */
  breakdown: { subscriptions: number; manualSubscriptions?: number; premiumAccess: number; withdrawalFees: number };
  confirmedWithdrawals: number;
  reservedWithdrawals: number;
  available: number;
}

export interface PlatformRevenuePeriod {
  period: number;
  subscriptions: { revenue: number; count: number };
  premiumAccess: { revenue: number; count: number };
  withdrawalFees: { revenue: number; count: number };
  total: number;
}

export interface PlatformWithdrawal {
  _id: string;
  reference: string;
  requestedAmount: number;
  feePercent: number;
  feeAmount: number;
  netAmount: number;
  currency: string;
  method: string;
  recipientName: string;
  recipientAccount: string;
  bankName?: string;
  operator?: string;
  status: string;
  requestedBy: any;
  approvedBy?: any;
  confirmedBy?: any;
  failedBy?: any;
  approvedAt?: Date;
  confirmedAt?: Date;
  failedAt?: Date;
  failureReason?: string;
  cancellationReason?: string;
  externalReference?: string;
  notes?: string;
  createdAt: Date;
}

export interface PlatformTransaction {
  _id: string;
  type: 'subscription' | 'premium_access';
  amount: number;
  date: string;
  reference?: string;
  user?: { _id: string; name?: string; email?: string };
}

export interface TransactionFilters {
  type: 'all' | 'subscription' | 'premium';
  dateFrom: string;
  dateTo: string;
  page: number;
  limit: number;
}

export type PlatformWithdrawalMethod = 'ORANGE_MONEY' | 'MTN_MONEY' | 'BANK_TRANSFER';

export interface NewPlatformWithdrawal {
  requestedAmount: number;
  method: PlatformWithdrawalMethod;
  recipientName: string;
  recipientAccount: string;
  bankName?: string;
  notes?: string;
}

export interface PlatformKpis {
  currency: string;
  currentMonthRevenue: number;
  previousMonthRevenue: number;
  monthOverMonthGrowth: number;
  arpu: number;
  totalPremiumAccessSold: number;
}

/** Retrait d'un propriétaire, sans confirmation de l'opérateur. */
export interface OwnerWithdrawal {
  _id: string;
  owner: { name?: string; email?: string } | null;
  amount: number;
  fees: number;
  netAmount: number;
  method: string;
  gateway?: string;
  recipient: string;
  status: string;
  providerRef?: string;
  createdAt: string;
}

export interface PlatformFinanceConfig {
  userWithdrawalFeePercent: number;
  minWithdrawalAmount: number;
  maxWithdrawalAmount: number;
  supportedCurrencies: string[];
  defaultCurrency: string;
  requireDualValidation: boolean;
  notifyOnWithdrawal: boolean;
  notifyEmails: string[];
}

@Injectable({ providedIn: 'root' })
export class AdminPlatformFinanceService {
  constructor(private http: HttpClient) {}

  getOwnerWithdrawals(): Observable<OwnerWithdrawal[]> {
    return this.http.get<any>(OWNER_WITHDRAWALS_API, { context: silentHttp() }).pipe(map(r => r.data));
  }

  settleOwnerWithdrawal(id: string, dto: { outcome: 'PAID' | 'NOT_PAID'; providerRef?: string; reason?: string }): Observable<{ _id: string; status: string }> {
    return this.http.post<any>(`${OWNER_WITHDRAWALS_API}/${id}/settle`, dto, { context: silentHttp() }).pipe(map(r => r.data));
  }

  getConfig(): Observable<PlatformFinanceConfig> {
    return this.http.get<any>(`${API}/config`, { context: silentHttp() }).pipe(map(r => r.data));
  }

  updateConfig(dto: Partial<PlatformFinanceConfig>): Observable<PlatformFinanceConfig> {
    return this.http.patch<any>(`${API}/config`, dto, { context: silentHttp() }).pipe(map(r => r.data));
  }

  /** Tous les montants de la plateforme sont en XAF. */
  getBalance(): Observable<PlatformBalance> {
    return this.http.get<any>(`${API}/balance`, { params: { currency: 'XAF' }, context: silentHttp() }).pipe(
      map(({ data }) => (Array.isArray(data) ? data.find((b) => b.currency === 'XAF') || data[0] : data)),
    );
  }

  getRevenue(period: 'monthly' | 'quarterly' | 'semester', year: number): Observable<PlatformRevenuePeriod[]> {
    return this.http.get<any>(`${API}/revenue`, { params: { period, year }, context: silentHttp() }).pipe(map(r => r.data));
  }

  /** Une ligne par année, de la plus récente à la première. */
  getAnnual(): Observable<AnnualFinance[]> {
    return this.http.get<any>(`${API}/annual`, { context: silentHttp() }).pipe(map(r => r.data));
  }

  getTransactions(filters: TransactionFilters): Observable<{ data: PlatformTransaction[]; total: number }> {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params = params.set(key, String(value)); });
    return this.http.get<any>(`${API}/transactions`, { params, context: silentHttp() }).pipe(
      map(r => ({ data: r.data, total: r.meta?.total || 0 })),
    );
  }

  getKpis(): Observable<PlatformKpis> {
    return this.http.get<any>(`${API}/kpis`, { context: silentHttp() }).pipe(map(r => r.data));
  }

  getWithdrawals(filters: { status?: string; year?: number | null; page: number; limit: number }): Observable<{ data: PlatformWithdrawal[]; total: number }> {
    let params = new HttpParams().set('page', filters.page).set('limit', filters.limit);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.year) params = params.set('year', filters.year);
    return this.http.get<any>(`${API}/withdrawals`, { params, context: silentHttp() }).pipe(
      map(r => ({ data: r.data, total: r.meta?.total || 0 })),
    );
  }

  /** Interroge l'opérateur sur un retrait en cours. */
  checkWithdrawalStatus(id: string): Observable<PlatformWithdrawal> {
    return this.http.get<any>(`${API}/withdrawals/${id}/status`, { context: silentHttp() }).pipe(map(r => r.data));
  }

  createWithdrawal(dto: NewPlatformWithdrawal): Observable<PlatformWithdrawal> {
    return this.http.post<any>(`${API}/withdrawals`, dto, { context: silentHttp() }).pipe(map(r => r.data));
  }

  approveWithdrawal(id: string, notes?: string): Observable<PlatformWithdrawal> {
    return this.act(id, 'approve', { notes });
  }

  confirmWithdrawal(id: string, externalReference?: string, notes?: string): Observable<PlatformWithdrawal> {
    return this.act(id, 'confirm', { externalReference, notes });
  }

  failWithdrawal(id: string, failureReason: string): Observable<PlatformWithdrawal> {
    return this.act(id, 'fail', { failureReason });
  }

  cancelWithdrawal(id: string, cancellationReason?: string): Observable<PlatformWithdrawal> {
    return this.act(id, 'cancel', { cancellationReason });
  }

  private act(id: string, action: string, body: object): Observable<PlatformWithdrawal> {
    return this.http.patch<any>(`${API}/withdrawals/${id}/${action}`, body, { context: silentHttp() }).pipe(map(r => r.data));
  }
}
