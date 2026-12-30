import { DatePipe, NgClass, NgFor, NgIf, UpperCasePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subject, timer } from 'rxjs';
import { finalize, switchMap, takeUntil, takeWhile } from 'rxjs/operators';
import { isPhone } from '../../../../shared/services/phone-auth/phone-auth.service';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { readConfigError } from '../../services/admin-configuration.service';
import {
  AdminWhatsappService, WhatsappAudience, WhatsappLog, WhatsappLogEntry, WhatsappMessageView, WhatsappOverview,
  WhatsappSendState, WhatsappSendStatus, WhatsappSyncResult, WhatsappTemplateView,
} from '../../services/admin-whatsapp.service';

const FINAL: WhatsappSendStatus[] = ['delivered', 'read', 'failed', 'invalid', 'expired'];
/** Message de test : jamais envoyé tout seul, il n'y a donc rien à activer. */
const TEST_MESSAGE = 'test_message';

/**
 * Modèles WhatsApp (textes, état chez Meta, activation), notifications de
 * NufiSend, message de test et journal des envois. La clé et les autres
 * réglages sont au-dessus, dans la page de configuration.
 */
@Component({
  selector: 'app-whatsapp-panel',
  standalone: true,
  imports: [NgIf, NgFor, NgClass, DatePipe, UpperCasePipe, FormsModule, TranslateModule],
  templateUrl: './whatsapp-panel.component.html',
  styleUrls: ['./admin-settings.component.scss', './whatsapp-panel.component.scss'],
})
export class WhatsappPanelComponent implements OnChanges, OnDestroy {
  @Input() canEdit = false;
  /** Version des réglages : l'écran est relu après chaque enregistrement. */
  @Input() version = 0;
  /** Activation ou webhook enregistrés par le serveur : la page doit relire la configuration. */
  @Output() changed = new EventEmitter<void>();

  readonly trackByFn = trackByFn;
  readonly audiences: WhatsappAudience[] = ['tenant', 'owner', 'account', 'admin', 'system'];
  readonly logStatuses = ['problems', 'waiting', 'accepted', 'sent', 'delivered', 'read'];

  data: WhatsappOverview | null = null;
  loadError = false;
  /** Action en cours : une seule à la fois. */
  busy = '';
  error = '';
  opened = new Set<string>();
  syncFailures: WhatsappSyncResult['failed'] = [];

  testPhone = '';
  test: WhatsappSendState | null = null;

  log: WhatsappLog | null = null;
  logStatus = '';
  logMessage = '';
  logError = false;

  private readonly destroy$ = new Subject<void>();
  private readonly newTest$ = new Subject<void>();

