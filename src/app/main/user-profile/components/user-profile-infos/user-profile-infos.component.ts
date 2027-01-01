import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { Component, ViewEncapsulation, ViewChild, ElementRef, OnInit, OnDestroy, Input, Output, EventEmitter, HostListener } from '@angular/core';
import { SettingsService } from 'src/@youpez/services/settings.service';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Store, Actions, ofActionSuccessful, ofActionCompleted, ofActionErrored, Select } from '@ngxs/store';
import { Observable, Subject } from 'rxjs';
import { takeUntil, filter } from 'rxjs/operators';
import {
  LocataireModel,
  UserProfileAction,
  UserProfileModel,
  UserProfileState
} from 'src/app/shared/store';
import {
  UploadFilesAction,
  UploadFilesState,
  FileUploadContentType,
  ContentUploadRoomType
} from 'src/app/shared/store/files-upload';
import { FormUtils } from 'src/app/shared/utils';
import { ToastrService } from 'ngx-toastr';
import { UserBreachReportService } from 'src/app/shared/services/user-breach-report.service';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AgentContactDisplaySettingsComponent } from '../agent-contact-display/agent-contact-display.component';
import { GoogleAnalyticsService } from 'src/app/shared/services/google-analytics.service';
import { LocalizationSettingsComponent } from './localization-settings.component';
import { SelectModule } from 'carbon-components-angular';
import { NgIf } from '@angular/common';
import { IbmIconComponent } from '../../../../../@youpez/components/ibm-icon/ibm-icon.component';
import { AccountAccessComponent } from '../account-access/account-access.component';
import { ConfirmDeleteComponent } from 'src/app/shared/components/confirm-delete/confirm-delete.component';

const COOKIE_KEY = 'ndewa_cookie_consent';

/** Le serveur enregistre « true » / « false » en texte : « false » était lu comme vrai. */
function isTwelveHour(user: UserProfileModel | null): boolean {
  return String(user?.isEnglishTimeFormat) === 'true';
}

@Component({
  selector: 'user-profile-infos',
  templateUrl: './user-profile-infos.component.html',
  styleUrls: ['./user-profile-infos.component.css', './phone-input.scss'],
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, IbmIconComponent, NgIf, SelectModule, LocalizationSettingsComponent, AgentContactDisplaySettingsComponent, TranslatePipe, ConfirmDeleteComponent, AccountAccessComponent]
})
export class UserProfileInfosComponent implements OnInit, OnDestroy {
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;

  @Select(UserProfileState.selectStateUserProfile) userProfile$: Observable<UserProfileModel>;
  @Select(UserProfileState.selectStateSavedLoading) profileStateSavedLoading$: Observable<boolean>;
  @Select(UploadFilesState.selectStateUploadedFiles) uploadFiles$: Observable<{name:string,state:any}[]>;

  // Propriétés pour la navigation par sections
  @Input() activeSection?: string;
  @Output() sectionChange = new EventEmitter<string>();

  // Propriétés du composant
  userProfile: UserProfileModel = null;
  public formGroup: FormGroup;
  waittingResponse = false;

  // Propriétés pour l'upload de photo
  isUploadingPhoto = false;
  uploadProgress = 0;
  defaultAvatarUrl = 'assets/img/avatar/avatarinit.png';

  // Propriétés pour la section données & cookies
  cookieConsent: string | null = null;
  isExportingData = false;
  isDeletingAccount = false;
  /** Page publique, dans la langue affichée. */
  get privacyPolicyUrl(): string { return `/${this.translate.currentLang || 'fr'}/home/privacy-policy`; }
  deleteConfirmText = '';
  showDeleteConfirm = false;



  // Propriétés pour le signalement de problème
  showReportForm = false;
  reportDescription = '';
  isSendingReport = false;

  private destroy$ = new Subject<void>();
  
