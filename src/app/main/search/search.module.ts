import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { OverlayModule } from '@angular/cdk/overlay';

import { MatDialogModule } from '@angular/material/dialog';
import { SearchRoutingModule } from './search-routing.module';
import { SearchPageComponent } from './search-page';
import { UnitDetailDialogComponent } from './components/unit-detail-dialog/unit-detail-dialog.component';
import { PremiumAccessModalComponent } from './components/premium-access-modal/premium-access-modal.component';
import { PremiumSuccessComponent } from './components/premium-success/premium-success.component';

@NgModule({
  // La recherche publique n'a pas besoin du SharedModule complet (YoupezModule :
  // toutes les composantes Carbon + Material). Les composants de cette page sont
  // `standalone` et déclarent leurs dépendances ; seul `MatDialogModule` reste
  // requis pour le service `MatDialog` (dialog de détail + premium).
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatDialogModule,
    SearchRoutingModule,
    OverlayModule,
    SearchPageComponent,
    UnitDetailDialogComponent,
    PremiumAccessModalComponent,
    PremiumSuccessComponent
  ]
})
export class SearchModule { }