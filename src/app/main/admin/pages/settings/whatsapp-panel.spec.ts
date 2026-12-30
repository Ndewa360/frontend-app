import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { AdminWhatsappService } from '../../services/admin-whatsapp.service';
import { WhatsappPanelComponent } from './whatsapp-panel.component';

// Node (jest) : ces noms ne font pas partie des types du navigateur.
declare const require: (path: string) => any;
declare const __dirname: string;

/* eslint-disable @typescript-eslint/no-var-requires */
const { existsSync, readFileSync } = require('fs');
const { resolve } = require('path');
const fr = require('../../../../../assets/i18n/fr-admin.json');
const en = require('../../../../../assets/i18n/en-admin.json');
/* eslint-enable @typescript-eslint/no-var-requires */

const template = (language: string, status: string, over = {}) => ({
  language, name: `ndewa_${language}`, status, outdated: false, rejectedReason: null, syncedAt: null,
  body: 'Bonjour Awa', footer: 'Ndewa360', button: { text: 'Ouvrir', url: null }, ...over,
});
const message = (key: string, audience: string, status: string, active = false) => ({
  key, audience, label: { fr: `Message ${key}`, en: key }, document: 'pdf', active, templates: [template('fr', status), template('en', 'MISSING')],
});
const overview = (over = {}) => ({
  configured: true, enabled: true, phoneAuth: true, paused: { until: '2026-12-30T10:00:00Z', reason: 'ACCESS_REFUSED' },
  webhook: { url: 'https://api.exemple.com/whatsapp/webhook', ready: true, lastEventAt: '2026-12-30T10:00:00Z', alert: { code: 'RESTORED', since: '2026-12-30T11:00:00Z', detail: '100 échecs' } },
  stats: { queued: 1, sent: 2, delivered: 3, failed: 4 },
  messages: [message('recu', 'tenant', 'APPROVED'), message('retard', 'tenant', 'PENDING'), message('test_message', 'system', 'APPROVED')],
  ...over,
});
const entry = {
  _id: 'e1', messageKey: 'recu', language: 'fr', phoneMasked: '+237 6•• •• •• 12', status: 'failed', errorCode: 'OPTED_OUT', errorDetail: null,
  createdAt: '2026-12-30T10:00:00Z', canResend: true,
};