  constructor(private languageUrl: LanguageUrlService, 
    private settingsService: SettingsService,
      protected formBuilder: FormBuilder,
      private _store: Store,
      private _ngxsAction: Actions,
      private _activatedRoute: ActivatedRoute,
      private toastr: ToastrService,
      private breachReportService: UserBreachReportService,
      private translate: TranslateService,
      private googleAnalytics: GoogleAnalyticsService
  ) { }
  
  ngOnInit(): void {
    // Initialiser le formulaire d'abord
    this.initializeForm();

    // Aperçu immédiat du thème choisi (appliqué et mémorisé sur l'appareil ;
    // enregistré sur le compte à la validation du formulaire).
    this.formGroup.get('theme')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((theme) => this.settingsService.setThemePreference(theme));
    
    // Charger le profil utilisateur
    this._store.dispatch(new UserProfileAction.FetchUserProfile());

    // Charger le consentement cookies
    this.cookieConsent = localStorage.getItem(COOKIE_KEY);

    // S'abonner aux changements du profil
    this.userProfile$
      .pipe(takeUntil(this.destroy$))
      .subscribe((value) => {
        this.userProfile = value;
        if (this.formGroup) {
          this.updateFormWithUserData();
        }
      });

    // Écouter les actions de mise à jour du profil
    this.setupActionListeners();

    // Écouter les uploads de fichiers
    this.setupUploadListeners();
  }

  ngOnDestroy(): void {
    // Avertir l'utilisateur s'il y a des changements non sauvegardés
    if (this.hasUnsavedChanges()) {
      // Note: Dans un vrai projet, on pourrait utiliser un guard pour empêcher la navigation
    }
    
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeForm(): void {
    this.formGroup = this.formBuilder.group({
      // Informations personnelles
      name: [this.userProfile?.name || '', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      phoneNumber: [this.userProfile?.phoneNumber || ''],
      bio: [this.userProfile?.bio || '', [Validators.maxLength(500)]],

      // Localisation
      location: [this.userProfile?.location || ''],
      address: [this.userProfile?.address || '', [Validators.maxLength(200)]],
      cniNumber: [this.userProfile?.cniNumber || '', [Validators.maxLength(50)]],
      country: [this.userProfile?.country || 'Cameroun'],

      // Contacts supplémentaires
      whatsappContact: [this.userProfile?.whatsappContact || ''],
      skype: [this.userProfile?.skype || '', [Validators.maxLength(50)]],
      websiteLink: [this.userProfile?.websiteLink || '', [Validators.pattern('^\\s*(https?:\\/\\/)?[^\\s/]+\\.[^\\s]+\\s*$')]],

      // Préférences de localisation
      preferredLanguage: [this.userProfile?.preferredLanguage || 'fr'],
      preferredCurrency: [this.userProfile?.preferredCurrency || 'XAF'],
      timezone: [this.userProfile?.timezone || 'Africa/Douala'],
      dateFormat: [this.userProfile?.dateFormat || 'DD/MM/YYYY'],
      numberFormat: [this.userProfile?.numberFormat || 'fr-FR'],

      // Préférences d'affichage
      theme: [this.userProfile?.theme || 'light'],  // 'auto' | 'light' | 'dark'
      isEnglishTimeFormat: [isTwelveHour(this.userProfile)],
      
      // Codes pays pour les téléphones
      phoneCountryCode: ['+237'],
      whatsappCountryCode: ['+237']
    });
  }

  private updateFormWithUserData(): void {
    if (this.userProfile && this.formGroup) {
      // Séparer l'indicatif du numéro pour l'affichage
      const phoneData = this.parsePhoneNumber(this.userProfile.phoneNumber || '');
      const whatsappData = this.parsePhoneNumber(this.userProfile.whatsappContact || '');
      
      // Pas besoin de selectedCountryCode, on utilise le FormGroup directement
      
      this.formGroup.patchValue({
        // Informations personnelles
        name: this.userProfile.name || '',
        phoneNumber: phoneData.number,
        // Sans cela, un numéro étranger repartait avec l'indicatif du Cameroun.
        phoneCountryCode: phoneData.countryCode,
        whatsappCountryCode: whatsappData.countryCode,
        bio: this.userProfile.bio || '',

        // Localisation
        location: this.userProfile.location || '',
        address: this.userProfile.address || '',
        cniNumber: this.userProfile.cniNumber || '',
        country: this.userProfile.country || 'Cameroun',

        // Contacts supplémentaires
        whatsappContact: whatsappData.number,
        skype: this.userProfile.skype || '',
        websiteLink: this.userProfile.websiteLink || '',

        // Préférences de localisation
        preferredLanguage: this.userProfile.preferredLanguage || 'fr',
        preferredCurrency: this.userProfile.preferredCurrency || 'XAF',
        timezone: this.userProfile.timezone || 'Africa/Douala',
        dateFormat: this.userProfile.dateFormat || 'DD/MM/YYYY',
        numberFormat: this.userProfile.numberFormat || 'fr-FR',

        // Préférences d'affichage
        theme: this.userProfile.theme || 'light',
        isEnglishTimeFormat: isTwelveHour(this.userProfile)
      });
    }
  }

  private setupActionListeners(): void {
    this._ngxsAction
      .pipe(
        ofActionSuccessful(UserProfileAction.UpdateUserProfile),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        this.waittingResponse = false;
        // Langue choisie : l'adresse (/fr, /en) et l'affichage la suivent.
        this.languageUrl.changeLanguage(this.formGroup.get('preferredLanguage')?.value);
      });

    this._ngxsAction
      .pipe(
        ofActionErrored(UserProfileAction.UpdateUserProfile),
        takeUntil(this.destroy$)
      )
      .subscribe(() => {
        this.waittingResponse = false;
      });
  }

  private setupUploadListeners(): void {
    this.uploadFiles$
      .pipe(
        takeUntil(this.destroy$),
        filter(files => files && files.length > 0)
      )
      .subscribe(files => {
        // Chercher le fichier en cours d'upload pour cet utilisateur
        const userFile = files.find(f => f.state && f.state.data && f.state.data.data);
        if (userFile) {
          this.handleUploadProgress(userFile);
        }
      });
  }

  // Méthodes pour la gestion de l'upload de photos
  triggerPhotoUpload(): void {
    if (this.isUploadingPhoto) return;
    this.fileInput.nativeElement.click();
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.validateAndUploadPhoto(file);
    }
  }

