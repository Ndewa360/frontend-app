import { NgModule } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClientModule } from '@angular/common/http';
import { TranslateModule } from '@ngx-translate/core';

import { PaymentPageComponent } from './components/payment-page/payment-page.component';
import { successRedirectGuard } from './success-redirect.guard';
import { PaymentErrorComponent } from './components/payment-error/payment-error.component';
import { UnifiedPaymentService } from './services/unified-payment.service';
import { AnonymousUserService } from 'src/app/shared/services/anonymous-user.service';
import { LocationPaymentService } from 'src/app/shared/store/payment-location/location-payment.service';

const routes = [
  {
    path: ':token',
    component: PaymentPageComponent
  },
  {
    path: 'success/:token',
    canActivate: [successRedirectGuard],
    children: []
  },
  {
    path: 'error/:token',
    component: PaymentErrorComponent
  }
];

@NgModule({
  imports: [
    CommonModule,
    ReactiveFormsModule,
    HttpClientModule,
    TranslateModule,
    RouterModule.forChild(routes),
    PaymentPageComponent,
    PaymentErrorComponent
  ],
  providers: [
    DatePipe,
    UnifiedPaymentService,
    AnonymousUserService,
    LocationPaymentService
  ]
})
export class PaymentModule { }
