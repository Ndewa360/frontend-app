import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { LanguageUrlService } from '../../../shared/services/language-url.service';
import { AdminAccessService } from '../services/admin-access.service';

/**
 * Entrée dans l'administration : le serveur dit si le compte y a droit et avec
 * quelles permissions (admin, super-admin ou rôle personnalisé).
 */
export const AdminGuard: CanActivateFn = () => {
  const router = inject(Router);
  const access = inject(AdminAccessService);
  const lang = inject(LanguageUrlService).getCurrentLanguage();
  return access.load().pipe(
    map((rights) => (rights.hasAccess && !!access.firstPage()) || router.parseUrl(`/${lang}/app/properties/home`)),
    catchError((error) => of(router.parseUrl(error?.status === 401 ? `/${lang}/auth/signin` : `/${lang}/app/properties/home`))),
  );
};

/** Page de l'administration : renvoie vers la première page autorisée si le rôle ne l'ouvre pas. */
export const AdminPageGuard: CanActivateChildFn = (route: ActivatedRouteSnapshot) => {
  const access = inject(AdminAccessService);
  const page = route.routeConfig?.path?.split('/')[0] || '';
  if (access.canOpen(page)) return true;
  const lang = inject(LanguageUrlService).getCurrentLanguage();
  return inject(Router).parseUrl(`/${lang}/admin/${access.firstPage()}`);
};
