import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { silentHttp } from '../../../shared/http/http-error-context';

export type WhatsappAudience = 'tenant' | 'owner' | 'account' | 'admin' | 'system';
export type WhatsappSendStatus = 'queued' | 'sending' | 'accepted' | 'sent' | 'delivered' | 'read' | 'failed' | 'invalid' | 'expired';

export interface WhatsappTemplateView {
  language: 'fr' | 'en';
  name: string;
  /** MISSING : pas encore soumis. Les autres valeurs sont celles de Meta. */
  status: string;
  outdated: boolean;
  rejectedReason: string | null;
  syncedAt: string | null;
  body: string;
  footer: string | null;
  button: { text: string; url: string | null } | null;
}

export interface WhatsappMessageView {
  key: string;
  audience: WhatsappAudience;
  label: { fr: string; en: string };
  document: string | null;
  active: boolean;
  templates: WhatsappTemplateView[];
}

export interface WhatsappOverview {
  configured: boolean;
  enabled: boolean;
  /** Comptes par numéro de téléphone possibles. */
  phoneAuth: boolean;
  paused: { until: string; reason: string } | null;
  webhook: {
    url: string | null; ready: boolean; lastEventAt: string | null;
    alert?: { code: 'MISSING' | 'DISABLED' | 'RESTORED'; since: string; detail: string | null } | null;
  };
  /** Envois des 30 derniers jours, par état. */
  stats: Partial<Record<WhatsappSendStatus, number>>;
  messages: WhatsappMessageView[];
}

export interface WhatsappLogEntry {
  _id: string;
  messageKey: string;
  language: string;
  phoneMasked: string;
  status: WhatsappSendStatus;
  errorCode: string | null;
  errorDetail: string | null;
  createdAt: string;
  canResend: boolean;
}

export type WhatsappSendState = Pick<WhatsappLogEntry, 'status' | 'errorCode' | 'errorDetail'>;
export interface WhatsappLog { items: WhatsappLogEntry[]; total: number; page: number; limit: number; totalPages: number }
export interface WhatsappSyncResult { created: string[]; updated: string[]; failed: Array<{ template: string; detail: string }> }

/** Messages WhatsApp : modèles, activation, webhook et journal. Les erreurs sont affichées par l'écran. */
@Injectable({ providedIn: 'root' })
export class AdminWhatsappService {
  private readonly api = `${environment.apiUrl}/admin/whatsapp`;

  constructor(private http: HttpClient) {}

  overview(): Observable<WhatsappOverview> {
    return this.unwrap(this.http.get<{ data: WhatsappOverview }>(this.api, { context: silentHttp() }));
  }

  log(query: { status?: string; message?: string; page?: number }): Observable<WhatsappLog> {
    let params = new HttpParams().set('page', query.page ?? 1).set('limit', 20);
    if (query.status) params = params.set('status', query.status);
    if (query.message) params = params.set('message', query.message);
    return this.unwrap(this.http.get<{ data: WhatsappLog }>(`${this.api}/messages`, { params, context: silentHttp() }));
  }

  state(id: string): Observable<WhatsappSendState> {
    return this.unwrap(this.http.get<{ data: WhatsappSendState }>(`${this.api}/messages/${id}`, { context: silentHttp() }));
  }

  sync(update: boolean): Observable<WhatsappSyncResult> {
    return this.post('templates/sync', { update });
  }

  refreshTemplates(): Observable<WhatsappOverview> {
    return this.post('templates/refresh');
  }

  /** Renvoie la liste complète des messages actifs. */
  setActive(keys: string[], active: boolean): Observable<string[]> {
    return this.unwrap(this.http.put<{ data: string[] }>(`${this.api}/messages/active`, { keys, active }, { context: silentHttp() }));
  }

  createWebhook(): Observable<{ url: string }> {
    return this.post('webhook');
  }

  testWebhook(): Observable<{ received: boolean }> {
    return this.post('webhook/test');
  }

  sendTest(phone: string): Observable<{ id: string }> {
    return this.post('test', { phone });
  }

  resend(id: string): Observable<unknown> {
    return this.post(`messages/${id}/resend`);
  }

  resume(): Observable<unknown> {
    return this.post('resume');
  }

  private post<T>(path: string, body: object = {}): Observable<T> {
    return this.unwrap(this.http.post<{ data: T }>(`${this.api}/${path}`, body, { context: silentHttp() }));
  }

  private unwrap<T>(source: Observable<{ data: T }>): Observable<T> {
    return source.pipe(map((response) => response.data));
  }
}
