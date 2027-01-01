import { TranslateService } from '@ngx-translate/core';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  AssignationConfig,
  EcritureComptablePreview,
  NouveauLocataireConfig,
  LocataireExistantConfig,
  TypeLocataire,
  TypeEcritureComptable,
  ValidationEtape,
  ResumePaiement,
  HistoriqueFinancier,
  ResumeEcritures
} from '../models/assignation-assistant.model';
import { LocataireModel, RoomModel } from '../store';

@Injectable({
  providedIn: 'root'
})
export class AssignationAssistantService {

  constructor(private translate: TranslateService, private http: HttpClient) { }

  // ─── Génération des écritures (miroir exact de l'algo backend) ───────────

  genererEcrituresComptables(config: AssignationConfig, chambre: RoomModel): EcritureComptablePreview[] {
    if (!config || !config.configurationFinanciere || !chambre) {
      throw new Error(this.translate.instant('ASSIGNMENT_PAGE.MISSING_CONFIGURATION_OR_UNIT'));
    }

    switch (config.typeAssignation) {
      case TypeLocataire.NOUVEAU:
        return this.genererEcrituresNouveauLocataire(
          config.configurationFinanciere as NouveauLocataireConfig,
          chambre,
          new Date(config.dateEffet)
        );
      case TypeLocataire.EXISTANT:
      case TypeLocataire.MIGRATION:
        return this.genererEcrituresLocataireExistant(
          config.configurationFinanciere as LocataireExistantConfig,
          chambre,
          new Date(config.dateEffet)
        );
      default:
        throw new Error(this.translate.instant('ASSIGNMENT_PAGE.UNSUPPORTED_ASSIGNMENT_TYPE', { p0: config.typeAssignation }));
    }
  }

  // ─── Nouveau locataire ────────────────────────────────────────────────────
  // Miroir de AssignationCalculatorService.calculateEcrituresNouveauLocataire

  private genererEcrituresNouveauLocataire(
    config: NouveauLocataireConfig,
    chambre: RoomModel,
    dateEffet: Date
  ): EcritureComptablePreview[] {
    const ecritures: EcritureComptablePreview[] = [];
    const montantPaye     = Math.max(0, config.paiementInitial.montant || 0);
    const cautionUnite    = chambre.shouldPayCaution ? (chambre.cautionPrice || 0) : 0;
    // Caution prise en compte dans l'assistant (0 si décochée), plafonnée à celle de l'unité ;
    // un versement inférieur à la caution est enregistré comme caution partielle.
    const cautionDemandee = Math.min(Math.max(0, config.montantCaution ?? cautionUnite), cautionUnite);
    const montantCaution  = Math.min(montantPaye, cautionDemandee);
    const montantPourLoyer = montantPaye - montantCaution;

    // Miroir exact du backend : pas de DEBIT dette loyer pour NOUVEAU.
    // Le paiement initial est enregistre dans LocationPayment — le moteur
    // calcule le statut depuis totalPaidAllTime directement.

    // CREDIT : paiement initial (part loyer)
    if (montantPourLoyer > 0) {
      ecritures.push({
        type: TypeEcritureComptable.PAIEMENT_AVANCE,
        libelle: this.translate.instant('ASSIGNMENT_PAGE.INITIAL_PAYMENT_RENT_IN_ADVANCE'),
        montant: montantPourLoyer,
        sens: 'CREDIT',
        compte: '512000',
        description: this.translate.instant('ASSIGNMENT_PAGE.INITIAL_PAYMENT_OF_FCFA_UNIT', { p0: montantPourLoyer, p1: chambre.code })
      });
    }

    // Caution
    if (cautionUnite > 0) {
      ecritures.push({
        type: TypeEcritureComptable.DETTE_CAUTION,
        libelle: this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_DUE'),
        montant: cautionUnite,
        sens: 'DEBIT',
        compte: 'DETTE_LOCATAIRE',
        description: this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_REQUIRED_UNIT', { p0: chambre.code })
      });

      if (montantCaution > 0) {
        ecritures.push({
          type: TypeEcritureComptable.PAIEMENT_CAUTION,
          libelle: montantCaution < cautionUnite ? this.translate.instant('ASSIGNMENT_PAGE.PARTIAL_DEPOSIT_PAYMENT') : this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_PAYMENT'),
          montant: montantCaution,
          sens: 'CREDIT',
          compte: '512000',
          description: this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_PAID_UNIT', { p0: chambre.code })
        });
      }
    }

    return ecritures;
  }

