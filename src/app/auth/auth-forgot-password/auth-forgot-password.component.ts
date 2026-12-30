import {Component, OnDestroy, OnInit, ViewEncapsulation} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { UntypedFormBuilder, UntypedFormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Store, Actions, ofActionSuccessful, ofActionCompleted } from '@ngxs/store';
import { UserProfileAction } from 'src/app/shared/store';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import { PhoneCodeComponent } from 'src/app/shared/components/phone-code/phone-code.component';
import { CodeSent, PhoneAuthApiService, emailOrPhone, isPhone } from 'src/app/shared/services/phone-auth/phone-auth.service';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { IbmIconComponent } from '../../../@youpez/components/ibm-icon/ibm-icon.component';
import { LoadingModule } from 'carbon-components-angular/loading';
import { NgIf } from '@angular/common';
import { ButtonModule } from 'carbon-components-angular/button';
import { InputModule } from 'carbon-components-angular';
import { AppLogoComponent } from '../../../@youpez/components/app-logo/app-logo.component';
import { ExtendedModule } from '@angular/flex-layout/extended';

/**
 * Un seul champ : une adresse e-mail reçoit le lien habituel, un numéro reçoit
 * un code par WhatsApp (ou le lien par e-mail si son compte a une adresse).
 */
@Component({
  selector: 'app-auth-forgot-password',
  templateUrl: './auth-forgot-password.component.html',
  styleUrls: ['./auth-forgot-password.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [ExtendedModule, AppLogoComponent, FormsModule, ReactiveFormsModule, InputModule, ButtonModule, NgIf, LoadingModule, IbmIconComponent, RouterLink, TranslatePipe, PhoneCodeComponent]
})
export class AuthForgotPasswordComponent implements OnInit, OnDestroy {

  public formGroup: UntypedFormGroup;
  waittingResponse = false;
  error = '';
  /** Code WhatsApp en cours de saisie. */
  sent: CodeSent | null = null;
  phone = '';

  private readonly destroy$ = new Subject<void>();

  constructor(protected formBuilder: UntypedFormBuilder,
              private router: Router,
              private _store: Store,
              private _ngxsAction: Actions,
              private phoneAuth: PhoneAuthApiService,
              private languageUrlService: LanguageUrlService,
              private translate: TranslateService,
              readonly config: PublicConfigService
  ) {
  }

  readonly resend = () => this.phoneAuth.sendCode(this.phone, 'reset');
  readonly verify = (code: string) => this.phoneAuth.verifyCode(this.phone, 'reset', code);

  ngOnInit(): void {
    this.formGroup = this.formBuilder.group({
      email: ['', [Validators.required, emailOrPhone]]
    });

    this._ngxsAction.pipe(ofActionCompleted(UserProfileAction.ForgotPasswordUserProfile), takeUntil(this.destroy$)).subscribe(
      () => { this.waittingResponse = false; }
    );

    this._ngxsAction.pipe(ofActionSuccessful(UserProfileAction.ForgotPasswordUserProfile), takeUntil(this.destroy$)).subscribe(
      () => { this.formGroup.reset(); }
    );
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSubmit() {
    this.formGroup.markAllAsTouched();
    if (this.formGroup.invalid || this.waittingResponse) return;
    this.error = '';
    const value = this.formGroup.value.email.trim();
    if (isPhone(value)) {
      this.requestCode(value);
      return;
    }
    this.waittingResponse = true;
    this._store.dispatch(new UserProfileAction.ForgotPasswordUserProfile(value));
  }

  private requestCode(phone: string): void {
    if (!this.config.value().phoneAuth) {
      this.error = this.translate.instant('PHONE_AUTH.ERRORS.PHONE_AUTH_UNAVAILABLE');
      return;
    }
    this.phone = phone;
    this.waittingResponse = true;
    this.resend().pipe(takeUntil(this.destroy$), finalize(() => (this.waittingResponse = false))).subscribe({
      next: (sent) => (this.sent = sent),
      error: (error: HttpErrorResponse) => (this.error = this.phoneAuth.errorText(error)),
    });
  }

  /** Code correct : même page de nouveau mot de passe qu'avec le lien reçu par e-mail. */
  onVerified(token: string): void {
    this.router.navigate([`/${this.languageUrlService.getCurrentLanguage()}/auth/reset-password`], { queryParams: { resetTokenPwd: token }, replaceUrl: true });
  }

  isValid(name) {
    const instance = this.formGroup.get(name);
    return instance.invalid && (instance.dirty || instance.touched);
  }
}
