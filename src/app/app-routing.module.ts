import { translationChunksResolver } from './shared/services/localization/translation-chunks.service';
import { NgModule } from '@angular/core';
import { Routes, RouterModule, UrlSegment } from '@angular/router';
import { InitialLoadingDataResolver, PublicDataResolver } from './shared/resolvers';
import { AuthGuard } from './shared/guard';
import { SelectivePreloadingStrategy } from './shared/services/preloading/selective-preloading-strategy';

import { LoadingAdminDataResolver } from './shared/resolvers/loading-admin-data';
import { Error404Component } from './main/errors/error404/error404.component';
import { currentAppLanguage } from './shared/services/localization/app-locale';

/** Détecte la langue sauvegardée ou du navigateur — SSR-safe (même source que le format des dates). */
function getBrowserLang(): string {
  return currentAppLanguage();
}


/**
 * Premier segment « fr » ou « en » seulement. Avec `:lang`, « /contact » était
 * lu comme une langue et menait à « /contact/home » (introuvable), et aucune
 * des redirections sans langue plus bas ne s'appliquait.
 */
export function languageMatcher(segments: UrlSegment[]) {
	return ['fr', 'en'].includes(segments[0]?.path) ? { consumed: segments.slice(0, 1), posParams: { lang: segments[0] } } : null;
}

const routes: Routes = [
	// Routes avec langue
	{
		matcher: languageMatcher,
		children: [
			{
				path: 'app',
				canActivate:[AuthGuard],
				data:{
					breadcrumb: 'Accueil'
				},
				resolve:{
					"initialData":InitialLoadingDataResolver
				},
				loadChildren: () => import('./main/main.module').then(m => m.MainModule)
			},
			{
				path: 'search',
				resolve:{
					"publicData": PublicDataResolver
				},
				data:{
					breadcrumb: 'Recherche'
				},
				loadChildren: () => import('./main/search/search.module').then(m => m.SearchModule)
			},
			{
				path: 'support',
				resolve:{
					"publicData": PublicDataResolver
				},
				data:{
					breadcrumb: 'Support'
				},
				loadChildren: () => import('./support/support.module').then(m => m.SupportModule)
			},
			{
				// Page de collecte masquée tant que l'équipe présentée et le don ne sont
				// pas réels (le don n'envoyait qu'un message). Pour la rouvrir :
				// loadChildren: () => import('./fundraising/fundraising.module').then(m => m.FundraisingModule)
				path: 'fundraising',
				redirectTo: 'home'
			},
			{
				path: 'admin',
				data:{
					breadcrumb: 'Accueil',
					preload: false,
					translationChunks: ['admin', 'legal']
				},
				resolve:{
					"initialData":LoadingAdminDataResolver,
					"translations": translationChunksResolver
				},
				loadChildren: () => import('./main/admin/admin.module').then(m => m.AdminModule)
			},
			{
				path: 'auth',
				loadChildren: () => import('./auth/auth.module').then(m => m.AuthModule)
			},
			{
				path: 'payment',
				loadChildren: () => import('./public/payment/payment.module').then(m => m.PaymentModule)
			},
			{
				path: 'home',
				resolve:{
					"publicData": PublicDataResolver
				},
				loadChildren: () => import('./landing-page/landing-page.module').then(m => m.LandingPageModule)
			},
			{
				path: 'onboarding',
				data: { breadcrumb: 'Inscription' },
				loadChildren: () => import('./onboarding/onboarding.module').then(m => m.OnboardingModule)
			},
			{
				path: '',
				redirectTo: 'home',
				pathMatch: 'full'
			},
			{
				path: '**',
				component: Error404Component
			}
		]
	},
	{
		path: '',
		pathMatch: 'full',
		redirectTo: getBrowserLang() + '/home'
	},
	{
		path: 'app',
		redirectTo: getBrowserLang() + '/app'
	},
	{
		path: 'search',
		redirectTo: getBrowserLang() + '/search'
	},
	{
		path: 'onboarding',
		redirectTo: getBrowserLang() + '/onboarding'
	},
	{
		path: 'support',
		redirectTo: getBrowserLang() + '/support'
	},
	{
		path: 'fundraising',
		redirectTo: getBrowserLang() + '/fundraising'
	},
	{
		path: 'admin',
		redirectTo: getBrowserLang() + '/admin'
	},
	{
		path: 'auth',
		redirectTo: getBrowserLang() + '/auth'
	},
	{
		path: 'home',
		redirectTo: getBrowserLang() + '/home'
	},
	// Adresses courtes (e-mails, partages) des pages publiques.
	...['contact', 'tarifs', 'team', 'terms', 'privacy-policy'].map((path) => ({
		path, pathMatch: 'full' as const, redirectTo: `${getBrowserLang()}/home/${path}`
	})),
	{
		path: '**',
		component: Error404Component
	}
];

@NgModule({
	imports: [
		RouterModule.forRoot(routes, {
			preloadingStrategy: SelectivePreloadingStrategy,
    anchorScrolling: 'enabled',
    scrollOffset: [0, 64],
    useHash: false,
    initialNavigation: 'enabledBlocking'
})],
	exports: [RouterModule]
})
export class AppRoutingModule { }
