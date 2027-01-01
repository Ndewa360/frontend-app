import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { FaqComponent } from './faq/faq.component';
import { GettingStartedComponent } from './getting-started/getting-started.component';
import { ManualComponent } from './manual/manual.component';
import { SupportComponent } from './support/support.component';
import { LayoutComponent } from '../layout/default/layout.component';
// import { HomeComponent }

const routes: Routes = [
  {
    path: '',
    component: LayoutComponent,
    children:[
      {
        path: 'getting-started',
        component: GettingStartedComponent,
        data: {
          breadcrumb: 'Getting started'
        },
      },
      {
        path: 'faq',
        component: FaqComponent,
        data: {
          breadcrumb: 'FAQ'
        },
      },
      {
        path: 'manual',
        component: ManualComponent,
        data: {
          breadcrumb: 'Documentation'
        },
      },
      {
        path: 'support',
        component: SupportComponent,
        data: {
          breadcrumb: 'Support'
        },
      },
      {
        // Anciennes pages vides : on garde l'adresse, elle mène à l'aide
        path: 'changelog',
        redirectTo: 'welcome',
      },
      {
        path: 'request',
        redirectTo: 'support',
      },
      {
        path: 'welcome',
        component: HomeComponent,
        data: {
          breadcrumb: 'Home'
        },
      },
      {
        path: '',
        redirectTo: 'welcome',
        pathMatch: 'full'
      }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class SupportRoutingModule { }
