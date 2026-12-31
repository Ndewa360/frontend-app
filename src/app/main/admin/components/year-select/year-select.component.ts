import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { NgFor } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';

/** Année affichée par une page de l'administration ; `null` : depuis le début. */
@Component({
  selector: 'app-year-select',
  standalone: true,
  imports: [NgFor, FormsModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label>
      <span>{{ 'ADMIN.COMMON.YEAR' | translate }}</span>
      <select [ngModel]="year" (ngModelChange)="yearChange.emit($event)">
        <option [ngValue]="null">{{ 'ADMIN.COMMON.ALL_YEARS' | translate }}</option>
        <option *ngFor="let y of years" [ngValue]="y">{{ y }}</option>
      </select>
    </label>`,
  styles: [`
    label { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--adm-text-muted); }
    select {
      min-height: 40px; padding: 0 12px; border: 1px solid var(--adm-border); border-radius: 8px;
      background: var(--adm-surface); color: var(--adm-text); font-size: 14px;
    }
    select:focus-visible { outline: 2px solid var(--adm-primary); outline-offset: 1px; }
  `],
})
export class YearSelectComponent {
  @Input() years: number[] = [];
  @Input() year: number | null = null;
  @Output() yearChange = new EventEmitter<number | null>();
}
