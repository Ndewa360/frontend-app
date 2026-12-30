import { inject, NgModule } from '@angular/core';
import { CanActivateFn, Router, RouterModule, Routes } from '@angular/router';
import { LanguageUrlService } from '../../shared/services/language-url.service';
import { AgentDashboardComponent } from './agent-dashboard/agent-dashboard.component';
import { AgentStatsComponent } from './agent-stats/agent-stats.component';
import { AgentProfileCompletionComponent } from './agent-profile-completion/agent-profile-completion.component';
import { PendingApprovalComponent } from './pending-approval/pending-approval.component';

/** Les biens gérés s'affichent dans l'écran « Biens », déjà limité à ceux de l'agent. */
const managedPropertiesGuard: CanActivateFn = () =>
  inject(Router).createUrlTree(['/', inject(LanguageUrlService).getCurrentLanguage(), 'app', 'properties', 'home']);

const routes: Routes = [
  {
    path: 'complete-profile',
    component: AgentProfileCompletionComponent,
    data: { title: 'Compléter mon profil agent' }
  },
  {
    path: 'pending-approval',
    component: PendingApprovalComponent,
    data: { title: 'En attente d\'approbation' }
  },
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'dashboard',
    component: AgentDashboardComponent,
    data: { title: 'Tableau de bord Agent' }
  },
  {
    path: 'properties',
    canActivate: [managedPropertiesGuard],
    children: [],
    data: { title: 'Mes Biens Gérés' }
  },
  {
    path: 'stats',
    component: AgentStatsComponent,
    data: { title: 'Mes Statistiques' }
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AgentRoutingModule { }