import { Component, EventEmitter, Input, Output } from '@angular/core';
import { NgFor, NgIf, NgSwitch, NgSwitchCase, NgSwitchDefault } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ConfigSetting } from '../../services/admin-configuration.service';
import { canReset, listToText } from './config-drafts';

/** Un réglage : libellé, saisie selon son type, origine de la valeur et retour à la valeur du serveur. */
@Component({
  selector: 'app-config-field',
  standalone: true,
  imports: [NgIf, NgFor, NgSwitch, NgSwitchCase, NgSwitchDefault, TranslateModule],
  templateUrl: './config-field.component.html',
  styleUrls: ['./config-field.component.scss'],
})
export class ConfigFieldComponent {
  @Input({ required: true }) setting!: ConfigSetting;
  @Input() draft: string | null | undefined;
  @Input() error: string | undefined;
  @Input() disabled = false;
  @Output() draftChange = new EventEmitter<string | null | undefined>();

  fileError = false;

  constructor(private translate: TranslateService) {}

  get id(): string { return `config-${this.setting.key}`; }
  get resetting(): boolean { return this.draft === null; }
  get resettable(): boolean { return !this.disabled && canReset(this.setting); }

  get value(): string {
    if (this.draft !== undefined && this.draft !== null) return this.draft;
    if (this.setting.secret) return '';
    const current = this.resetting ? this.setting.fallback : this.setting.value;
    return this.setting.type === 'list' ? listToText(current) : current ?? '';
  }

  get inputType(): string {
    if (this.setting.secret) return 'password';
    return { email: 'email', phone: 'tel', url: 'url' }[this.setting.type as string] || 'text';
  }

  get label(): string { return this.text(`FIELDS.${this.setting.key}.LABEL`) || this.setting.key; }
  get help(): string { return this.text(`FIELDS.${this.setting.key}.HELP`); }
  get errorText(): string {
    return this.error ? this.text(`ERRORS.${this.error}`) || this.text('ERRORS.UNKNOWN') : '';
  }

  get placeholder(): string {
    if (!this.setting.secret) return this.setting.fallback || '';
    if (this.resetting || !this.setting.defined) return this.text('SECRET_EMPTY');
    return this.setting.hint
      ? this.translate.instant('ADMIN.CONFIG.SECRET_HINT', { hint: this.setting.hint })
      : this.text('SECRET_SET');
  }

  /** Attributs lus par les lecteurs d'écran : aide, origine et erreur du champ. */
  get describedBy(): string {
    return [this.help && `${this.id}-help`, `${this.id}-source`, this.error && `${this.id}-error`].filter(Boolean).join(' ');
  }

  onInput(event: Event): void {
    this.draftChange.emit((event.target as HTMLInputElement).value);
  }

  onToggle(event: Event): void {
    this.draftChange.emit((event.target as HTMLInputElement).checked ? 'true' : 'false');
  }

  /** Fichier JSON téléchargé depuis la console Google. */
  async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.fileError = file.size > 20_000;
    if (!this.fileError) this.draftChange.emit(await file.text());
  }

  toggleReset(): void {
    this.draftChange.emit(this.resetting ? undefined : null);
  }

  private text(key: string): string {
    const full = `ADMIN.CONFIG.${key}`;
    const value = this.translate.instant(full);
    return value === full ? '' : value;
  }
}