  // ─── Locataire existant ───────────────────────────────────────────────────
  // Miroir de AssignationCalculatorService.calculateEcrituresLocataireExistant
  //
  // Regle date d'entree inconnue :
  //   solde < 0 (arrieres)  -> remonter de ceil(|solde|/loyer) - 1 mois (le mois
  //                            d'entree est du des le 1er jour : n mois dus)
  //   solde >= 0            -> date d'effet
  // Paiements cumules = du + solde ; un arriere superieur au du devient un
  // arriere initial du bail.

  private genererEcrituresLocataireExistant(
    config: LocataireExistantConfig,
    chambre: RoomModel,
    dateEffet: Date
  ): EcritureComptablePreview[] {
    const ecritures: EcritureComptablePreview[] = [];
    const aujourdhui    = new Date();
    const soldeActuel   = config.soldeActuel   || 0;
    // cautionVersee = 0 ou room.cautionPrice selon la case cochee
    const cautionVersee = config.cautionVersee || 0;
    const dateEntree    = config.dateEntree ? new Date(config.dateEntree) : null;

    // Determination de la date d'entree effective
    let dateEntreeCalculee: Date;
    if (dateEntree) {
      dateEntreeCalculee = dateEntree;
    } else if (soldeActuel < 0 && chambre.price > 0) {
      dateEntreeCalculee = AssignationAssistantService.dateEntreeEstimee(soldeActuel, chambre.price, aujourdhui);
    } else {
      dateEntreeCalculee = dateEffet;
    }

    // Miroir exact du backend : le solde affiché après l'assignation est celui saisi.
    const moisLabel = this.calculerMoisDus(dateEntreeCalculee, aujourdhui);
    const montantDuTotal = moisLabel * chambre.price;
    let montantPaye = montantDuTotal + soldeActuel;
    if (montantPaye < 0) montantPaye = 0; // excédent : arriéré initial du bail

    // DEBIT : dette de loyer
    if (montantDuTotal > 0) {
      ecritures.push({
        type: TypeEcritureComptable.DETTE_AVANCE,
        libelle: this.translate.instant('ASSIGNMENT_PAGE.RENT_DUE_MONTH_S', { p0: moisLabel }),
        montant: montantDuTotal,
        sens: 'DEBIT',
        compte: 'DETTE_LOCATAIRE',
        description: this.translate.instant('ASSIGNMENT_PAGE.RENT_DUE_SINCE_UNIT', { p0: dateEntreeCalculee.toLocaleDateString(), p1: chambre.code })
      });
    }

    // CREDIT : paiements effectues (montantPaye = 0 si date inconnue + arrieres)
    if (montantPaye > 0) {
      ecritures.push({
        type: TypeEcritureComptable.PAIEMENT_AVANCE,
        libelle: this.translate.instant('ASSIGNMENT_PAGE.PAYMENTS_MADE'),
        montant: Math.round(montantPaye * 100) / 100,
        sens: 'CREDIT',
        compte: '512000',
        description: this.translate.instant('ASSIGNMENT_PAGE.TOTAL_PAYMENTS_UNIT', { p0: chambre.code })
      });
    }

    // Caution
    if (chambre.shouldPayCaution && chambre.cautionPrice > 0) {
      ecritures.push({
        type: TypeEcritureComptable.DETTE_CAUTION,
        libelle: this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_DUE'),
        montant: chambre.cautionPrice,
        sens: 'DEBIT',
        compte: 'DETTE_LOCATAIRE',
        description: this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_REQUIRED_UNIT', { p0: chambre.code })
      });

      if (cautionVersee > 0) {
        ecritures.push({
          type: TypeEcritureComptable.PAIEMENT_CAUTION,
          libelle: this.translate.instant('ASSIGNMENT_PAGE.DEPOSIT_PAID'),
          montant: cautionVersee,
          sens: 'CREDIT',
          compte: '165000',
          description: this.translate.instant('ASSIGNMENT_PAGE.EXISTING_DEPOSIT_UNIT', { p0: chambre.code })
        });
      }
    }

    return ecritures;
  }

