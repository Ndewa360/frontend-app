import { Component, OnInit, OnDestroy, ViewEncapsulation } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Actions, ofActionErrored, ofActionSuccessful, Store } from '@ngxs/store';
import { UserProfileAction, UserProfileState } from 'src/app/shared/store';
import { AccountMethodComponent } from 'src/app/shared/components/account-method/account-method.component';
import { PhoneCodeComponent } from 'src/app/shared/components/phone-code/phone-code.component';
import { PHONE_PATTERN, PhoneAuthApiService } from 'src/app/shared/services/phone-auth/phone-auth.service';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';
import { GoogleButtonComponent } from 'src/app/shared/components/google-button/google-button.component';
import { googleErrorKey } from 'src/app/shared/components/google-button/google-error';
import { PhoneSignup } from 'src/app/shared/services/phone-auth/phone-signup';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { ToastrService } from 'ngx-toastr';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { IbmIconComponent } from '../../../@youpez/components/ibm-icon/ibm-icon.component';
import { LoadingModule } from 'carbon-components-angular/loading';
import { ButtonModule } from 'carbon-components-angular/button';
import { InputModule, CheckboxModule } from 'carbon-components-angular';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { NgFor, NgIf } from '@angular/common';
import { LinkModule } from 'carbon-components-angular/link';
import { AppLogoComponent } from '../../../@youpez/components/app-logo/app-logo.component';
import { ExtendedModule } from '@angular/flex-layout/extended';