  private validateAndUploadPhoto(file: File): void {
    // Validation du fichier
    const maxSize = 5 * 1024 * 1024; // 5MB
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];

    if (!allowedTypes.includes(file.type)) {
      this.toastr.error(this.translate.instant('USER_PROFILE.PHOTO_INVALID_FORMAT'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    if (file.size > maxSize) {
      this.toastr.error(this.translate.instant('USER_PROFILE.PHOTO_TOO_LARGE'), this.translate.instant('COMMON.ERROR'));
      return;
    }

    // Démarrer l'upload
    this.uploadPhoto(file);
  }

  private uploadPhoto(file: File): void {
    this.isUploadingPhoto = true;
    this.uploadProgress = 0;

    // Dispatch l'action d'upload avec le bon modèle
    this._store.dispatch(new UploadFilesAction.UploadFiles({
      file,
      contentID: this.userProfile._id,
      contentType: FileUploadContentType.FOR_USER_FILE,
      contentRoomType: ContentUploadRoomType.FOR_ROOM // Requis par le modèle même si pas utilisé pour les users
    }));
  }

  private handleUploadProgress(uploadFile: any): void {
    const state = uploadFile.state;

    if (state?.state === 'UPLOADING') {
      this.uploadProgress = state.progress || 0;
    } else if (state?.state === 'DONE' && state.data?.data) {
      this.uploadProgress = 100;
      this.isUploadingPhoto = false;

      // Le backend retourne l'utilisateur mis à jour avec la nouvelle photo
      const updatedUser = state.data.data;

      // Mettre à jour le store avec les nouvelles données utilisateur
      this._store.dispatch(new UserProfileAction.SetUserProfile(updatedUser));
      this.toastr.success(this.translate.instant('USER_PROFILE.PHOTO_UPLOAD_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));

      // Nettoyer les fichiers uploadés
      this._store.dispatch(new UploadFilesAction.ResetFileUploaded());
    } else if (state?.state === 'ERROR') {
      this.isUploadingPhoto = false;
      this.uploadProgress = 0;
      this.toastr.error(this.translate.instant('USER_PROFILE.PHOTO_UPLOAD_ERROR'), this.translate.instant('COMMON.ERROR'));
    }
  }

  getProfilePhotoUrl(): string {
    if (this.userProfile?.profilePicture && this.userProfile.profilePicture.trim() !== '') {
      return this.userProfile.profilePicture;
    }
    return this.defaultAvatarUrl;
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = this.defaultAvatarUrl;
  }

  // Méthodes pour la validation du formulaire
  isValid(name: string): boolean {
    const instance = this.formGroup.get(name);
    return instance ? instance.invalid && (instance.dirty || instance.touched) : false;
  }

  getFieldError(fieldName: string): string {
    const field = this.formGroup.get(fieldName);
    if (field?.errors && (field.dirty || field.touched)) {
      if (field.errors['required']) return `${this.translate.instant(`PROFILE.FIELDS.${  this.labelKeyFor(fieldName)}`)} ${this.translate.instant('PROFILE.ERRORS.REQUIRED')}`;
      if (field.errors['minlength']) return this.translate.instant('PROFILE.ERRORS.MIN_LENGTH', { count: field.errors['minlength'].requiredLength });
      if (field.errors['maxlength']) return this.translate.instant('PROFILE.ERRORS.MAX_LENGTH', { count: field.errors['maxlength'].requiredLength });
      if (field.errors['validatePhoneNumber']) {
        return this.translate.instant('PROFILE.ERRORS.PHONE_INVALID');
      }
      if (field.errors['pattern']) {
        if (fieldName === 'websiteLink') {
          return this.translate.instant('PROFILE.ERRORS.URL_INVALID');
        }
        return this.translate.instant('PROFILE.ERRORS.FORMAT_INVALID');
      }
    }
    return '';
  }

  private labelKeyFor(fieldName: string): string {
    const map: {[key: string]: string} = {
      name: 'FULL_NAME',
      phoneNumber: 'PHONE',
      bio: 'BIO',
      whatsappContact: 'WHATSAPP',
      skype: 'SKYPE',
      websiteLink: 'WEBSITE',
      location: 'CITY',
      address: 'ADDRESS',
      cniNumber: 'ID_NUMBER',
      country: 'COUNTRY'
    };
    return map[fieldName] || 'FULL_NAME';
  }

  onSubmitUpdateUserInfos(): void {
    this.formGroup.markAllAsTouched();
    
    if (this.formGroup.invalid) {
      this.toastr.warning(this.translate.instant('USER_PROFILE.FORM_ERRORS'), this.translate.instant('USER_PROFILE.INVALID_FORM'));
      this.scrollToFirstError();
      return;
    }

    this.waittingResponse = true;
    const formData = this.prepareFormData();
    this._store.dispatch(new UserProfileAction.UpdateUserProfile(formData, this.userProfile._id));
  }

  private prepareFormData(): any {
    const rawData = this.formGroup.value;
    
    // Séparer les données utilisateur des paramètres
    const userData = {
      // Informations personnelles
      name: rawData.name?.trim() || '',
      // Compte par numéro : son identifiant se change avec un code, dans « Connexion et WhatsApp ».
      phoneNumber: this.isPhoneAccount() ? undefined : rawData.phoneNumber ? `${rawData.phoneCountryCode}${rawData.phoneNumber.replace(/[\s\-\(\)]/g, '')}` : '',
      bio: rawData.bio?.trim() || '',
      location: rawData.location?.trim() || '',
      address: rawData.address?.trim() || '',
      cniNumber: rawData.cniNumber?.trim() || '',
      country: rawData.country?.trim() || '',
      whatsappContact: rawData.whatsappContact ? `${rawData.whatsappCountryCode}${rawData.whatsappContact.replace(/[\s\-\(\)]/g, '')}` : '',
      skype: rawData.skype?.trim() || '',
      websiteLink: rawData.websiteLink?.trim() || '',
      
      // Préférences de localisation (directement dans le user schema)
      preferredLanguage: rawData.preferredLanguage || 'fr',
      preferredCurrency: rawData.preferredCurrency || 'XAF',
      timezone: rawData.timezone || 'Africa/Douala',
      dateFormat: rawData.dateFormat || 'DD/MM/YYYY',
      numberFormat: rawData.numberFormat || 'fr-FR',
      theme: rawData.theme || 'light',
      isEnglishTimeFormat: rawData.isEnglishTimeFormat ? 'true' : 'false'
    };

    if (userData.phoneNumber === undefined) delete userData.phoneNumber;
    return FormUtils.emptyToNull(userData);
  }

  private scrollToFirstError(): void {
    const firstErrorField = document.querySelector('.field-input.error');
    if (firstErrorField) {
      firstErrorField.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (firstErrorField as HTMLElement).focus();
    }
  }

  // Méthode pour gérer les changements de localisation
  onLocalizationChange(changes: any): void {
  }

  /** Compte sans adresse e-mail, identifié par son numéro. */
  isPhoneAccount(): boolean {
    return this.userProfile?.loginMethod === 'phone';
  }

  // Vérifie si l'utilisateur est un agent pour afficher la section dédiée
  isAgent(): boolean {
    return this.userProfile?.userType === 'AGENT';
  }

  // --- Cookies ---
  getCookieConsentLabel(): string {
    if (this.cookieConsent === 'accepted') return this.translate.instant('PROFILE.PRIVACY.ACCEPTED');
    if (this.cookieConsent === 'declined') return this.translate.instant('PROFILE.PRIVACY.DECLINED');
    return this.translate.instant('PROFILE.PRIVACY.UNDEFINED');
  }

  acceptCookies(): void {
    this.cookieConsent = 'accepted';
    this.googleAnalytics.accept();
    this.toastr.success(this.translate.instant('USER_PROFILE.COOKIES_ACCEPTED'), 'Ndewa360°');
  }

  declineCookies(): void {
    this.cookieConsent = 'declined';
    this.googleAnalytics.decline();
    this.toastr.info(this.translate.instant('USER_PROFILE.COOKIES_DECLINED'), 'Ndewa360°');
  }

  // --- Export données ---
  exportData(): void {
    this.isExportingData = true;
    this._store.dispatch(new UserProfileAction.ExportData()).subscribe({
      complete: () => { this.isExportingData = false; },
      error: () => { this.isExportingData = false; }
    });
  }

  // --- Suppression compte ---
  toggleDeleteConfirm(): void {
    this.showDeleteConfirm = !this.showDeleteConfirm;
    this.deleteConfirmText = '';
  }

  canConfirmDelete(): boolean {
    const confirmWord = this.translate.instant('USER_PROFILE.DELETE_CONFIRM_WORD');
    return this.deleteConfirmText?.toUpperCase() === confirmWord.toUpperCase();
  }

  /** Mot de confirmation déjà vérifié par la fenêtre commune. */
  onConfirmDeleteAccount(): void {
    this.deleteConfirmText = this.translate.instant('USER_PROFILE.DELETE_CONFIRM_WORD');
    this.confirmDeleteAccount();
  }

  confirmDeleteAccount(): void {
    if (!this.canConfirmDelete() || !this.userProfile?._id) return;
    this.isDeletingAccount = true;
    // Suppression refusée (solde restant, retrait en attente…) : le bouton redevient utilisable.
    this._store.dispatch(new UserProfileAction.DeleteAccount(this.userProfile._id)).subscribe({
      complete: () => { this.isDeletingAccount = false; },
      error: () => { this.isDeletingAccount = false; }
    });
  }

  // --- Signalement problème de sécurité ---
  /** Ouverture demandée depuis le menu du profil (« Signaler un problème »). */
  @HostListener('window:ndewa-open-report')
  openReportForm(): void {
    this.showReportForm = true;
    setTimeout(() => (document.querySelector('#section-report textarea') as HTMLTextAreaElement | null)?.focus(), 350);
  }

  submitReport(): void {
    if (this.reportDescription.trim().length < 20) {
      this.toastr.warning(this.translate.instant('USER_PROFILE.REPORT_DESCRIPTION_TOO_SHORT'), this.translate.instant('USER_PROFILE.REPORT'));
      return;
    }
    this.isSendingReport = true;
    this.breachReportService.report(this.reportDescription.trim()).subscribe({
      next: () => {
        this.toastr.success(this.translate.instant('USER_PROFILE.REPORT_SENT'), this.translate.instant('USER_PROFILE.REPORT_SENT_TITLE'));
        this.showReportForm = false;
        this.reportDescription = '';
        this.isSendingReport = false;
      },
      error: () => {
        this.toastr.error(this.translate.instant('USER_PROFILE.REPORT_ERROR'), this.translate.instant('COMMON.ERROR'));
        this.isSendingReport = false;
      }
    });
  }

  // Méthode pour réinitialiser le formulaire
  resetForm(): void {
    if (this.userProfile) {
      this.updateFormWithUserData();
      this.formGroup.markAsUntouched();
      this.formGroup.markAsPristine();
      this.toastr.info(this.translate.instant('USER_PROFILE.FORM_RESET'), this.translate.instant('COMMON.INFO'));
    }
  }

  // Méthode pour vérifier si le formulaire a été modifié
  hasUnsavedChanges(): boolean {
    return this.formGroup.dirty && !this.waittingResponse;
  }

  getPhonePlaceholder(): string {
    const placeholders: {[key: string]: string} = {
      '+237': '6 XX XX XX XX',
      '+33': '6 XX XX XX XX',
      '+1': '(XXX) XXX-XXXX',
      '+44': '7XXX XXXXXX',
      '+49': 'XXX XXXXXXX'
    };
    const countryCode = this.formGroup?.get('phoneCountryCode')?.value || '+237';
    return placeholders[countryCode] || this.translate.instant('PROFILE_MENU.PHONE_NUMBER');
  }

  getWhatsappPlaceholder(): string {
    const placeholders: {[key: string]: string} = {
      '+237': '6 XX XX XX XX',
      '+33': '6 XX XX XX XX',
      '+1': '(XXX) XXX-XXXX',
      '+44': '7XXX XXXXXX',
      '+49': 'XXX XXXXXXX'
    };
    const countryCode = this.formGroup?.get('whatsappCountryCode')?.value || '+237';
    return placeholders[countryCode] || this.translate.instant('PROFILE_MENU.WHATSAPP_NUMBER');
  }

  private parsePhoneNumber(fullNumber: string): {countryCode: string, number: string} {
    if (!fullNumber) return {countryCode: '+237', number: ''};
    
    // Nettoyer le numéro (supprimer espaces, tirets, etc.)
    const cleanNumber = fullNumber.replace(/[\s\-\(\)]/g, '');
    
    const countryCodes = ['+237', '+33', '+1', '+44', '+49'];
    
    for (const code of countryCodes) {
      if (cleanNumber.startsWith(code)) {
        return {
          countryCode: code,
          number: cleanNumber.substring(code.length)
        };
      }
    }
    
    // Si aucun indicatif trouvé, considérer comme numéro camerounais
    return {countryCode: '+237', number: cleanNumber};
  }

}
