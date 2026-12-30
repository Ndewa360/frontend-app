import { Component, OnInit } from '@angular/core';
import { AsyncPipe, DecimalPipe, NgIf } from '@angular/common';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Select, Store } from '@ngxs/store';
import { Observable, map } from 'rxjs';
import { AgentService } from '../../../shared/services/agent.service';
import { AgentProfile, AgentStatus } from '../../../shared/models/agent.model';
import { LanguageUrlService } from '../../../shared/services/language-url.service';
import { PropertyAction, PropertyModel, PropertyState } from '../../../shared/store';
import { AgentPortfolio, computePortfolio } from '../agent-portfolio';

@Component({
  selector: 'app-agent-dashboard',
  templateUrl: './agent-dashboard.component.html',
  styleUrls: ['./agent-dashboard.component.scss'],
  standalone: true,
  imports: [AsyncPipe, DecimalPipe, NgIf, TranslatePipe]
})
export class AgentDashboardComponent implements OnInit {
  @Select(PropertyState.selectStateProperties) properties$: Observable<PropertyModel[]>;
  portfolio$: Observable<AgentPortfolio>;

  agentProfile: AgentProfile | null = null;
  loading = true;
  error = false;

  // Status enum pour le template
  AgentStatus = AgentStatus;

  constructor(
    private agentService: AgentService,
    private store: Store,
    private router: Router,
    private languageUrlService: LanguageUrlService
  ) {}

  ngOnInit(): void {
    this.portfolio$ = this.properties$.pipe(map(computePortfolio));
    this.loadDashboardData();
  }

  loadDashboardData(): void {
    this.loading = true;
    this.error = false;
    this.store.dispatch(new PropertyAction.FetchProperties());

    this.agentService.getMyProfile().subscribe({
      next: (response) => {
        this.agentProfile = response.data.profile;
        this.loading = false;
      },
      error: () => {
        this.error = true;
        this.loading = false;
      }
    });
  }

  getStatusBadgeType(status: AgentStatus): string {
    return this.agentService.getStatusColor(status);
  }

  navigateToProperties(): void {
    this.go('properties/home');
  }

  navigateToProfile(): void {
    this.go('profile');
  }

  navigateToStats(): void {
    this.go('agent/stats');
  }

  private go(path: string): void {
    this.router.navigateByUrl(`/${this.languageUrlService.getCurrentLanguage()}/app/${path}`);
  }
}
