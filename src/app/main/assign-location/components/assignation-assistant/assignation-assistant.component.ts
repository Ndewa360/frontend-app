import { appLocale } from 'src/app/shared/services/localization/app-locale';
import { Component, OnInit, OnDestroy, Input, Output, EventEmitter } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject, Observable } from 'rxjs';
import { takeUntil, distinctUntilChanged, debounceTime } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';


import {
  AssignationConfig,
  EtapeAssistant,
  AssistantState,
  TypeLocataire,
  NouveauLocataireConfig,
  LocataireExistantConfig,
  EcritureComptablePreview,
  ResumeEcritures,
  TypePaiementInitial
} from 'src/app/shared/models/assignation-assistant.model';

import { AssignationAssistantService } from 'src/app/shared/services/assignation-assistant.service';
import { SubscriptionLimitService } from 'src/app/shared/services/subscription-limit.service';
import { FREE_MAX_OCCUPIED_UNITS, PricingSummary, formatFcfa, proTierForRent } from 'src/app/shared/pricing/pricing-grid';
import {
  PropertyModel,
  RoomModel,
  LocataireModel,
  RoomState,
  LocataireState,
  LocataireAction,
  RoomAction,
  LocationAction
} from 'src/app/shared/store';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { SelectModule } from 'carbon-components-angular';
import { NgIf, NgFor, NgClass, CurrencyPipe, DatePipe } from '@angular/common';

@Component({
  selector: 'assignation-assistant',
  templateUrl: './assignation-assistant.component.html',
  styleUrls: ['./assignation-assistant.component.css'],
  standalone: true,
  imports: [NgIf, NgFor, FormsModule, ReactiveFormsModule, SelectModule, ExtendedModule, NgClass, TranslatePipe, CurrencyPipe, DatePipe]
})
export class AssignationAssistantComponent implements OnInit, OnDestroy {
  
  @Input() property: PropertyModel;
  @Input() isVisible: boolean = false;
  @Input() preselectedRoom?: RoomModel;
  @Input() preselectedLocataire?: LocataireModel;
  
  @Output() onClose = new EventEmitter<void>();
  @Output() onSuccess = new EventEmitter<AssignationConfig>();

  // Sélecteurs NGXS (seront initialisés dans ngOnInit avec le propertyId)
  rooms$: Observable<RoomModel[]>;
  locataires$: Observable<LocataireModel[]>;

  /** Palier actuel du compte, pour prévenir d'un passage au Pro. */
  pricing: PricingSummary | null = null;

  // État de l'assistant
  assistantState: AssistantState = {
    etapeActuelle: EtapeAssistant.SELECTION_TYPE,
    etapesCompletees: [],
    configuration: {},
    erreurs: {},
    isLoading: false,
    canProceed: false
  };

  // Énumérations pour le template
  EtapeAssistant = EtapeAssistant;
  TypeLocataire = TypeLocataire;
  Object = Object; // Pour utiliser Object.keys et Object.values dans le template

  // Formulaires pour chaque étape
  typeForm: FormGroup;
  locataireForm: FormGroup;
  chambreForm: FormGroup;
  configFinanciereForm: FormGroup;

  // Données
  roomsList: RoomModel[] = [];
  locatairesList: LocataireModel[] = [];
  selectedRoom: RoomModel | null = null;
  selectedLocataire: LocataireModel | null = null;

  // Utilitaires pour le template
  Math = Math;

  // Écritures comptables
  ecrituresPrevisionnelles: EcritureComptablePreview[] = [];
  resumeEcritures: ResumeEcritures | null = null;
  
  // Étapes de l'assistant
  etapes = [
    { 
      id: EtapeAssistant.SELECTION_TYPE, 
      label: this.translate.instant('ASSIGNMENT_PAGE.ASSIGNMENT_TYPE'), 
      icon: 'user-follow',
      description: this.translate.instant('ASSIGNMENT_PAGE.CHOOSE_THE_TENANT_TYPE')
    },
    { 
      id: EtapeAssistant.SELECTION_LOCATAIRE, 
      label: this.translate.instant('ASSIGNMENT_PAGE.TENANT'), 
      icon: 'user',
      description: this.translate.instant('ASSIGNMENT_PAGE.SELECT_THE_TENANT')
    },
    { 
      id: EtapeAssistant.SELECTION_CHAMBRE, 
      label: this.translate.instant('ASSIGNMENT_PAGE.UNIT'), 
      icon: 'home',
      description: this.translate.instant('ASSIGNMENT_PAGE.CHOOSE_THE_UNIT')
    },
    { 
      id: EtapeAssistant.CONFIGURATION_FINANCIERE, 
      label: 'Configuration', 
      icon: 'currency-dollar',
      description: this.translate.instant('ASSIGNMENT_PAGE.SET_UP_THE_FINANCIAL_DETAILS')
    },
    { 
      id: EtapeAssistant.PREVIEW_ECRITURES, 
      label: this.translate.instant('ASSIGNMENT_PAGE.PREVIEW'), 
      icon: 'document',
      description: this.translate.instant('ASSIGNMENT_PAGE.CHECK_THE_ACCOUNTING_ENTRIES')
    },
    { 
      id: EtapeAssistant.CONFIRMATION, 
      label: 'Confirmation', 
      icon: 'checkmark',
      description: this.translate.instant('ASSIGNMENT_PAGE.CONFIRM_THE_ASSIGNMENT')
    }
  ];

  private destroy$ = new Subject<void>();

  constructor(
    private formBuilder: FormBuilder,
    private store: Store,
    private toastr: ToastrService,
    private assistantService: AssignationAssistantService,
    private translate: TranslateService,
    private subscriptionLimitService: SubscriptionLimitService
  ) {
    this.initializeForms();
  }

