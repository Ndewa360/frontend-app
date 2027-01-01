import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { AppLogoComponent } from '../../../components/app-logo/app-logo.component';
import { RouterLink } from '@angular/router';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';
import { currentAppLanguage } from 'src/app/shared/services/localization/app-locale';

@Component({
  selector: 'youpez-auth-welcome-screen',
  templateUrl: './auth-welcome-screen.component.html',
  styleUrls: ['./auth-welcome-screen.component.scss'],
  standalone: true,
  imports: [RouterLink, AppLogoComponent, TranslatePipe]
})
export class AuthWelcomeScreenComponent {
  readonly siteContact = inject(PublicConfigService).contact();


  get lang(): string {
    return currentAppLanguage();
  }

  getCurrentYear()
  {
    return new Date().getFullYear();
  }

}
