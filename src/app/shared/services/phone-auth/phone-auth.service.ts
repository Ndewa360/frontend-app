import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { silentHttp } from '../../http/http-error-context';
import { UserProfileModel } from '../../store/user-profile/user-profile.model';

/**
 * Même règle que le serveur : indicatif facultatif, avec ou sans espace, puis
 * 8 à 14 chiffres séparés librement (« +237698295368 », « 6 98 29 53 68 »).
 */
export const PHONE_PATTERN = /^(\+\d{1,3}[\s.-]?)?\d(?:[\s.-]?\d){7,13}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isPhone = (value: string | null | undefined): boolean => PHONE_PATTERN.test((value || '').trim());

/** Champ unique de connexion : adresse e-mail ou numéro de téléphone. */
export function emailOrPhone(control: AbstractControl): ValidationErrors | null {
  const value = (control.value || '').trim();
  return !value || EMAIL_PATTERN.test(value) || isPhone(value) ? null : { emailOrPhone: true };
}

export type PhoneCodePurpose = 'signup' | 'reset';
export interface CodeSent {
  /** Secondes avant de pouvoir redemander un code. */
  resendIn: number;
  expiresIn: number;
}

/**
 * Comptes sans adresse e-mail : le code reçu par WhatsApp remplace le lien.
 * Les erreurs sont affichées par l'écran, pas par l'intercepteur.
 */
@Injectable({ providedIn: 'root' })
export class PhoneAuthApiService {
  private readonly api = `${environment.apiUrl}/user/auth`;

  constructor(private http: HttpClient, private translate: TranslateService) {}

  sendCode(phoneNumber: string, purpose: PhoneCodePurpose): Observable<CodeSent> {
    const language = this.translate.currentLang === 'en' ? 'en' : 'fr';
    return this.data(this.http.post<{ data: CodeSent }>(`${this.api}/phone/send-code`, { phoneNumber, purpose, language }, { context: silentHttp() }));
  }

  /** Jeton court qui autorise la suite : inscription ou nouveau mot de passe. */
  verifyCode(phoneNumber: string, purpose: PhoneCodePurpose, code: string): Observable<string> {
    return this.data(this.http.post<{ data: { token: string } }>(`${this.api}/phone/verify-code`, { phoneNumber, purpose, code }, { context: silentHttp() }))
      .pipe(map(({ token }) => token));
  }

  requestPhoneChange(phoneNumber: string, password: string): Observable<CodeSent> {
    return this.data(this.http.post<{ data: CodeSent }>(`${this.api}/phone/change`, { phoneNumber, password }, { context: silentHttp() }));
  }

  confirmPhoneChange(phoneNumber: string, code: string): Observable<UserProfileModel> {
    return this.data(this.http.put<{ data: UserProfileModel }>(`${this.api}/phone/change`, { phoneNumber, code }, { context: silentHttp() }));
  }

  addEmail(email: string, password: string): Observable<unknown> {
    return this.http.post(`${this.api}/email/add`, { email, password }, { context: silentHttp() });
  }

  /** Message à afficher pour un refus du serveur. */
  errorText(error: HttpErrorResponse): string {
    const body = error?.error;
    const code = body?.code || body?.error;
    const seconds = Number(body?.retryIn) || 60;
    const path = `PHONE_AUTH.ERRORS.${code}`;
    const params = seconds < 120
      ? { delay: this.translate.instant('PHONE_AUTH.SECONDS', { count: seconds }) }
      : { delay: this.translate.instant('PHONE_AUTH.MINUTES', { count: Math.ceil(seconds / 60) }) };
    const text = this.translate.instant(path, params);
    if (code && text !== path) return text;
    if (error?.status === 429) return this.translate.instant('PHONE_AUTH.ERRORS.PHONE_CODE_TOO_SOON', params);
    if (error?.status === 409) return this.translate.instant('PHONE_AUTH.ERRORS.EmailAlreadyUsed');
    return this.translate.instant('PHONE_AUTH.ERRORS.OTHER');
  }

  private data<T>(source: Observable<{ data: T }>): Observable<T> {
    return source.pipe(map((response) => response.data));
  }
}
