import { NgModule } from '@angular/core';
import { ServerModule } from '@angular/platform-server';
import { AppModule } from './app.module';
import { AppComponent } from './app.component';
import { TranslateModule, TranslateLoader, TranslateParser } from '@ngx-translate/core';
import { TranslateUniversalLoader } from './shared/services/translate-universal-loader';
import { ConfigTranslateParser } from './shared/services/public-config/config-translate-parser';

@NgModule({
  imports: [
    AppModule,
    ServerModule,
    TranslateModule.forRoot({
      loader: {
        provide: TranslateLoader,
        useClass: TranslateUniversalLoader,
      },
      parser: { provide: TranslateParser, useClass: ConfigTranslateParser },
    }),
  ],
  bootstrap: [AppComponent],
})
export class AppServerModule {}
