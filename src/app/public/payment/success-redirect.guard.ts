import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { currentRouteLang } from './route-lang';

/**
 * Anciennes adresses « payment/success/:token » : la page de paiement est la
 * seule à vérifier le statut réel auprès du serveur et à fournir le reçu.
 * L'ancienne page annonçait un succès sans aucune vérification.
 */
export const successRedirectGuard: CanActivateFn = (route: ActivatedRouteSnapshot) =>
  inject(Router).createUrlTree(['/', currentRouteLang(route), 'payment', route.paramMap.get('token')], {
    queryParams: { ...route.queryParams, payment: 'success' }
  });
