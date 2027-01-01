import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { currentRent } from 'src/app/shared/utils/lease-rent';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { Component, Inject, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Store, Actions, ofActionSuccessful, ofActionErrored } from '@ngxs/store';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { ModalTranslationService } from '../../../../shared/services/modal-translation.service';
import { 
  LocationModel, 
  LocationAction, 
  LocataireModel,
  RoomModel
} from 'src/app/shared/store';
import { NgIf, NgFor } from '@angular/common';
import { FormUtils } from 'src/app/shared/utils';
import { toLocalIsoDate } from 'src/app/shared/utils/local-date';

export interface ContractTerminationModalData {
  location: LocationModel;
  tenant?: LocataireModel;
  room?: RoomModel;
}

@Component({
  selector: 'app-modern-contract-termination-modal',
  templateUrl: './modern-contract-termination-modal.component.html',
  styleUrls: ['./modern-contract-termination-modal.component.scss'],
  standalone: true,
  imports: [NgIf, FormsModule, ReactiveFormsModule, NgFor, TranslatePipe]
})
export class ModernContractTerminationModalComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;

  formGroup: FormGroup;
  isLoading = false;
  
  // Raisons de résiliation prédéfinies (seront traduites dynamiquement)
  terminationReasons: Array<{value: string, label: string, description: string}> = [];
  
  private destroy$ = new Subject<void>();

  constructor(
    private formBuilder: FormBuilder,
    private store: Store,
    private actions: Actions,
    private toastr: ToastrService,
    private translate: TranslateService,
    private modalTranslation: ModalTranslationService,
    private dialogRef: MatDialogRef<ModernContractTerminationModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: ContractTerminationModalData
  ) {
    this.initializeForm();
    this.initializeTerminationReasons();
  }

  ngOnInit(): void {
    this.setupActionListeners();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Initialise les raisons de résiliation traduites
   */
  private initializeTerminationReasons(): void {
    this.terminationReasons = [
      {
        value: 'END_OF_LEASE',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.END_OF_LEASE'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.END_OF_LEASE')
      },
      {
        value: 'TENANT_REQUEST',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.TENANT_REQUEST'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.TENANT_REQUEST')
      },
      {
        value: 'NON_PAYMENT',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.NON_PAYMENT'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.NON_PAYMENT')
      },
      {
        value: 'BREACH_OF_CONTRACT',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.BREACH_OF_CONTRACT'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.BREACH_OF_CONTRACT')
      },
      {
        value: 'PROPERTY_SALE',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.PROPERTY_SALE'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.PROPERTY_SALE')
      },
      {
        value: 'RENOVATION',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.RENOVATION'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.RENOVATION')
      },
      {
        value: 'OTHER',
        label: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASONS.OTHER'),
        description: this.translate.instant('MODALS.CONTRACT_TERMINATION.REASON_DESCRIPTIONS.OTHER')
      }
    ];
  }

  private initializeForm(): void {
    const today = toLocalIsoDate();
    
    this.formGroup = this.formBuilder.group({
      terminationDate: [today, [Validators.required]],
      terminationReason: ['', [Validators.required]],
      customReason: [''],
      notes: [''],
      refundDeposit: [true],
      refundAmount: [0, [Validators.min(0)]],
      finalInspectionDate: [''],
      handoverDate: [''],
      confirm: [false, [Validators.requiredTrue]]
    });

    // Watchers
    this.formGroup.get('terminationReason')?.valueChanges.subscribe(reason => {
      const customReasonControl = this.formGroup.get('customReason');
      if (reason === 'OTHER') {
        customReasonControl?.setValidators([Validators.required]);
      } else {
        customReasonControl?.clearValidators();
        customReasonControl?.setValue('');
      }
      customReasonControl?.updateValueAndValidity();
    });

    this.formGroup.get('refundDeposit')?.valueChanges.subscribe(shouldRefund => {
      const refundAmountControl = this.formGroup.get('refundAmount');
      if (!shouldRefund) {
        refundAmountControl?.setValue(0);
      }
    });
  }

  private setupActionListeners(): void {
    // Succès de résiliation
    this.actions.pipe(
      ofActionSuccessful(LocationAction.RemoveAssignationLocation),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.isLoading = false;
      this.toastr.success(this.translate.instant(this.isScheduled() ? 'CONTRACT_TERMINATION.SCHEDULED.SAVED' : 'NOTIFICATIONS.CONTRACT_TERMINATED_SUCCESS'), 'Ndewa360°');
      this.dialogRef.close(true);
    });

    // Erreur
    this.actions.pipe(
      ofActionErrored(LocationAction.RemoveAssignationLocation),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      // Message du serveur déjà affiché ; la saisie reste en place.
      this.isLoading = false;
    });
  }

  onSubmit(): void {
    if (this.formGroup.invalid || this.isLoading) {
      this.formGroup.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    
    const formData = this.formGroup.value;
    
    const refund = !this.isScheduled() && formData.refundDeposit ? Number(formData.refundAmount) || 0 : 0;

    this.store.dispatch(new LocationAction.RemoveAssignationLocation(this.data.location._id, FormUtils.removeNullAttribut({
      terminationDate: formData.terminationDate,
      removeReason: formData.terminationReason === 'OTHER' ? formData.customReason : this.getReasonLabel(formData.terminationReason),
      terminationNotes: formData.notes,
      finalInspectionDate: formData.finalInspectionDate,
      handoverDate: formData.handoverDate,
      // Seulement si une somme est rendue : elle est contrôlée avec la caution reçue.
      refundAmount: refund > 0 ? refund : null
    })));
  }

  /** Date de fin après aujourd'hui : le bail continue jusque-là. */
  isScheduled(): boolean {
    const end = this.formGroup.get('terminationDate')?.value;
    const start = this.data.location?.startedAt ? toLocalIsoDate(new Date(this.data.location.startedAt)) : '';
    return !!end && end > toLocalIsoDate() && end >= start;
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }

  // Getters pour la validation
  get terminationDate() { return this.formGroup.get('terminationDate'); }
  get terminationReason() { return this.formGroup.get('terminationReason'); }
  get customReason() { return this.formGroup.get('customReason'); }
  get refundAmount() { return this.formGroup.get('refundAmount'); }
  get confirm() { return this.formGroup.get('confirm'); }

  // Getters pour l'affichage
  getTenantName(): string {
    return this.data.tenant?.fullName || this.translate.instant('CONTRACT_TERMINATION.UNKNOWN');
  }

  getRoomCode(): string {
    return this.data.room?.code || this.translate.instant('CONTRACT_TERMINATION.UNKNOWN');
  }

  isFutureLocation(): boolean {
    if (!this.data.location?.startedAt) return false;
    return new Date(this.data.location.startedAt) > new Date();
  }

  getContractStartDate(): string {
    if (!this.data.location?.startedAt) return this.translate.instant('CONTRACT_TERMINATION.UNKNOWN');
    return new Date(this.data.location.startedAt).toLocaleDateString(this.translate.currentLang === 'en' ? 'en-GB' : 'fr-FR', {
      day: '2-digit', month: 'long', year: 'numeric'
    });
  }

  getContractDuration(): string {
    if (!this.data.location?.startedAt) return this.translate.instant('CONTRACT_TERMINATION.UNKNOWN');
    if (this.isFutureLocation()) return this.translate.instant('CONTRACT_TERMINATION.NOT_STARTED');

    const diffDays = Math.ceil((new Date().getTime() - new Date(this.data.location.startedAt).getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 30) return this.translate.instant('CONTRACT_TERMINATION.DAYS', { n: diffDays });
    if (diffDays < 365) return this.translate.instant('CONTRACT_TERMINATION.MONTHS', { n: Math.floor(diffDays / 30) });
    const years = Math.floor(diffDays / 365);
    const months = Math.floor((diffDays % 365) / 30);
    const text = this.translate.instant('CONTRACT_TERMINATION.YEARS', { n: years });
    return months > 0 ? `${text}, ${this.translate.instant('CONTRACT_TERMINATION.MONTHS', { n: months })}` : text;
  }

  getMonthlyRent(): string {
    const rent = currentRent(this.data.location, this.data.room);
    return rent ? this.formatPrice(rent) : this.translate.instant('CONTRACT_TERMINATION.UNKNOWN');
  }

  getDepositAmount(): string {
    if (!this.data.room?.cautionPrice) return this.translate.instant('CONTRACT_TERMINATION.NO_DEPOSIT');
    return this.formatPrice(this.data.room.cautionPrice);
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat(appLocale(), {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0
    }).format(price);
  }

  getReasonLabel(value: string): string {
    const reason = this.terminationReasons.find(r => r.value === value);
    return reason?.label || value;
  }

  isCustomReasonRequired(): boolean {
    return this.formGroup.get('terminationReason')?.value === 'OTHER';
  }

  shouldShowRefundAmount(): boolean {
    return this.formGroup.get('refundDeposit')?.value === true;
  }

  setRefundToFullDeposit(): void {
    if (this.data.room?.cautionPrice) {
      this.formGroup.patchValue({
        refundAmount: this.data.room.cautionPrice
      });
    }
  }

  calculateProportionalRefund(): void {
    // Logique pour calculer un remboursement proportionnel
    // basé sur la durée restante du contrat, etc.
    if (this.data.room?.cautionPrice) {
      // Exemple: 80% de la caution
      const proportionalAmount = Math.floor(this.data.room.cautionPrice * 0.8);
      this.formGroup.patchValue({
        refundAmount: proportionalAmount
      });
    }
  }

  getSubmitText(): string {
    if (this.isLoading) {
      return this.translate.instant('CONTRACT_TERMINATION.IN_PROGRESS');
    }
    return this.translate.instant(this.isScheduled() ? 'CONTRACT_TERMINATION.SCHEDULED.SUBMIT' : 'CONTRACT_TERMINATION.TITLE');
  }
}
