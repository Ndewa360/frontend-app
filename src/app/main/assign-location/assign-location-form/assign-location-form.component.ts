import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ViewEncapsulation } from '@angular/core';
import { FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Store } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { isFormItemValid } from 'src/@youpez';
import { LocataireModel, LocataireState, RoomModel, RoomState } from 'src/app/shared/store';
import { UtilsString } from 'src/app/shared/utils';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { YoupezAlertComponent } from '../../../../@youpez/components/alert/alert.component';
import { ToggleModule } from 'carbon-components-angular/toggle';
import { DropdownModule } from 'carbon-components-angular/dropdown';
import { InputModule, ComboBoxModule, DatePickerModule, NumberModule } from 'carbon-components-angular';
import { FlexModule } from '@angular/flex-layout/flex';

@Component({
  selector: 'assign-location-form',
  templateUrl: './assign-location-form.component.html',
  styleUrls: ['./assign-location-form.component.css'],
  encapsulation: ViewEncapsulation.None,
  standalone: true,
  imports: [
    FormsModule,
    ReactiveFormsModule,
    FlexModule,
    InputModule,
    ComboBoxModule,
    DropdownModule,
    ToggleModule,
    DatePickerModule,
    NumberModule,
    YoupezAlertComponent,
    TranslatePipe
  ]
})
export class AssignLocationFormComponent implements OnInit, OnChanges, OnDestroy {
  public formGroup = null;
  private destroy$ = new Subject<void>();

  @Input() propertyID:string=null;
  @Input() roomSelected:RoomModel = null;
  @Input() locataireSelected:LocataireModel=null;  

  roomList = [];
  locataireList = [];
  fiancialStateList = [
    {
      content:'Initial',
      valueType:'initial',
      selected:true
    },
    {
      content:this.translate.instant('ASSIGNMENT_PAGE.IN_ADVANCE'),
      valueType:'en_avance',
      selected:false
    },
    {
      content:this.translate.instant('ASSIGNMENT_PAGE.IN_ARREARS'),
      valueType:'avec_arriere',
      selected:false
    }
  ];
  @Output() onSendLocationData:EventEmitter<
    {
      locataire?: any,
      room?: any,
      entryDate?:Date
    }> = new EventEmitter();

  
  constructor(private translate: TranslateService, 
    private formBuilder:FormBuilder,
    private _store:Store
  ){}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  ngOnInit(): void {

    this.formGroup = this.formBuilder.group({
      roomId: [null, [Validators.required]],
      locataireId: [null, [Validators.required]],
      startedDate: [null],
      isKnowExactDateEntry:[false],
      initialFinancialState:[this.fiancialStateList[0], [Validators.required]],
      initialSolde:[0]
    });
    this.formGroup.valueChanges.subscribe(() => {      
      this.isFormValid();
    });
    this.formGroup.controls['initialSolde'].disable();

    this.formGroup.controls['isKnowExactDateEntry'].valueChanges.subscribe((value) => {
      if(value) {
        this.formGroup.controls['startedDate'].enable();
        this.formGroup.controls['startedDate'].setValidators([Validators.required]);
      }
      else {
        this.formGroup.controls['startedDate'].disable();
        this.formGroup.controls['startedDate'].clearValidators();
      }
      this.formGroup.controls['startedDate'].updateValueAndValidity();
    });

    this.formGroup.controls['initialFinancialState'].valueChanges.subscribe((value) => {
      if(value==null) return;
      if(value.valueType == 'initial') {
        this.formGroup.controls['initialSolde'].clearValidators();
        this.formGroup.controls['initialSolde'].disable();
      }
      else {
        this.formGroup.controls['initialSolde'].setValidators([Validators.required]);
        this.formGroup.controls['initialSolde'].enable();
      }
      this.formGroup.controls['initialSolde'].updateValueAndValidity();

    });

  }

  ngOnChanges(changes: SimpleChanges): void {
    if( (changes['propertyID'] && changes['propertyID'].currentValue != null) ||
        (changes['roomSelected'] && changes['roomSelected'].currentValue != null) ||
      (changes['locataireSelected'] && changes['locataireSelected'].currentValue != null) 
    ) this.askForUpdate();
  }

  // Correction #7 : takeUntil(destroy$) sur chaque abonnement pour éviter les fuites mémoire
  askForUpdate() {
    if (!this.propertyID || !this.formGroup) return;
    this._store.select(RoomState.selectStateFreeRoomByPropertyId(this.propertyID))
      .pipe(takeUntil(this.destroy$))
      .subscribe((roomList: RoomModel[]) => {
        this.roomList = roomList.map((value) => ({ content: value.code, valueType: value._id, selected: (this.roomSelected && this.roomSelected._id == value._id) ? true : false }));
        if (this.roomSelected) this.formGroup.get('roomId').setValue({ content: this.roomSelected.code, valueType: this.roomSelected._id });
      });

    this._store.select(LocataireState.selectStateFreeLocataireByPropertyId(this.propertyID))
      .pipe(takeUntil(this.destroy$))
      .subscribe((locataireList: LocataireModel[]) => {
        this.locataireList = locataireList.map((value) => ({ content: value.fullName, valueType: value._id, selected: (this.locataireSelected && this.locataireSelected._id == value._id) ? true : false }));
        if (this.locataireSelected) this.formGroup.get('locataireId').setValue({ content: this.locataireSelected._id, valueType: this.locataireSelected._id });
      });
  }

  // Correction #11 : refreshComponent ne rappelle plus ngOnInit() directement
  refreshComponent() {
    this.roomList = [];
    this.locataireList = [];
    // Recréer le formulaire proprement sans appeler ngOnInit()
    this.formGroup = this.formBuilder.group({
      roomId: [null, [Validators.required]],
      locataireId: [null, [Validators.required]],
      startedDate: [null],
      isKnowExactDateEntry: [false],
      initialFinancialState: [this.fiancialStateList[0], [Validators.required]],
      initialSolde: [0]
    });
    this.formGroup.controls['initialSolde'].disable();
    this.askForUpdate();
  }


  onSubmit()
  {

  }

  submit() {
    this.formGroup.markAllAsTouched();
  }

  reset() {
    this.formGroup.reset();
  }

  isValid(name) {
    return isFormItemValid(this.formGroup, name);
  }

  isFormValid() {
    if (!this.formGroup.valid) {
      return false;
    }
    const dataToEmit = {
      locataire:this.formGroup.value.locataireId.valueType, 
      room:this.formGroup.value.roomId.valueType,
      isKnowExactDateEntry: this.formGroup.value.isKnowExactDateEntry,
      initialFinancialState: this.formGroup.value.initialFinancialState.valueType,
      initialSolde: this.formGroup.value.initialSolde
    };
    if(this.formGroup.value.isKnowExactDateEntry) {
      if(this.formGroup.value.startedDate == null) return false;
      dataToEmit['entryDate']=this.formGroup.value.startedDate[0];
    }
    

    this.onSendLocationData.emit(dataToEmit);
    return true;
  }

  getMoney()
  {
    return UtilsString.getDefaultCurrency();
  }

}
