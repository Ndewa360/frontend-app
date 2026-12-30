import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { LanguageUrlService } from '../../../../shared/services/language-url.service';
import { PublicConfigService } from '../../../../shared/services/public-config/public-config.service';
import { AdminConfigurationService, ConfigSetting, readConfigError } from '../../services/admin-configuration.service';
import { AdminWhatsappService } from '../../services/admin-whatsapp.service';
import { AdminSettingsComponent } from './admin-settings.component';
import { changeOf, listToText } from './config-drafts';

// Node (jest) : ces noms ne font pas partie des types du navigateur.
declare const require: (path: string) => any;
declare const __dirname: string;

/* eslint-disable @typescript-eslint/no-var-requires */
const { existsSync, readFileSync } = require('fs');
const { resolve } = require('path');
const fr = require('../../../../../assets/i18n/fr-admin.json');
const en = require('../../../../../assets/i18n/en-admin.json');
/* eslint-enable @typescript-eslint/no-var-requires */

const setting = (key: string, over: Partial<ConfigSetting> = {}): ConfigSetting => ({
  key, group: null, type: 'string', secret: false, confirm: false, source: 'server', defined: true,
  value: 'valeur', hint: null, fallback: null, unreadable: false, ...over,
});

const overview = (canEdit = true): any => ({
  domains: [
    { domain: 'general', version: 3, settings: [setting('SUPPORT_EMAIL', { type: 'email', value: 'support@ndewa-360.com' })] },
    { domain: 'email', version: 1, settings: [
      setting('SMTP_HOST', { group: 'smtp', type: 'host', confirm: true, value: 'smtp.a.com' }),
      setting('SMTP_PORT', { group: 'smtp', type: 'integer', confirm: true, value: '587' }),
      setting('SMTP_SECURITY', { group: 'smtp', type: 'select', confirm: true, value: 'starttls', options: ['starttls', 'ssl', 'none'], fallback: 'starttls' }),
      setting('SMTP_PASSWORD', { group: 'smtp', secret: true, confirm: true, value: null, hint: '…abcd' }),
      setting('EMAIL_SENDER_NAME', { group: 'senders' }),
    ] },
    { domain: 'whatsapp', version: 2, settings: [
      setting('NUFISEND_API_KEY', { group: 'nufisend', secret: true, confirm: true, value: null, hint: '…wxyz' }),
      setting('WHATSAPP_ENABLED', { group: 'messages', type: 'boolean', value: 'true' }),
      setting('WHATSAPP_ACTIVE_MESSAGES', { group: 'messages', type: 'list', value: 'tenant_receipt' }),
    ] },
    { domain: 'payment', version: 0, settings: [
      setting('MOBILE_MONEY_AGGREGATOR', { group: 'defaults', type: 'select', confirm: true, value: 'EASY_TRANSACT', options: ['EASY_TRANSACT', 'FLUTTERWAVE'], fallback: 'EASY_TRANSACT' }),
      setting('EASY_TRANSACT_ENABLED', { group: 'EASY_TRANSACT', type: 'boolean', confirm: true, value: 'true' }),
    ] },
  ],
  serverOnly: [{ key: 'MONGO_DATABASE_URL', required: true, defined: true }],
  status: {
    email: { mode: 'smtp', failures: [{ to: 'a@b.cm', subject: 'Reçu', code: 'SENDER', createdAt: '2026-12-30T10:00:00Z' }] },
    payment: {
      defaults: { collect: 'EASY_TRANSACT', payout: 'EASY_TRANSACT' },
      availability: { methods: { mtn: true, orange: true, card: false }, withdrawals: { mtn: true, orange: true } },
      gateways: [{ gateway: 'EASY_TRANSACT', enabled: true, collect: true, payout: true, missing: [], webhookSecured: false, webhookUrl: 'https://api.exemple.com/payment/callback/easy-transact' }],
    },
    whatsapp: { configured: true, enabled: true },
    storage: { configured: true }, push: { configured: false }, google: { configured: true },
  },
  environment: { name: 'production', version: null, timezone: 'Africa/Douala', cronsEnabled: true, apiDocsEnabled: false },
  canEdit,
});

