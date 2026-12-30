import {Component, OnInit, OnDestroy, ViewEncapsulation} from '@angular/core';
import { UntypedFormGroup, UntypedFormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Actions, ofActionCompleted, ofActionErrored, ofActionSuccessful, Store } from '@ngxs/store';
import { UserProfileAction, UserProfileState } from 'src/app/shared/store';
import { Subscription } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { LanguagePreservationService } from 'src/app/shared/services/language-preservation.service';
import { KundaiService } from '@kundai/angular';
import { FlexModule } from '@angular/flex-layout/flex';
import { IbmIconComponent } from '../../../@youpez/components/ibm-icon/ibm-icon.component';
import { LoadingModule } from 'carbon-components-angular/loading';
import { ButtonModule } from 'carbon-components-angular/button';
import { NgIf } from '@angular/common';
import { InputModule, CheckboxModule } from 'carbon-components-angular';
import { LinkModule } from 'carbon-components-angular/link';
import { AppLogoComponent } from '../../../@youpez/components/app-logo/app-logo.component';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';
import { loadScriptOnce } from 'src/app/shared/utils/load-script';

const GOOGLE_GSI_URL = 'https://accounts.google.com/gsi/client';

@Component({
  selector: 'app-auth-login',
  templateUrl: './auth-login.component.html',
  styleUrls: ['./auth-login.component.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [ExtendedModule, AppLogoComponent, LinkModule, RouterLink, FormsModule, ReactiveFormsModule, InputModule, NgIf, CheckboxModule, ButtonModule, LoadingModule, IbmIconComponent, FlexModule, TranslatePipe]
})
export class AuthLoginComponent implements OnInit, OnDestroy {

  public formGroup: UntypedFormGroup;
  waittingResponse = false;
  showPassword = false;
  private subscriptions: Subscription[] = [];

  constructor(
    protected formBuilder: UntypedFormBuilder,
    private router: Router,
    private route: ActivatedRoute,
    private _store: Store,
    private _ngxsAction: Actions,
    private _toastrService: ToastrService,
    private http: HttpClient,
    private languageUrlService: LanguageUrlService,
    private translate: TranslateService,
    private languagePreservation: LanguagePreservationService,
    private kundai: KundaiService,
    private publicConfig: PublicConfigService,
  ) {}

  ngOnInit(): void {
    // SDK Google chargé avec cette page seulement (et non plus sur tout le site),
    // dès son ouverture pour être prêt au clic.
    if (this.publicConfig.value().googleClientId) loadScriptOnce(GOOGLE_GSI_URL).catch(() => undefined);
    this.formGroup = this.formBuilder.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', Validators.required]
    });

    const successSub = this._ngxsAction.pipe(
      ofActionSuccessful(UserProfileAction.LoginUserProfile, UserProfileAction.LoginWithGoogle)
    ).subscribe(() => {
      const user = this._store.selectSnapshot(UserProfileState.selectStateUserProfile);
      if (user?._id) {
        this.kundai.identify(user._id, user.email).catch(() => {});
        this.kundai.track('login', { method: 'email', userId: user._id });
      }

      const returnUrl = this.route.snapshot.queryParams['returnUrl'];
      const reason = this.route.snapshot.queryParams['reason'];

      // Toast unique de bienvenue (le state ne l'affiche plus)
      if (reason === 'inactive' || reason === 'critical_inactive' || reason === 'token_expired') {
        this._toastrService.success(
          this.translate.instant('NOTIFICATIONS.WELCOME_LOGIN'),
          `Ndewa360° - ${this.translate.instant('COMMON.SUCCESS')}`,
          { timeOut: 6000, extendedTimeOut: 2000 }
        );
      } else {
        this._toastrService.success(
          this.translate.instant('NOTIFICATIONS.WELCOME_LOGIN'),
          'Ndewa360°',
          { timeOut: 4000, extendedTimeOut: 1000 }
        );
      }

      if (returnUrl) {
        const decodedUrl = decodeURIComponent(returnUrl);
        if (this.isValidReturnUrl(decodedUrl)) {
          this.router.navigateByUrl(decodedUrl);
        } else {
          this.redirectBasedOnUserType();
        }
      } else {
        this.redirectBasedOnUserType();
      }
    });
    this.subscriptions.push(successSub);

    const completedSub = this._ngxsAction.pipe(
      ofActionCompleted(UserProfileAction.LoginUserProfile, UserProfileAction.LoginWithGoogle)
    ).subscribe((value) => {
      this.waittingResponse = false;
    });
    this.subscriptions.push(completedSub);

    const errorSub = this._ngxsAction.pipe(
      ofActionErrored(UserProfileAction.LoginUserProfile, UserProfileAction.LoginWithGoogle)
    ).subscribe((actionCtx) => {
      this.waittingResponse = false;

      // Récupérer l'erreur depuis le store
      const lastError = this._store.selectSnapshot(UserProfileState.selectStateLastError);
      const errorCode = (actionCtx as any)?.error?.error?.code
        || (actionCtx as any)?.error?.error?.error;

      // Erreur 406 : email non confirmé ET délai dépassé → rediriger vers la page de confirmation
      const httpStatus = (actionCtx as any)?.error?.status;
      if (httpStatus === 406 || errorCode === 'EMAIL_CONFIRMATION_EXPIRED' || errorCode === 'EmailNotConfirmed') {
        const email = this.formGroup.value.email?.trim() || '';
        const currentLang = this.languageUrlService.getCurrentLanguage();
        this._toastrService.warning(
          this.translate.instant('NOTIFICATIONS.CONFIRMATION_EXPIRED'),
          'Ndewa360°',
          { timeOut: 5000 }
        );
        this.router.navigate([`/${currentLang}/auth/askto-valid-email`], {
          queryParams: { email, expired: 'true' }
        });
      }
    });
    this.subscriptions.push(errorSub);
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  onSubmit() {
    if (this.formGroup.valid) {
      this.formGroup.markAllAsTouched();
      this.waittingResponse = true;
      const email = this.formGroup.value.email.trim();
      const password = this.formGroup.value.password;
      this._store.dispatch(new UserProfileAction.LoginUserProfile(email, password));
    } else {
      this.formGroup.markAllAsTouched();
      this._toastrService.warning(this.translate.instant('VALIDATION.REQUIRED'), 'Ndewa360°');
    }
  }

  isValid(name: string) {
    const instance = this.formGroup.get(name);
    return instance.invalid && (instance.dirty || instance.touched);
  }

  goToSearchPage() {
    // Recherche sans filtre imposé (Bangangté et 100 000 FCFA étaient forcés).
    this.languagePreservation.navigateWithLanguage('/search/index');
  }

  togglePasswordVisibility() {
    this.showPassword = !this.showPassword;
  }

  async loginWithGoogle(): Promise<void> {
    const clientId = this.publicConfig.value().googleClientId;
    if (!clientId) {
      this._toastrService.error(this.translate.instant('NOTIFICATIONS.GOOGLE_NOT_CONFIGURED'), 'Ndewa360°');
      return;
    }
    try {
      await loadScriptOnce(GOOGLE_GSI_URL);
    } catch {
      this._toastrService.error(this.translate.instant('NOTIFICATIONS.GENERIC_ERROR'), 'Ndewa360°');
      return;
    }
    (window as any).google.accounts.id.initialize({
      client_id: clientId,
      callback: (response: any) => this.handleGoogleCredential(response),
      auto_select: false,
      cancel_on_tap_outside: true
    });
    (window as any).google.accounts.id.prompt();
  }

  private handleGoogleCredential(response: any): void {
    if (!response?.credential) {
      this._toastrService.error(this.translate.instant('NOTIFICATIONS.GENERIC_ERROR'), 'Ndewa360°');
      return;
    }
    this.waittingResponse = true;
    this._store.dispatch(new UserProfileAction.LoginWithGoogle(response.credential));
  }

  private redirectBasedOnUserType(): void {
    const user = this._store.selectSnapshot(UserProfileState.selectStateUserProfile);
    if (!user) {
      setTimeout(() => {
        const retryUser = this._store.selectSnapshot(UserProfileState.selectStateUserProfile);
        if (retryUser) {
          this.performRedirection(retryUser);
        } else {
          const currentLang = this.languageUrlService.getCurrentLanguage();
          this.router.navigate([`/${currentLang}/app/welcome`]);
        }
      }, 800);
      return;
    }
    this.performRedirection(user);
  }

  private performRedirection(user: any): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();

    if (this.isAdmin(user)) {
      this.router.navigate([`/${currentLang}/app/properties/home`]);
      return;
    }

    if (user.userType === 'AGENT') {
      this.redirectAgent(user);
      return;
    }

    this.router.navigate([`/${currentLang}/app/properties/home`]);
  }

  private redirectAgent(user: any): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this.http.get(`${environment.apiUrl}/agents/${user._id}`).subscribe({
      next: (response: any) => {
        const agentProfile = response?.data || response;
        if (!agentProfile || !agentProfile.isProfileCompleted) {
          this.router.navigate([`/${currentLang}/app/agent/complete-profile`]);
        } else if (agentProfile.status === 'PENDING' || agentProfile.status === 'ADMIN_REVIEW' || agentProfile.status === 'REJECTED') {
          this.router.navigate([`/${currentLang}/app/agent/pending-approval`]);
        } else if (agentProfile.status === 'APPROVED') {
          this.router.navigate([`/${currentLang}/app/properties/home`]);
        } else {
          this.router.navigate([`/${currentLang}/app/agent/complete-profile`]);
        }
      },
      error: () => {
        this.router.navigate([`/${currentLang}/app/agent/complete-profile`]);
      }
    });
  }

  private isAdmin(user: any): boolean {
    if (!user?.roles || !Array.isArray(user.roles)) return false;
    return user.roles.some((role: any) => {
      const roleName = typeof role === 'string' ? role : role?.name;
      return roleName === 'super-admin' || roleName === 'admin';
    });
  }

  private isValidReturnUrl(url: string): boolean {
    try {
      if (url.startsWith('/')) return true;
      const urlObj = new URL(url);
      return urlObj.origin === window.location.origin;
    } catch {
      return false;
    }
  }
}
