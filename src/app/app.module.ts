import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { APP_INITIALIZER, ErrorHandler, LOCALE_ID, NgModule, PLATFORM_ID } from '@angular/core';
import localeFr from '@angular/common/locales/fr';
import localeEn from '@angular/common/locales/en';
import localeEnGb from '@angular/common/locales/en-GB';
import { HttpClient, HTTP_INTERCEPTORS, HttpClientModule } from '@angular/common/http';
import { ServiceWorkerModule } from '@angular/service-worker';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';

// carbon-components-angular default imports
import { IconModule, ThemeModule } from 'carbon-components-angular';

// Socle : états, toasts, persistance du jeton. Les composants graphiques
// (SharedModule) sont chargés avec les modules à la demande.
import { AppCoreModule } from './core/app-core.module';
import { NgxsModule } from '@ngxs/store';
import { environment } from 'src/environments/environment';
import { AuthTokenInterceptor, CorrelationIdInterceptor } from './shared/interceptors';
import { registerLocaleData } from '@angular/common';

import { TranslateModule, TranslateLoader, TranslateParser, TranslateService } from '@ngx-translate/core';
import { CustomTranslateLoader } from './shared/services/localization/custom-translate-loader';
import { GlobalErrorHandler } from './shared/services/global-error-handler.service';
import { KundaiModule } from '@kundai/angular';
import { DynamicLocaleId } from './shared/services/localization/app-locale';
import { loadInitialTranslations } from './shared/services/localization/initial-translations';
import { PublicConfigService } from './shared/services/public-config/public-config.service';
import { ConfigTranslateParser } from './shared/services/public-config/config-translate-parser';

registerLocaleData(localeFr);
registerLocaleData(localeEn);
registerLocaleData(localeEnGb);

/** Coordonnées, moyens de paiement et identifiants publics réglés dans l'administration. */
export function loadPublicConfig(config: PublicConfigService): () => Promise<void> {
  return () => config.load();
}

export function HttpLoaderFactory(http: HttpClient) {
  return new CustomTranslateLoader(http);
}

/**
 * Locale des dates et nombres (DatePipe, DecimalPipe...) : suit la langue
 * courante de l'interface (voir shared/services/localization/app-locale.ts).
 */
export function getDynamicLocale(): string {
  return new DynamicLocaleId() as unknown as string;
}

@NgModule({
	declarations: [
		AppComponent,
	],
	imports: [
		BrowserModule,
		BrowserAnimationsModule,
		AppRoutingModule,
		IconModule,
		HttpClientModule,
		ThemeModule,
		AppCoreModule,
		NgxsModule.forRoot(
			[] , {
			  developmentMode: !environment.production
			}),
		TranslateModule.forRoot({
			loader: {
				provide: TranslateLoader,
				useFactory: HttpLoaderFactory,
				deps: [HttpClient]
			},
			parser: { provide: TranslateParser, useClass: ConfigTranslateParser },
		}),
		ServiceWorkerModule.register('ngsw-worker.js', {
			enabled: environment.production
		}),
	],
	providers: [
		{ provide: HTTP_INTERCEPTORS, useClass: CorrelationIdInterceptor, multi: true },
		{ provide: HTTP_INTERCEPTORS, useClass: AuthTokenInterceptor, multi: true },
		// Textes chargés avant le premier affichage : sans cela, la page
		// remplaçait le loader (ou le rendu serveur) avec des textes vides.
		{ provide: APP_INITIALIZER, useFactory: loadInitialTranslations, deps: [TranslateService, PLATFORM_ID], multi: true },
		{ provide: APP_INITIALIZER, useFactory: loadPublicConfig, deps: [PublicConfigService], multi: true },
		{ provide: LOCALE_ID, useFactory: getDynamicLocale },
		{ provide: ErrorHandler, useClass: GlobalErrorHandler },
		KundaiModule.forRoot({
			baseUrl: environment.kundaiTrackingUrl,
			apiKey: environment.kundaiApiKey,
			appId: 'ndewa360-web',
		}),
	],
	bootstrap: [AppComponent]
})
export class AppModule {
	constructor() {}
}