import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import * as loader from '../../utils/load-script';
import { PublicConfigService, mergePublicConfig } from '../../services/public-config/public-config.service';
import { GoogleButtonComponent } from './google-button.component';

describe('GoogleButtonComponent', () => {
  let fixture: ComponentFixture<GoogleButtonComponent>;
  const google = { initialize: jest.fn(), renderButton: jest.fn() };

  /** Laisse finir les promesses (async natif : fakeAsync ne les voit pas). */
  const settle = async () => {
    await new Promise((done) => setTimeout(done));
    fixture.detectChanges();
  };

  const create = async (data: any, load: () => Promise<void> = async () => undefined) => {
    jest.clearAllMocks();
    jest.spyOn(loader, 'loadScriptOnce').mockImplementation(load);
    (window as any).google = { accounts: { id: google } };
    TestBed.configureTestingModule({
      imports: [GoogleButtonComponent, TranslateModule.forRoot()],
      providers: [{ provide: PublicConfigService, useValue: { value: () => mergePublicConfig(data) } }],
    });
    fixture = TestBed.createComponent(GoogleButtonComponent);
    fixture.detectChanges();
    await settle();
  };

  afterEach(() => { delete (window as any).google; jest.restoreAllMocks(); });

  it('affiche le bouton de Google et transmet le jeton', async () => {
    await create({ google: { web: { enabled: true, clientId: 'web-id' } } });
    const received: string[] = [];
    fixture.componentInstance.credential.subscribe((token) => received.push(token));
    expect(google.renderButton).toHaveBeenCalledTimes(1);
    const options = google.initialize.mock.calls[0][0];
    expect(options.client_id).toBe('web-id');
    options.callback({ credential: 'jeton' });
    options.callback({});
    expect(received).toEqual(['jeton']);
  });

  it('n\'affiche rien si la connexion Google est coupée dans l\'administration', async () => {
    await create({ googleClientId: null, google: { web: { enabled: false, clientId: null } } });
    expect(google.renderButton).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('explique un script bloqué, avec un nouvel essai', async () => {
    await create({ google: { web: { clientId: 'web-id' } } }, async () => { throw new Error('bloqué'); });
    expect(fixture.nativeElement.textContent).toContain('AUTH.GOOGLE_UNREACHABLE');
    jest.spyOn(loader, 'loadScriptOnce').mockResolvedValue(undefined);
    fixture.nativeElement.querySelector('.google-button__retry').click();
    await settle();
    expect(google.renderButton).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).not.toContain('AUTH.GOOGLE_UNREACHABLE');
  });
});
