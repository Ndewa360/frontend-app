import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { Component, Inject, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog';
import { Store, Actions, ofActionSuccessful, ofActionCompleted } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';

import { 
  RoomModel, 
  RoomAction, 
  RoomType,
  PropertyModel 
} from 'src/app/shared/store';
import {
  SubscriptionLimitAction,
  SubscriptionLimitState
} from 'src/app/shared/store/subscription-limit';
import {
  SubscriptionLimitModalComponent,
  SubscriptionLimitModalData
} from 'src/app/shared/components/subscription-limit-modal/subscription-limit-modal.component';
import { NgFor, NgIf } from '@angular/common';

export interface UnitModalData {
  mode: 'create' | 'edit';
  property: PropertyModel;
  unit?: RoomModel;
}

@Component({
  selector: 'app-modern-unit-modal',
  templateUrl: './modern-unit-modal.component.html',
  styleUrls: ['./modern-unit-modal.component.scss'],
  standalone: true,
  imports: [FormsModule, ReactiveFormsModule, NgFor, NgIf, TranslatePipe]
})
export class ModernUnitModalComponent implements OnInit, OnDestroy {
  formGroup: FormGroup;
  isLoading = false;
  
  // Room types
  roomTypes = [
    { value: RoomType.ROOM, label: this.translate.instant('ROOM_TYPES.ROOM'), icon: 'bed' },
    { value: RoomType.STUDIO, label: this.translate.instant('ROOM_TYPES.STUDIO'), icon: 'home' },
    { value: RoomType.SIMPLE_APARTMENT, label: this.translate.instant('ROOM_TYPES.SIMPLE_APARTMENT'), icon: 'apartment' },
    { value: RoomType.FURNISHED_APARTMENT, label: this.translate.instant('ROOM_TYPES.FURNISHED_APARTMENT'), icon: 'chair' }
  ];
  
  private destroy$ = new Subject<void>();

  // Déterminer si l'utilisateur est un agent
  isAgent = false;
  currentUser: any = null;
 
  constructor(
    private formBuilder: FormBuilder,
    private store: Store,
    private actions: Actions,
    private toastr: ToastrService,
    private translate: TranslateService,
    private dialog: MatDialog,
    private dialogRef: MatDialogRef<ModernUnitModalComponent>,
    private cdr: ChangeDetectorRef,
    @Inject(MAT_DIALOG_DATA) public data: UnitModalData
  ) {
    // Vérifier si l'utilisateur est un agent
    this.currentUser = this.store.selectSnapshot(state => state.userProfile?.user);
    this.isAgent = this.currentUser?.userType === 'AGENT';
    
    this.initializeForm();
  }

  ngOnInit(): void {
    this.setupActionListeners();
    this.updateRoomTypes();
    
    if (this.data.mode === 'edit' && this.data.unit) {
      this.populateForm();
      this.cdr.detectChanges();
    }
  }

  private updateRoomTypes(): void {
    this.roomTypes = [
      { value: RoomType.ROOM, label: this.translate.instant('ROOM_TYPES.ROOM'), icon: 'bed' },
      { value: RoomType.STUDIO, label: this.translate.instant('ROOM_TYPES.STUDIO'), icon: 'home' },
      { value: RoomType.SIMPLE_APARTMENT, label: this.translate.instant('ROOM_TYPES.SIMPLE_APARTMENT'), icon: 'apartment' },
      { value: RoomType.FURNISHED_APARTMENT, label: this.translate.instant('ROOM_TYPES.FURNISHED_APARTMENT'), icon: 'chair' }
    ];
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeForm(): void {
    this.formGroup = this.formBuilder.group({
      // Informations de base
      code: [{value: '', disabled: true}],
      type: [RoomType.ROOM, [Validators.required]],
      price: [0, [Validators.required, Validators.min(1000)]],
      description: [''],
      
      // Spécificités
      numberOfBathroom: [1, [Validators.min(0)]],
      numberOfLivingRoom: [0, [Validators.min(0)]],
      numberOfShower: [1, [Validators.min(0)]],
      isInternalShower: [true],
      hasKitchen: [false],
      isInternalKitchen: [false],
      numberOfKitchen: [0, [Validators.min(0)]],
      numberOfRooms: [null, [Validators.min(1)]], 
      
      // Caution
      shouldPayCaution: [false],
      cautionPrice: [0, [Validators.min(0)]],
      
      // Visibilité
      isActiveForSouscription: [true],
      isShowToPublic: [false],
      
      // Statut de disponibilité (pour les agents)
      isFree: [true]
    });

    // Watchers pour les dépendances
    this.formGroup.get('hasKitchen')?.valueChanges.subscribe(hasKitchen => {
      const kitchenCountControl = this.formGroup.get('numberOfKitchen');
      const internalKitchenControl = this.formGroup.get('isInternalKitchen');
      
      if (hasKitchen) {
        kitchenCountControl?.setValue(Math.max(1, kitchenCountControl?.value || 0));
      } else {
        kitchenCountControl?.setValue(0);
        internalKitchenControl?.setValue(false);
      }
    });

    this.formGroup.get('shouldPayCaution')?.valueChanges.subscribe(shouldPay => {
      const cautionPriceControl = this.formGroup.get('cautionPrice');
      if (!shouldPay) {
        cautionPriceControl?.setValue(0);
      }
    });
    
    // Validation personnalisée pour s'assurer que le formulaire est valide
    this.formGroup.statusChanges.subscribe(status => {
    });
  }
  
  // Helper pour déboguer les erreurs de validation
  private getFormErrors(): any {
    const errors: any = {};
    Object.keys(this.formGroup.controls).forEach(key => {
      const control = this.formGroup.get(key);
      if (control && control.errors) {
        errors[key] = control.errors;
      }
    });
    return errors;
  }

  private populateForm(): void {
    if (this.data.unit) {
      const unit = this.data.unit;
      this.formGroup.patchValue({
        code: unit.code || null,
        type: unit.type || RoomType.ROOM,
        price: unit.price || 0,
        description: unit.description || '',
        numberOfBathroom: unit.specifity?.numberOfBathroom ?? 1,
        numberOfLivingRoom: unit.specifity?.numberOfLivingRoom || 0,
        numberOfShower: unit.specifity?.numberOfShower ?? 1,
        isInternalShower: unit.specifity?.isInternalShower ?? true,
        hasKitchen: unit.specifity?.hasKitchen ?? false,
        isInternalKitchen: unit.specifity?.isInternalKitchen ?? false,
        numberOfKitchen: unit.specifity?.numberOfKitchen || 0,
        numberOfRooms: unit.specifity?.numberOfRooms || null,
        shouldPayCaution: unit.shouldPayCaution ?? false,
        cautionPrice: unit.cautionPrice || 0,
        isActiveForSouscription: unit.isActiveForSouscription ?? true,
        isShowToPublic: unit.isShowToPublic ?? false,
        isFree: unit.isFree ?? true
      });

      // Le prix reste modifiable même si l'unité est occupée : le locataire en
      // place garde son loyer ce mois-ci et prend le nouveau prix le mois
      // suivant ; les mois passés et les baux terminés ne changent pas.

      // Le code est toujours désactivé (généré automatiquement)
      this.formGroup.get('code')?.disable();

    }
  }

  /**
   * Vérifier si l'unité est occupée
   */
  isUnitOccupied(): boolean {
    const unit: any = this.data.unit;
    if (!unit) return false;

    // `locataire` peut être un id (string), un objet peuplé ou un tableau
    // selon le endpoint : l'ancien `.length > 0` donnait 24 pour un id.
    if (unit.isFree === true) return false;
    const tenant = unit.locataire;
    if (Array.isArray(tenant)) return tenant.length > 0;
    if (tenant && typeof tenant === 'object') {
      return !!(tenant._id || tenant.fullName || tenant.name);
    }
    return !!tenant;
  }

  private setupActionListeners(): void {
    // Succès de création
    this.actions.pipe(
      ofActionSuccessful(RoomAction.CreateRoom),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.isLoading = false;
      this.toastr.success(
        this.translate.instant('NOTIFICATIONS.UNIT_CREATED'),
        'Ndewa360°'
      );
      this.dialogRef.close(true);
    });

    // Succès de modification
    this.actions.pipe(
      ofActionSuccessful(RoomAction.UpdateRoom),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.isLoading = false;
      this.toastr.success(
        this.translate.instant('NOTIFICATIONS.UNIT_UPDATED'),
        'Ndewa360°'
      );
      this.dialogRef.close(true);
    });

    // Erreurs de création — via ofActionCompleted pour accéder à result.error
    this.actions.pipe(
      ofActionCompleted(RoomAction.CreateRoom),
      takeUntil(this.destroy$)
    ).subscribe((completion) => {
      if (!completion.result.successful) {
        this.isLoading = false;
        const errorCode = (completion.result.error as any)?.error?.error;
        if (errorCode === 'Account/Suspended') {
          this.showAccountSuspendedModal();
        } else if (errorCode === 'RoomLimit/Exceeded') {
          const status = this.store.selectSnapshot(SubscriptionLimitState.selectSubscriptionStatus);
          this.showRoomLimitModal(status?.unitsPerPropertyLimit ?? 8);
        }
        // Autres erreurs : message du serveur déjà affiché ; la saisie reste en place.
      }
    });

    // Erreurs de modification
    this.actions.pipe(
      ofActionCompleted(RoomAction.UpdateRoom),
      takeUntil(this.destroy$)
    ).subscribe((completion) => {
      if (!completion.result.successful) {
        // Message du serveur déjà affiché ; la saisie reste en place.
        this.isLoading = false;
      }
    });
  }

  async onSubmit(): Promise<void> {
    if (this.formGroup.invalid || this.isLoading) {
      this.formGroup.markAllAsTouched();
      return;
    }

    // Pour la création, vérifier les limites d'abord
    if (this.data.mode === 'create') {
      this.checkRoomLimits();
      return;
    }

    // Pour l'édition, procéder directement
    this.createOrUpdateRoom();
  }

  private checkRoomLimits(): void {
    // Différer la mutation pour éviter NG0100 (ExpressionChangedAfterItHasBeenCheckedError)
    Promise.resolve().then(() => {
      this.isLoading = true;
      this.cdr.detectChanges();

      this.store.dispatch(new SubscriptionLimitAction.GetSubscriptionStatus()).subscribe({
        next: () => {
          const status = this.store.selectSnapshot(SubscriptionLimitState.selectSubscriptionStatus);
          if (!status) {
            this.createOrUpdateRoom();
            return;
          }

          if (status.accountStatus === 'suspended') {
            this.isLoading = false;
            this.cdr.detectChanges();
            this.showAccountSuspendedModal();
            return;
          }

          // Créer une unité n'a pas d'effet sur le forfait : seuls les
          // logements occupés comptent (le passage au Pro est annoncé
          // par email et notification lors de l'occupation du 5e logement).
          this.createOrUpdateRoom();
        },
        error: () => {
          this.isLoading = false;
          this.cdr.detectChanges();
          this.createOrUpdateRoom();
        }
      });
    });
  }

  private async createOrUpdateRoom(): Promise<void> {
    this.isLoading = true;

    try {
      // Récupérer les données du formulaire, y compris les champs désactivés
      const formData = this.formGroup.getRawValue(); // getRawValue() inclut les champs désactivés
      // Les photos se gèrent dans la galerie de l'unité : les renvoyer d'ici
      // remplaçait la liste à jour par celle connue à l'ouverture.
      const unitData: any = {
        ...formData,
        specifity: {
          numberOfBathroom: formData.numberOfBathroom,
          numberOfLivingRoom: formData.numberOfLivingRoom,
          numberOfShower: formData.numberOfShower,
          isInternalShower: formData.isInternalShower,
          hasKitchen: formData.hasKitchen,
          isInternalKitchen: formData.isInternalKitchen,
          numberOfKitchen: formData.numberOfKitchen,
          numberOfRooms: this.isApartment() ? (formData.numberOfRooms || null) : null
        }
      };

      //suppression des properietés rédondantes
      delete unitData.hasKitchen;
      delete unitData.isInternalKitchen;
      delete unitData.isInternalShower;
      delete unitData.numberOfKitchen;
      delete unitData.numberOfLivingRoom;
      delete unitData.numberOfShower;
      delete unitData.numberOfBathroom;
      delete unitData.numberOfRooms;

      if (this.data.mode === 'create') {
        delete unitData.code;
        this.store.dispatch(new RoomAction.CreateRoom(unitData, this.data.property._id));
      } else {
        this.store.dispatch(new RoomAction.UpdateRoom(unitData, this.data.unit!._id));
      }
    } catch (error) {
      this.isLoading = false;
    }
  }

  private showRoomLimitModal(currentLimit: number = 8): void {
    const modalData: SubscriptionLimitModalData = {
      type: 'limit_reached',
      currentLimit,
      limitType: 'room'
    };

    const dialogRef = this.dialog.open(SubscriptionLimitModalComponent, {
      width: '600px',
      disableClose: true,
      data: modalData
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result?.upgraded) {
        // L'utilisateur a upgradé, permettre la création
        this.createOrUpdateRoom();
      }
      // Sinon, ne rien faire (l'utilisateur a annulé)
    });
  }

  private showAccountSuspendedModal(): void {
    const modalData: SubscriptionLimitModalData = {
      type: 'account_suspended'
    };

    const dialogRef = this.dialog.open(SubscriptionLimitModalComponent, {
      width: '600px',
      disableClose: true,
      data: modalData
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result?.reactivated) {
        // Le compte a été réactivé, permettre la création
        this.createOrUpdateRoom();
      }
    });
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }

  // Getters pour la validation
  get code() { return this.formGroup.get('code'); }
  get type() { return this.formGroup.get('type'); }
  get price() { return this.formGroup.get('price'); }
  get cautionPrice() { return this.formGroup.get('cautionPrice'); }

  getTitle(): string {
    return this.data.mode === 'create' ? 'UNIT_MANAGEMENT.ADD_UNIT' : 'UNIT_MANAGEMENT.EDIT_UNIT';
  }

  getSubmitText(): string {
    if (this.isLoading) {
      return this.data.mode === 'create' ? 'UNIT_MANAGEMENT.CREATING' : 'UNIT_MANAGEMENT.UPDATING';
    }
    return this.data.mode === 'create' ? 'UNIT_MANAGEMENT.CREATE_UNIT' : 'UNIT_MANAGEMENT.UPDATE_UNIT';
  }

  getRoomTypeIcon(type: RoomType): string {
    const roomType = this.roomTypes.find(rt => rt.value === type);
    return roomType?.icon || 'home';
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  // Validation helpers
  hasKitchen(): boolean {
    return this.formGroup.get('hasKitchen')?.value || false;
  }

  isApartment(): boolean {
    const type = this.formGroup.get('type')?.value;
    return type === RoomType.SIMPLE_APARTMENT || type === RoomType.FURNISHED_APARTMENT;
  }

  shouldPayCaution(): boolean {
    return this.formGroup.get('shouldPayCaution')?.value || false;
  }

  triggerImagesInput(): void {
    const input = document.getElementById('imagesInput') as HTMLInputElement;
    if (input) {
      input.click();
    }
  }
}
