import { Component, OnInit } from '@angular/core';
import { AsyncPipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Select, Store } from '@ngxs/store';
import { Observable, map } from 'rxjs';
import { PropertyAction, PropertyModel, PropertyState } from 'src/app/shared/store';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { trackByFn } from 'src/app/shared/utils/track-by.util';
import { AgentPortfolio, computePortfolio } from '../agent-portfolio';

/** Statistiques de l'agent : chiffres réels de ses biens gérés, au total et par bien. */
@Component({
  selector: 'app-agent-stats',
  templateUrl: './agent-stats.component.html',
  standalone: true,
  imports: [AsyncPipe, DecimalPipe, NgFor, NgIf, RouterLink, TranslatePipe]
})
export class AgentStatsComponent implements OnInit {
  @Select(PropertyState.selectStateProperties) properties$: Observable<PropertyModel[]>;
  @Select(PropertyState.selectStateLoading) loading$: Observable<boolean>;
  portfolio$: Observable<AgentPortfolio>;

  readonly trackByFn = trackByFn;
  readonly lang = this.languageUrlService.getCurrentLanguage();

  constructor(private store: Store, private languageUrlService: LanguageUrlService) {}

  ngOnInit(): void {
    this.portfolio$ = this.properties$.pipe(map(computePortfolio));
    this.store.dispatch(new PropertyAction.FetchProperties());
  }
}
