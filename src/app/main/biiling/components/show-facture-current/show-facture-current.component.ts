import { ChangeDetectorRef, Component, OnInit, OnDestroy, TemplateRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Actions, ofActionCompleted, ofActionErrored, ofActionSuccessful, Select, Store } from '@ngxs/store';
import { TableModel, TableRowSize, TableHeaderItem, TableItem, TableModule, PaginationModule } from 'carbon-components-angular';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { sort } from 'src/@youpez';
import { SouscriptionState, SouscriptionModel, SouscriptionPeriodModel, SouscriptionPeriodState, SouscriptionPeriodService, SouscriptionPeriodAction, RoomModel, RoomType, RoomAction, LocataireState, PropertyState } from 'src/app/shared/store';
import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { UtilsString } from 'src/app/shared/utils';
import { PaymentSessionService } from 'src/app/shared/services/payment-session.service';
import { UserProfileState } from 'src/app/shared/store/user-profile';
import { ToggleModule } from 'carbon-components-angular/toggle';
import { ButtonModule } from 'carbon-components-angular/button';
import { IbmIconComponent } from '../../../../../@youpez/components/ibm-icon/ibm-icon.component';
import { NgIf, NgSwitch, NgSwitchCase, NgSwitchDefault, AsyncPipe, CurrencyPipe, DatePipe } from '@angular/common';
import { FlexModule } from '@angular/flex-layout/flex';

@Component({
  selector: 'show-facture-current',
  templateUrl: './show-facture-current.component.html',
  styleUrls: ['./show-facture-current.component.css'],
  standalone: true,
  imports: [FlexModule, NgIf, NgSwitch, NgSwitchCase, IbmIconComponent, NgSwitchDefault, ButtonModule, TableModule, ToggleModule, PaginationModule, AsyncPipe, CurrencyPipe, DatePipe, TranslatePipe]
})
export class ShowFactureCurrentComponent implements OnInit, OnDestroy {
  @Select(SouscriptionPeriodState.selectCurrentPeriodWithDetails) currentPeriodWithDetails$: Observable<SouscriptionPeriodModel>;
  @Select(SouscriptionPeriodState.selectLoadingCurrentPeriod) loadingCurrentPeriod$: Observable<boolean>;
  roomsValueChangeStatus:{isLoading:BehaviorSubject<boolean>,roomId:string, value:BehaviorSubject<boolean>,room:RoomModel}[]=[];

  private destroy$ = new Subject<void>();
  currentPeriod:SouscriptionPeriodModel=null;
  waittingResponse=false;
  isAssignedOpened = false;
  propertyId = null;
  public leftSidebarVisibility: boolean = true;
  
  public property= null;
  public fullModelData=[];
  public model = new TableModel();
  
  public searchModel;
  public size:TableRowSize = 'md';
  public offset = {x: -9, y: 0};
  public batchText = '';

  showSelectionColumn = true;
  enableSingleSelect = false;
  striped = false;
  sortable = true;
  isDataGrid = false;
  noData = false;
  stickyHeader = false;
  skeleton = false;

  @ViewChild('roomTemplate', {static: true}) roomTemplate: TemplateRef<any>;
  @ViewChild('actionTemplate', {static: true}) actionTemplate: TemplateRef<any>;
  @ViewChild('propertyTemplate', {static: true}) propertyTemplate: TemplateRef<any>;
  @ViewChild('paginationTableItemTemplate', {static: true}) paginationTableItemTemplate: TemplateRef<any>;

  constructor(
    private _store:Store,
    private _ngxsAction:Actions,
    private cdr: ChangeDetectorRef,
    private _souscriptionPeriodService: SouscriptionPeriodService,
    private translate: TranslateService,
    private paymentSessionService: PaymentSessionService,
    private route: ActivatedRoute,
    private router: Router
  ){}

