import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { NgxsModule } from '@ngxs/store';
import { SharedModule } from '../../shared/shared.module';
import { LazyStyleService } from '../../shared/services/lazy-style.service';

// ── Layout ───────────────────────────────────────────────────────────────────
import { AdminLayoutComponent } from './components/admin-layout/admin-layout.component';

// ── NGXS States ───────────────────────────────────────────────────────────────
import { AdminUsersState } from './store/users/admin-users.state';
import { AdminRolesState } from './store/roles/admin-roles.state';
import { AdminPaymentsState } from './store/payments/admin-payments.state';
import { AdminSubscriptionsState } from './store/subscriptions/admin-subscriptions.state';

// ── Services ──────────────────────────────────────────────────────────────────
import { AdminUsersService } from './services/admin-users.service';
import { AdminRolesService } from './services/admin-roles.service';
import { AdminPaymentsService } from './services/admin-payments.service';
import { AdminDashboardService } from './services/admin-dashboard.service';
import { AdminSubscriptionsService } from './services/admin-subscriptions.service';
import { AdminBreachService } from './services/admin-breach.service';

// ── Routing ───────────────────────────────────────────────────────────────────
import { AdminRoutingModule } from './admin-routing.module';

@NgModule({
  imports: [
    CommonModule,
    RouterModule,
    SharedModule,
    AdminRoutingModule,
    NgxsModule.forFeature([
      AdminUsersState,
      AdminRolesState,
      AdminPaymentsState,
      AdminSubscriptionsState
    ]),
    AdminLayoutComponent
  ],
  providers: [
    AdminUsersService,
    AdminRolesService,
    AdminPaymentsService,
    AdminDashboardService,
    AdminSubscriptionsService,
    AdminBreachService
  ]
})
export class AdminModule {
  // Design system admin chargé uniquement à l'entrée dans l'administration.
  constructor(lazyStyles: LazyStyleService) {
    lazyStyles.load('admin');
  }
}