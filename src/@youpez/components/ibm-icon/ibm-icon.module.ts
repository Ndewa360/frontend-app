import { NgModule } from '@angular/core';
import { IconModule } from 'carbon-components-angular';
import { IbmIconComponent } from './ibm-icon.component';
import { IbmIconRegistry } from './ibm-icon.registry';

@NgModule({
  imports: [IconModule, IbmIconComponent],
  exports: [IbmIconComponent, IconModule]
})
export class IbmIconModule {
  constructor(_registry: IbmIconRegistry) {}
}
