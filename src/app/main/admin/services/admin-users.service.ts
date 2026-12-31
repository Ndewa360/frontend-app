import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

// Models
import { 
  AdminUser, 
  AdminUserStats, 
  AdminUserFilters, 
  CreateAdminUserDto, 
  UpdateAdminUserDto, 
  BulkActionDto 
} from '../store/users/admin-users.model';

// Shared Models
import { ApiResultFormat } from '../../../shared/store/global/api-result-format.model';
import { CsvExport } from '../utils/csv-download';
import { silentHttp } from '../../../shared/http/http-error-context';

@Injectable({
  providedIn: 'root'
})
export class AdminUsersService {
  private readonly apiUrl = `${environment.apiUrl}/admin/users`;

  constructor(private http: HttpClient) {}

  /**
   * Obtenir les statistiques des utilisateurs
   */
  getUsersStats(): Observable<AdminUserStats> {
    return this.http.get<ApiResultFormat<AdminUserStats>>(`${this.apiUrl}/stats`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir la liste des utilisateurs avec filtres
   */
  getUsers(filters: AdminUserFilters = {}): Observable<{ data: AdminUser[], meta: any }> {
    let params = new HttpParams();
    
    // Ajouter les filtres aux paramètres
    Object.keys(filters).forEach(key => {
      const value = filters[key];
      if (value !== undefined && value !== null && value !== '') {
        if (value instanceof Date) {
          params = params.set(key, value.toISOString());
        } else {
          params = params.set(key, value.toString());
        }
      }
    });

    return this.http.get<any>(`${this.apiUrl}`, { params, context: silentHttp() }).pipe(
      map(response => ({
        data: response.data,
        meta: response.meta || {}
      }))
    );
  }

  /**
   * Obtenir un utilisateur par ID
   */
  getUserById(userId: string): Observable<AdminUser> {
    return this.http.get<ApiResultFormat<AdminUser>>(`${this.apiUrl}/${userId}`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir les détails complets d'un utilisateur avec informations financières
   */
  getUserDetails(userId: string): Observable<any> {
    return this.http.get<ApiResultFormat<any>>(`${this.apiUrl}/${userId}/details`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir les transactions PENDING/FAILED (loyer + souscription) pour un propriétaire
   */
  getPendingRentTransactions(ownerId: string): Observable<any[]> {
    return this.http.get<ApiResultFormat<any[]>>(`${this.apiUrl}/${ownerId}/rent-transactions`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Re-vérifier le statut d'une transaction auprès du provider
   */
  recheckRentTransaction(externalRef: string): Observable<{ externalRef: string; status: string; message: string }> {
    return this.http.post<ApiResultFormat<any>>(
      `${environment.apiUrl}/admin/rent-transactions/${externalRef}/recheck`, {}, { context: silentHttp() }).pipe(map(response => response.data));
  }

  /**
   * Confirmer manuellement un paiement de loyer en attente
   */
  confirmRentTransaction(externalRef: string, adminNote?: string): Observable<{ externalRef: string; status: string; message: string }> {
    return this.http.post<ApiResultFormat<any>>(
      `${environment.apiUrl}/admin/rent-transactions/${externalRef}/confirm`, { adminNote }, { context: silentHttp() }).pipe(map(response => response.data));
  }

  /**
   * Supprimer une transaction échouée / annulée / expirée
   */
  deleteRentTransaction(externalRef: string): Observable<{ message: string }> {
    return this.http.delete<ApiResultFormat<any>>(
      `${environment.apiUrl}/admin/rent-transactions/${externalRef}`, { context: silentHttp() }).pipe(map(response => response.data));
  }

  /**
   * Créer un nouvel utilisateur
   */
  createUser(userData: CreateAdminUserDto): Observable<{ user: AdminUser; emailSent: boolean | null }> {
    return this.http.post<any>(`${this.apiUrl}`, userData, { context: silentHttp() }).pipe(
      map(response => ({ user: response.data, emailSent: response.meta?.emailSent ?? null }))
    );
  }

  /**
   * Mettre à jour un utilisateur
   */
  updateUser(userId: string, userData: UpdateAdminUserDto): Observable<AdminUser> {
    return this.http.put<ApiResultFormat<AdminUser>>(`${this.apiUrl}/${userId}`, userData, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Supprimer un utilisateur
   */
  deleteUser(userId: string): Observable<void> {
    return this.http.delete<ApiResultFormat<void>>(`${this.apiUrl}/${userId}`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Actions en masse sur les utilisateurs
   */
  bulkAction(bulkData: BulkActionDto): Observable<any> {
    return this.http.post<ApiResultFormat<any>>(`${this.apiUrl}/bulk-action`, bulkData, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Assigner des rôles à un utilisateur
   */
  assignRoles(userId: string, roleIds: string[]): Observable<AdminUser> {
    return this.http.post<ApiResultFormat<AdminUser>>(`${this.apiUrl}/${userId}/assign-roles`, { roleIds }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Retirer des rôles d'un utilisateur
   */
  removeRoles(userId: string, roleIds: string[]): Observable<AdminUser> {
    return this.http.post<ApiResultFormat<AdminUser>>(`${this.apiUrl}/${userId}/remove-roles`, { roleIds }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Réinitialiser le mot de passe d'un utilisateur
   */
  resetPassword(userId: string): Observable<{ emailSent: boolean; phoneAccount?: boolean }> {
    return this.http.post<ApiResultFormat<{ emailSent: boolean; phoneAccount?: boolean }>>(`${this.apiUrl}/${userId}/reset-password`, {}, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Exporter les utilisateurs
   */
  exportUsers(filters: AdminUserFilters = {}): Observable<CsvExport> {
    // Le backend lit les filtres dans le corps et renvoie le CSV complet.
    const body = Object.fromEntries(
      Object.entries(filters || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    return this.http.post<ApiResultFormat<CsvExport>>(`${this.apiUrl}/export`, body, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }
}
