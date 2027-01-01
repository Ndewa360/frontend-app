import { Component, Input } from '@angular/core';
import { DatePipe, NgIf } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Store } from '@ngxs/store';
import { ToastrService } from 'ngx-toastr';
import { finalize } from 'rxjs/operators';
import { LocationAction, LocationModel } from 'src/app/shared/store';

/** Fin de bail programmée : rappel de la date et annulation tant qu'elle n'est pas atteinte. */
@Component({
  selector: 'app-scheduled-lease-end',
  standalone: true,
  imports: [NgIf, DatePipe, TranslatePipe],
  template: `
    <div class="sle" *ngIf="lease?.scheduledEndAt && !lease?.endedAt">
      <span>{{ 'CONTRACT_TERMINATION.SCHEDULED.LABEL' | translate:{ date: (lease!.scheduledEndAt | date:'longDate') } }}</span>
      <button type="button" *ngIf="canCancel" [disabled]="busy" (click)="cancel()">
        {{ 'CONTRACT_TERMINATION.SCHEDULED.CANCEL' | translate }}
      </button>
    </div>
  `,
  styles: [`
    .sle { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px;
      margin: 0 0 16px; padding: 12px 16px; border: 1px solid #fcd34d; border-radius: 8px;
      background: #fffbeb; color: #78350f; font-size: .875rem; }
    button { min-height: 40px; padding: 0 14px; border: 1px solid #b45309; border-radius: 6px;
      background: #fff; color: #92400e; font-weight: 600; cursor: pointer; }
    button:disabled { opacity: .6; cursor: default; }
  `],
})
export class ScheduledLeaseEndComponent {
  @Input() lease: LocationModel | null | undefined;
  @Input() canCancel = false;
  busy = false;

  constructor(private store: Store, private toastr: ToastrService, private translate: TranslateService) {}

  cancel(): void {
    if (this.busy || !this.lease?._id) return;
    this.busy = true;
    this.store.dispatch(new LocationAction.CancelScheduledEnd(this.lease._id))
      .pipe(finalize(() => (this.busy = false)))
      .subscribe({
        next: () => this.toastr.success(this.translate.instant('CONTRACT_TERMINATION.SCHEDULED.CANCELLED'), 'Ndewa360°'),
        error: () => undefined, // message du serveur déjà affiché
      });
  }
}
