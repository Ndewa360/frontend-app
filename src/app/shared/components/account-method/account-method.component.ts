import { Component, EventEmitter, Input, Output } from '@angular/core';
import { NgIf } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { PublicConfigService } from '../../services/public-config/public-config.service';

/** Choix de l'identifiant du compte : adresse e-mail ou numéro (code WhatsApp). Masqué si l'envoi de codes est indisponible. */
@Component({
  selector: 'app-account-method',
  standalone: true,
  imports: [NgIf, TranslatePipe],
  template: `
    <fieldset class="account-method" *ngIf="config.value().phoneAuth">
      <legend>{{ 'PHONE_AUTH.METHOD' | translate }}</legend>
      <div class="account-method__choices">
        <label [class.is-active]="!phone">
          <input type="radio" name="account-method" [checked]="!phone" (change)="phoneChange.emit(false)">
          <i class="fas fa-envelope" aria-hidden="true"></i> {{ 'PHONE_AUTH.BY_EMAIL' | translate }}
        </label>
        <label [class.is-active]="phone">
          <input type="radio" name="account-method" [checked]="phone" (change)="phoneChange.emit(true)">
          <i class="fab fa-whatsapp" aria-hidden="true"></i> {{ 'PHONE_AUTH.BY_PHONE' | translate }}
        </label>
      </div>
      <p>{{ (phone ? 'PHONE_AUTH.BY_PHONE_HELP' : 'PHONE_AUTH.BY_EMAIL_HELP') | translate }}</p>
    </fieldset>
  `,
  styleUrls: ['./account-method.component.scss'],
})
export class AccountMethodComponent {
  @Input() phone = false;
  @Output() phoneChange = new EventEmitter<boolean>();

  constructor(readonly config: PublicConfigService) {}
}