@Component({
  selector: 'app-auth-signup',
  templateUrl: './auth-signup.component.html',
  styleUrls: ['./auth-signup.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [ExtendedModule, AppLogoComponent, LinkModule, RouterLink, FormsModule, ReactiveFormsModule, NgFor, NgbTooltip, NgIf, InputModule, CheckboxModule, ButtonModule, LoadingModule, IbmIconComponent, TranslatePipe, AccountMethodComponent, PhoneCodeComponent, GoogleButtonComponent]
})
export class AuthSignupComponent implements OnInit, OnDestroy {

  public formGroup: UntypedFormGroup;

  waittingResponse = false;
  showPassword = false;
  /** Refus du serveur, affiché sous le formulaire. */
  error = '';
  selectedPlan: string = 'free';
  /** Compte sans adresse e-mail : le numéro est vérifié par un code WhatsApp. */
  readonly byPhone: PhoneSignup;
  readonly googleEnabled: boolean;
  private readonly destroy$ = new Subject<void>();

  profileTypes = [
    {
      value: 'PROPERTY_OWNER',
      iconClass: 'text-blue-600',
      iconPath: 'M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z'
    },
    {
      value: 'AGENT',
      iconClass: 'text-green-600',
      iconPath: 'M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z'
    }
  ];

  constructor(
    protected formBuilder: UntypedFormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private _store: Store,
    private _ngxsAction: Actions,
    private translate: TranslateService,
    private toastr: ToastrService,
    private languageUrlService: LanguageUrlService,
    publicConfig: PublicConfigService,
    phoneAuth: PhoneAuthApiService
  ) {
    this.byPhone = new PhoneSignup(phoneAuth);
    this.googleEnabled = !!publicConfig.value().google.clientId;
  }

  ngOnInit(): void {
    // Lire le query param plan — 'free' ou 'trial'
    this.route.queryParams.subscribe(params => {
      this.selectedPlan = params['plan'] || 'free';
    });

    this.formGroup = this.formBuilder.group({
      profileType: ['PROPERTY_OWNER', [Validators.required]],
      fullName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      phoneNumber: [null, [Validators.required, Validators.pattern(PHONE_PATTERN)]],
      businessName: [''],
      condition: [true, [Validators.requiredTrue]]
    });

    this.formGroup.get('profileType')?.valueChanges.subscribe(type => {
      this.updateValidatorsForProfileType(type);
    });

    this.updateValidatorsForProfileType(this.formGroup.get('profileType')?.value);

    this._ngxsAction.pipe(ofActionSuccessful(UserProfileAction.SignupSimpleUserProfile), takeUntil(this.destroy$)).subscribe(() => {
      if (this.byPhone.active) {
        // Numéro déjà vérifié : le compte s'ouvre tout de suite.
        this._store.dispatch(new UserProfileAction.LoginUserProfile(this.byPhone.phone, this.formGroup.value.password));
        return;
      }
      this.waittingResponse = false;
      const currentLang = this.languageUrlService.getCurrentLanguage();
      this.router.navigate([`/${currentLang}/auth/askto-valid-email`], { queryParams: { email: this.formGroup.value.email.trim() } });
    });

    this._ngxsAction.pipe(ofActionSuccessful(UserProfileAction.LoginUserProfile, UserProfileAction.LoginWithGoogle), takeUntil(this.destroy$)).subscribe(() => {
      const user = this._store.selectSnapshot(UserProfileState.selectStateUserProfile);
      // Google ne transmet pas de numéro : l'agent le saisit dans son dossier, le propriétaire dans son profil.
      const page = user?.userType === 'AGENT' ? 'agent/complete-profile' : user?.isNewUser ? 'profile' : 'properties/home';
      if (page === 'profile') this.toastr.info(this.translate.instant('AUTH.GOOGLE_COMPLETE_PROFILE'), 'Ndewa360°', { timeOut: 8000 });
      this.router.navigate([`/${this.languageUrlService.getCurrentLanguage()}/app/${page}`]);
    });
    // Compte créé mais connexion impossible (réseau) : page de connexion.
    this._ngxsAction.pipe(ofActionErrored(UserProfileAction.LoginUserProfile), takeUntil(this.destroy$)).subscribe(() => {
      this.router.navigate([`/${this.languageUrlService.getCurrentLanguage()}/auth/signin`]);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Adresse e-mail obligatoire, sauf pour un compte par numéro. */
  setPhoneAccount(phone: boolean): void {
    this.byPhone.active = phone;
    this.byPhone.error = '';
    const email = this.formGroup.get('email');
    if (phone) email.disable();
    else email.enable();
  }

  updateValidatorsForProfileType(profileType: string) {
    const businessName = this.formGroup.get('businessName');
    if (profileType === 'AGENT') {
      businessName?.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(100)]);
    } else {
      businessName?.clearValidators();
      businessName?.setValue('');
    }
    businessName?.updateValueAndValidity();
  }

  onSubmit() {
    this.formGroup.markAllAsTouched();
    if (this.formGroup.invalid) {
      this.waittingResponse = false;
      return;
    }
    if (this.byPhone.active) this.byPhone.start(this.formGroup.value.phoneNumber, (token) => this.signup(token));
    else this.signup();
  }

  private signup(phoneToken?: string): void {
    this.error = '';
    this.waittingResponse = true;
    // Le plan est passé directement dans le DTO — créé atomiquement côté backend
    this._store.dispatch(new UserProfileAction.SignupSimpleUserProfile(
      phoneToken ? '' : this.formGroup.value.email.trim(),
      this.formGroup.value.password,
      this.formGroup.value.fullName,
      this.formGroup.value.phoneNumber,
      this.formGroup.value.profileType,
      this.formGroup.value.businessName,
      this.selectedPlan,
      phoneToken
    )).subscribe({ error: (error: HttpErrorResponse) => this.onSignupError(error) });
  }

  /** Type de compte et forfait choisis en haut de page ; ignorés si le compte existe déjà. */
  signupWithGoogle(token: string): void {
    this.error = '';
    this.waittingResponse = true;
    const signup = { userType: this.formGroup.value.profileType, plan: this.selectedPlan === 'trial' ? 'trial' : 'free' };
    this._store.dispatch(new UserProfileAction.LoginWithGoogle(token, signup)).subscribe({
      error: (error: HttpErrorResponse) => {
        this.waittingResponse = false;
        const key = googleErrorKey(error) || { 0: 'NOTIFICATIONS.NETWORK_ERROR', 403: 'NOTIFICATIONS.ACCOUNT_DISABLED', 429: 'PHONE_AUTH.TOO_MANY' }[error?.status];
        this.error = this.translate.instant(key || 'NOTIFICATIONS.GENERIC_ERROR_RETRY');
      },
    });
  }

  private onSignupError(error: HttpErrorResponse): void {
    this.waittingResponse = false;
    this.byPhone.failed(error);
    const message = error?.error?.message;
    this.error = error?.status === 0
      ? this.translate.instant('NOTIFICATIONS.NETWORK_ERROR')
      : (Array.isArray(message) ? message[0] : message) || this.translate.instant('NOTIFICATIONS.GENERIC_ERROR_RETRY');
  }

  isAgentProfile(): boolean {
    return this.formGroup.get('profileType')?.value === 'AGENT';
  }

  isValid(name: string) {
    const instance = this.formGroup.get(name);
    return instance.invalid && (instance.dirty || instance.touched);
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }

  getProfileTypeLabel(profileType: string): string {
    const key = profileType === 'PROPERTY_OWNER' ? 'AUTH.PROPERTY_OWNER' : 'AUTH.REAL_ESTATE_AGENT';
    return this.translate.instant(key);
  }

  getProfileTypeDescription(profileType: string): string {
    const key = profileType === 'PROPERTY_OWNER' ? 'AUTH.PROPERTY_OWNER_DESC' : 'AUTH.REAL_ESTATE_AGENT_DESC';
    return this.translate.instant(key);
  }
}
