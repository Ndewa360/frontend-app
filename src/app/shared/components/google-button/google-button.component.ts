import { AfterViewInit, Component, ElementRef, EventEmitter, Input, NgZone, OnDestroy, Output, ViewChild } from '@angular/core';
import { NgIf } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { PublicConfigService } from '../../services/public-config/public-config.service';
import { loadScriptOnce } from '../../utils/load-script';

export const GOOGLE_GSI_URL = 'https://accounts.google.com/gsi/client';

/**
 * Bouton officiel « Continuer avec Google », qui ouvre le choix du compte à
 * chaque clic. L'ancien bouton demandait la fenêtre automatique (One Tap) :
 * Google la masque plusieurs heures, sans rien dire, à qui l'a déjà fermée.
 *
 * N'affiche rien si la connexion Google est coupée dans l'administration.
 */
@Component({
  selector: 'app-google-button',
  standalone: true,
  imports: [NgIf, TranslateModule],
  template: `
    <ng-container *ngIf="clientId">
      <div class="app-separator mt-8 mb-8">{{ (signup ? 'AUTH.OR_SIGN_UP_WITH' : 'AUTH.OR_SIGN_IN_WITH') | translate }}</div>
      <div #button class="google-button" [class.google-button--busy]="busy" [attr.aria-busy]="busy"></div>
      <p *ngIf="failed" class="text-sm" role="alert">
        {{ 'AUTH.GOOGLE_UNREACHABLE' | translate }}
        <button type="button" class="google-button__retry" (click)="render()">{{ 'AUTH.GOOGLE_RETRY' | translate }}</button>
      </p>
    </ng-container>`,
  styles: [`
    .google-button { display: flex; justify-content: center; min-height: 44px; color-scheme: light; }
    .google-button--busy { opacity: .5; pointer-events: none; }
    .google-button__retry { background: none; border: 0; padding: 4px; text-decoration: underline; cursor: pointer; color: inherit; }
  `],
})
export class GoogleButtonComponent implements AfterViewInit, OnDestroy {
  @Input() signup = false;
  @Input() busy = false;
  /** Jeton d'identité, à envoyer au serveur. */
  @Output() credential = new EventEmitter<string>();
  @ViewChild('button') button?: ElementRef<HTMLElement>;

  readonly clientId = this.publicConfig.value().google.clientId;
  failed = false;
  private languageChange?: Subscription;
  private destroyed = false;

  constructor(private publicConfig: PublicConfigService, private translate: TranslateService, private zone: NgZone) {}

  ngAfterViewInit(): void {
    if (!this.clientId || typeof window === 'undefined') return;
    this.render();
    this.languageChange = this.translate.onLangChange.subscribe(() => this.render());
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.languageChange?.unsubscribe();
  }

  async render(): Promise<void> {
    try {
      await loadScriptOnce(GOOGLE_GSI_URL);
      const host = this.button?.nativeElement;
      const google = (window as any).google?.accounts?.id;
      if (this.destroyed || !host) return;
      if (!google) throw new Error('Google Identity Services absent');
      google.initialize({
        client_id: this.clientId,
        // Appelé par le script de Google, hors d'Angular.
        callback: (response: { credential?: string }) => this.zone.run(() => {
          if (response?.credential && !this.busy) this.credential.emit(response.credential);
        }),
        auto_select: false,
        ux_mode: 'popup',
      });
      host.replaceChildren();
      google.renderButton(host, {
        type: 'standard', theme: 'outline', size: 'large', logo_alignment: 'center',
        text: this.signup ? 'signup_with' : 'continue_with',
        // Google accepte de 200 à 400 pixels.
        width: Math.min(400, Math.max(200, host.clientWidth || 320)),
        locale: this.translate.currentLang === 'en' ? 'en' : 'fr',
      });
      this.zone.run(() => (this.failed = false));
    } catch {
      if (!this.destroyed) this.zone.run(() => (this.failed = true));
    }
  }
}
