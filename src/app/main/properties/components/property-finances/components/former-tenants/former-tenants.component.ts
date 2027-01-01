import { Component, Input } from '@angular/core';
import { DecimalPipe, NgFor, NgIf } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { FormerTenantDebt } from 'src/app/shared/store/statistic-data/statistic.model';
import { formatDay } from 'src/app/shared/utils/local-date';

/** Locataires partis en laissant une dette : elle reste visible après la relocation de l'unité. */
@Component({
  selector: 'app-former-tenants',
  standalone: true,
  imports: [NgIf, NgFor, DecimalPipe, TranslatePipe],
  template: `
    <section class="ft" *ngIf="tenants?.length">
      <h3>{{ 'FORMER_TENANTS.TITLE' | translate }}</h3>
      <p>{{ 'FORMER_TENANTS.TEXT' | translate:{ total: (total | number:'1.0-0') } }}</p>
      <ul>
        <li *ngFor="let t of tenants">
          <div>
            <strong>{{ t.tenant.fullName || ('FORMER_TENANTS.UNKNOWN' | translate) }}</strong>
            <small>{{ t.room.code }} · {{ day(t.startedAt) }} – {{ day(t.endedAt) }}<ng-container *ngIf="t.tenant.phoneNumber"> · <a [href]="'tel:' + t.tenant.phoneNumber">{{ t.tenant.phoneNumber }}</a></ng-container></small>
          </div>
          <span>{{ t.debtAmount | number:'1.0-0' }} FCFA</span>
        </li>
      </ul>
    </section>
  `,
  styles: [`
    .ft { margin: 0 0 24px; padding: 16px 20px; border: 1px solid #fecaca; border-radius: 12px; background: #fff; }
    h3 { margin: 0 0 4px; font-size: 1rem; font-weight: 700; color: #991b1b; }
    p { margin: 0 0 12px; font-size: .875rem; color: #4b5563; }
    ul { list-style: none; margin: 0; padding: 0; }
    li { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 16px; padding: 10px 0; border-top: 1px solid #f3f4f6; }
    small { display: block; color: #6b7280; }
    a { color: inherit; text-decoration: underline; }
    span { font-weight: 700; color: #b91c1c; white-space: nowrap; }
  `],
})
export class FormerTenantsComponent {
  @Input() tenants: FormerTenantDebt[] | null | undefined;
  readonly day = formatDay;

  get total(): number {
    return (this.tenants ?? []).reduce((sum, t) => sum + (t.debtAmount || 0), 0);
  }
}
