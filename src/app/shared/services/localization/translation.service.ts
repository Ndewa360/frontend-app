import { Injectable } from '@angular/core';
import { currentAppLanguage, saveAppLanguage } from './app-locale';
import { TranslateService } from '@ngx-translate/core';
import { Observable, BehaviorSubject, lastValueFrom } from 'rxjs';
import { LocalizationService } from './localization.service';
import { Store, Select } from '@ngxs/store';
import { UserProfileAction } from '../../store/user-profile/user-profile.actions';
import { AuthTokenState } from '../../store/auth-token/auth-token.state';
import { UserProfileState } from '../../store/user-profile/user-profile.state';
import { LanguagePreservationService } from '../language-preservation.service';

import { take } from 'rxjs/operators';

@Injectable({
  providedIn: 'root'
})
export class TranslationService {

  private readonly currentLanguage$ = new BehaviorSubject<string>(currentAppLanguage());
  private readonly supportedLanguages = [
    { code: 'fr', name: 'Français', flag: '🇫🇷', nativeName: 'Français' },
    { code: 'en', name: 'English', flag: '🇺🇸', nativeName: 'English' }
  ];

  @Select(UserProfileState.selectStateUserProfile) userProfile$: Observable<any>;
  private userProfile: any;
  private languageSaved = false;

  constructor(
    private translateService: TranslateService,
    private localizationService: LocalizationService,
    private store: Store,
    private languagePreservation: LanguagePreservationService
  ) {
    this.initializeTranslation();
  }

  /**
   * Initialise le service de traduction
   */
  private async initializeTranslation(): Promise<void> {
    // Configurer les langues disponibles
    const languageCodes = this.supportedLanguages.map(lang => lang.code);

    this.translateService.addLangs(languageCodes);

    // Déterminer la langue initiale ; elle sert aussi de langue par défaut
    // (« fr » forcé faisait charger le français en plus pour un anglophone).
    const initialLanguage = await this.determineInitialLanguage();
    if (!this.translateService.defaultLang) this.translateService.setDefaultLang(initialLanguage);

    // La langue affichée suit toujours celle de l'adresse (/fr, /en).
    this.translateService.onLangChange.subscribe(({ lang }) => {
      if (lang !== this.currentLanguage$.value) this.currentLanguage$.next(lang);
    });

    // La langue du profil ne sert que si l'adresse n'en porte aucune : elle
    // remplaçait celle de l'adresse (page /fr affichée en anglais).
    this.userProfile$.subscribe(profile => {
      this.userProfile = profile;
      if (!profile?._id) return;
      if (!profile.preferredLanguage) this.saveLanguagePreference(this.getLanguageFromUrl() || this.currentLanguage$.value);
      else if (!this.getLanguageFromUrl()) this.changeLanguage(profile.preferredLanguage);
    });

    // Initialiser avec la langue déterminée
    this.changeLanguage(initialLanguage);
  }

  /**
   * Détermine la langue initiale selon la plateforme
   */
  private async determineInitialLanguage(): Promise<string> {
    try {
      // 0. Priorité absolue : langue depuis l'URL
      const urlLang = this.getLanguageFromUrl();
      if (urlLang && this.isLanguageSupported(urlLang)) {
        return urlLang;
      }

      // 1. Vérifier si l'utilisateur a une préférence dans son profil (utilisateur connecté)
      const userProfile = await lastValueFrom(this.userProfile$.pipe(take(1)), { defaultValue: undefined });
      if (userProfile?.preferredLanguage && this.isLanguageSupported(userProfile.preferredLanguage)) {
        return userProfile.preferredLanguage;
      }

      // 2. Vérifier la langue préservée (après déconnexion)
      const preservedLanguage = this.languagePreservation.getPreservedLanguage();
      if (preservedLanguage && this.isLanguageSupported(preservedLanguage)) {
        return preservedLanguage;
      }

      // 3. Vérifier le localStorage (utilisateur non connecté avec préférence sauvegardée)
      const savedLanguage = this.getLanguageFromLocalStorage();
      if (savedLanguage && this.isLanguageSupported(savedLanguage)) {
        return savedLanguage;
      }

      // 4. Utiliser la langue du navigateur
      const browserLanguage = this.getBrowserLanguage();
      if (browserLanguage && this.isLanguageSupported(browserLanguage)) {
        return browserLanguage;
      }

      // 5. Fallback : français par défaut
      return 'fr';

    } catch (error) {
      return 'fr';
    }
  }

  /**
   * Extrait la langue depuis la première segment de l'URL (ex: /en/home → 'en')
   */
  private getLanguageFromUrl(): string | null {
    try {
      if (typeof window !== 'undefined' && window.location?.pathname) {
        const pathSegments = window.location.pathname.split('/').filter(Boolean);
        const langFromUrl = pathSegments[0];
        if (['fr', 'en'].includes(langFromUrl)) {
          return langFromUrl;
        }
      }
    } catch {}
    return null;
  }



  /**
   * Obtient la langue du navigateur
   */
  private getBrowserLanguage(): string | null {
    return navigator.language?.substring(0, 2) || null;
  }

  /**
   * Vérifie si une langue est supportée
   */
  private isLanguageSupported(languageCode: string): boolean {
    return this.supportedLanguages.some(lang => lang.code === languageCode);
  }

