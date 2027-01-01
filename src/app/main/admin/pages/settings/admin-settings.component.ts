import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe, NgClass, NgFor, NgIf, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { MonoTypeOperatorFunction, Subject } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';

import {
  AdminConfigurationService, ConfigDomain, ConfigDomainState, ConfigError, ConfigGateway, ConfigGatewayStatus,
  ConfigHistoryEntry, ConfigOverview, ConfigSaveResult, ConfigSetting, ConfigSystemInfo, ConfigTestResult, readConfigError,
} from '../../services/admin-configuration.service';
import { PublicConfigService } from '../../../../shared/services/public-config/public-config.service';
import { LanguageUrlService } from '../../../../shared/services/language-url.service';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { ConfigDrafts, changesOf } from './config-drafts';
import { ConfigFieldComponent } from './config-field.component';
import { WhatsappPanelComponent } from './whatsapp-panel.component';

export type ConfigTab = 'overview' | 'general' | 'email' | 'whatsapp' | 'payment' | 'google' | 'push' | 'security' | 'services' | 'history';

/** Action en attente du mot de passe de l'administrateur. */
type PendingAction =
  | { kind: 'save'; domain: ConfigDomain }
  | { kind: 'restore'; domain: ConfigDomain; version: number }
  | { kind: 'import' };

/** Choisis dans la liste des messages, pas dans un champ. */
const MANAGED_ELSEWHERE = ['WHATSAPP_ACTIVE_MESSAGES'];

/** Identifiant des applications Android et iPhone. */
const MOBILE_APP_ID = 'com.ndewa360.app';

interface Section { domain: ConfigDomain; group: string | null; settings: ConfigSetting[] }

/** Serveurs d'envoi courants : adresse, port et chiffrement remplis d'un clic. */
const SMTP_PRESETS: Array<{ id: string; label: string; host: string; port: string; security: string }> = [
  { id: 'mailgun-eu', label: 'Mailgun (Europe)', host: 'smtp.eu.mailgun.org', port: '587', security: 'starttls' },
  { id: 'mailgun-us', label: 'Mailgun (États-Unis)', host: 'smtp.mailgun.org', port: '587', security: 'starttls' },
  { id: 'brevo', label: 'Brevo', host: 'smtp-relay.brevo.com', port: '587', security: 'starttls' },
  { id: 'google', label: 'Google Workspace / Gmail', host: 'smtp.gmail.com', port: '587', security: 'starttls' },
  { id: 'ovh', label: 'OVHcloud', host: 'ssl0.ovh.net', port: '465', security: 'ssl' },
];

/**
 * Configuration de la plateforme : e-mails, paiement, Google, notifications,
 * sécurité et services annexes. Une valeur enregistrée ici remplace celle du
 * serveur sans redémarrage ; l'effacer y revient. Les secrets ne sont jamais
 * renvoyés par le serveur, et leur modification redemande le mot de passe.
 */
