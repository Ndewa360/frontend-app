import { HttpErrorResponse } from '@angular/common/http';

/** Texte propre aux refus de la connexion Google, sinon `undefined`. */
export function googleErrorKey(error: HttpErrorResponse): string | undefined {
  return {
    GOOGLE_LOGIN_UNAVAILABLE: 'NOTIFICATIONS.GOOGLE_NOT_CONFIGURED',
    GOOGLE_TOKEN_INVALID: 'AUTH.GOOGLE_REFUSED',
  }[error?.error?.code as string];
}
