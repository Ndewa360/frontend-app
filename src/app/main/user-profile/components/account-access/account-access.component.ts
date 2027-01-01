import { NgIf } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Store } from '@ngxs/store';
import { ToastrService } from 'ngx-toastr';
import { finalize, map } from 'rxjs/operators';
import { PhoneCodeComponent } from 'src/app/shared/components/phone-code/phone-code.component';
import { silentHttp } from 'src/app/shared/http/http-error-context';
import { CodeSent, PhoneAuthApiService, isPhone } from 'src/app/shared/services/phone-auth/phone-auth.service';
import { UserProfileAction, UserProfileModel } from 'src/app/shared/store';
import { environment } from 'src/environments/environment';

/**
 * Identifiant de connexion et messages WhatsApp.
 *
 * Compte par numéro : le numéro se change avec un code reçu sur le nouveau, et
 * une adresse e-mail peut être ajoutée. Placé dans le formulaire du profil : les
 * champs restent indépendants et la touche Entrée ne l'envoie pas.
 */
@Component({
  selector: 'app-account-access',
  standalone: true,
  imports: [NgIf, FormsModule, TranslatePipe, PhoneCodeComponent],
  templateUrl: './account-access.component.html',
  styleUrls: ['./account-access.component.scss'],
})
export class AccountAccessComponent implements OnInit {
  @Input() user: UserProfileModel | null = null;

  readonly standalone = { standalone: true };

  whatsapp: boolean | null = null;
  monthlyReport = true;
  saving = false;

  open: 'phone' | 'email' | null = null;
  phone = '';
  email = '';
  password = '';
  busy = false;
  error = '';
  /** Code en cours de saisie pour le nouveau numéro. */
  sent: CodeSent | null = null;
  linkSentTo = '';

  constructor(
    private http: HttpClient,
    private api: PhoneAuthApiService,
    private store: Store,
    private toastr: ToastrService,
    private translate: TranslateService,
  ) {}

  readonly resend = () => this.api.requestPhoneChange(this.phone.trim(), this.password);
  readonly verify = (code: string) => this.api.confirmPhoneChange(this.phone.trim(), code);

  ngOnInit(): void {
    this.http.get<{ data: { notifWhatsapp: boolean; notifMonthlyReport?: boolean } }>(`${environment.apiUrl}/user/settings`, { context: silentHttp() })
      .pipe(map((response) => response.data)).subscribe({
        next: (settings) => {
          this.whatsapp = settings.notifWhatsapp !== false;
          this.monthlyReport = settings.notifMonthlyReport !== false;
        },
        error: () => (this.whatsapp = null),
      });
  }

  get phoneAccount(): boolean { return this.user?.loginMethod === 'phone'; }
  get isOwner(): boolean { return this.user?.userType === 'PROPERTY_OWNER'; }
  get phoneValid(): boolean { return isPhone(this.phone); }
  get emailValid(): boolean { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email.trim()); }

  toggleWhatsapp(event: Event): void {
    this.saveSwitch(event, 'notifWhatsapp', 'PHONE_AUTH.PROFILE.WHATSAPP', (on) => (this.whatsapp = on));
  }

  toggleMonthlyReport(event: Event): void {
    this.saveSwitch(event, 'notifMonthlyReport', 'PHONE_AUTH.PROFILE.MONTHLY_REPORT', (on) => (this.monthlyReport = on));
  }

  private saveSwitch(event: Event, setting: string, text: string, apply: (on: boolean) => void): void {
    const box = event.target as HTMLInputElement;
    const wanted = box.checked;
    this.saving = true;
    this.http.put(`${environment.apiUrl}/user/settings`, { [setting]: wanted }, { context: silentHttp() })
      .pipe(finalize(() => (this.saving = false))).subscribe({
        next: () => {
          apply(wanted);
          this.toastr.success(this.translate.instant(`${text}_${wanted ? 'ON' : 'OFF'}`), 'Ndewa360°');
        },
        error: () => {
          box.checked = !wanted;
          this.toastr.error(this.translate.instant('NOTIFICATIONS.GENERIC_ERROR_RETRY'), 'Ndewa360°');
        },
      });
  }

  toggle(panel: 'phone' | 'email'): void {
    this.open = this.open === panel ? null : panel;
    this.reset();
  }

  private reset(): void {
    this.phone = this.email = this.password = this.error = this.linkSentTo = '';
    this.sent = null;
  }

  requestPhone(event?: Event): void {
    event?.preventDefault();
    if (this.busy || !this.phoneValid || !this.password) return;
    this.busy = true;
    this.error = '';
    this.resend().pipe(finalize(() => (this.busy = false))).subscribe({
      next: (sent) => (this.sent = sent),
      error: (error: HttpErrorResponse) => (this.error = this.api.errorText(error)),
    });
  }

  onPhoneChanged(user: UserProfileModel): void {
    this.store.dispatch(new UserProfileAction.SetUserProfile({ ...this.user, ...user }));
    this.toastr.success(this.translate.instant('PHONE_AUTH.PROFILE.PHONE_CHANGED'), 'Ndewa360°');
    this.open = null;
    this.reset();
  }

  addEmail(event?: Event): void {
    event?.preventDefault();
    if (this.busy || !this.emailValid || !this.password) return;
    this.busy = true;
    this.error = '';
    const email = this.email.trim();
    this.api.addEmail(email, this.password).pipe(finalize(() => (this.busy = false))).subscribe({
      next: () => { this.reset(); this.linkSentTo = email; },
      error: (error: HttpErrorResponse) => (this.error = this.api.errorText(error)),
    });
  }
}
