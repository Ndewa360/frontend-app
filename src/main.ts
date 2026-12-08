/// <reference types="@angular/localize" />

import { enableProdMode } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import { AppModule } from './app/app.module';
import { environment } from './environments/environment';
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';

if (environment.production) {
  enableProdMode();
}

inject();
injectSpeedInsights();

platformBrowserDynamic()
  .bootstrapModule(AppModule)
  .then(() => {
    // Angular est bootstrappé ; le contenu de <app-root> est remplacé automatiquement.
    // Aucun loader manuel à retirer.
  })
  .catch(err => {
    console.error('Erreur critique au démarrage:', err);
  });