@Component({
  selector: 'app-admin-settings',
  templateUrl: './admin-settings.component.html',
  styleUrls: ['./admin-settings.component.scss'],
  standalone: true,
  imports: [NgIf, NgFor, NgClass, NgTemplateOutlet, DatePipe, DecimalPipe, FormsModule, RouterLink, TranslateModule, ConfigFieldComponent, WhatsappPanelComponent],
})
export class AdminSettingsComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;
  private readonly destroy$ = new Subject<void>();

  readonly tabs: Array<{ key: ConfigTab; icon: string; domains: ConfigDomain[] }> = [
    { key: 'overview', icon: 'fa-gauge-high', domains: [] },
    { key: 'general', icon: 'fa-sliders-h', domains: ['general'] },
    { key: 'email', icon: 'fa-envelope', domains: ['email'] },
    { key: 'whatsapp', icon: 'fa-comment-dots', domains: ['whatsapp'] },
    { key: 'payment', icon: 'fa-credit-card', domains: ['payment'] },
    { key: 'google', icon: 'fa-cloud', domains: ['google', 'storage'] },
    { key: 'push', icon: 'fa-bell', domains: ['push'] },
    { key: 'security', icon: 'fa-shield-alt', domains: ['security'] },
    { key: 'services', icon: 'fa-plug', domains: ['services'] },
    { key: 'history', icon: 'fa-history', domains: [] },
  ];
  readonly smtpPresets = SMTP_PRESETS;
  /** Rubriques qu'un bouton « Tester » vérifie (chaque agrégateur de paiement a le sien). */
  readonly testable: ConfigDomain[] = ['email', 'whatsapp', 'storage', 'push', 'google'];

  /** Connexion Google : où elle est proposée, et ce que la console Google demande. */
  readonly googleTargets = [
    { key: 'web', label: 'WEB' }, { key: 'android', label: 'ANDROID' }, { key: 'ios', label: 'IOS' },
  ] as const;
  googleValues: Array<{ label: string; value: string }> = [];

  tab: ConfigTab = 'overview';
  overview: ConfigOverview | null = null;
  system: ConfigSystemInfo | null = null;
  /** Fiches de l'onglet ouvert, une par sous-groupe. */
  sections: Section[] = [];
  loading = false;
  loadError = false;

  drafts: ConfigDrafts = {};
  errors: Record<string, string> = {};
  saving = false;
  /** Refus du serveur, affiché en haut de la rubrique concernée. */
  refusal: { domain: ConfigDomain | null; error: ConfigError } | null = null;
  warnings: string[] = [];

  testing: string | null = null;
  testResults: Record<string, ConfigTestResult> = {};
  testRecipient = '';

  pending: PendingAction | null = null;
  password = '';
  passwordError = '';

  history: ConfigHistoryEntry[] = [];
  historyDomain: ConfigDomain | '' = '';
  historyLoading = false;
  historyError = false;

  constructor(
    private configuration: AdminConfigurationService,
    private publicConfig: PublicConfigService,
    private toastr: ToastrService,
    private translate: TranslateService,
    private languageUrl: LanguageUrlService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit(): void {
    // ?tab=payment : lien direct vers une rubrique.
    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe((params) => {
      const requested = params.get('tab') as ConfigTab;
      this.tab = this.tabs.some((t) => t.key === requested) ? requested : 'overview';
      this.buildSections();
      if (this.tab === 'history') this.loadHistory();
      this.revealTab();
    });
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('window:beforeunload', ['$event'])
  warnUnsaved(event: BeforeUnloadEvent): void {
    if (this.tabs.some((t) => this.isDirty(t.domains))) event.preventDefault();
  }

  // ── Chargement ────────────────────────────────────────────────────────────

  private googleConsoleValues(overview: ConfigOverview): Array<{ label: string; value: string }> {
    const site = overview.domains.find((d) => d.domain === 'general')?.settings.find((s) => s.key === 'FRONTEND_URL')?.value;
    return [
      { label: 'ORIGIN', value: (site || window.location.origin).replace(/\/+$/, '') },
      { label: 'PACKAGE', value: MOBILE_APP_ID },
      { label: 'BUNDLE', value: MOBILE_APP_ID },
    ];
  }

  load(): void {
    this.loading = true;
    this.loadError = false;
    this.configuration.overview().pipe(takeUntil(this.destroy$), finalize(() => (this.loading = false))).subscribe({
      next: (overview) => {
        this.overview = overview;
        this.googleValues = this.googleConsoleValues(overview);
        this.buildSections();
        if (overview.canEdit) this.loadSystem();
      },
      error: () => (this.loadError = true),
    });
  }

  private loadSystem(): void {
    this.configuration.system().pipe(takeUntil(this.destroy$)).subscribe({
      next: (info) => (this.system = info),
      error: () => (this.system = null),
    });
  }

  loadHistory(): void {
    this.historyLoading = true;
    this.historyError = false;
    this.configuration.history(this.historyDomain).pipe(takeUntil(this.destroy$), finalize(() => (this.historyLoading = false))).subscribe({
      next: (entries) => (this.history = entries),
      error: () => (this.historyError = true),
    });
  }

  refresh(): void {
    this.load();
    if (this.tab === 'history') this.loadHistory();
  }

  /** Sur téléphone, les onglets défilent : garder l'onglet ouvert visible. */
  private revealTab(): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => document.querySelector('.adm-settings__tab[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }));
  }

  select(tab: ConfigTab): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
  }

  // ── Lecture ───────────────────────────────────────────────────────────────

  get canEdit(): boolean { return !!this.overview?.canEdit; }
  get currentTab() { return this.tabs.find((t) => t.key === this.tab)!; }
  get financeRoute(): string { return `/${this.languageUrl.getCurrentLanguage()}/admin/platform-finance`; }

  domainState(domain: ConfigDomain): ConfigDomainState | undefined {
    return this.overview?.domains.find((d) => d.domain === domain);
  }

  private buildSections(): void {
    this.sections = this.currentTab.domains.flatMap((domain) => {
      const settings = (this.domainState(domain)?.settings ?? []).filter((s) => !MANAGED_ELSEWHERE.includes(s.key));
      return [...new Set(settings.map((s) => s.group))].map((group) => ({ domain, group, settings: settings.filter((s) => s.group === group) }));
    });
  }

  sectionsOf(domain: ConfigDomain): Section[] {
    return this.sections.filter((section) => section.domain === domain);
  }

  gatewayStatus(group: string | null): ConfigGatewayStatus | undefined {
    return this.overview?.status.payment.gateways.find((g) => g.gateway === group);
  }

  /** Nombre de réglages encore lus sur le serveur : à copier dans l'administration. */
  get serverValues(): number {
    return (this.overview?.domains ?? []).reduce((n, d) => n + d.settings.filter((s) => s.source === 'server').length, 0);
  }

  changes(domain: ConfigDomain) {
    return changesOf(this.domainState(domain)?.settings ?? [], this.drafts);
  }

  changedKeys(domain: ConfigDomain): string[] {
    return Object.keys(this.changes(domain));
  }

  changeCount(domain: ConfigDomain): number {
    return this.changedKeys(domain).length;
  }

  isDirty(domains: ConfigDomain[]): boolean {
    return domains.some((domain) => this.changeCount(domain) > 0);
  }

  label(key: string): string {
    const path = `ADMIN.CONFIG.FIELDS.${key}.LABEL`;
    const text = this.translate.instant(path);
    return text === path ? key : text;
  }

  labels(keys: string[]): string {
    return keys.map((key) => this.label(key)).join(', ');
  }

  /** Texte d'un code du serveur, avec un message général pour un code inconnu. */
  codeText(group: 'TEST' | 'REFUSED', code: string | undefined): string {
    const path = `ADMIN.CONFIG.${group}.${code}`;
    const text = this.translate.instant(path);
    return text === path ? this.translate.instant(`ADMIN.CONFIG.${group}.OTHER`) : text;
  }

  warningText(warning: string): string {
    const [gateway, code] = warning.split(':');
    return `${this.translate.instant(`ADMIN.CONFIG.OPTIONS.${gateway}`)} : ${this.codeText('TEST', code)}`;
  }

  // ── Saisie ────────────────────────────────────────────────────────────────

  onDraft(setting: ConfigSetting, draft: string | null | undefined): void {
    if (draft === undefined) delete this.drafts[setting.key];
    else this.drafts[setting.key] = draft;
    delete this.errors[setting.key];
  }

  discard(domain: ConfigDomain): void {
    for (const setting of this.domainState(domain)?.settings ?? []) {
      delete this.drafts[setting.key];
      delete this.errors[setting.key];
    }
    if (this.refusal?.domain === domain) this.refusal = null;
  }

  applyPreset(id: string): void {
    const preset = SMTP_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    Object.assign(this.drafts, { SMTP_HOST: preset.host, SMTP_PORT: preset.port, SMTP_SECURITY: preset.security });
  }

  async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toastr.success(this.translate.instant('ADMIN.CONFIG.COPIED'));
    } catch {
      this.toastr.error(this.translate.instant('ADMIN.CONFIG.COPY_FAILED'));
    }
  }

  // ── Test ──────────────────────────────────────────────────────────────────

  /** Teste les valeurs à l'écran, enregistrées ou non. */
  test(domain: ConfigDomain, gateway?: ConfigGateway, send = false): void {
    const id = gateway ?? domain;
    if (this.testing) return;
    this.testing = id;
    delete this.testResults[id];
    this.errors = {};
    const to = send && this.testRecipient.trim() ? this.testRecipient.trim() : undefined;
    this.configuration.test(domain, { values: this.changes(domain), gateway, send, to })
      .pipe(takeUntil(this.destroy$), finalize(() => (this.testing = null)))
      .subscribe({
        next: (result) => (this.testResults[id] = result),
        error: (error: HttpErrorResponse) => this.showError(domain, readConfigError(error)),
      });
  }

  // ── Enregistrement ────────────────────────────────────────────────────────

  save(domain: ConfigDomain): void {
    const settings = this.domainState(domain)?.settings ?? [];
    const changed = this.changedKeys(domain);
    if (!changed.length || this.saving) return;
    if (settings.some((s) => s.confirm && changed.includes(s.key))) this.ask({ kind: 'save', domain });
    else this.run({ kind: 'save', domain });
  }

  askRestore(entry: ConfigHistoryEntry): void {
    this.ask({ kind: 'restore', domain: entry.domain, version: entry.version });
  }

  askImport(): void {
    this.ask({ kind: 'import' });
  }

  private ask(action: PendingAction): void {
    this.pending = action;
    this.password = '';
    this.passwordError = '';
  }

  cancelPassword(): void {
    if (this.saving) return;
    this.pending = null;
    this.password = '';
  }

  confirmPassword(): void {
    if (!this.pending || !this.password || this.saving) return;
    this.run(this.pending, this.password);
  }

  private run(action: PendingAction, password?: string): void {
    this.saving = true;
    this.passwordError = '';
    this.refusal = null;
    this.warnings = [];
    const done = <T>(next: (result: T) => void) => ({
      next: (result: T) => { this.closeDialog(); next(result); },
      error: (error: HttpErrorResponse) => this.onRunError(action, readConfigError(error)),
    });
    const end = <T>(): MonoTypeOperatorFunction<T> => (source) => source.pipe(takeUntil(this.destroy$), finalize(() => (this.saving = false)));

    if (action.kind === 'import') {
      this.configuration.importServerValues(password!).pipe(end()).subscribe(done((result) => {
        this.toastr.success(this.translate.instant('ADMIN.CONFIG.IMPORT_DONE', { count: result.imported.length }));
        if (result.refused.length) {
          this.toastr.warning(this.translate.instant('ADMIN.CONFIG.IMPORT_REFUSED', { keys: this.labels(result.refused) }));
        }
        this.load();
      }));
      return;
    }

    const { domain } = action;
    if (action.kind === 'restore') {
      this.configuration.restore(domain, action.version, password!).pipe(end()).subscribe(done((result) => this.onSaved(domain, result, 'RESTORED')));
      return;
    }
    this.configuration.save(domain, this.changes(domain), this.domainState(domain)?.version ?? 0, password).pipe(end())
      .subscribe(done((result) => this.onSaved(domain, result, 'SAVED')));
  }

  private closeDialog(): void {
    this.pending = null;
    this.password = '';
  }

  private onSaved(domain: ConfigDomain, result: ConfigSaveResult, message: 'SAVED' | 'RESTORED'): void {
    this.discard(domain);
    this.warnings = result.warnings;
    this.toastr.success(this.translate.instant(`ADMIN.CONFIG.${message}`));
    this.refresh();
    // Coordonnées, moyens de paiement et identifiants publics de cette page aussi.
    void this.publicConfig.refresh();
  }

  private onRunError(action: PendingAction, error: ConfigError): void {
    if (this.pending && ['PASSWORD_WRONG', 'PASSWORD_REQUIRED'].includes(error.code)) {
      this.passwordError = this.codeText('REFUSED', error.code);
      this.password = '';
      return;
    }
    this.closeDialog();
    this.showError(action.kind === 'import' ? null : action.domain, error);
  }

  private showError(domain: ConfigDomain | null, error: ConfigError): void {
    this.errors = error.fields;
    this.refusal = { domain, error };
  }
}
