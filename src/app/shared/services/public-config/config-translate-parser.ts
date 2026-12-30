import { Injectable, inject } from '@angular/core';
import { TranslateDefaultParser } from '@ngx-translate/core';
import { PublicConfigService } from './public-config.service';

/**
 * Textes traduits contenant une coordonnée de Ndewa360 : « [[SUPPORT_EMAIL]] »
 * y est remplacé par l'adresse réglée dans l'administration.
 */
@Injectable()
export class ConfigTranslateParser extends TranslateDefaultParser {
  private readonly config = inject(PublicConfigService);

  override interpolate(expr: any, params?: any): any {
    const text = super.interpolate(expr, params);
    return typeof text === 'string' ? this.config.replaceTokens(text) : text;
  }
}
