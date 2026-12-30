import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { LandingPageRoutingModule } from './landing-page-routing.module';
import { HomeComponent } from './components/home/home.component';
import { TeamComponent } from './components/team/team.component';
import { LandingAltComponent } from './components/landing-alt/landing-alt.component';
import { AboutComponent } from './components/about/about.component';
import { FindAndManageComponentComponent } from './components/find-and-manage-component/find-and-manage-component.component';
import { FindLocationFormComponent } from './components/find-location-form/find-location-form.component';
import { ContactComponent } from './components/contact/contact.component';
import { PrivacyPolicyComponent } from './components/privacy-policy/privacy-policy.component';
import { TermsComponent } from './components/terms/terms.component';
import { CookiesComponent } from './components/cookies/cookies.component';
import { MentionsLegalesComponent } from './components/mentions-legales/mentions-legales.component';
import { RemboursementComponent } from './components/remboursement/remboursement.component';


@NgModule({
  // Pas de SharedModule ici : les composants de la landing sont tous
  // `standalone` et déclarent leurs propres dépendances (TranslatePipe, modules
  // Carbon précis, FlexModule, ng-bootstrap…). Importer SharedModule tirait le
  // `YoupezModule` complet (toutes les composantes Carbon + Material + flex),
  // soit ~855 Ko (~130 Ko compressés) téléchargés par un visiteur anonyme sur
  // la page d'accueil publique. Voir `docs/` / rapport de performance.
  imports: [
    CommonModule,
    FormsModule,
    LandingPageRoutingModule,
    HomeComponent,
    TeamComponent,
    LandingAltComponent,
    AboutComponent,
    FindAndManageComponentComponent,
    FindLocationFormComponent,
    ContactComponent,
    PrivacyPolicyComponent,
    TermsComponent,
    CookiesComponent,
    MentionsLegalesComponent,
    RemboursementComponent
  ]
})
export class LandingPageModule { }
