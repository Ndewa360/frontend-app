import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { HomeComponent } from './home/home.component';

import { SupportRoutingModule } from './support-routing.module';
import { FaqComponent } from './faq/faq.component';
import { SharedModule } from '../shared/shared.module';
import { GettingStartedComponent } from './getting-started/getting-started.component';
import { SupportComponent } from './support/support.component';
import { ManualComponent } from './manual/manual.component';
import { LayoutComponent } from '../layout/default/layout.component';
// import { HeaderComponent } from '../layout/header/header/header.component';
import { LayoutMiniSidebarComponent } from '../layout/menu/layout-mini-sidebar/layout-mini-sidebar.component';
import { LayoutSidebarComponent } from '../layout/menu/layout-sidebar/layout-sidebar.component';
import { LayoutModule } from '../layout/layout.module';
// import { WelcomeComponent } from './welcome/welcome.component';


@NgModule({
  imports: [
    CommonModule,
    SharedModule,
    LayoutModule,
    SupportRoutingModule,
    FaqComponent,
    GettingStartedComponent,
    SupportComponent,
    HomeComponent,
    ManualComponent
  ]
})
export class SupportModule { }
