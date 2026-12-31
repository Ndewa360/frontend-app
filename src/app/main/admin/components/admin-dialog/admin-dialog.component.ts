import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { NgIf } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { TranslateModule } from '@ngx-translate/core';

/**
 * Fenêtre commune de l'administration : titre, contenu qui défile, pied avec les
 * boutons (`dialogFooter`). Le clavier reste dans la fenêtre ; Échap et la croix
 * la ferment, sauf pendant un enregistrement.
 */
@Component({
  selector: 'app-admin-dialog',
  standalone: true,
  imports: [NgIf, A11yModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-dialog-overlay">
      <section class="adm-dialog" [class.adm-dialog--wide]="wide" role="dialog" aria-modal="true"
               [attr.aria-labelledby]="titleId" cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
        <header class="adm-dialog__header">
          <div>
            <h3 [id]="titleId">{{ title }}</h3>
            <p *ngIf="subtitle">{{ subtitle }}</p>
          </div>
          <button type="button" class="adm-icon-btn" (click)="requestClose()" [disabled]="busy"
                  [attr.aria-label]="'ADMIN.COMMON.CLOSE' | translate">
            <i class="fas fa-times" aria-hidden="true"></i>
          </button>
        </header>
        <div class="adm-dialog__body"><ng-content></ng-content></div>
        <footer class="adm-dialog__footer"><ng-content select="[dialogFooter]"></ng-content></footer>
      </section>
    </div>
  `,
})
export class AdminDialogComponent {
  private static seq = 0;
  readonly titleId = `adm-dialog-${++AdminDialogComponent.seq}`;

  @Input() title = '';
  @Input() subtitle = '';
  @Input() wide = false;
  @Input() busy = false;
  @Output() closed = new EventEmitter<void>();

  @HostListener('document:keydown.escape')
  requestClose(): void {
    if (!this.busy) this.closed.emit();
  }
}
