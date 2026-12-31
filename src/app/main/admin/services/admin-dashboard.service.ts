import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { ApiResultFormat } from '../../../shared/store/global/api-result-format.model';
import { AnnualFinance } from '../utils/annual-finance';
import { silentHttp } from '../../../shared/http/http-error-context';

/** Réponse de GET /admin/dashboard/stats (champs affichés). */
export interface DashboardStats {
  users: { total: number; newThisMonth: number; activity?: Array<{ days: number; total: number; web: number; mobile: number; both: number }> };
  subscriptions: {
    total: number;
    premium: number;
    suspended: number;
    totalRevenue: number;
    monthlyRevenue: number;
    unpaidAmount: number;
    unpaidCount: number;
  };
  geography: { countries: number; cities: number };
}

export interface FinancialDashboard {
  summary?: {
    totalRevenue: number;
    monthlyRevenue: number;
    totalUnpaidAmount: number;
    conversionRate: number;
    churnRate: number;
    avgRevenuePerUser: number;
  };
  /** Mois de l'année demandée, sinon les 12 derniers mois. */
  monthlyRevenue?: Array<{ month: number; revenue: number }>;
  annual?: AnnualFinance[];
}

export interface SystemHealth {
  status: 'healthy' | 'warning' | 'critical';
  database?: 'up' | 'down';
  databaseLatencyMs?: number | null;
  uptime: number;
  /** En mégaoctets. */
  memory?: { heapUsed: number; heapTotal: number };
  nodeVersion?: string;
}

/** Action d'un administrateur, issue du journal d'audit. */
export interface RecentActivity {
  id: string;
  /** success | error */
  type: string;
  title?: string;
  /** Clé de l'action (ADMIN.AUDIT.ACTIONS.<clé>), OTHER si inconnue. */
  actionKey?: string;
  user: string;
  userName?: string;
  timestamp: string;
}

export interface GlobalStatsResponse {
  subscriptions: {
    totalAmount: number;
    monthlyAmount: number;
    unpaidAmount: number;
    activeCount: number;
    freeCount: number;
    premiumCount: number;
  };
  platformWallet: {
    /** Solde disponible (revenus encaissés en ligne − retraits). */
    totalBalance: number;
    grossRevenue: number;
    /** Abonnements réglés hors ligne (marqués payés par un admin) : comptés, non retirables. */
    manualRevenue: number;
    monthlyDeposits: number;
    monthlyRevenue?: number;
    monthlyWithdrawals: number;
    pendingWithdrawals: number;
  };
  occupiedUnits: {
    occupiedUnits: number;
    totalRent: number;
    commissionRate: number;
    subscriptionRevenue: number;
  };
  summary: {
    totalRevenue?: number;
    totalSubscriptions: number;
    totalPlatformBalance: number;
    monthlyRecurring: number;
  };
}

@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly apiUrl = `${environment.apiUrl}/admin/dashboard`;

  constructor(private http: HttpClient) {}

  getDashboardStats(): Observable<DashboardStats> {
    return this.http.get<ApiResultFormat<DashboardStats>>(`${this.apiUrl}/stats`, { context: silentHttp() }).pipe(
      map(r => r.data)
    );
  }

  getSystemHealth(): Observable<SystemHealth> {
    return this.http.get<ApiResultFormat<SystemHealth>>(`${this.apiUrl}/health`, { context: silentHttp() }).pipe(
      map(r => r.data)
    );
  }

  getRecentActivities(limit = 20): Observable<RecentActivity[]> {
    const params = new HttpParams().set('limit', limit.toString());
    return this.http.get<ApiResultFormat<RecentActivity[]>>(`${this.apiUrl}/activities`, { params, context: silentHttp() }).pipe(
      map(r => r.data || [])
    );
  }

  getFinancialDashboard(year: number | null): Observable<FinancialDashboard> {
    const params = year ? new HttpParams().set('year', year) : new HttpParams();
    return this.http.get<ApiResultFormat<FinancialDashboard>>(`${this.apiUrl}/financial`, { params, context: silentHttp() }).pipe(
      map(r => r.data)
    );
  }

  /**
   * Récupère les statistiques globales : souscriptions + portefeuille plateforme.
   */
  getGlobalStats(): Observable<GlobalStatsResponse> {
    return this.http.get<ApiResultFormat<GlobalStatsResponse>>(`${this.apiUrl}/global-stats`, { context: silentHttp() }).pipe(
      map(r => r.data)
    );
  }
}
