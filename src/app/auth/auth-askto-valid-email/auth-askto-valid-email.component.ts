import { Component, OnInit, OnDestroy, Inject, PLATFORM_ID } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { environment } from 'src/environments/environment';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { IbmIconComponent } from '../../../@youpez/components/ibm-icon/ibm-icon.component';
import { ButtonModule } from 'carbon-components-angular/button';
import { FlexModule } from '@angular/flex-layout/flex';
import { NgIf, isPlatformBrowser } from '@angular/common';
import { AppLogoComponent } from '../../../@youpez/components/app-logo/app-logo.component';
import { ExtendedModule } from '@angular/flex-layout/extended';

@Component({
  selector: 'auth-askto-valid-email',
  templateUrl: './auth-askto-valid-email.component.html',
  styleUrls: ['./auth-askto-valid-email.component.css'],
  standalone: true,
  imports: [FormsModule, ExtendedModule, AppLogoComponent, NgIf, FlexModule, ButtonModule, RouterLink, IbmIconComponent, TranslatePipe]
})
export class AuthAsktoValidEmailComponent implements OnInit, OnDestroy {

  userEmail = '';
  /** Connexion faite avec le numéro : l'adresse à confirmer est demandée ici. */
  askEmail = false;
  isExpired = false;
  resending = false;
  resendSuccess = false;
  currentLang = 'fr';

  // [ngClass.lt-sm] => [class.app-timeline__time--collapse]="ltSm" (matchMedia natif).
  // L'API ngClass legacy de flex-layout crashe sur Angular 17 (addClass absente).
  public ltSm = false;
  private mqlLtSm?: MediaQueryList;
  private readonly onLtSmChange = (e: MediaQueryListEvent) => { this.ltSm = e.matches; };

  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    private toastr: ToastrService,
    private translate: TranslateService,
    private languageUrlService: LanguageUrlService,
    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      const mql = window.matchMedia('(max-width: 599.98px)');
      this.ltSm = mql.matches;
      mql.addEventListener('change', this.onLtSmChange);
      this.mqlLtSm = mql;
    }
    this.currentLang = this.languageUrlService.getCurrentLanguage();
    this.userEmail = this.route.snapshot.queryParams['email'] || '';
    this.askEmail = !this.userEmail;
    this.isExpired = this.route.snapshot.queryParams['expired'] === 'true';
  }

  ngOnDestroy(): void {
    this.mqlLtSm?.removeEventListener('change', this.onLtSmChange);
  }

  resendEmail(): void {
    this.userEmail = this.userEmail.trim();
    if (!this.userEmail || this.resending) return;
    this.resending = true;
    this.resendSuccess = false;

    this.http
      .post(`${environment.apiUrl}/email/send-confirmation`, { email: this.userEmail })
      .subscribe({
        next: () => {
          this.resending = false;
          this.resendSuccess = true;
          this.toastr.success(
            this.translate.instant('NOTIFICATIONS.EMAIL_SENT_SUCCESS'),
            'Ndewa360°',
            { timeOut: 6000 }
          );
        },
        error: () => {
          this.resending = false;
          this.toastr.error(
            this.translate.instant('NOTIFICATIONS.GENERIC_ERROR_RETRY'),
            'Ndewa360°'
          );
        }
      });
  }
}
