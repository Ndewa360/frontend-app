import { Injectable, Injector } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';

export interface ErrorInfo {
  message: string;
  code?: string;
  details?: any;
}

/**
 * Erreur HTTP déjà traitée par l'appelant.
 *
 * Le drapeau `handled` est ce que `GlobalErrorHandler` inspecte pour ne pas
 * afficher de toast générique par-dessus une erreur déjà expliquée.
 */
export interface HandledHttpError extends HttpErrorResponse {
  handled: true;
  /** Origine métier, utile pour la télémétrie. */
  context?: string;
  /** Message normalisé, affichable tel quel. */
  userMessage?: string;
}

/**
 * Traduit une `HttpErrorResponse` en informations exploitables.
 *
 * Ce service n'affiche **plus** de toast : l'intercepteur HTTP s'en charge,
 * et uniquement pour les requêtes relevant d'une action utilisateur. Voir
 * `http/http-error-context.ts` et `AppLoadingPhaseService`.
 *
 * Il reste utile pour deux choses :
 *  - normaliser les codes/messages une seule fois ;
 *  - allow-lister les codes techniques qui ne doivent jamais atteindre
 *    l'utilisateur.
 */
@Injectable({
  providedIn: 'root'
})
export class ErrorHandlerService {

  /** Messages techniques à ne jamais exposer à l'utilisateur. */
  private readonly TECHNICAL_PATTERNS: RegExp[] = [
    /nested bson depth/i,
    /bson/i,
    /document exceeds maximum/i,
    /MongoServerError/i,
    /MongoError/i,
    /CastError/i,
    /ValidationError/i,
    /buffering timed out/i,
    /topology/i,
    /ECONNREFUSED/i,
    /ETIMEDOUT/i,
    /ENOTFOUND/i,
    /parsePhoneNumber/i,
    /Cannot read propert/i,
    /socket hang up/i,
    /getaddrinfo/i,
  ];

  constructor(private injector: Injector) {}

  /** Lu à la demande : TranslateService dépend de HttpClient, donc des intercepteurs. */
  private get t(): TranslateService {
    return this.injector.get(TranslateService);
  }

  /**
   * Normalise puis propage l'erreur. Aucun affichage.
   *
   * L'erreur retournée est une `HandledError` : `GlobalErrorHandler` la
   * reconnaîtra et n'affichera pas de toast générique par-dessus.
   */
  handleHttpError(error: HttpErrorResponse, context?: string): Observable<never> {
    return throwError(() => this.toHandledError(error, context));
  }

  /**
   * Construit une erreur marquée comme déjà traitée.
   *
   * Le marqueur remplace les anciens filtrages par sous-chaîne sur du texte
   * français (`includes('Réponse')`), qui cassaient dès qu'un message changeait.
   */
  toHandledError(error: HttpErrorResponse, context?: string): HandledHttpError {
    const info = this.parseHttpError(error);
    const handled = error as HandledHttpError;
    handled.handled = true;
    if (context) {
      handled.context = context;
    }
    handled.userMessage = info.message;
    return handled;
  }

  /**
   * Parse les erreurs HTTP en informations utilisateur.
   */
  parseHttpError(error: HttpErrorResponse): ErrorInfo {
    switch (error?.status) {
      case 0:
        return { message: this.t.instant('APP_ERRORS.OFFLINE'), code: 'NO_INTERNET' };

      case 400:
        return {
          message: error.error?.message || this.t.instant('APP_ERRORS.INVALID_DATA'),
          code: 'BAD_REQUEST',
          details: error.error?.details,
        };

      case 401:
        return { message: this.t.instant('APP_ERRORS.SESSION_EXPIRED'), code: 'UNAUTHORIZED' };

      case 403:
        return { message: this.t.instant('APP_ERRORS.FORBIDDEN'), code: 'FORBIDDEN' };

      case 404:
        return { message: this.t.instant('APP_ERRORS.NOT_FOUND'), code: 'NOT_FOUND' };

      case 409:
        return { message: error.error?.message || this.t.instant('APP_ERRORS.CONFLICT'), code: 'CONFLICT' };

      case 422:
        return {
          message: this.t.instant('APP_ERRORS.INVALID_FORM'),
          code: 'VALIDATION_ERROR',
          details: error.error?.errors,
        };

      case 500:
        return { message: this.t.instant('APP_ERRORS.SERVER'), code: 'SERVER_ERROR' };

      case 503:
        return { message: this.t.instant('APP_ERRORS.UNAVAILABLE'), code: 'SERVICE_UNAVAILABLE' };

      default:
        return { message: this.sanitize(error.error?.message) || this.t.instant('APP_ERRORS.UNEXPECTED'), code: 'UNKNOWN_ERROR' };
    }
  }

  /** Masque un message technique derrière un texte générique. */
  sanitize(message: any): string {
    const msg = Array.isArray(message) ? message[0] : (message || '');
    if (typeof msg === 'string' && this.TECHNICAL_PATTERNS.some(r => r.test(msg))) {
      return this.t.instant('APP_ERRORS.GENERIC_RETRY');
    }
    return typeof msg === 'string' ? msg : '';
  }

  /**
   * Aplatit un objet d'erreurs de validation en liste de messages.
   */
  handleFormValidationError(errors: any): string[] {
    const messages: string[] = [];
    if (errors && typeof errors === 'object') {
      Object.keys(errors).forEach(field => {
        const fieldErrors = errors[field];
        if (Array.isArray(fieldErrors)) {
          messages.push(...fieldErrors);
        } else if (typeof fieldErrors === 'string') {
          messages.push(fieldErrors);
        }
      });
    }
    return messages;
  }
}