  ngOnInit(): void {
    this.initializeSelectors();
    this.loadData();
    this.setupFormSubscriptions();
    this.subscriptionLimitService.getPricing()
      .pipe(takeUntil(this.destroy$))
      .subscribe({ next: res => { this.pricing = res?.data ?? null; }, error: () => { this.pricing = null; } });

    // Pre-selections : attendre que les donnees soient chargees
    // On s'abonne a rooms$ et locataires$ et on applique des qu'ils sont disponibles
    if (this.preselectedRoom || this.preselectedLocataire) {
      this.rooms$.pipe(
        takeUntil(this.destroy$)
      ).subscribe(rooms => {
        if (rooms && rooms.length > 0 && this.preselectedRoom) {
          const roomExists = rooms.find(r => r._id === this.preselectedRoom._id);
          if (roomExists && !this.assistantState.configuration.chambreId) {
            this.assistantState.configuration.chambreId = this.preselectedRoom._id;
            this.chambreForm.patchValue({ chambreId: this.preselectedRoom._id }, { emitEvent: true });
            this.selectedRoom = this.preselectedRoom;
            this.validateCurrentStep();
          }
        }
      });

      this.locataires$.pipe(
        takeUntil(this.destroy$)
      ).subscribe(locataires => {
        if (locataires && locataires.length > 0 && this.preselectedLocataire) {
          const locExists = locataires.find(l => l._id === this.preselectedLocataire._id);
          if (locExists && !this.assistantState.configuration.locataireId) {
            this.assistantState.configuration.locataireId = this.preselectedLocataire._id;
            this.locataireForm.patchValue({ locataireId: this.preselectedLocataire._id }, { emitEvent: true });
            this.selectedLocataire = this.preselectedLocataire;
            this.validateCurrentStep();
          }
        }
      });
    }
  }

  private initializeSelectors(): void {
    if (this.property?._id) {
      // Unités et locataires déjà en mémoire (fiche du bien) : rechargés
      // seulement s'ils manquent (deux requêtes à chaque ouverture sinon).
      const id = this.property._id;
      if (!this.store.selectSnapshot(RoomState.selectStateRoomByPropertyId(id))?.length) {
        this.store.dispatch(new RoomAction.FetchRoomsByPropertyID(id));
      }
      if (!this.store.selectSnapshot(LocataireState.selectStateLocataireByPropertyId(id))?.length) {
        this.store.dispatch(new LocataireAction.FetchLocatairesByPropertyId(id));
      }

      // Initialiser les sélecteurs avec le propertyId
      this.rooms$ = this.store.select(RoomState.selectStateRoomByPropertyId(this.property._id));
      this.locataires$ = this.store.select(LocataireState.selectStateFreeLocataireByPropertyId(this.property._id));
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initializeForms(): void {
    // Formulaire de sélection du type
    this.typeForm = this.formBuilder.group({
      typeLocataire: [TypeLocataire.NOUVEAU, Validators.required]
    });

    // Initialiser la configuration avec la valeur par défaut
    this.assistantState.configuration.typeAssignation = TypeLocataire.NOUVEAU;

    // Formulaire de sélection du locataire
    this.locataireForm = this.formBuilder.group({
      locataireId: [null, Validators.required]
    });

    // Formulaire de sélection de la chambre
    this.chambreForm = this.formBuilder.group({
      chambreId: [null, Validators.required]
    });

    // Écouter les changements de sélection de chambre (avec gestion mémoire)
    this.chambreForm.get('chambreId')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.updateSelectedRoom();
      });

    // Formulaire de configuration financière
    this.configFinanciereForm = this.formBuilder.group({
      // Champs communs - VIDE par défaut pour forcer la saisie
      dateEntree: [null], // Validators gérés dynamiquement par updateFormValidators
      commentaire: [''],
      
      // Champs pour nouveau locataire
      paiementMontant: [0, [Validators.required, Validators.min(0)]],
      prendreEnCompteCaution: [true], // Switcher pour activer/désactiver la caution

      // Champs pour locataire existant
      situationActuelle: ['A_JOUR'],
      soldeActuel: [0],
      cautionDejaVersee: [false], // case a cocher : caution deja versee (montant = room.cautionPrice)
      transfererHistorique: [true],
      ajustementType: [''],
      ajustementMontant: [0],
      ajustementMotif: [''],
      
      // Nouveau champ pour gérer la date d'entrée inconnue
      dateEntreeConnue: [true] // Par défaut, on suppose que la date est connue
    });

    // Forcer la validation dès l'initialisation
    this.assistantState.canProceed = false;
  }

