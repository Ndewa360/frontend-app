import { Component, OnInit, OnDestroy, Input, Output, EventEmitter } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule } from '@angular/forms';
import { Store, Select } from '@ngxs/store';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { UserProfileState } from '../../../../shared/store/user-profile/user-profile.state';
import { UserProfileAction } from '../../../../shared/store/user-profile/user-profile.actions';
import { UserProfileModel } from '../../../../shared/store/user-profile/user-profile.model';
import { LocalizationConfigService, SupportedLanguage } from '../../../../shared/services/localization/localization-config.service';
import { TranslationService } from '../../../../shared/services/localization/translation.service';
import { appLocale } from '../../../../shared/services/localization/app-locale';
import { TranslatePipe } from '@ngx-translate/core';
import { NgFor, NgIf } from '@angular/common';
import { SelectModule } from 'carbon-components-angular';
import { IbmIconComponent } from '../../../../../@youpez/components/ibm-icon/ibm-icon.component';

@Component({
  selector: 'app-localization-settings',
  template: `
    <!-- Section Préférences de localisation intégrée -->
    <section id="section-localization" class="profile-section">
      <div class="section-header">
        <div class="section-icon">
          <youpez-ibm-icon iconName="globe" iconSize="24"></youpez-ibm-icon>
        </div>
        <div class="section-title-group">
          <h2 class="section-title">{{ 'SETTINGS.LANGUAGE_SETTINGS_TITLE' | translate }}</h2>
          <p class="section-description">{{ 'SETTINGS.LANGUAGE_SETTINGS_DESCRIPTION' | translate }}</p>
        </div>
      </div>

      <div class="section-content">
        <div class="localization-form">
          
          <!-- Sélection de langue avec aperçu -->
          <div class="language-currency-grid">
            <div class="form-field">
              <label for="preferredLanguage" class="field-label">
                <youpez-ibm-icon iconName="language" iconSize="16"></youpez-ibm-icon>
                {{ 'SETTINGS.LANGUAGE' | translate }}
              </label>
              <div class="custom-select-wrapper">
                <select
                  id="preferredLanguage"
                  [value]="getFormValue('preferredLanguage')"
                  (change)="onLanguageChange($any($event.target).value)"
                  class="field-input custom-select">
                  <option value="" disabled>{{ 'SETTINGS.SELECT_LANGUAGE_PLACEHOLDER' | translate }}</option>
                  <option
                    *ngFor="let language of supportedLanguages"
                    [value]="language.code">
                    {{ getLanguageDisplayName(language) }}
                  </option>
                </select>
                <youpez-ibm-icon iconName="chevronDown" iconSize="16" class="select-icon"></youpez-ibm-icon>
              </div>
              <div class="field-hint" *ngIf="getCurrentLanguageInfo()">
                {{ 'SETTINGS.CURRENT_LANGUAGE_INFO' | translate }}: {{ getCurrentLanguageInfo()?.nativeName }}
              </div>
            </div>

          </div>

          <p class="field-hint">{{ 'SETTINGS.FORMATS_FOLLOW_LANGUAGE' | translate }}</p>

          <!-- Aperçu des formats -->
          <div class="preview-section" *ngIf="showPreview">
            <div class="preview-header">
              <h4 class="preview-title">
                <youpez-ibm-icon iconName="view" iconSize="16"></youpez-ibm-icon>
                {{ 'SETTINGS.FORMAT_PREVIEW' | translate }}
              </h4>
              <button 
                type="button" 
                class="preview-toggle"
                (click)="togglePreview()">
                <youpez-ibm-icon iconName="view-off" iconSize="16"></youpez-ibm-icon>
              </button>
            </div>
            
            <div class="preview-grid">
              <div class="preview-item">
                <label class="preview-label">{{ 'SETTINGS.NUMBER_EXAMPLE' | translate }}</label>
                <div class="preview-value">{{ getFormattedNumberExample() }}</div>
              </div>

              <div class="preview-item">
                <label class="preview-label">{{ 'SETTINGS.CURRENCY_EXAMPLE' | translate }}</label>
                <div class="preview-value">{{ getFormattedCurrencyExample() }}</div>
              </div>

              <div class="preview-item">
                <label class="preview-label">{{ 'SETTINGS.DATE_EXAMPLE' | translate }}</label>
                <div class="preview-value">{{ getFormattedDateExample() }}</div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  `,
  styleUrls: ['./localization-settings.component.scss'],
  standalone: true,
  imports: [IbmIconComponent, SelectModule, FormsModule, NgFor, NgIf, TranslatePipe]
})
export class LocalizationSettingsComponent implements OnInit, OnDestroy {

  @Input() parentFormGroup: FormGroup;
  @Output() formChange = new EventEmitter<any>();

  @Select(UserProfileState.selectStateUserProfile) userProfile$: Observable<UserProfileModel>;

  supportedLanguages: SupportedLanguage[] = [];
  showPreview = true;

  private destroy$ = new Subject<void>();

  constructor(
    private formBuilder: FormBuilder,
    private store: Store,
    private configService: LocalizationConfigService,
    private translationService: TranslationService
  ) {
    this.loadSupportedOptions();
  }

  ngOnInit(): void {
    // Pas besoin d'initialiser un formulaire séparé
    // Le composant parent gère le formulaire
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadSupportedOptions(): void {
    this.supportedLanguages = this.configService.getSupportedLanguages();
  }

  getFormValue(controlName: string): any {
    return this.parentFormGroup?.get(controlName)?.value || '';
  }

  updateParentForm(controlName: string, value: any): void {
    if (this.parentFormGroup?.get(controlName)) {
      this.parentFormGroup.get(controlName)?.setValue(value);
      this.formChange.emit({ [controlName]: value });
    }
  }

  // Méthodes publiques pour le template
  onLanguageChange(languageCode: string): void {
    // Appliquée à l'enregistrement du profil.
    this.updateParentForm('preferredLanguage', languageCode);
  }


  togglePreview(): void {
    this.showPreview = !this.showPreview;
  }

  getLanguageDisplayName(language: SupportedLanguage): string {
    return `${language.flag} ${language.nativeName}`;
  }


  getCurrentLanguageInfo(): SupportedLanguage | undefined {
    const currentLang = this.getFormValue('preferredLanguage');
    return this.configService.getLanguageByCode(currentLang);
  }

  getFormattedNumberExample(): string {
    return (1234567.89).toLocaleString(appLocale());
  }

  getFormattedCurrencyExample(): string {
    return `${(150000).toLocaleString(appLocale())} FCFA`;
  }

  getFormattedDateExample(): string {
    return new Date().toLocaleDateString(appLocale(), {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long'
    });
  }

}