  constructor(private api: AdminWhatsappService, private translate: TranslateService, private toastr: ToastrService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['version']) this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    this.loadError = false;
    this.api.overview().pipe(takeUntil(this.destroy$)).subscribe({
      next: (data) => (this.data = data),
      error: () => (this.loadError = true),
    });
    this.loadLog(this.log?.page);
  }

  loadLog(page = 1): void {
    this.logError = false;
    this.api.log({ status: this.logStatus, message: this.logMessage, page }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (log) => (this.log = log),
      error: () => (this.logError = true),
    });
  }

  // ── Lecture ───────────────────────────────────────────────────────────────

  get lang(): 'fr' | 'en' { return this.translate.currentLang === 'en' ? 'en' : 'fr'; }

  messagesOf(audience: WhatsappAudience): WhatsappMessageView[] {
    return this.data?.messages.filter((m) => m.audience === audience) ?? [];
  }

  labelOf(key: string): string {
    return this.data?.messages.find((m) => m.key === key)?.label[this.lang] ?? key;
  }

  count(...statuses: WhatsappSendStatus[]): number {
    return statuses.reduce((sum, status) => sum + (this.data?.stats[status] ?? 0), 0);
  }

  private get templates(): WhatsappTemplateView[] { return this.data?.messages.flatMap((m) => m.templates) ?? []; }
  get missing(): number { return this.templates.filter((t) => t.status === 'MISSING').length; }
  get toUpdate(): number { return this.templates.filter((t) => t.status !== 'MISSING' && (t.outdated || t.status === 'REJECTED')).length; }

  /** Le modèle français approuvé suffit : il sert aussi quand l'anglais n'est pas prêt. */
  usable(message: WhatsappMessageView): boolean {
    return message.templates.some((t) => t.language === 'fr' && t.status === 'APPROVED');
  }

  canToggle(message: WhatsappMessageView): boolean { return message.key !== TEST_MESSAGE; }

  get activable(): string[] {
    return this.data?.messages.filter((m) => this.canToggle(m) && !m.active && this.usable(m)).map((m) => m.key) ?? [];
  }

  get activeCount(): number { return this.data?.messages.filter((m) => m.active).length ?? 0; }

  pillOf(template: WhatsappTemplateView): string {
    if (template.status === 'APPROVED') return template.outdated ? 'adm-pill--warning' : 'adm-pill--success';
    if (['REJECTED', 'DISABLED', 'PAUSED'].includes(template.status)) return 'adm-pill--danger';
    return template.status === 'MISSING' ? '' : 'adm-pill--info';
  }

  statusPill(status: WhatsappSendStatus): string {
    if (['delivered', 'read'].includes(status)) return 'adm-pill--success';
    if (['failed', 'invalid', 'expired'].includes(status)) return 'adm-pill--danger';
    return ['accepted', 'sent'].includes(status) ? 'adm-pill--info' : 'adm-pill--warning';
  }

  /** Texte d'un code du serveur, ou la valeur de repli s'il n'est pas prévu. */
  text(group: 'TEMPLATE' | 'STATUS' | 'ERRORS', code: string, fallback = code): string {
    const path = `ADMIN.WHATSAPP.${group}.${code}`;
    const text = this.translate.instant(path);
    return text === path ? fallback : text;
  }

  toggleOpen(key: string): void {
    if (!this.opened.delete(key)) this.opened.add(key);
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  sync(update: boolean): void {
    this.syncFailures = [];
    this.run(update ? 'update' : 'sync', this.api.sync(update), (result) => {
      this.syncFailures = result.failed;
      const count = result.created.length + result.updated.length;
      if (count) this.done('SYNCED', { count });
      else if (!result.failed.length) this.done('NOTHING_TO_SYNC');
      this.load();
    });
  }

  refresh(): void {
    this.run('refresh', this.api.refreshTemplates(), (data) => { this.data = data; this.done('REFRESHED'); });
  }

  setActive(keys: string[], active: boolean, event?: Event): void {
    const box = event?.target as HTMLInputElement | undefined;
    this.run('active', this.api.setActive(keys, active), (list) => {
      this.data!.messages.forEach((m) => (m.active = list.includes(m.key)));
      this.changed.emit();
    }, () => { if (box) box.checked = !active; });
  }

  createWebhook(): void {
    this.run('webhook', this.api.createWebhook(), () => { this.done('WEBHOOK_CREATED'); this.changed.emit(); });
  }

  testWebhook(): void {
    this.run('webhookTest', this.api.testWebhook(), ({ received }) => {
      if (received) this.done('WEBHOOK_RECEIVED');
      else this.error = this.translate.instant('ADMIN.WHATSAPP.WEBHOOK_NOT_RECEIVED');
      this.load();
    });
  }

  resume(): void {
    this.run('resume', this.api.resume(), () => { this.done('RESUMED'); this.load(); });
  }

  resend(entry: WhatsappLogEntry): void {
    this.run(entry._id, this.api.resend(entry._id), () => { this.done('RESENT'); this.loadLog(this.log?.page); });
  }

  get testPhoneValid(): boolean { return isPhone(this.testPhone); }

  sendTest(): void {
    if (!this.testPhoneValid) return;
    this.test = null;
    this.newTest$.next();
    this.run('test', this.api.sendTest(this.testPhone.trim()), ({ id }) => {
      this.test = { status: 'queued', errorCode: null, errorDetail: null };
      this.loadLog();
      // Suivi jusqu'à la remise, une minute au plus.
      timer(1500, 3000).pipe(
        takeWhile((n) => n < 20),
        switchMap(() => this.api.state(id)),
        takeWhile((state) => !FINAL.includes(state.status), true),
        takeUntil(this.newTest$),
        takeUntil(this.destroy$),
      ).subscribe({ next: (state) => (this.test = state), error: () => undefined, complete: () => this.loadLog() });
    });
  }

  private done(key: string, params?: object): void {
    this.toastr.success(this.translate.instant(`ADMIN.WHATSAPP.${key}`, params));
  }

  private run<T>(name: string, action: Observable<T>, next: (result: T) => void, failed?: () => void): void {
    if (this.busy) { failed?.(); return; }
    this.busy = name;
    this.error = '';
    action.pipe(takeUntil(this.destroy$), finalize(() => (this.busy = ''))).subscribe({
      next,
      error: (error: HttpErrorResponse) => {
        failed?.();
        const { code } = readConfigError(error);
        const message = error?.error?.message;
        const detail = Array.isArray(message) ? message[0] : message;
        this.error = this.text('ERRORS', code, this.translate.instant('ADMIN.WHATSAPP.ERRORS.OTHER'));
        if (detail && detail !== code && !['NETWORK', 'FORBIDDEN', 'TOO_MANY'].includes(code)) this.error += ` ${detail}`;
      },
    });
  }
}
