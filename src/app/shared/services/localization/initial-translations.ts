import { isPlatformBrowser } from '@angular/common';
import { TranslateService } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';
import { catchError, map, take, timeout } from 'rxjs/operators';
import { currentAppLanguage } from './app-locale';

/** Au-delà, la page s'affiche quand même : les textes suivront. */
const MAX_WAIT_MS = 8000;

/**
 * Charge les textes de la langue courante avant le premier affichage. Le
 * loader de `index.html` reste visible pendant ce temps, pas davantage.
 * Côté serveur, les traductions sont lues sur le disque : rien à attendre.
 */
export function loadInitialTranslations(translate: TranslateService, platformId: object): () => Observable<void> {
  return () => {
    if (!isPlatformBrowser(platformId)) return of(undefined);
    const lang = currentAppLanguage();
    translate.setDefaultLang(lang);
    return translate.use(lang).pipe(
      take(1),
      timeout(MAX_WAIT_MS),
      map(() => undefined),
      catchError(() => of(undefined)),
    );
  };
}
