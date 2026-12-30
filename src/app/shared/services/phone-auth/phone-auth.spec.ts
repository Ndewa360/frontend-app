import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { PhoneCodeComponent } from '../../components/phone-code/phone-code.component';
import { PhoneAuthApiService, emailOrPhone, isPhone } from './phone-auth.service';
import { PhoneSignup } from './phone-signup';

// Node (jest) : ce nom ne fait pas partie des types du navigateur.
declare const require: (path: string) => any;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const fr = require('../../../../assets/i18n/fr.json');

const refused = (status: number, error: any) => new HttpErrorResponse({ status, error });

describe('E-mail ou numéro', () => {
  it.each(['698295368', '6 98 29 53 68', '+237698295368', '+33 6 12 34 56 78'])('%s est un numéro', (value) => {
    expect(isPhone(value)).toBe(true);
    expect(emailOrPhone(new FormControl(value))).toBeNull();
  });

  it.each(['12345', 'awa@', 'awa'])('%s est refusé', (value) => {
    expect(emailOrPhone(new FormControl(value))).toEqual({ emailOrPhone: true });
  });

  it('accepte une adresse e-mail', () => {
    expect(isPhone('awa@exemple.com')).toBe(false);
    expect(emailOrPhone(new FormControl(' awa@exemple.com '))).toBeNull();
  });
});

describe('Codes WhatsApp', () => {
  let api: PhoneAuthApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot(), PhoneCodeComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', fr);
    translate.use('fr');
    api = TestBed.inject(PhoneAuthApiService);
  });

  it('traduit les refus du serveur', () => {
    expect(api.errorText(refused(400, { code: 'PHONE_CODE_WRONG', error: 'PhoneCodeWrong' }))).toBe('Code incorrect.');
    expect(api.errorText(refused(409, { error: 'PhoneAlreadyUsed' }))).toContain('avec ce numéro');
    expect(api.errorText(refused(429, { code: 'PHONE_CODE_TOO_SOON', retryIn: 45 }))).toContain('45 s');
    expect(api.errorText(refused(429, { code: 'PHONE_CODE_TOO_SOON', retryIn: 3500 }))).toContain('59 min');
    expect(api.errorText(refused(500, {}))).toBe(fr.PHONE_AUTH.ERRORS.OTHER);
  });

  it('demande le code dans la langue affichée et rend le jeton', () => {
    const http = TestBed.inject(HttpTestingController);
    api.sendCode('698295368', 'signup').subscribe();
    const send = http.expectOne((r) => r.url.endsWith('/user/auth/phone/send-code'));
    expect(send.request.body).toEqual({ phoneNumber: '698295368', purpose: 'signup', language: 'fr' });
    let token = '';
    api.verifyCode('698295368', 'signup', '123456').subscribe((t) => (token = t));
    http.expectOne((r) => r.url.endsWith('/user/auth/phone/verify-code')).flush({ data: { token: 'jeton' } });
    expect(token).toBe('jeton');
  });

  describe('Inscription par numéro', () => {
    it('ne redemande pas de code si la création échoue pour une autre raison', () => {
      const send = jest.spyOn(api, 'sendCode').mockReturnValue(of({ resendIn: 60, expiresIn: 600 }));
      const signup = new PhoneSignup(api);
      const created = jest.fn();
      signup.start(' 698295368 ', created);
      expect(signup.sent).not.toBeNull();
      signup.verified('jeton');
      expect(created).toHaveBeenCalledWith('jeton');

      signup.failed(refused(400, { error: 'NameTooShort' }));
      expect(signup.sent).toBeNull();
      signup.start('698295368', created);
      expect(created).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenCalledTimes(1);

      // Autre numéro, ou jeton expiré : nouveau code.
      signup.start('677000000', created);
      expect(send).toHaveBeenCalledTimes(2);
      signup.verified('autre');
      signup.failed(refused(400, { code: 'PHONE_TOKEN_EXPIRED' }));
      signup.start('677000000', created);
      expect(send).toHaveBeenCalledTimes(3);
    });

    it('affiche le refus d\'envoi', () => {
      jest.spyOn(api, 'sendCode').mockReturnValue(throwError(() => refused(409, { error: 'PhoneAlreadyUsed' })));
      const signup = new PhoneSignup(api);
      signup.start('698295368', jest.fn());
      expect(signup.sent).toBeNull();
      expect(signup.sending).toBe(false);
      expect(signup.error).toContain('avec ce numéro');
    });
  });

  describe('Saisie du code', () => {
    const create = (verify: jest.Mock, resend = jest.fn(() => of({ resendIn: 60, expiresIn: 600 }))) => {
      const fixture = TestBed.createComponent(PhoneCodeComponent);
      Object.entries({ phone: '+237698295368', sent: { resendIn: 2, expiresIn: 600 }, resend, verify })
        .forEach(([name, value]) => fixture.componentRef.setInput(name, value));
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      const type = (value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
      };
      return { fixture, input, type, resend };
    };

    it('vérifie dès le sixième chiffre, même collé avec des espaces', () => {
      const verify = jest.fn(() => of('jeton'));
      const { fixture, type } = create(verify);
      const verified = jest.fn();
      fixture.componentInstance.verified.subscribe(verified);
      type('12345');
      expect(verify).not.toHaveBeenCalled();
      type('123 456');
      expect(verify).toHaveBeenCalledWith('123456');
      expect(verified).toHaveBeenCalledWith('jeton');
      fixture.destroy();
    });

    it('un code faux s\'affiche et vide le champ', () => {
      const { fixture, input, type } = create(jest.fn(() => throwError(() => refused(400, { code: 'PHONE_CODE_WRONG' }))));
      type('123456');
      expect(fixture.nativeElement.textContent).toContain('Code incorrect.');
      expect(input.value).toBe('');
      fixture.destroy();
    });

    it('permet un nouvel envoi après le délai seulement', fakeAsync(() => {
      const { fixture, resend } = create(jest.fn());
      fixture.componentInstance.sendAgain();
      expect(resend).not.toHaveBeenCalled();
      tick(2100);
      fixture.componentInstance.sendAgain();
      expect(resend).toHaveBeenCalledTimes(1);
      expect(fixture.componentInstance.wait).toBe(60);
      fixture.destroy();
    }));
  });
});