describe('WhatsappPanelComponent', () => {
  let fixture: ComponentFixture<WhatsappPanelComponent>;
  let component: WhatsappPanelComponent;
  let api: Record<string, jest.Mock>;

  const setup = (canEdit = true) => {
    api = {
      overview: jest.fn(() => of(overview())),
      log: jest.fn(() => of({ items: [entry], total: 21, page: 1, limit: 20, totalPages: 2 })),
      setActive: jest.fn(() => of(['recu'])),
      sync: jest.fn(() => of({ created: ['a'], updated: [], failed: [{ template: 'ndewa_retard', detail: 'Nom pris' }] })),
      sendTest: jest.fn(() => of({ id: 't1' })),
      state: jest.fn(() => of({ status: 'sent', errorCode: null, errorDetail: null })),
      resend: jest.fn(() => of({})),
    };
    TestBed.configureTestingModule({
      imports: [WhatsappPanelComponent, TranslateModule.forRoot()],
      providers: [{ provide: AdminWhatsappService, useValue: api }, { provide: ToastrService, useValue: { success: jest.fn(), error: jest.fn() } }],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', fr);
    translate.use('fr');
    fixture = TestBed.createComponent(WhatsappPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('canEdit', canEdit);
    fixture.componentRef.setInput('version', 1);
    fixture.detectChanges();
  };

  const text = () => (fixture.nativeElement as HTMLElement).textContent!;
  const box = (key: string) => fixture.nativeElement.querySelector(`#wa-${key}`) as HTMLInputElement | null;

  it('affiche les modèles, la pause et le journal sans clé non traduite', () => {
    setup();
    component.toggleOpen('recu');
    fixture.detectChanges();
    expect(text()).not.toMatch(/ADMIN\.[A-Z]/);
    expect(text()).toContain('NufiSend refuse les envois');
    expect(text()).toContain('réactivés automatiquement');
    expect(text()).toContain('Bonjour Awa');
    expect(text()).toContain('En attente de Meta');
    expect(text()).toContain('a répondu STOP');
  });

  it('n\'active que les messages dont le modèle français est approuvé', () => {
    setup();
    expect(box('recu')!.disabled).toBe(false);
    expect(box('retard')!.disabled).toBe(true);
    expect(box('test_message')).toBeNull();
    expect(component.activable).toEqual(['recu']);
    const changed = jest.fn();
    component.changed.subscribe(changed);
    box('recu')!.click();
    expect(api['setActive']).toHaveBeenCalledWith(['recu'], true);
    expect(component.data!.messages[0].active).toBe(true);
    expect(changed).toHaveBeenCalled();
  });

  it('un refus du serveur s\'affiche et la case revient à son état', () => {
    setup();
    api['setActive'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 400, error: { code: 'TEMPLATE_NOT_APPROVED' } })));
    box('recu')!.click();
    fixture.detectChanges();
    expect(box('recu')!.checked).toBe(false);
    expect(text()).toContain('doit d\'abord être approuvé par Meta');
    expect(component.busy).toBe('');
  });

  it('montre les modèles refusés par NufiSend', () => {
    setup();
    component.sync(false);
    fixture.detectChanges();
    expect(api['sync']).toHaveBeenCalledWith(false);
    expect(text()).toContain('ndewa_retard : Nom pris');
  });

  it('suit le message de test jusqu\'à sa remise', fakeAsync(() => {
    setup();
    component.testPhone = 'abc';
    component.sendTest();
    expect(api['sendTest']).not.toHaveBeenCalled();
    component.testPhone = ' 677123456 ';
    component.sendTest();
    expect(api['sendTest']).toHaveBeenCalledWith('677123456');
    tick(1500);
    expect(component.test!.status).toBe('sent');
    api['state'].mockReturnValue(of({ status: 'delivered', errorCode: null, errorDetail: null }));
    tick(3000);
    expect(component.test!.status).toBe('delivered');
    tick(60_000);
    expect(api['state']).toHaveBeenCalledTimes(2);
  }));

  it('filtre et pagine le journal', () => {
    setup();
    component.logStatus = 'problems';
    component.loadLog(2);
    expect(api['log']).toHaveBeenLastCalledWith({ status: 'problems', message: '', page: 2 });
  });

  it('sans les droits, rien n\'est modifiable', () => {
    setup(false);
    expect(box('recu')!.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('tbody button')).toBeNull();
    expect(text()).not.toContain('Envoyer un message de test');
  });
});

describe('Textes WhatsApp', () => {
  // Le backend est un dépôt voisin : comparaison faite quand il est présent.
  const backend = resolve(__dirname, '../../../../../../../backend/src/whatsapp');
  const withBackend = existsSync(backend) ? it : it.skip;
  const read = (file: string): string => readFileSync(resolve(backend, file), 'utf8');

  withBackend.each([['fr', fr], ['en', en]] as const)('chaque erreur du serveur a un message (%s)', (_lang, file: any) => {
    const source = ['whatsapp-admin.service.ts', 'whatsapp-dispatcher.service.ts', 'whatsapp-templates.service.ts', 'whatsapp.service.ts'].map(read).join('\n');
    const known = { ...file.ADMIN.WHATSAPP.ERRORS, ...file.ADMIN.CONFIG.TEST };
    const codes = [...source.matchAll(/(?:refuse\(|errorCode: |code: |fail\([^,\n]+, )'([A-Z][A-Z_]+)'/g)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(8);
    expect([...new Set(codes)].filter((code) => !known[code])).toEqual([]);
  });
});
