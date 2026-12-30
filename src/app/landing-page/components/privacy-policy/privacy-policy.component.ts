import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { NgFor, NgIf } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';

@Component({
  selector: 'app-privacy-policy',
  templateUrl: './privacy-policy.component.html',
  styleUrls: ['./privacy-policy.component.scss'],
  standalone: true,
  imports: [RouterLink, RouterLinkActive, NgFor, NgIf, TranslatePipe]
})
export class PrivacyPolicyComponent {
  readonly siteContact = inject(PublicConfigService).contact();
}
