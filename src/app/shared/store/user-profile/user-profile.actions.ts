import { UserProfileModel } from "./user-profile.model";
export namespace UserProfileAction
{
    //Create
    export class UpdateUserProfile
    {
        static readonly type = '[UserProfile] Update UserProfile';
        constructor(public userProfile:UserProfileModel, public id:string){}
    }

    //Fetch  User profil
    export class FetchUserProfile
    {
        static readonly type = '[UserProfile] Fectch UserProfile'
        constructor(){}
    }

    //Login Action
    export class LoginUserProfile
    {
        static readonly type = '[UserProfile] Login UserProfile'
        constructor(public email:string,public password:string){}
    }

    export class LoginWithGoogle
    {
        static readonly type = '[UserProfile] Login With Google'
        constructor(public token: string, public signup: { userType?: string; plan?: string } = {}){}
    }

     //Forgot Action
     export class ForgotPasswordUserProfile
     {
         static readonly type = '[UserProfile] ForgetPassword UserProfile'
         constructor(public email:string){}
     }

    //Sigup User Action
    export class SignupSimpleUserProfile
    {
        static readonly type = '[UserProfile] Signup simple UserProfile'
        constructor(public email:string,public password:string,public username:string,public phoneNumber:string,public userType?:string,public businessName?:string,public plan?:string,public phoneToken?:string){}
    }

    // Inscription avec données d'onboarding (stepper)
    export class SignupWithOnboarding
    {
        static readonly type = '[UserProfile] Signup with Onboarding'
        constructor(public payload: {
            /** Absente pour un compte par numéro, identifié par `phoneToken`. */
            email?: string;
            phoneToken?: string;
            password: string;
            name: string;
            phoneNumber: string;
            userType?: string;
            businessName?: string;
            businessAddress?: string;
            businessDescription?: string;
            plan?: string;
            property?: {
                name: string;
                geolocationCountry: string;
                geolocationCity: string;
                location: string;
                propertyType?: string;
            };
            units?: Array<{
                type: string;
                price: number;
                shouldPayCaution?: boolean;
                cautionPrice?: number;
            }>;
            tenants?: Array<{
                fullName: string;
                phoneNumber: string;
                email?: string;
            }>;
        }){}
    }


    //Set user profil
    export class SetUserProfile
    {
        static readonly type = '[UserProfile] Set UserProfile'
        constructor(public user:any){}
    }

    //Login Action
    export class LogoutUserProfile
    {
        static readonly type = '[UserProfile] Logout UserProfile'
        constructor(public status:boolean){}
    }

    export class Logout
    {
        static readonly type = '[UserProfile] Logout'
        constructor(){}
    }

    export class ResetPasswordForUserProfile
    {
        static readonly type = '[UserProfile] Reset password for UserProfile'
        constructor(public password:string,public token:string){}
    }

    export class ResentLinkForUserProfilePassWord
    {
        static readonly type = '[UserProfile] Resend link for UserProfile'
        constructor(public email:string){}
    }

    export class ResetAllState
    {
        static readonly type = '[UserProfile] Reset All State'
    }
    export class ValidateUserProfileWithToken
    {
        static readonly type = '[UserProfile] Validate Token UserProfile'
        constructor(public token:string){}
    }

    //Change loading state
    export class updateLoadingUserProfileState
    {
        static readonly type = '[UserProfile] Loading state UserProfile'
        constructor(public status:boolean){}
    }

    // Actions pour les préférences de localisation
    export class InitUserLanguage
    {
        static readonly type = '[UserProfile] Init User Language';
        constructor(public languageCode: string){}
    }

    export class UpdateUserCurrencyPreference
    {
        static readonly type = '[UserProfile] Update User Currency Preference'
        constructor(public currencyCode: string){}
    }

    export class UpdateUserLocalizationPreferences
    {
        static readonly type = '[UserProfile] Update User Localization Preferences'
        constructor(public preferences: {
            preferredLanguage?: string;
            preferredCurrency?: string;
            timezone?: string;
            dateFormat?: string;
            numberFormat?: string;
        }){}
    }

    // Action pour l'upload de photo de profil
    export class UploadProfilePhoto
    {
        static readonly type = '[UserProfile] Upload Profile Photo'
        constructor(public file: File, public userId: string){}
    }

    // Action pour mettre à jour l'URL de la photo de profil
    export class UpdateProfilePhoto
    {
        static readonly type = '[UserProfile] Update Profile Photo'
        constructor(public photoUrl: string){}
    }

    export class DeleteAccount
    {
        static readonly type = '[UserProfile] Delete Account'
        constructor(public id: string){}
    }

    export class ExportData
    {
        static readonly type = '[UserProfile] Export Data'
    }

    // Action pour charger le profil de manière conditionnelle (sans forcer la connexion)
    export class FetchUserProfileConditional
    {
        static readonly type = '[UserProfile] Fetch UserProfile Conditional'
        constructor(public forceRedirectOnError: boolean = false){}
    }
}
