import { DatePipe, DecimalPipe, NgIf } from '@angular/common';
import { Component, Input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { LocationModel } from 'src/app/shared/store';
import { upcomingRentChange } from 'src/app/shared/utils/lease-rent';

/** « Nouveau loyer de X FCFA à partir de … » : changement de prix prévu sur un bail en cours. */
@Component({
  selector: 'app-upcoming-rent',
  standalone: true,
  imports: [NgIf, DatePipe, DecimalPipe, TranslatePipe],
  template: `
    <p *ngIf="change" class="text-xs text-orange-600 mt-1">
      {{ 'UNIT_MANAGEMENT.UPCOMING_RENT' | translate:{
        price: change.price | number:'1.0-0',
        month: change.from | date:'MMMM y'
      } }}
    </p>
  `
})
export class UpcomingRentComponent {
  change: { price: number; from: Date } | null = null;

  @Input() set lease(lease: LocationModel | null | undefined) {
    const next = lease && !lease.endedAt ? upcomingRentChange(lease) : null;
    const [year, month] = next ? next.fromMonth.split('-').map(Number) : [];
    this.change = next ? { price: next.price, from: new Date(year, month - 1, 1) } : null;
  }
}