  private setupFormSubscriptions(): void {
    // Écouter les changements du type de locataire
    this.typeForm.get('typeLocataire').valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(type => {
        this.assistantState.configuration.typeAssignation = type;
        this.updateFormValidators();
        this.validateCurrentStep();
      });

    // Écouter les changements de la case "Date d'entrée connue"
    this.configFinanciereForm.get('dateEntreeConnue')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(dateConnue => {
        this.onDateEntreeConnueChange(dateConnue);
        // Forcer la revalidation immédiate
        setTimeout(() => this.validateCurrentStep(), 50);
      });

    // Écouter les changements des autres formulaires
    this.locataireForm.get('locataireId').valueChanges
      .pipe(
        takeUntil(this.destroy$),
        distinctUntilChanged() // Éviter les doublons
      )
      .subscribe(locataireId => {
        this.assistantState.configuration.locataireId = locataireId;
        this.updateSelectedLocataire();
        this.validateCurrentStep();
      });

    this.chambreForm.get('chambreId')?.valueChanges
      .pipe(
        takeUntil(this.destroy$),
        distinctUntilChanged() // Éviter les doublons
      )
      .subscribe(chambreId => {
        this.assistantState.configuration.chambreId = chambreId;
        this.updateSelectedRoom();
        this.validateCurrentStep();
      });

    this.configFinanciereForm.valueChanges
      .pipe(takeUntil(this.destroy$), debounceTime(300))
      .subscribe(() => {
        // Mettre à jour la date d'effet
        const dateEntree = this.configFinanciereForm.get('dateEntree')?.value;
        if (dateEntree) {
          this.assistantState.configuration.dateEffet = dateEntree;
        }

        this.validateCurrentStep();
        this.calculerEcrituresComptables();
      });

    // Ecouter les changements du switcher caution (nouveau locataire)
    this.configFinanciereForm.get('prendreEnCompteCaution')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.calculerEcrituresComptables();
      });

    // Ecouter la case a cocher caution deja versee (locataire existant)
    this.configFinanciereForm.get('cautionDejaVersee')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.calculerEcrituresComptables();
      });
  }

  private loadData(): void {
    if (!this.property || !this.rooms$ || !this.locataires$) return;

    // Charger les chambres libres
    this.rooms$.pipe(takeUntil(this.destroy$))
      .subscribe(rooms => {
        this.roomsList = rooms ? rooms.filter(room => room.isFree) : [];
      });

    // Charger les locataires libres
    this.locataires$.pipe(takeUntil(this.destroy$))
      .subscribe(locataires => {
        this.locatairesList = locataires || [];
      });
  }

  private updateFormValidators(): void {
    const typeLocataire = this.typeForm.get('typeLocataire').value;

    // Réinitialiser tous les validateurs
    this.configFinanciereForm.get('paiementMontant')?.clearValidators();
    this.configFinanciereForm.get('soldeActuel')?.clearValidators();
    this.configFinanciereForm.get('cautionVersee')?.clearValidators();
    this.configFinanciereForm.get('dateEntree')?.clearValidators();

    if (typeLocataire === TypeLocataire.NOUVEAU) {
      // Pour un nouveau locataire, le montant perçu est obligatoire
      this.configFinanciereForm.get('paiementMontant')?.setValidators([
        Validators.required,
        Validators.min(0)
      ]);
      // Date d'entrée toujours requise pour nouveau locataire
      this.configFinanciereForm.get('dateEntree')?.setValidators([Validators.required]);
    } else {
      // Pour un locataire existant, on peut avoir un solde négatif (arriérés)
      this.configFinanciereForm.get('soldeActuel')?.setValidators([Validators.required]);
      this.configFinanciereForm.get('cautionVersee')?.setValidators([Validators.min(0)]);
      
      // Date d'entrée conditionnelle selon la case cochée
      const dateEntreeConnue = this.configFinanciereForm.get('dateEntreeConnue')?.value;
      if (dateEntreeConnue) {
        this.configFinanciereForm.get('dateEntree')?.setValidators([Validators.required]);
      }
    }

    // Mettre à jour la validité
    this.configFinanciereForm.get('paiementMontant')?.updateValueAndValidity();
    this.configFinanciereForm.get('soldeActuel')?.updateValueAndValidity();
    this.configFinanciereForm.get('cautionVersee')?.updateValueAndValidity();
    this.configFinanciereForm.get('dateEntree')?.updateValueAndValidity();
  }

  /**
   * Gérer le changement de la case "Date d'entrée connue"
   */
  onDateEntreeConnueChange(dateConnue: boolean): void {
    const typeLocataire = this.typeForm.get('typeLocataire')?.value;
    
    // Pour tous les types de locataires
    if (dateConnue) {
      // Date connue : activer le champ et le rendre obligatoire
      this.configFinanciereForm.get('dateEntree')?.enable();
      this.configFinanciereForm.get('dateEntree')?.setValidators([Validators.required]);
    } else {
      // Date inconnue : seulement pour locataires existants
      if (typeLocataire !== TypeLocataire.NOUVEAU) {
        this.configFinanciereForm.get('dateEntree')?.disable();
        this.configFinanciereForm.get('dateEntree')?.clearValidators();
        this.configFinanciereForm.get('dateEntree')?.setValue(null);
      }
    }
    
    this.configFinanciereForm.get('dateEntree')?.updateValueAndValidity();
    
    // Forcer la revalidation immédiate
    this.assistantState.canProceed = false;
    setTimeout(() => {
      this.validateCurrentStep();
      this.calculerEcrituresComptables();
    }, 50);
  }

  // Navigation entre les étapes
  allerEtapeSuivante(): void {
    if (!this.assistantState.canProceed) return;

    const etapeActuelle = this.assistantState.etapeActuelle;
    const indexActuel = this.etapes.findIndex(e => e.id === etapeActuelle);
    
    if (indexActuel < this.etapes.length - 1) {
      // Marquer l'étape actuelle comme complétée
      if (!this.assistantState.etapesCompletees.includes(etapeActuelle)) {
        this.assistantState.etapesCompletees.push(etapeActuelle);
      }
      
      // Passer à l'étape suivante
      this.assistantState.etapeActuelle = this.etapes[indexActuel + 1].id;

      // Si on passe à l'étape de prévisualisation, calculer les écritures
      if (this.assistantState.etapeActuelle === EtapeAssistant.PREVIEW_ECRITURES) {
        setTimeout(() => {
          this.calculerEcrituresComptables();
        }, 100);
      }

      this.validateCurrentStep();
    }
  }

  allerEtapePrecedente(): void {
    const indexActuel = this.etapes.findIndex(e => e.id === this.assistantState.etapeActuelle);
    
    if (indexActuel > 0) {
      this.assistantState.etapeActuelle = this.etapes[indexActuel - 1].id;
      this.validateCurrentStep();
    }
  }

  allerEtape(etape: EtapeAssistant): void {
    // Permettre de revenir aux étapes déjà complétées
    if (this.assistantState.etapesCompletees.includes(etape)) {
      this.assistantState.etapeActuelle = etape;
      this.validateCurrentStep();
    }
  }

  private validateCurrentStep(): void {
    let isValid = false;
    const errors: string[] = [];

    switch (this.assistantState.etapeActuelle) {
    case EtapeAssistant.SELECTION_TYPE:
      isValid = this.typeForm.valid;
      if (!isValid) {
        errors.push(this.translate.instant('APP_ERRORS.SELECT_ASSIGNMENT_TYPE'));
      }
      break;

    case EtapeAssistant.SELECTION_LOCATAIRE:
      // Ne pas bloquer sur locatairesList.length : les donnees peuvent encore
      // se charger. On valide uniquement la selection effective.
      isValid = this.locataireForm.valid && !!this.assistantState.configuration.locataireId;
      if (!this.locataireForm.valid) {
        errors.push(this.translate.instant('APP_ERRORS.SELECT_TENANT'));
      }
      break;

    case EtapeAssistant.SELECTION_CHAMBRE:
      isValid = this.chambreForm.valid && this.roomsList.length > 0;
      if (!this.chambreForm.valid) {
        errors.push(this.translate.instant('APP_ERRORS.SELECT_UNIT'));
      }
      if (this.roomsList.length === 0) {
        errors.push(this.translate.instant('APP_ERRORS.NO_FREE_UNIT'));
      }
      break;

    case EtapeAssistant.CONFIGURATION_FINANCIERE:
      isValid = true;

      const dateEntree = this.configFinanciereForm.get('dateEntree')?.value;
      const dateEntreeConnue = this.configFinanciereForm.get('dateEntreeConnue')?.value;
      const typeLocataire = this.typeForm.get('typeLocataire')?.value;

      if (typeLocataire === TypeLocataire.NOUVEAU) {
        // Nouveau locataire : date toujours obligatoire
        if (!dateEntree) {
          isValid = false;
          errors.push(this.translate.instant('APP_ERRORS.ENTRY_DATE_NEW'));
        }
        const montantPercu = this.configFinanciereForm.get('paiementMontant')?.value;
        if (montantPercu === null || montantPercu === undefined || montantPercu < 0) {
          isValid = false;
          errors.push(this.translate.instant('APP_ERRORS.AMOUNT_RECEIVED'));
        }
      } else {
        // Locataire existant : date obligatoire SEULEMENT si la case "date connue" est cochée
        if (dateEntreeConnue === true && !dateEntree) {
          isValid = false;
          errors.push(this.translate.instant('APP_ERRORS.ENTRY_DATE_KNOWN'));
        }
        // Solde peut être 0, null/undefined seulement invalide
        const soldeActuel = this.configFinanciereForm.get('soldeActuel')?.value;
        if (soldeActuel === null || soldeActuel === undefined) {
          isValid = false;
          errors.push(this.translate.instant('APP_ERRORS.CURRENT_BALANCE'));
        }
      }

      break;

    case EtapeAssistant.PREVIEW_ECRITURES:
      // Tenter de calculer les écritures si elles sont vides
      if (this.ecrituresPrevisionnelles.length === 0) {
        this.calculerEcrituresComptables();
      }
      // IMPORTANT : pour un nouveau locataire sans versement (S1/S2),
      // genererEcrituresNouveauLocataire retourne [] car montantPaye = 0
      // et shouldPayCaution peut être false. Ce n'est PAS une erreur —
      // l'assignation est valide même sans écriture comptable.
      // On laisse toujours passer cette étape.
      isValid = true;
      break;

    case EtapeAssistant.CONFIRMATION:
      isValid = true;
      break;
    }

    this.assistantState.canProceed = isValid;
    // Convertir le tableau d'erreurs en objet pour correspondre à l'interface
    this.assistantState.erreurs = errors.reduce((acc, error, index) => {
      acc[`error_${index}`] = error;
      return acc;
    }, {} as { [key: string]: string });
  }

  /**
   * Message affiché à la confirmation quand cette occupation fait passer le
   * compte du Gratuit au Pro (5e logement occupé) ; null sinon.
   */
  get proSwitchNotice(): string | null {
    const p = this.pricing;
    if (!p || p.tier !== 'FREE' || p.occupiedUnitsCount < FREE_MAX_OCCUPIED_UNITS) return null;
    const rent = (p.totalRent || 0) + (Number(this.selectedRoom?.price) || 0);
    const projected = proTierForRent(rent);
    return this.translate.instant(
      projected.price ? 'ASSIGNMENT_ASSISTANT.PRO_SWITCH_NOTICE' : 'ASSIGNMENT_ASSISTANT.PRO_SWITCH_NOTICE_GOLD',
      { count: FREE_MAX_OCCUPIED_UNITS + 1, price: formatFcfa(projected.price), rent: formatFcfa(rent) }
    );
  }

  // Actions
  fermerAssistant(): void {
    this.onClose.emit();
  }

  confirmerAssignation(): void {
    this.assistantState.isLoading = true;

    // Vérifier que toutes les données sont présentes
    if (!this.selectedRoom || !this.selectedLocataire) {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.SELECT_ROOM_AND_TENANT'), this.translate.instant('COMMON.ERROR'));
      this.assistantState.isLoading = false;
      return;
    }

    // Construire la configuration finale pour le backend
    const assignationDTO = this.buildAssignationDTO();

    // Appeler le service backend
    this.store.dispatch(new LocationAction.CreateAssignationWithAssistant(assignationDTO))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (_result) => {
          this.assistantState.isLoading = false;
          this.toastr.success(this.translate.instant('NOTIFICATIONS.ASSIGNATION_CREATED_SUCCESS'), this.translate.instant('COMMON.SUCCESS'));

          // Émettre le succès avec la configuration
          const config: AssignationConfig = {
            locataireId: this.selectedLocataire._id,
            chambreId: this.selectedRoom._id,
            propertyId: this.property._id,
            typeAssignation: this.typeForm.get('typeLocataire').value,
            configurationFinanciere: this.buildConfigurationFinanciere(),
            ecrituresPrevisionnelles: this.ecrituresPrevisionnelles,
            dateEffet: this.configFinanciereForm.get('dateEntree').value,
            statut: 'CONFIRME'
          };

          this.onSuccess.emit(config);
        },
        error: (error) => {
          this.assistantState.isLoading = false;
          this.toastr.error(
            error?.error?.message || this.translate.instant('APP_ERRORS.ASSIGNMENT_CREATE'),
            'Ndewa360°'
          );
        }
      });
  }

  /**
   * Construire le DTO pour l'assignation backend
   */
  private buildAssignationDTO(): any {
    const typeAssignation    = this.typeForm.get('typeLocataire').value;
    const dateEntreeConnue   = this.configFinanciereForm.get('dateEntreeConnue')?.value;
    const soldeActuel        = this.configFinanciereForm.get('soldeActuel')?.value || 0;

    // Date d'effet : si date connue, utiliser la saisie ; sinon estimer cote frontend
    // pour que le backend ait coherence avec ce qu'affiche l'interface
    let dateEffet: Date;
    if (dateEntreeConnue) {
      dateEffet = this.configFinanciereForm.get('dateEntree').value;
    } else if (typeAssignation === TypeLocataire.EXISTANT && soldeActuel < 0 && this.selectedRoom?.price > 0) {
      // Meme calcul que le backend (n mois dus depuis la date estimee)
      dateEffet = AssignationAssistantService.dateEntreeEstimee(soldeActuel, this.selectedRoom.price);
    } else {
      dateEffet = new Date();
    }

    const baseDTO = {
      locataireId: this.selectedLocataire._id,
      chambreId: this.selectedRoom._id,
      propertyId: this.property._id,
      typeAssignation,
      dateEffet,
      statut: 'CONFIRME',
      ecrituresPrevisionnelles: this.ecrituresPrevisionnelles || [],
      codeReference: this.generateReferenceCode()
    };

    // Ajouter la configuration spécifique selon le type
    if (typeAssignation === TypeLocataire.NOUVEAU) {
      const montantPercu = this.configFinanciereForm.get('paiementMontant')?.value || 0;
      const cautionActive = this.getActiveCautionAmount();

      baseDTO['configurationNouveauLocataire'] = {
        montantAvance: Math.max(0, montantPercu - cautionActive),
        montantCaution: cautionActive,
        paiementInitial: {
          montant: montantPercu,
          type: this.isCautionActive() ? 'AVANCE_PLUS_CAUTION' : 'AVANCE_SEULE',
          repartition: {
            avance: Math.max(0, montantPercu - cautionActive),
            caution: Math.min(montantPercu, cautionActive)
          }
        },
        dateEntree: dateEffet,
        generateFacture: true,
        commentaire: this.configFinanciereForm.get('commentaire')?.value || ''
      };
    } else {
      const config = this.buildConfigurationFinanciere();
      if (config && 'situationActuelle' in config) {
        baseDTO['configurationLocataireExistant'] = config;
      }
    }

    // console.log('📤 DTO complet envoyé au backend:', baseDTO);
    return baseDTO;
  }

  /**
   * Générer un code de référence unique
   */
  private generateReferenceCode(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 7);
    return `ASS-${timestamp}-${random}`.toUpperCase();
  }

  private buildConfigurationFinanciere(): NouveauLocataireConfig | LocataireExistantConfig {
    const typeLocataire = this.typeForm.get('typeLocataire')?.value;

    if (typeLocataire === TypeLocataire.NOUVEAU) {
      const montantPercu = this.configFinanciereForm.get('paiementMontant')?.value || 0;
      const cautionActive = this.getActiveCautionAmount();

      // Déterminer le type de paiement selon l'état du switcher
      let typePaiement = TypePaiementInitial.AVANCE_SEULE;
      if (this.isCautionActive()) {
        typePaiement = TypePaiementInitial.AVANCE_PLUS_CAUTION;
      }

      const repartitionAvance = Math.max(0, montantPercu - cautionActive);
      const repartitionCaution = Math.min(montantPercu, cautionActive);

      const config: NouveauLocataireConfig = {
        montantAvance: 0, // Pas utilisé dans la nouvelle logique
        montantCaution: cautionActive,
        paiementInitial: {
          montant: montantPercu,
          type: typePaiement,
          repartition: {
            avance: repartitionAvance,
            caution: repartitionCaution
          }
        },
        dateEntree: this.configFinanciereForm.get('dateEntree')?.value || new Date(),
        generateFacture: true,
        commentaire: this.configFinanciereForm.get('commentaire')?.value || ''
      };

      return config;
    } else {
      const soldeActuel        = this.configFinanciereForm.get('soldeActuel')?.value || 0;
      const cautionDejaVersee  = !!this.configFinanciereForm.get('cautionDejaVersee')?.value;
      // Si la case est cochee, la caution versee = montant defini sur l'unite
      const cautionVersee      = cautionDejaVersee ? (this.selectedRoom?.cautionPrice || 0) : 0;
      const dateEntreeConnue   = this.configFinanciereForm.get('dateEntreeConnue')?.value;
      const dateEntree         = dateEntreeConnue ? this.configFinanciereForm.get('dateEntree')?.value : null;

      let situationActuelle = this.configFinanciereForm.get('situationActuelle')?.value;
      if (!situationActuelle || situationActuelle === '') {
        if (soldeActuel < 0)      situationActuelle = 'EN_RETARD';
        else if (soldeActuel > 0) situationActuelle = 'EN_AVANCE';
        else                      situationActuelle = 'A_JOUR';
      }

      const config: LocataireExistantConfig = {
        situationActuelle,
        soldeActuel:        Number(soldeActuel) || 0,
        cautionVersee,  // 0 ou room.cautionPrice selon la case
        dateEntree:         dateEntreeConnue ? dateEntree : null,
        transfererHistorique: Boolean(this.configFinanciereForm.get('transfererHistorique')?.value),
        commentaire:        this.configFinanciereForm.get('commentaire')?.value || ''
      };

      return config;
    }
  }

  // Utilitaires pour le template
  isEtapeActive(etape: EtapeAssistant): boolean {
    return this.assistantState.etapeActuelle === etape;
  }

  isEtapeCompletee(etape: EtapeAssistant): boolean {
    return this.assistantState.etapesCompletees.includes(etape);
  }

  getEtapeIndex(etape: EtapeAssistant): number {
    return this.etapes.findIndex(e => e.id === etape) + 1;
  }

  /**
   * Calculer les écritures comptables prévisionnelles
   */
  private calculerEcrituresComptables(): void {
    // Récupérer le type d'assignation directement du formulaire
    const typeAssignation = this.typeForm.get('typeLocataire')?.value;

    // Vérifier que nous avons toutes les données nécessaires
    if (!this.assistantState.configuration.chambreId ||
        !this.assistantState.configuration.locataireId ||
        !typeAssignation) {
      this.ecrituresPrevisionnelles = [];
      this.resumeEcritures = null;
      return;
    }

    // Mettre à jour la configuration avec le type d'assignation
    this.assistantState.configuration.typeAssignation = typeAssignation;

    // Vérifier que les objets sélectionnés sont disponibles
    if (!this.selectedRoom || !this.selectedLocataire) {
      this.ecrituresPrevisionnelles = [];
      this.resumeEcritures = null;
      return;
    }

    // Utiliser la chambre déjà sélectionnée
    const chambre = this.selectedRoom;

    try {
      // Construire la configuration d'assignation
      const configurationFinanciere = this.buildConfigurationFinanciere();

      const config: AssignationConfig = {
        locataireId: this.assistantState.configuration.locataireId,
        chambreId: this.assistantState.configuration.chambreId,
        propertyId: this.property._id,
        typeAssignation, // Utiliser la valeur récupérée du formulaire
        dateEffet: this.assistantState.configuration.dateEffet || new Date(),
        configurationFinanciere,
        ecrituresPrevisionnelles: [], // Sera rempli par le service
        statut: 'BROUILLON'
      };

      // Vérifications supplémentaires
      if (!config.configurationFinanciere) {
        throw new Error(this.translate.instant('ASSIGNMENT_PAGE.MISSING_FINANCIAL_CONFIGURATION'));
      }

      this.ecrituresPrevisionnelles = this.assistantService.genererEcrituresComptables(config, chambre);
      this.resumeEcritures = this.assistantService.genererResumeEcritures(this.ecrituresPrevisionnelles);

    } catch (error) {
      this.ecrituresPrevisionnelles = [];
      this.resumeEcritures = null;

      // Afficher l'erreur à l'utilisateur
      this.toastr.error(
        error.message || this.translate.instant('APP_ERRORS.ENTRIES_GENERATE'),
        'Ndewa360°'
      );
    }
  }

  // Calculer le montant restant après déduction de la caution
  calculateRemainingAmount(): number {
    const montantPercu = this.configFinanciereForm.get('paiementMontant')?.value || 0;
    const cautionActive = this.getActiveCautionAmount();
    return Math.max(0, montantPercu - cautionActive);
  }

  isCautionActive(): boolean {
    const typeLocataire = this.typeForm.get('typeLocataire')?.value;
    if (typeLocataire === TypeLocataire.NOUVEAU) {
      return this.configFinanciereForm.get('prendreEnCompteCaution')?.value &&
             (this.selectedRoom?.cautionPrice ?? 0) > 0;
    } else {
      // Pour EXISTANT : case a cocher simple
      return !!this.configFinanciereForm.get('cautionDejaVersee')?.value &&
             (this.selectedRoom?.cautionPrice ?? 0) > 0;
    }
  }

  getActiveCautionAmount(): number {
    if (!this.isCautionActive()) return 0;
    // Dans tous les cas, la caution = montant defini sur l'unite
    return this.selectedRoom?.cautionPrice || 0;
  }

  // Mettre à jour la chambre sélectionnée
  private updateSelectedRoom(): void {
    const roomId = this.chambreForm.get('chambreId')?.value;
    this.selectedRoom = this.roomsList.find(room => room._id === roomId) || null;

    // Recalculer les écritures si on a toutes les données
    if (this.selectedRoom && this.assistantState.configuration.locataireId) {
      this.calculerEcrituresComptables();
    }
  }

  // Mettre à jour le locataire sélectionné
  private updateSelectedLocataire(): void {
    const locataireId = this.locataireForm.get('locataireId')?.value;
    this.selectedLocataire = this.locatairesList.find(locataire => locataire._id === locataireId) || null;

    // Recalculer les écritures si on a toutes les données
    if (this.selectedLocataire && this.assistantState.configuration.chambreId) {
      this.calculerEcrituresComptables();
    }
  }

  /**
   * Gestionnaire de clic sur une chambre
   */
  onRoomClick(room: RoomModel): void {
    // Forcer la sélection
    this.chambreForm.patchValue({ chambreId: room._id }, { emitEvent: true });
    this.selectedRoom = room;
    this.assistantState.configuration.chambreId = room._id;

    // Valider l'étape
    setTimeout(() => {
      this.validateCurrentStep();
    }, 100);
  }

  /**
   * Gestionnaire de changement de locataire
   */
  onLocataireChange(event: any): void {
    const locataireId = event.target.value;

    if (locataireId && locataireId !== 'null') {
      this.selectedLocataire = this.locatairesList.find(l => l._id === locataireId) || null;
      this.assistantState.configuration.locataireId = locataireId;
    } else {
      this.selectedLocataire = null;
      this.assistantState.configuration.locataireId = null;
    }

    // Valider l'étape
    setTimeout(() => {
      this.validateCurrentStep();
    }, 100);
  }

  /**
   * TrackBy functions pour optimiser les performances
   */
  trackByRoomId(_index: number, room: RoomModel): string {
    return room._id;
  }

  trackByLocataireId(_index: number, locataire: LocataireModel): string {
    return locataire._id;
  }

  /**
   * Obtenir le label du type d'assignation
   */
  getTypeAssignationLabel(): string {
    const type = this.typeForm.get('typeLocataire')?.value;
    const dateEntreeConnue = this.configFinanciereForm.get('dateEntreeConnue')?.value;
    
    switch (type) {
    case TypeLocataire.NOUVEAU:
      return this.translate.instant('ASSIGNMENT_PAGE.NEW_TENANT');
    case TypeLocataire.EXISTANT:
      if (dateEntreeConnue) {
        return this.translate.instant('ASSIGNMENT_PAGE.EXISTING_TENANT_STANDARD_CALCULATION');
      } else {
        return this.translate.instant('ASSIGNMENT_PAGE.EXISTING_TENANT_SMART_CALCULATION');
      }
    case TypeLocataire.MIGRATION:
      return this.translate.instant('ASSIGNMENT_PAGE.TENANT_MIGRATION');
    default:
      return this.translate.instant('ASSIGNMENT_PAGE.NOT_DEFINED');
    }
  }

  /**
   * Calculer le solde des écritures (Crédits - Débits)
   */
  getSoldeEcritures(): number {
    if (!this.resumeEcritures) {
      return 0;
    }
    return this.resumeEcritures.totalCredits - this.resumeEcritures.totalDebits;
  }

  /**
   * Obtenir le statut financier détaillé
   */
  getStatutFinancier(): { statut: string, classe: string, icone: string, description: string } {
    const solde = this.getSoldeEcritures();
    const dateEntree = this.configFinanciereForm.get('dateEntree')?.value;
    const typeLocataire = this.typeForm.get('typeLocataire')?.value;
    const aujourdhui = new Date();

    if (!dateEntree) {
      return {
        statut: this.translate.instant('ASSIGNMENT_PAGE.NOT_DEFINED'),
        classe: 'indefini',
        icone: 'fa-question-circle',
        description: this.translate.instant('ASSIGNMENT_PAGE.MOVE_IN_DATE_NOT_SET')
      };
    }

    const dateEntreeObj = new Date(dateEntree);

    // Pour les locataires existants, calculer le retard en mois
    if (typeLocataire === TypeLocataire.EXISTANT) {
      const moisRetard = this.getMoisRetard();

      if (solde >= 0) {
        return {
          statut: this.translate.instant('ASSIGNMENT_PAGE.UP_TO_DATE'),
          classe: 'a-jour',
          icone: 'fa-check-circle',
          description: moisRetard > 0 ? this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_IN_ADVANCE', { p0: moisRetard }) : this.translate.instant('ASSIGNMENT_PAGE.PAYMENTS_UP_TO_DATE')
        };
      } else {
        return {
          statut: this.translate.instant('ASSIGNMENT_PAGE.LATE'),
          classe: 'en-retard',
          icone: 'fa-exclamation-triangle',
          description: this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_LATE', { p0: Math.abs(moisRetard) })
        };
      }
    }

    // Pour les nouveaux locataires
    // Si la date d'entrée est dans le futur
    if (dateEntreeObj > aujourdhui) {
      if (solde > 0) {
        return {
          statut: this.translate.instant('ASSIGNMENT_PAGE.PREPAID'),
          classe: 'prepaye',
          icone: 'fa-check-double',
          description: this.translate.instant('ASSIGNMENT_PAGE.TENANT_HAS_PAID_IN_ADVANCE')
        };
      } else {
        return {
          statut: this.translate.instant('ASSIGNMENT_PAGE.PENDING'),
          classe: 'attente',
          icone: 'fa-clock',
          description: this.translate.instant('ASSIGNMENT_PAGE.MOVE_IN_PLANNED_ON_NO_PAYMENT', { p0:   dateEntreeObj.toLocaleDateString(appLocale())   })
        };
      }
    }

    // Si la date d'entrée est passée
    if (solde >= 0) {
      return {
        statut: this.translate.instant('ASSIGNMENT_PAGE.UP_TO_DATE'),
        classe: 'a-jour',
        icone: 'fa-check-circle',
        description: this.translate.instant('ASSIGNMENT_PAGE.PAYMENTS_UP_TO_DATE')
      };
    } else {
      return {
        statut: this.translate.instant('ASSIGNMENT_PAGE.LATE'),
        classe: 'en-retard',
        icone: 'fa-exclamation-triangle',
        description: this.translate.instant('ASSIGNMENT_PAGE.LATE_PAYMENTS')
      };
    }
  }

  /**
   * Calculer le nombre de mois couverts par l'avance (pour nouveaux locataires)
   */
  getMoisCouverts(): number {
    if (!this.selectedRoom) return 0;

    const typeLocataire = this.typeForm.get('typeLocataire')?.value;

    if (typeLocataire === TypeLocataire.NOUVEAU) {
      const montantPaye = this.configFinanciereForm.get('paiementMontant')?.value || 0;
      const cautionActive = this.getActiveCautionAmount();
      const montantPourLoyer = Math.max(0, montantPaye - cautionActive);

      return Math.floor(montantPourLoyer / this.selectedRoom.price);
    }

    return 0;
  }

  /**
   * Calculer le nombre de mois de retard/avance (pour locataires existants)
   */
  getMoisRetard(): number {
    if (!this.selectedRoom) return 0;

    const typeLocataire = this.typeForm.get('typeLocataire')?.value;

    if (typeLocataire === TypeLocataire.EXISTANT) {
      const soldeActuel = this.configFinanciereForm.get('soldeActuel')?.value || 0;

      // Solde négatif = retard, solde positif = avance
      // Calculer en mois
      return Math.round(soldeActuel / this.selectedRoom.price);
    }

    return 0;
  }

  /**
   * Obtenir le texte descriptif du retard/avance
   */
  getDescriptionRetard(): string {
    const typeLocataire = this.typeForm.get('typeLocataire')?.value;

    if (typeLocataire === TypeLocataire.NOUVEAU) {
      const moisCouverts = this.getMoisCouverts();
      if (moisCouverts > 0) {
        return this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_COVERED_BY_THE_ADVANCE', { p0: moisCouverts });
      }
      return this.translate.instant('ASSIGNMENT_PAGE.NO_ADVANCE');
    }

    if (typeLocataire === TypeLocataire.EXISTANT) {
      const dateEntreeConnue = this.configFinanciereForm.get('dateEntreeConnue')?.value;
      const soldeActuel = this.configFinanciereForm.get('soldeActuel')?.value || 0;
      const prixMensuel = this.selectedRoom?.price || 0;

      if (dateEntreeConnue) {
        // Date saisie par l'utilisateur : calcul classique depuis cette date
        const dateEntree = this.configFinanciereForm.get('dateEntree')?.value;
        if (dateEntree && prixMensuel > 0) {
          const dateLabel = new Date(dateEntree).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
          if (soldeActuel < 0) {
            const moisRetard = Math.ceil(Math.abs(soldeActuel) / prixMensuel);
            return this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_LATE_MOVE_IN_DATE', { p0: moisRetard, p1: dateLabel });
          } else if (soldeActuel > 0) {
            const moisAvance = Math.floor(soldeActuel / prixMensuel);
            return this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_IN_ADVANCE_MOVE_IN', { p0: moisAvance, p1: dateLabel });
          }
          return `A jour — date d'entree : ${dateLabel}`;
        }
        return this.translate.instant('ASSIGNMENT_PAGE.MOVE_IN_DATE_ENTERED_AWAITING_VALIDATION');
      } else {
        // Date inconnue : calcul depuis le solde uniquement
        return this.getDescriptionSoldeActuel();
      }
    }

    return '';
  }

  /**
   * Description basée sur le solde actuel (nouvelle approche)
   */
  getDescriptionSoldeActuel(): string {
    if (!this.selectedRoom) return '';
    
    const soldeActuel = this.configFinanciereForm.get('soldeActuel')?.value || 0;
    const prixMensuel = this.selectedRoom.price;
    
    if (prixMensuel === 0) return this.translate.instant('ASSIGNMENT_PAGE.UNIT_PRICE_NOT_SET');

    if (soldeActuel === 0) {
      return 'A jour — aucun arriere ni avance';
    } else if (soldeActuel < 0) {
      const moisArriere = Math.ceil(Math.abs(soldeActuel) / prixMensuel);
      // Même date que celle enregistrée (le mois d'entrée compte dès le 1er jour).
      const dateEstimee = AssignationAssistantService.dateEntreeEstimee(soldeActuel, prixMensuel);
      const dateLabel = dateEstimee.toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
      return this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_LATE_FCFA_ESTIMATED_MOVE', { p0: moisArriere, p1: Math.abs(soldeActuel).toLocaleString(), p2: dateLabel });
    } else {
      const moisAvance = Math.floor(soldeActuel / prixMensuel);
      // Le paiement créé = 1 mois dû (aujourd'hui = date d'entrée) + avance
      const paiementCree = prixMensuel + soldeActuel;
      return this.translate.instant('ASSIGNMENT_PAGE.MONTH_S_IN_ADVANCE_FCFA_INITIAL', { p0: moisAvance, p1: soldeActuel.toLocaleString(), p2: paiementCree.toLocaleString() });
    }
  }

  /**
   * Obtenir le nom du mois avec décalage
   */
  private getMonthName(dateRef: Date, moisDecalage: number): string {
    const date = new Date(dateRef);
    date.setMonth(date.getMonth() + moisDecalage);
    return date.toLocaleDateString(appLocale(), { month: 'long', year: 'numeric' });
  }

  // Méthodes utilitaires
  private resetForms(): void {
    this.typeForm.reset();
    this.locataireForm.reset();
    this.chambreForm.reset();
    this.configFinanciereForm.reset();
    this.selectedRoom = null;
    this.selectedLocataire = null;
  }
}
