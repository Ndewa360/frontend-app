import { ActivatedRoute, ActivatedRouteSnapshot } from '@angular/router';

/** Langue de l'URL (« /:lang/payment/… ») : le paramètre est porté par une route parente. */
export function currentRouteLang(route: ActivatedRoute | ActivatedRouteSnapshot): string {
  let snapshot: ActivatedRouteSnapshot | null = 'snapshot' in route ? route.snapshot : route;
  while (snapshot) {
    const lang = snapshot.paramMap.get('lang');
    if (lang) return lang;
    snapshot = snapshot.parent;
  }
  return 'fr';
}
