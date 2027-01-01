import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {SharedModule} from '../shared/shared.module';

import {LayoutComponent} from './default/layout.component';

import {LayoutMiniSidebarComponent} from './menu/layout-mini-sidebar/layout-mini-sidebar.component';
import {LayoutSidebarComponent} from './menu/layout-sidebar/layout-sidebar.component';
import { HeaderComponent } from './header/header/header.component';

@NgModule({
  imports: [
    CommonModule,
    SharedModule,
    LayoutComponent,
    LayoutMiniSidebarComponent,
    LayoutSidebarComponent,
    HeaderComponent
  ],
  exports: [
    LayoutComponent,
    LayoutMiniSidebarComponent,
    LayoutSidebarComponent,
    HeaderComponent
  ]
})
export class LayoutModule {
}