  /**
   * Date d'entrée estimée d'un locataire en retard (date inconnue) : (n − 1)
   * mois avant aujourd'hui, n = ⌈|solde| / loyer⌉, même jour (dernier jour du
   * mois s'il est plus court). Identique au serveur.
   */
  static dateEntreeEstimee(soldeActuel: number, loyer: number, aujourdhui: Date = new Date()): Date {
    const moisArriere = Math.max(1, Math.ceil(Math.abs(soldeActuel) / loyer));
    const cible = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() - (moisArriere - 1), 1);
    const dernierJour = new Date(cible.getFullYear(), cible.getMonth() + 1, 0).getDate();
    return new Date(cible.getFullYear(), cible.getMonth(), Math.min(aujourdhui.getDate(), dernierJour));
  }

  // ─── Calcul mois dus (regle anniversaire simplifiee cote frontend) ────────
  // Compte le nombre d'anniversaires de dateEntree passés avant upToDate.
  // Offset 0 : le 1er mois est du des la date d'entree elle-meme.

  private calculerMoisDus(dateEntree: Date, upToDate: Date): number {
    if (!dateEntree || !upToDate || dateEntree > upToDate) return 0;
    let count = 0;
    const maxMois =
      (upToDate.getFullYear() - dateEntree.getFullYear()) * 12 +
      (upToDate.getMonth() - dateEntree.getMonth()) + 2;
    for (let offset = 0; offset <= maxMois; offset++) {
      const targetMonth = dateEntree.getMonth() + offset;
      const lastDay = new Date(dateEntree.getFullYear(), targetMonth + 1, 0).getDate();
      const day = Math.min(dateEntree.getDate(), lastDay);
      const ann = new Date(dateEntree.getFullYear(), targetMonth, day, 0, 0, 0, 0);
      if (ann > upToDate) break;
      count++;
    }
    return count;
  }

  // ─── Resume des ecritures ─────────────────────────────────────────────────

  genererResumeEcritures(ecritures: EcritureComptablePreview[]): ResumeEcritures {
    const totalDebits  = ecritures.filter(e => e.sens === 'DEBIT') .reduce((s, e) => s + e.montant, 0);
    const totalCredits = ecritures.filter(e => e.sens === 'CREDIT').reduce((s, e) => s + e.montant, 0);
    return {
      totalDebits,
      totalCredits,
      equilibre: Math.abs(totalDebits - totalCredits) < 0.01,
      ecritures
    };
  }

  // ─── Utilitaires ─────────────────────────────────────────────────────────

  validerEtape(etape: string, data: any): ValidationEtape {
    const validation: ValidationEtape = { isValid: true, erreurs: [], avertissements: [] };
    switch (etape) {
      case 'SELECTION_LOCATAIRE':
        if (!data.locataireId) { validation.erreurs.push(this.translate.instant('ASSIGNMENT_PAGE.YOU_MUST_SELECT_A_TENANT')); validation.isValid = false; }
        break;
      case 'SELECTION_CHAMBRE':
        if (!data.chambreId) { validation.erreurs.push(this.translate.instant('ASSIGNMENT_PAGE.YOU_MUST_SELECT_A_UNIT')); validation.isValid = false; }
        break;
    }
    return validation;
  }

  calculerResumePaiement(config: AssignationConfig): ResumePaiement {
    let montantAvance = 0, montantCaution = 0, montantPaye = 0;
    if (config.typeAssignation === TypeLocataire.NOUVEAU) {
      const c = config.configurationFinanciere as NouveauLocataireConfig;
      montantAvance  = c.montantAvance;
      montantCaution = c.montantCaution;
      montantPaye    = c.paiementInitial.montant;
    } else {
      const c = config.configurationFinanciere as LocataireExistantConfig;
      montantPaye = c.soldeActuel > 0 ? c.soldeActuel : 0;
    }
    const montantTotal = montantAvance + montantCaution;
    const montantDu    = montantTotal - montantPaye;
    return { montantTotal, montantAvance, montantCaution, montantDu, montantPaye };
  }

  getHistoriqueFinancier(locataireId: string): Observable<HistoriqueFinancier> {
    return this.http.get<HistoriqueFinancier>(`/api/locataires/${locataireId}/historique-financier`).pipe(
      catchError(() => of({ soldeActuel: 0, paiementsEnRetard: 0, avancePaiement: 0, cautionVersee: 0 }))
    );
  }

  verifierCompatibilite(locataire: LocataireModel, chambre: RoomModel): Observable<ValidationEtape> {
    const validation: ValidationEtape = { isValid: true, erreurs: [], avertissements: [] };
    if (!chambre.isFree) { validation.erreurs.push(this.translate.instant('ASSIGNMENT_PAGE.THIS_UNIT_IS_ALREADY_OCCUPIED')); validation.isValid = false; }
    if (locataire.room)  { validation.avertissements.push(this.translate.instant('ASSIGNMENT_PAGE.THIS_TENANT_IS_ALREADY_ASSIGNED_TO')); }
    return of(validation);
  }

  genererCodeReference(): string {
    const ts  = Date.now().toString(36);
    const rnd = Math.random().toString(36).substr(2, 5);
    return `ASS-${ts}-${rnd}`.toUpperCase();
  }
}