  ngOnInit() {
    // Toujours recharger depuis l'API au chargement de la page
    this._store.dispatch(new SouscriptionPeriodAction.FetchCurrentPeriodWithDetails());

    this.currentPeriodWithDetails$.pipe(takeUntil(this.destroy$)).subscribe((period) => {
      if (period) {
        this.currentPeriod = period;
        this.roomsValueChangeStatus = [];
        this.setupUnitsTable();
        this.cdr.detectChanges();
      }
    });

    // Retour apres paiement
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['payment'] === 'success') {
        this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
        this._store.dispatch(new SouscriptionPeriodAction.FetchCurrentPeriodWithDetails());
      }
    });

    this._ngxsAction.pipe(ofActionSuccessful(RoomAction.ChangeStatusActivatedForSouscriptionRoom), takeUntil(this.destroy$)).subscribe((value) => {
      const foundRoom = this.roomsValueChangeStatus.find((u) => u.roomId==value.roomId);
      if (foundRoom) foundRoom.value.next(value.isActiveForSouscription);
      this.cdr.detectChanges();
    });
    this._ngxsAction.pipe(ofActionCompleted(RoomAction.ChangeStatusActivatedForSouscriptionRoom), takeUntil(this.destroy$)).subscribe((value) => {
      const foundRoom = this.roomsValueChangeStatus.find((u) => u.roomId==value.action.roomId);
      if (foundRoom) foundRoom.isLoading.next(false);
      this.cdr.detectChanges();
    });
    this._ngxsAction.pipe(ofActionErrored(RoomAction.ChangeStatusActivatedForSouscriptionRoom), takeUntil(this.destroy$)).subscribe((value) => {
      const foundRoom = this.roomsValueChangeStatus.find((u) => u.roomId==value.roomId);
      if (foundRoom) foundRoom.value.next(value.isActiveForSouscription);
      this.cdr.detectChanges();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  getPage(page: number)
  {
    const end = page * this.model.pageLength;
    const start = end - this.model.pageLength;

    return new Promise(resolve => {
      setTimeout(() => resolve(this.fullModelData.slice(start,end)), 150);
    });
  }

  prepareData(unitsList) {
    return unitsList.map((unit) => {
      const dataForLoading = {
        roomId: unit.unitId,
        room: {
          _id: unit.unitId,
          code: unit.unitCode,
          price: unit.unitPrice,
          isFree: !unit.isEligible,
          isActiveForSouscription: unit.isActiveForSouscription,
          type: RoomType.ROOM,
          property: null,
          medias: []
        } as RoomModel,
        unit,
        isLoading: new BehaviorSubject(false),
        value: new BehaviorSubject(unit.isActiveForSouscription)
      };
      this.roomsValueChangeStatus.push(dataForLoading);
      return ([
        new TableItem({
          data: unit.unitCode,
          className: 'items-center font-bold'
        }),
        new TableItem({
          data: unit.propertyName,
          className: 'items-center'
        }),
        new TableItem({
          data: `${this.getDefaultCurrency()  } ${  unit.unitPrice.toLocaleString(appLocale())}`,
          className: 'items-center'
        }),
        new TableItem({
          data: `${unit.occupiedDays  } ${  this.translate.instant('BILLING.INVOICE.DAYS_SUFFIX')}`,
          className: 'items-center'
        }),
        new TableItem({
          data: unit.isEligible ? this.translate.instant('BILLING.INVOICE.ELIGIBILITY.YES') : this.translate.instant('BILLING.INVOICE.ELIGIBILITY.NO'),
          className: `items-center ${  unit.isEligible ? 'text-green-600' : 'text-red-600'}`
        }),
        new TableItem({
          data: `${this.getDefaultCurrency()  } ${  unit.revenue.toLocaleString(appLocale())}`,
          className: `items-center font-bold ${  unit.revenue > 0 ? 'text-green-600' : 'text-gray-500'}`
        }),
        new TableItem({
          data: dataForLoading,
          template: this.actionTemplate,
          className: 'items-center'
        })
      ]);
    });
  }

  selectPage(page) {
    this.getPage(page).then((data: Array<Array<any>>) => {
      // set the data and update page
      this.model.data = this.prepareData(data);
      this.model.currentPage = page;
    });
  }


  onRowClick(index: number) {
  }

  getLocataireById(locataireid)
  {
    return this._store.select(LocataireState.selectStateLocataire(locataireid));
  }

  getPropertyById(propertyID)
  {
    return this._store.select(PropertyState.selectStateProperty(propertyID));
  }

  onClose(event) {
    this.isAssignedOpened = false;
  }

  onToggleLeftSidebar() {
    this.leftSidebarVisibility = !this.leftSidebarVisibility;
  }

  shouldOpenAssignedOpened() {
    this.isAssignedOpened = true;
  }


  changeStatusRoom(event, roomId)
  {
    const foundRoom = this.roomsValueChangeStatus.find((u) => u.roomId==roomId);
    foundRoom.isLoading.next(true);

    // Utiliser le nouveau service pour mettre à jour le statut
    this._souscriptionPeriodService.toggleUnitStatus(roomId, event).subscribe({
      next: (result) => {
        foundRoom.isLoading.next(false);
        foundRoom.value.next(event);
        // Recharger la période actuelle pour avoir les données mises à jour
        this.loadCurrentPeriodWithDetails();
        this.cdr.detectChanges();
      },
      error: (error) => {
        foundRoom.isLoading.next(false);
        // Le composant a déjà basculé à l'écran : on redonne d'abord la valeur
        // affichée, puis l'ancienne, pour que l'interrupteur revienne vraiment.
        foundRoom.value.next(event);
        this.cdr.detectChanges();
        foundRoom.value.next(!event);
        this.cdr.detectChanges();
      }
    });
  }
  changeSouscriptionOfRoom(roomId,status)
  {
    this.waittingResponse=true;
    this._store.dispatch(new RoomAction.ChangeStatusActivatedForSouscriptionRoom(roomId,status));
  }

  simpleSort(index: number) {
    sort(this.model, index);
  }

  getDefaultCurrency()
  {
    return UtilsString.getDefaultCurrency();
  }

  public loadCurrentPeriodWithDetails(): void {
    this._souscriptionPeriodService.getCurrentPeriodWithDetails().subscribe({
      next: (result) => {
        if (result.data) {
          this.currentPeriod = result.data;
          this.setupUnitsTable();
          this.cdr.detectChanges();
        }
      },
      error: (error) => {
      }
    });
  }

  private setupUnitsTable(): void {
    const unitsData = this.currentPeriod?.unitsDetails;

    if (!unitsData || unitsData.length === 0) {
      return;
    }

    const newModel = new TableModel();

    newModel.header = [
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.CODE'),
        className: 'items-center font-bold'
      }),
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.PROPERTY'),
        className: 'items-center'
      }),
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.PRICE'),
        className: 'items-center'
      }),
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.OCCUPIED_DAYS'),
        className: 'items-center'
      }),
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.ELIGIBLE'),
        className: 'items-center'
      }),
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.AMOUNT'),
        className: 'items-center'
      }),
      new TableHeaderItem({
        data: this.translate.instant('BILLING.INVOICE.TABLE_HEADERS.STATUS'),
        className: 'items-center'
      })
    ];

    // Préparer les données directement
    const preparedData = this.prepareData(unitsData.slice(0, 10));

    this.fullModelData = [...unitsData];
    newModel.data = preparedData;
    newModel.pageLength=10;
    newModel.totalDataLength=unitsData.length;
    this.model = newModel;
  }

  formatPeriodDates(): string {
    if (!this.currentPeriod) return this.translate.instant('BILLING.INVOICE.PERIOD_UNDEFINED');

    const start = new Date(this.currentPeriod.startedAt).toLocaleDateString(appLocale());
    const end = new Date(this.currentPeriod.endedAt).toLocaleDateString(appLocale());
    return `${start} - ${end}`;
  }

  getPeriodStatus(): string {
    if (!this.currentPeriod) return 'N/A';

    switch (this.currentPeriod.state) {
    case 'payed': return this.translate.instant('BILLING.INVOICE.PERIOD_STATUS.PAID');
    case 'waiting': return this.translate.instant('BILLING.INVOICE.PERIOD_STATUS.WAITING');
    case 'unpaid': return this.translate.instant('BILLING.INVOICE.PERIOD_STATUS.UNPAID');
    default: return this.translate.instant('BILLING.INVOICE.PERIOD_STATUS.UNKNOWN');
    }
  }

  getPeriodStatusColor(): string {
    if (!this.currentPeriod) return 'secondary';

    switch (this.currentPeriod.state) {
    case 'payed': return 'success';
    case 'waiting': return 'warning';
    case 'unpaid': return 'danger';
    default: return 'secondary';
    }
  }

  // Méthodes pour calculer les totaux
  getTotalRevenue(): number {
    return this.currentPeriod?.totalUnitsRevenue || 0;
  }

  getTotalServiceFees(): number {
    return this.currentPeriod?.calculatedAmount || 0;
  }

  /** Reste à payer sur cette période : 0 si elle est réglée ou non facturée. */
  getRemainingDue(): number {
    const state = this.currentPeriod?.state;
    if (state === 'payed' || state === 'should_not_payed') return 0;
    return this.getTotalServiceFees();
  }

  getOccupiedUnitsCount(): number {
    return this.currentPeriod?.occupiedUnitsCount || 0;
  }

  getTotalUnitsCount(): number {
    return this.currentPeriod?.unitsDetails?.length || 0;
  }

  payCurrentPeriod(): void {
    if (!this.currentPeriod) return;
    if (this.currentPeriod.state === 'payed' || this.currentPeriod.state === 'should_not_payed') return;
    if (!this.currentPeriod.calculatedAmount) return;

    const lang = window.location.pathname.split('/')[1] || 'fr';
    const profile = this._store.selectSnapshot(UserProfileState.selectStateUserProfile);
    const currentPath = window.location.pathname;

    this.paymentSessionService.createAndRedirect(lang, {
      context: 'SUBSCRIPTION',
      amount: this.currentPeriod.calculatedAmount,
      amountEditable: false,
      currency: 'XAF',
      description: this.translate.instant('BILLING.HISTORY.NDEWA360_SUBSCRIPTION_2', { p0: this.currentPeriod.billingRef }),
      reference: this.currentPeriod._id,
      userId: profile?._id,
      userEmail: profile?.email,
      metadata: { periodId: this.currentPeriod._id, lang },
      successRedirectPath: `${currentPath}?payment=success`,
      cancelRedirectPath: currentPath
    });
  }
}