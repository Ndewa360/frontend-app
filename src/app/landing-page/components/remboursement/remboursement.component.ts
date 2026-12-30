import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { NgFor } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';

@Component({
  selector: 'app-remboursement',
  templateUrl: './remboursement.component.html',
  styleUrls: ['./remboursement.component.scss'],
  standalone: true,
  imports: [RouterLink, RouterLinkActive, NgFor, TranslatePipe]
})
export class RemboursementComponent {
  readonly siteContact = inject(PublicConfigService).contact();
}
