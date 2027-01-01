
export interface UserProfileModel {

    _id?:string;

    name?:string;

    email?:string;

    phoneNumber?:string;

    photo?:string;

    profilePicture?:string; // Correspond au backend

    coverPicture?:string;

    country?:string;

    location?:string;

    /** Adresse et pièce d'identité du bailleur, reprises dans les contrats. */
    address?:string;

    cniNumber?:string;

    uid?:string;

    bio?:string;

    /** « phone » : compte sans adresse e-mail (`email` vide). */
    loginMethod?: 'email' | 'phone';
    /** Compte ouvert à l'instant par Google, qui ne transmet pas de numéro. */
    isNewUser?: boolean;

    emailConfirmed?:boolean;

    telConfirmed?:boolean;

    // Contacts supplémentaires
    whatsappContact?:string;

    skype?:string;

    websiteLink?:string;

    // Préférences de localisation
    preferredLanguage?: string; // Code ISO 639-1 (ex: 'fr', 'en', 'es')

    preferredCurrency?: string; // Code ISO 4217 (ex: 'EUR', 'USD', 'XAF')

    timezone?: string; // Timezone IANA (ex: 'Europe/Paris', 'Africa/Douala')

    dateFormat?: string; // Format de date préféré (ex: 'DD/MM/YYYY', 'MM/DD/YYYY')

    numberFormat?: string; // Format des nombres (ex: 'fr-FR', 'en-US')

    isEnglishTimeFormat?: boolean | string;

    theme?:string;

    userType?: string; // 'PROPERTY_OWNER' or 'AGENT'

    businessName?: string; // For agents only

    // Onboarding
    onboardingCompleted?: boolean;
    onboardingSource?: string;

    // Métadonnées
    createdAt?: Date;
    isDeleted?: boolean;
    isDisabled?: boolean;
}