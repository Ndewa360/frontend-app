import { PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateParser, TranslateService } from '@ngx-translate/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { ConfigTranslateParser } from './config-translate-parser';
import { DEFAULT_PUBLIC_CONFIG, PublicConfigService, internationalDigits, mergePublicConfig } from './public-config.service';

const reply = (data: unknown, ok = true) => Promise.resolve({ ok, json: async () => ({ data }) } as Response);

describe('PublicConfigService', () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });
  afterEach(() => { globalThis.fetch = originalFetch; });

  const create = (platform = 'browser') => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot({ parser: { provide: TranslateParser, useClass: ConfigTranslateParser } })],
      providers: [{ provide: PLATFORM_ID, useValue: platform }],
    });
    return TestBed.inject(PublicConfigService);
  };

  it('garde les valeurs par défaut pour ce que le serveur ne renvoie pas', () => {
    const merged = mergePublicConfig({ contact: { supportEmail: 'aide@exemple.com', phone: null }, payment: { methods: { card: false } } });
    expect(merged.contact.supportEmail).toBe('aide@exemple.com');
    expect(merged.contact.phone).toBe(DEFAULT_PUBLIC_CONFIG.contact.phone);
    expect(merged.payment.methods).toEqual({ mtn: true, orange: true, card: false });
  });

  it('suit le réglage de la connexion Google, et un serveur qui ne le connaît pas encore', () => {
    expect(mergePublicConfig({ google: { web: { clientId: 'site' } } }).google.clientId).toBe('site');
    expect(mergePublicConfig({ googleClientId: null, google: { web: { clientId: null } } }).google.clientId).toBe('');
    expect(mergePublicConfig({ googleClientId: 'ancien' }).google.clientId).toBe('ancien');
  });

  it('complète un numéro camerounais sans indicatif', () => {
    expect(internationalDigits('698 29 53 68')).toBe('237698295368');
    expect(internationalDigits('+237 698 29 53 68')).toBe('237698295368');
    expect(internationalDigits('00237698295368')).toBe('237698295368');
    expect(internationalDigits('+33 6 12 34 56 78')).toBe('33612345678');
  });

  it('applique les coordonnées réglées dans l\'administration aux textes traduits', async () => {
    fetchMock.mockReturnValue(reply({ contact: { supportEmail: 'aide@exemple.com', whatsapp: '+237 670 00 00 01' } }));
    const service = create();
    await service.load();
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', {
      A: 'Écrivez à [[SUPPORT_EMAIL]] ou <a href="[[WHATSAPP_LINK]]">[[WHATSAPP]]</a>, {{ name }}.',
      ROWS: [['E-mail', '[[SUPPORT_EMAIL]]']],
      B: 'Repère [[INCONNU]] laissé tel quel',
    });
    translate.use('fr');
    expect(translate.instant('A', { name: 'Awa' })).toBe('Écrivez à aide@exemple.com ou <a href="https://wa.me/237670000001">+237 670 00 00 01</a>, Awa.');
    expect(translate.instant('ROWS')).toEqual([['E-mail', 'aide@exemple.com']]);
    expect(translate.instant('B')).toBe('Repère [[INCONNU]] laissé tel quel');
  });

  it('garde le remplacement dans les modules chargés à la demande (SharedModule)', () => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot({ parser: { provide: TranslateParser, useClass: ConfigTranslateParser } }), SharedModule],
    });
    expect(TestBed.inject(TranslateParser)).toBeInstanceOf(ConfigTranslateParser);
  });

  it('démarre avec les valeurs par défaut si le serveur ne répond pas', async () => {
    fetchMock.mockRejectedValue(new Error('hors ligne'));
    const service = create();
    await expect(service.load()).resolves.toBeUndefined();
    expect(service.value()).toEqual(DEFAULT_PUBLIC_CONFIG);
  });

  it('ne bloque pas l\'affichage quand la réponse tarde, puis l\'applique', async () => {
    jest.useFakeTimers();
    let answer!: (r: unknown) => void;
    fetchMock.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const service = create();
    const loaded = service.load();
    await jest.advanceTimersByTimeAsync(2500);
    await loaded;
    expect(service.value()).toEqual(DEFAULT_PUBLIC_CONFIG);
    answer({ ok: true, json: async () => ({ data: { apkUrl: 'https://exemple.com/app.apk' } }) });
    await jest.advanceTimersByTimeAsync(0);
    expect(service.value().apkUrl).toBe('https://exemple.com/app.apk');
    jest.useRealTimers();
  });

  it('reprend les réglages du rendu serveur sans les relire', async () => {
    const service = create();
    const rendered = mergePublicConfig({ apkUrl: 'https://exemple.com/ssr.apk' });
    TestBed.inject(TransferState).set(makeStateKey<any>('public-config'), rendered);
    await service.load();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(service.value().apkUrl).toBe('https://exemple.com/ssr.apk');
  });

  it('au rendu serveur, lit une fois et transmet au navigateur', async () => {
    fetchMock.mockReturnValue(reply({ apkUrl: 'https://exemple.com/a.apk' }));
    const service = create('server');
    await service.load();
    await service.load();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(TransferState).get(makeStateKey<any>('public-config'), null).apkUrl).toBe('https://exemple.com/a.apk');
  });
});
