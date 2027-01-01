import { Injectable } from '@angular/core';
import { silentHttp } from '../../http/http-error-context';
import { BehaviorSubject, Observable } from 'rxjs';
import { UserProfileModel } from './user-profile.model';
import { HttpClient } from '@angular/common/http';
import { ApiResultFormat } from '../global';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  public _uid = new BehaviorSubject<any>(null);
  currentUser: any;
  currentUserSubject: BehaviorSubject<any> = new BehaviorSubject(null);

  constructor(private _httpClient: HttpClient) {}

  /** `signup` : type de compte et forfait, utilisés seulement si Google ouvre un nouveau compte. */
  loginWithGoogle(token: string, signup: { userType?: string; plan?: string } = {}): Observable<ApiResultFormat<{access_token: string, refresh_token: string, user: UserProfileModel, managedProperties: any[], isNewUser?: boolean}>> {
    return this._httpClient.post<ApiResultFormat<{access_token: string, refresh_token: string, user: UserProfileModel, managedProperties: any[], isNewUser?: boolean}>>(`${environment.apiUrl}/user/auth/google-login`, { token, ...signup });
  }

  login(email: string, password: string): Observable<ApiResultFormat<{access_token: string, refresh_token: string, user: UserProfileModel, managedProperties: any[]}>> {
    return this._httpClient.post<ApiResultFormat<{access_token: string, refresh_token: string, user: UserProfileModel, managedProperties: any[]}>>(`${environment.apiUrl}/user/auth/login`, {email, password});
  }

  register(email: string, password: string, username: string, phoneNumber: string, userType?: string, businessName?: string, plan?: string, phoneToken?: string): Observable<ApiResultFormat<UserProfileModel>> {
    // Compte par numéro : le jeton du code vérifié remplace l'adresse.
    const payload: any = {...(phoneToken ? {phoneToken} : {email}), password, name: username, phoneNumber};
    if (userType) payload.userType = userType;
    if (businessName) payload.businessName = businessName;
    if (plan) payload.plan = plan;
    return this._httpClient.post<ApiResultFormat<UserProfileModel>>(`${environment.apiUrl}/user/auth/register`, payload);
  }

  registerWithOnboarding(payload: any): Observable<ApiResultFormat<any>> {
    // Message d'erreur affiché par l'état (SignupWithOnboarding) : sans ce
    // contexte, l'intercepteur en affichait un second, identique.
    return this._httpClient.post<ApiResultFormat<any>>(
      `${environment.apiUrl}/user/auth/register-with-onboarding`,
      payload,
      { context: silentHttp() }
    );
  }

  resetPassword(password: string, token: string) {
    return this._httpClient.put<ApiResultFormat<null>>(`${environment.apiUrl}/user/auth/reset-password`, {password}, {headers: {Authorization: `Bearer ${token}`}});
  }

  resendEmailLinkForActiveAccound(email: string) {
    return this._httpClient.post<ApiResultFormat<null>>(`${environment.apiUrl}/email/send-confirmation`, {email});
  }

  logout(): Observable<ApiResultFormat<null>> {
    return this._httpClient.post<ApiResultFormat<null>>(`${environment.apiUrl}/user/auth/logout`, {});
  }

  resendEmailLinkForResetPassword(email: string) {
    return this._httpClient.post<ApiResultFormat<null>>(`${environment.apiUrl}/user/auth/reset-password-link`, {email});
  }

  validateEmailWithToken(token: string): Observable<ApiResultFormat<null>> {
    return this._httpClient.post<ApiResultFormat<null>>(`${environment.apiUrl}/email/confirm`, {}, {headers: {Authorization: `Bearer ${token}`}});
  }
}