  /**
   * Change la langue de l'application
   */
  changeLanguage(languageCode: string): void {
    if (!languageCode || !this.isLanguageSupported(languageCode)) {
      return;
    }
    // Évite la boucle : si la langue est déjà active, ne rien faire
    if (this.translateService.currentLang === languageCode) {
      return;
    }

    if (this.translateService.getLangs().includes(languageCode)) {
      // Mettre à jour currentLanguage$ AVANT l'appel async pour éviter la race condition
      this.currentLanguage$.next(languageCode);
      this.translateService.use(languageCode).subscribe({
        next: () => {
          this.saveLanguageToLocalStorage(languageCode);
        },
        error: () => {
        }
      });
    }
  }

  /**
   * Obtient la traduction d'une clé
   */
  translate(key: string, params?: any): Observable<string> {
    return this.translateService.get(key, params);
  }

  /**
   * Obtient la traduction instantanée d'une clé
   */
  instant(key: string, params?: any): string {
    return this.translateService.instant(key, params);
  }

  /**
   * Obtient la traduction de plusieurs clés
   */
  translateMultiple(keys: string[], params?: any): Observable<any> {
    return this.translateService.get(keys, params);
  }

  /**
   * Obtient la langue actuelle
   */
  getCurrentLanguage(): Observable<string> {
    return this.currentLanguage$.asObservable();
  }

  /**
   * Obtient la langue actuelle (valeur synchrone)
   */
  getCurrentLanguageValue(): string {
    return this.currentLanguage$.value;
  }

  /**
   * Obtient toutes les langues supportées
   */
  getSupportedLanguages(): string[] {
    return this.translateService.getLangs();
  }

  /**
   * Formate un nombre selon la locale actuelle
   */
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
    const localizationState = this.localizationService.getCurrentLocalizationState();
    return new Intl.NumberFormat(localizationState.numberFormat, options).format(value);
  }

  /**
   * Formate une devise selon la locale actuelle
   */
  formatCurrency(value: number, currencyCode?: string): string {
    const localizationState = this.localizationService.getCurrentLocalizationState();
    const currency = currencyCode || localizationState.currentCurrency;
    
    return new Intl.NumberFormat(localizationState.numberFormat, {
      style: 'currency',
      currency: currency
    }).format(value);
  }

  /**
   * Formate une date selon la locale actuelle
   */
  formatDate(date: Date | string, options?: Intl.DateTimeFormatOptions): string {
    const localizationState = this.localizationService.getCurrentLocalizationState();
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    
    return new Intl.DateTimeFormat(localizationState.numberFormat, {
      timeZone: localizationState.currentTimezone,
      ...options
    }).format(dateObj);
  }

  /**
   * Formate une date relative (il y a X jours, etc.)
   */
  formatRelativeDate(date: Date | string): string {
    const localizationState = this.localizationService.getCurrentLocalizationState();
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    const now = new Date();
    const diffInMs = now.getTime() - dateObj.getTime();
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) {
      return this.instant('COMMON.TODAY');
    } else if (diffInDays === 1) {
      return this.instant('COMMON.YESTERDAY');
    } else if (diffInDays < 7) {
      return this.instant('COMMON.DAYS_AGO', { count: diffInDays });
    } else {
      return this.formatDate(dateObj, { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
      });
    }
  }

  /**
   * Obtient les langues supportées avec leurs métadonnées
   */
  getSupportedLanguagesWithMetadata() {
    return this.supportedLanguages;
  }

  /**
   * Sauvegarde la préférence de langue dans le localStorage
   */
  private saveLanguageToLocalStorage(languageCode: string): void {
    try {
      if (languageCode && this.isLanguageSupported(languageCode)) {
        saveAppLanguage(languageCode);
      }
    } catch (error) {
    }
  }

  /**
   * Récupère la préférence de langue du localStorage
   */
  private getLanguageFromLocalStorage(): string | null {
    try {
      return localStorage.getItem('ndiye-preferred-language');
    } catch (error) {
      return null;
    }
  }

  /**
   * Première connexion : retient dans le profil (sans message) la langue
   * utilisée, qui est aussi celle des e-mails. Ensuite, seul le choix fait
   * dans le profil la modifie.
   */
  private saveLanguagePreference(languageCode: string): void {
    if (this.languageSaved || !this.isLanguageSupported(languageCode)) return;
    this.languageSaved = true;
    // À la connexion, le profil arrive juste avant le jeton de session ; à
    // l'inscription, il n'y a pas encore de session : la prochaine connexion s'en charge.
    setTimeout(() => {
      if (this.store.selectSnapshot(AuthTokenState.selectStateToken)?.accessToken) {
        this.store.dispatch(new UserProfileAction.InitUserLanguage(languageCode));
      } else {
        this.languageSaved = false;
      }
    });
  }

  /**
   * Obtient la langue formatée pour l'affichage
   */
  getLanguageDisplayName(languageCode: string): string {
    const language = this.supportedLanguages.find(lang => lang.code === languageCode);
    return language ? `${language.flag} ${language.name}` : languageCode;
  }

  /**
   * Détecte si l'utilisateur est sur mobile (basé sur l'user agent)
   */
  isMobilePlatform(): boolean {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }

  /**
   * Détecte si l'utilisateur est sur desktop
   */
  isDesktopPlatform(): boolean {
    return !this.isMobilePlatform();
  }
}
