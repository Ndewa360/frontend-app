import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { silentHttp } from '../../../shared/http/http-error-context';

export type ConfigDomain = 'general' | 'email' | 'whatsapp' | 'payment' | 'storage' | 'push' | 'google' | 'security' | 'services';
export type ConfigGateway = 'EASY_TRANSACT' | 'FLUTTERWAVE' | 'STRIPE';
export type ConfigValueType =
  | 'string' | 'email' | 'phone' | 'url' | 'host' | 'integer' | 'boolean'
  | 'select' | 'list' | 'duration' | 'json';

export interface ConfigSetting {
  key: string;
  group: string | null;
  type: ConfigValueType;
  /** Jamais renvoyé par le serveur : seul un indice (`hint`) permet de le reconnaître. */
  secret: boolean;
  /** Modification confirmée par le mot de passe. */
  confirm: boolean;
  options?: string[];
  source: 'admin' | 'server' | 'default' | 'none';
  defined: boolean;
  value: string | null;
  hint: string | null;
  /** Valeur utilisée si le réglage est effacé de l'administration. */
  fallback: string | null;
  /** Enregistré avec une autre clé de chiffrement : à ressaisir. */
  unreadable: boolean;
}

export interface ConfigDomainState {
  domain: ConfigDomain;
  version: number;
  settings: ConfigSetting[];
}

export interface ConfigGatewayStatus {
  gateway: ConfigGateway;
  enabled: boolean;
  collect: boolean;
  payout: boolean;
  missing: string[];
  webhookSecured: boolean;
  webhookUrl: string | null;
}

export interface EmailFailure {
  to: string;
  subject: string;
  template?: string;
  code: string;
  detail?: string;
  createdAt: string;
}

export interface ConfigOverview {
  domains: ConfigDomainState[];
  serverOnly: Array<{ key: string; required: boolean; defined: boolean }>;
  status: {
    email: { mode: 'smtp' | 'mailgun' | 'none'; failures: EmailFailure[] };
    payment: {
      defaults: { collect: ConfigGateway; payout: ConfigGateway };
      availability: {
        methods: { mtn: boolean; orange: boolean; card: boolean };
        withdrawals: { mtn: boolean; orange: boolean };
      };
      gateways: ConfigGatewayStatus[];
    };
    whatsapp: { configured: boolean; enabled: boolean };
    storage: { configured: boolean };
    push: { configured: boolean };
    /** `web`, `android`, `ios` : là où le bouton est proposé. */
    google: { configured: boolean; web?: boolean; android?: boolean; ios?: boolean };
  };
  environment: { name: string; version: string | null; timezone: string; cronsEnabled: boolean; apiDocsEnabled: boolean };
  canEdit: boolean;
}

export interface ConfigSystemInfo {
  os: string;
  nodeVersion: string;
  /** Secondes. */
  uptime: number;
  /** Mégaoctets. */
  memory: { total: number; used: number; free: number };
  cpu: { model: string; cores: number };
}

export interface ConfigHistoryEntry {
  domain: ConfigDomain;
  version: number;
  action: 'UPDATE' | 'RESTORE' | 'IMPORT';
  changedKeys: string[];
  restoredFrom?: number | null;
  actorName: string;
  createdAt: string;
  current: boolean;
}

export interface ConfigTestResult {
  ok: boolean;
  code: string;
  detail?: string;
  balance?: string;
  /** WhatsApp : organisation et numéro d'expéditeur reliés à la clé. */
  organization?: string;
  phone?: string;
  verifiedName?: string;
  testMode?: boolean;
  sentTo?: string;
}

export interface ConfigSaveResult {
  changedKeys: string[];
  /** « AGRÉGATEUR:CODE » : enregistré, mais l'opérateur n'a pas pu être vérifié. */
  warnings: string[];
}

export type ConfigValues = Record<string, string | null>;

/** Erreur du serveur, réduite à ce que la page affiche. */
export interface ConfigError {
  /** Refus global (ADMIN.CONFIG.REFUSED.<code>). */
  code: string;
  /** Code par réglage (ADMIN.CONFIG.ERRORS.<code>). */
  fields: Record<string, string>;
  test?: { code?: string; detail?: string; gateway?: string };
}

export function readConfigError(error: HttpErrorResponse): ConfigError {
  const body = error?.error;
  if (body?.errors && typeof body.errors === 'object') return { code: 'INVALID', fields: body.errors };
  if (body?.code) return { code: body.code, fields: {}, test: body.test };
  if (error?.status === 409) return { code: 'CONFLICT', fields: {} };
  if (error?.status === 429) return { code: 'TOO_MANY', fields: {} };
  if (error?.status === 403) return { code: 'FORBIDDEN', fields: {} };
  return { code: 'NETWORK', fields: {} };
}

/** Configuration de la plateforme. Les erreurs sont affichées par la page, pas par l'intercepteur. */
@Injectable({ providedIn: 'root' })
export class AdminConfigurationService {
  private readonly api = `${environment.apiUrl}/admin/configuration`;

  constructor(private http: HttpClient) {}

  overview(): Observable<ConfigOverview> {
    return this.unwrap(this.http.get<{ data: ConfigOverview }>(this.api, { context: silentHttp() }));
  }

  system(): Observable<ConfigSystemInfo> {
    return this.unwrap(this.http.get<{ data: ConfigSystemInfo }>(`${this.api}/system`, { context: silentHttp() }));
  }

  history(domain?: ConfigDomain | ''): Observable<ConfigHistoryEntry[]> {
    const params = domain ? new HttpParams().set('domain', domain) : undefined;
    return this.unwrap(this.http.get<{ data: ConfigHistoryEntry[] }>(`${this.api}/history`, { params, context: silentHttp() }));
  }

  save(domain: ConfigDomain, values: ConfigValues, version: number, currentPassword?: string): Observable<ConfigSaveResult> {
    return this.unwrap(this.http.put<{ data: ConfigSaveResult }>(`${this.api}/${domain}`, { values, version, ...(currentPassword ? { currentPassword } : {}) }, { context: silentHttp() }));
  }

  test(domain: ConfigDomain, input: { values?: ConfigValues; gateway?: ConfigGateway; send?: boolean; to?: string }): Observable<ConfigTestResult> {
    return this.unwrap(this.http.post<{ data: ConfigTestResult }>(`${this.api}/${domain}/test`, input, { context: silentHttp() }));
  }

  restore(domain: ConfigDomain, version: number, currentPassword: string): Observable<ConfigSaveResult> {
    return this.unwrap(this.http.post<{ data: ConfigSaveResult }>(`${this.api}/${domain}/restore`, { version, currentPassword }, { context: silentHttp() }));
  }

  importServerValues(currentPassword: string): Observable<{ imported: string[]; refused: string[] }> {
    return this.unwrap(this.http.post<{ data: { imported: string[]; refused: string[] } }>(`${this.api}/import`, { currentPassword }, { context: silentHttp() }));
  }

  private unwrap<T>(source: Observable<{ data: T }>): Observable<T> {
    return source.pipe(map((response) => response.data));
  }
}