describe('Configuration : valeurs envoyées au serveur', () => {
  it('n\'envoie que ce qui change', () => {
    expect(changeOf(setting('A'), undefined)).toBeUndefined();
    expect(changeOf(setting('A'), ' valeur ')).toBeUndefined();
    expect(changeOf(setting('A'), 'autre')).toBe('autre');
  });

  it('n\'efface jamais un secret laissé vide', () => {
    const secret = setting('S', { secret: true, source: 'admin', value: null });
    expect(changeOf(secret, '')).toBeUndefined();
    expect(changeOf(secret, 'nouveau')).toBe('nouveau');
    expect(changeOf(secret, null)).toBeNull();
  });

  it('un champ vidé revient à la valeur du serveur, s\'il était réglé ici', () => {
    expect(changeOf(setting('A', { source: 'admin' }), '')).toBeNull();
    expect(changeOf(setting('A', { source: 'server' }), '')).toBeUndefined();
  });

  it('une liste se saisit ligne par ligne', () => {
    const list = setting('L', { type: 'list', value: 'https://a.com,https://b.com' });
    expect(listToText(list.value)).toBe('https://a.com\nhttps://b.com');
    expect(changeOf(list, 'https://a.com\nhttps://b.com\n')).toBeUndefined();
    expect(changeOf(list, 'https://a.com')).toBe('https://a.com');
  });
});

