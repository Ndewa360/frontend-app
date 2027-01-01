import { Component, Input, OnInit, ViewEncapsulation } from '@angular/core';
import { Select, Store } from '@ngxs/store';
import { Observable } from 'rxjs';
import { GlobalState } from 'src/app/shared/store';
import { TranslatePipe } from '@ngx-translate/core';
import { NgIf, AsyncPipe } from '@angular/common';

@Component({
  selector: 'youpez-loader',
  templateUrl: './app-loader.component.html',
  styleUrls: ['./app-loader.component.scss'],
  standalone: true,
  imports: [NgIf, AsyncPipe, TranslatePipe]
})
export class AppLoaderComponent implements OnInit{
  @Input() title = '';
  @Select(GlobalState.selectStateHasConnexionInternet) hasInternetConnexionState$:Observable<boolean>;
  constructor(
    private _store:Store
  ){}
  ngOnInit(): void {
    // this.hasInternetConnexionState$.subscribe((value)=>console.log("Has connexion",value))
    
  }


}
