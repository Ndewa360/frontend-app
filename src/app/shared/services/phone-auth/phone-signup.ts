import { HttpErrorResponse } from '@angular/common/http';
import { CodeSent, PhoneAuthApiService } from './phone-auth.service';

/**
 * Inscription par numéro : envoi du code, vérification, puis création du
 * compte avec le jeton obtenu. Le jeton resservira si la création échoue pour
 * une autre raison (réseau, champ refusé) : pas de second code à demander.
 */
export class PhoneSignup {
  /** Compte par numéro plutôt que par adresse e-mail. */
  active = false;
  /** Code en cours de saisie. */
  sent: CodeSent | null = null;
  sending = false;
  error = '';
  phone = '';

  private token = '';
  private tokenPhone = '';
  private done: (token: string) => void = () => undefined;

  constructor(private api: PhoneAuthApiService) {}

  readonly resend = () => this.api.sendCode(this.phone, 'signup');
  readonly verify = (code: string) => this.api.verifyCode(this.phone, 'signup', code);

  start(phone: string, done: (token: string) => void): void {
    this.phone = phone.trim();
    this.done = done;
    this.error = '';
    if (this.token && this.tokenPhone === this.phone) {
      done(this.token);
      return;
    }
    if (this.sending) return;
    this.sending = true;
    this.resend().subscribe({
      next: (sent) => { this.sending = false; this.sent = sent; },
      error: (error: HttpErrorResponse) => { this.sending = false; this.error = this.api.errorText(error); },
    });
  }

  verified(token: string): void {
    this.token = token;
    this.tokenPhone = this.phone;
    this.done(token);
  }

  /** Création refusée : retour au formulaire, avec un nouveau code si le jeton a expiré. */
  failed(error?: any): void {
    this.sent = null;
    const code = error?.error?.code || error?.error?.error;
    if (code === 'PHONE_TOKEN_EXPIRED') this.token = '';
  }

  cancel(): void {
    this.sent = null;
  }
}
