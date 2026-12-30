import { Component, OnInit, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { AppLogoComponent } from '../../../components/app-logo/app-logo.component';
import { RouterLink } from '@angular/router';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';

@Component({
  selector: 'youpez-auth-welcome-screen',
  templateUrl: './auth-welcome-screen.component.html',
  styleUrls: ['./auth-welcome-screen.component.scss'],
  standalone: true,
  imports: [RouterLink, AppLogoComponent, TranslatePipe]
})
export class AuthWelcomeScreenComponent implements OnInit {
  readonly siteContact = inject(PublicConfigService).contact();


  constructor() { }

  ngOnInit(): void {
  }

  getCurrentYear()
  {
    return new Date().getFullYear();
  }

}
