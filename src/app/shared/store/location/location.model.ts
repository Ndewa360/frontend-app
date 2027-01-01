import { UserModel } from "../user/user.model";

export enum INITIAL_LOCATION_FINANCIAL_STATE {
    INITIAL = "initial",
    EN_AVANCE = "en_avance",
    AVEC_ARRIERE = "avec_arriere"
}

/** Palier de loyer d'un bail : `price` s'applique à partir du mois `fromMonth` (« AAAA-MM »). */
export interface RentPeriod {
    fromMonth: string;
    price: number;
}

/** Résiliation : tout ce que la fenêtre demande (seuls le motif et la date étaient envoyés). */
export interface LeaseTermination {
    terminationDate?: string;
    removeReason?: string;
    terminationNotes?: string;
    finalInspectionDate?: string;
    handoverDate?: string;
    refundAmount?: number;
}

export interface LocationModel {
    _id?: string;
    locataire?: string;
    isRunning?: boolean;
    room?: string;
    property?: string;
    startedAt?: Date;
    endedAt?: Date;
    /** Fin programmée, encore à venir : le bail court jusqu'à ce jour. */
    scheduledEndAt?: Date | string | null;
    terminationNotes?: string;
    finalInspectionDate?: Date | string | null;
    handoverDate?: Date | string | null;
    /** Loyer du mois en cours. */
    locationPriceUnit?: number;
    /** Loyers successifs du bail, changement à venir compris (vide : loyer constant). */
    rentHistory?: RentPeriod[];
    /** Restitution de la caution après la fin du bail. */
    cautionRefundedAmount?: number;
    cautionRetainedAmount?: number;
    cautionRefundNote?: string;
    cautionRefundedAt?: Date | string | null;
    isKnowExactDateEntry?: boolean;
    removeReason?: string;
    contractTemplateUrl?: string;
    createdAt?: Date;
    // ✅ Champs financiers initiaux (utilisés par le moteur de calcul)
    initialFinancialState?: INITIAL_LOCATION_FINANCIAL_STATE;
    initialSolde?: number;
}