describe('AdminSettingsComponent', () => {
  let fixture: ComponentFixture<AdminSettingsComponent>;
  let component: AdminSettingsComponent;
  let query: BehaviorSubject<any>;
  let api: Record<string, jest.Mock>;
  const publicConfig = { refresh: jest.fn().mockResolvedValue(undefined) };

  const refused = (status: number, error: any) => throwError(() => new HttpErrorResponse({ status, error }));

  const setup = (tab: string, canEdit = true) => {
    query = new BehaviorSubject(convertToParamMap({ tab }));
    api = {
      overview: jest.fn(() => of(overview(canEdit))), system: jest.fn(() => of(null)), history: jest.fn(() => of([])),
      save: jest.fn(() => of({ changedKeys: [], warnings: [] })), test: jest.fn(() => of({ ok: true, code: 'OK' })),
      restore: jest.fn(() => of({ changedKeys: [], warnings: [] })), importServerValues: jest.fn(() => of({ imported: ['A'], refused: [] })),
    };
    const whatsapp = {
      overview: jest.fn(() => of({ configured: true, enabled: true, phoneAuth: false, paused: null, webhook: { url: null, ready: false, lastEventAt: null }, stats: {}, messages: [] })),
      log: jest.fn(() => of({ items: [], total: 0, page: 1, limit: 20, totalPages: 0 })),
    };
    TestBed.configureTestingModule({
      imports: [AdminSettingsComponent, TranslateModule.forRoot(), RouterTestingModule],
      providers: [
        { provide: AdminConfigurationService, useValue: api },
        { provide: AdminWhatsappService, useValue: whatsapp },
        { provide: PublicConfigService, useValue: publicConfig },
        { provide: ToastrService, useValue: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } },
        { provide: LanguageUrlService, useValue: { getCurrentLanguage: () => 'fr' } },
        { provide: ActivatedRoute, useValue: { queryParamMap: query } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', fr);
    translate.use('fr');
    fixture = TestBed.createComponent(AdminSettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const text = () => (fixture.nativeElement as HTMLElement).textContent!;
  const type = (key: string, value: string) => {
    const input = fixture.nativeElement.querySelector(`#config-${key}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    fixture.detectChanges();
    return input;
  };

  it.each(['overview', 'general', 'email', 'whatsapp', 'payment', 'google', 'push', 'security', 'services', 'history'])('l\'onglet %s ne montre aucune clé non traduite', (tab) => {
    setup(tab);
    expect(text()).not.toMatch(/ADMIN\.[A-Z]/);
  });

  it('un réglage ordinaire s\'enregistre sans mot de passe, avec la version affichée', () => {
    setup('general');
    type('SUPPORT_EMAIL', 'aide@ndewa-360.com');
    component.save('general');
    expect(api['save']).toHaveBeenCalledWith('general', { SUPPORT_EMAIL: 'aide@ndewa-360.com' }, 3, undefined);
    expect(component.isDirty(['general'])).toBe(false);
    expect(publicConfig.refresh).toHaveBeenCalled();
  });

  it('un réglage sensible demande le mot de passe ; un mot de passe faux garde la saisie', () => {
    setup('email');
    type('SMTP_HOST', 'smtp.b.com');
    component.save('email');
    expect(api['save']).not.toHaveBeenCalled();
    api['save'].mockReturnValueOnce(refused(400, { error: 'Configuration/Refused', code: 'PASSWORD_WRONG' }));
    component.password = 'faux';
    component.confirmPassword();
    fixture.detectChanges();
    expect(component.pending).not.toBeNull();
    expect(text()).toContain('Mot de passe incorrect.');
    component.password = 'juste';
    component.confirmPassword();
    expect(api['save']).toHaveBeenLastCalledWith('email', { SMTP_HOST: 'smtp.b.com' }, 1, 'juste');
    expect(component.pending).toBeNull();
    expect(component.password).toBe('');
  });

  it('affiche le refus du serveur et l\'erreur du champ concerné sans perdre la saisie', () => {
    setup('email');
    type('SMTP_HOST', 'smtp.b.com');
    component.save('email');
    component.password = 'juste';
    api['save'].mockReturnValueOnce(refused(400, { error: 'Configuration/Invalid', errors: { SMTP_PASSWORD: 'SECRET_REQUIRED' } }));
    component.confirmPassword();
    fixture.detectChanges();
    expect(text()).toContain('ressaisissez ce secret');
    expect(component.changedKeys('email')).toEqual(['SMTP_HOST']);
  });

  it('teste les valeurs à l\'écran, non enregistrées', () => {
    setup('email');
    component.applyPreset('mailgun-eu');
    component.testRecipient = 'moi@exemple.com';
    api['test'].mockReturnValueOnce(of({ ok: false, code: 'AUTH' }));
    component.test('email', undefined, true);
    fixture.detectChanges();
    expect(api['test']).toHaveBeenCalledWith('email', { values: { SMTP_HOST: 'smtp.eu.mailgun.org' }, gateway: undefined, send: true, to: 'moi@exemple.com' });
    expect(text()).toContain('Identifiants refusés.');
  });

  it('ne montre jamais un secret, seulement son indice', () => {
    setup('email');
    const input = fixture.nativeElement.querySelector('#config-SMTP_PASSWORD') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(input.value).toBe('');
    expect(input.placeholder).toContain('…abcd');
  });

  it('sans les droits, tout est en lecture seule', () => {
    setup('email', false);
    expect((fixture.nativeElement.querySelector('#config-SMTP_HOST') as HTMLInputElement).disabled).toBe(true);
    expect(text()).toContain('Consultation seule');
    expect(text()).not.toContain('Tester la connexion');
  });

  it('la liste des messages actifs ne se règle pas dans un champ', () => {
    setup('whatsapp');
    expect(fixture.nativeElement.querySelector('#config-WHATSAPP_ENABLED')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#config-WHATSAPP_ACTIVE_MESSAGES')).toBeNull();
  });

  it('ouvre une rubrique par son adresse', () => {
    setup('payment');
    expect(text()).toContain('https://api.exemple.com/payment/callback/easy-transact');
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.select('email');
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tab: 'email' } }));
  });
});

describe('Textes de la configuration', () => {
  // Le backend est un dépôt voisin : comparaison faite quand il est présent.
  const backend = resolve(__dirname, '../../../../../../../backend/src');
  const read = (file: string): string => readFileSync(resolve(backend, file), 'utf8');
  const withBackend = existsSync(backend) ? it : it.skip;
  const texts = [['fr', fr], ['en', en]] as const;

  withBackend.each(texts)('chaque réglage du serveur a un libellé (%s)', (_lang, file: any) => {
    const registry = read('shared/platform-config/settings.registry.ts');
    const keys = [...registry.matchAll(/\b\w+\('([A-Z][A-Z0-9_]+)', '/g), ...registry.matchAll(/key: '([A-Z0-9_]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(50);
    expect(keys.filter((key) => !file.ADMIN.CONFIG.FIELDS[key]?.LABEL)).toEqual([]);
  });

  withBackend.each(texts)('chaque refus possible a un message (%s)', (_lang, file: any) => {
    const service = read('admin/services/admin-configuration.service.ts');
    const codes = [...service.matchAll(/'([A-Z]+(?:_[A-Z]+)*_(?:STOP|FAILED|LOCKOUT|UNUSABLE|REQUIRED|WRONG))'/g)].map((m) => m[1]).filter((c) => c !== 'SECRET_REQUIRED');
    expect(codes.filter((code) => !file.ADMIN.CONFIG.REFUSED[code])).toEqual([]);
  });

  it('lit les erreurs du serveur', () => {
    expect(readConfigError(new HttpErrorResponse({ status: 409, error: {} })).code).toBe('CONFLICT');
    expect(readConfigError(new HttpErrorResponse({ status: 0 })).code).toBe('NETWORK');
  });
});
