import { currentAppLanguage } from 'src/app/shared/services/localization/app-locale';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { PremiumAccessService } from 'src/app/shared/services/premium-access/premium-access.service';
import { AnonymousUserService } from 'src/app/shared/services/anonymous-user.service';
import { UserProfileState } from 'src/app/shared/store/user-profile';
import { NgIf, DatePipe } from '@angular/common';

@Component({
  selector: 'app-premium-success',
  templateUrl: './premium-success.component.html',
  styleUrls: ['./premium-success.component.scss'],
  standalone: true,
  imports: [NgIf, DatePipe, RouterLink, TranslatePipe]
})
export class PremiumSuccessComponent implements OnInit, OnDestroy {
  loading = true;
  error: string | null = null;
  accessConfirmed = false;
  expiryDate: Date | null = null;
  readonly year = new Date().getFullYear();
  readonly lang = currentAppLanguage();
  readonly price = this.premiumAccessService.getPremiumAccessPrice();

  private retryCount = 0;
  private readonly maxRetries = 5;
  private destroy$ = new Subject<void>();

  constructor(
    private translate: TranslateService,
    private route: ActivatedRoute,
    private router: Router,
    private store: Store,
    private premiumAccessService: PremiumAccessService,
    private anonymousUserService: AnonymousUserService
  ) {}

  ngOnInit(): void {
    this.verifyAccess();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  verifyAccess(): void {
    this.loading = true;
    this.error = null;

    const profile = this.store.selectSnapshot(UserProfileState.selectStateUserProfile);
    const params = this.route.snapshot.queryParams;
    const userId = profile?._id || params['visitorId'] || this.anonymousUserService.getVisitorId();

    this.premiumAccessService.checkAnyActiveAccess(userId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.loading = false;
          if (res.data.hasAccess) {
            this.accessConfirmed = true;
            // Échéance réelle de l'accès, et non « maintenant + 1 jour »
            const expiry = res.data.access?.expiryDate;
            this.expiryDate = expiry ? new Date(expiry) : null;
            // NE PAS dispatcher Reset() ici — le store sera mis à jour
            // par handlePremiumReturn dans UnitDetailDialogComponent
          } else if (this.retryCount < this.maxRetries) {
            // Le webhook backend n'a peut-être pas encore traité le paiement
            this.retryCount++;
            setTimeout(() => this.verifyAccess(), 3000);
          } else {
            this.error = this.translate.instant('APP_ERRORS.ACCESS_UNCONFIRMED');
          }
        },
        error: () => {
          this.loading = false;
          this.error = this.translate.instant('APP_ERRORS.ACCESS_CHECK');
        }
      });
  }

  /**
   * Redirige vers l'unité qui était ouverte avant le paiement.
   * Tous les params nécessaires (unit, ownerId, visitorId) sont dans l'URL courante.
   */
  viewOwnerInfo(): void {
    const lang = window.location.pathname.split('/')[1] || 'fr';
    const params = this.route.snapshot.queryParams;

    const queryParams: Record<string, string> = {};
    if (params['unit']) queryParams['unit'] = params['unit'];
    if (params['ownerId']) {
      queryParams['premium'] = 'success';
      queryParams['ownerId'] = params['ownerId'];
    }
    if (params['visitorId']) queryParams['visitorId'] = params['visitorId'];

    this.router.navigate([`/${lang}/search/index`], { queryParams });
  }

  backToSearch(): void {
    const lang = window.location.pathname.split('/')[1] || 'fr';
    this.router.navigate([`/${lang}/search/index`]);
  }

  formatAmount(amount: number): string {
    return this.premiumAccessService.formatAmount(amount);
  }
}
