import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

// Models
import { 
  AdminRole, 
  AdminPermission, 
  RoleStats, 
  PermissionsMatrix,
  RoleFilters,
  CreateRoleDto, 
  UpdateRoleDto 
} from '../store/roles/admin-roles.model';

// Shared Models
import { ApiResultFormat } from '../../../shared/store/global/api-result-format.model';
import { silentHttp } from '../../../shared/http/http-error-context';

@Injectable({
  providedIn: 'root'
})
export class AdminRolesService {
  private readonly apiUrl = `${environment.apiUrl}/admin/roles`;

  constructor(private http: HttpClient) {}

  /**
   * Obtenir les statistiques des rôles
   */
  getRolesStats(): Observable<RoleStats> {
    return this.http.get<ApiResultFormat<RoleStats>>(`${this.apiUrl}/stats`).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir la liste des rôles avec filtres
   */
  getRoles(filters: RoleFilters = {}): Observable<AdminRole[]> {
    let params = new HttpParams();
    
    // Ajouter les filtres aux paramètres
    Object.keys(filters).forEach(key => {
      const value = filters[key];
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, value.toString());
      }
    });

    return this.http.get<ApiResultFormat<AdminRole[]>>(`${this.apiUrl}`, { params }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir un rôle par ID
   */
  getRoleById(roleId: string): Observable<AdminRole> {
    return this.http.get<ApiResultFormat<AdminRole>>(`${this.apiUrl}/${roleId}`).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir toutes les permissions
   */
  getPermissions(): Observable<AdminPermission[]> {
    return this.http.get<ApiResultFormat<AdminPermission[]>>(`${this.apiUrl}/permissions`).pipe(
      map(response => response.data)
    );
  }

  /**
   * Obtenir la matrice des permissions
   */
  getPermissionsMatrix(): Observable<PermissionsMatrix> {
    return this.http.get<ApiResultFormat<PermissionsMatrix>>(`${this.apiUrl}/permissions-matrix`).pipe(
      map(response => response.data)
    );
  }

  /**
   * Créer un nouveau rôle
   */
  createRole(roleData: CreateRoleDto): Observable<AdminRole> {
    return this.http.post<ApiResultFormat<AdminRole>>(`${this.apiUrl}`, roleData, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Mettre à jour un rôle
   */
  updateRole(roleId: string, roleData: UpdateRoleDto): Observable<AdminRole> {
    return this.http.put<ApiResultFormat<AdminRole>>(`${this.apiUrl}/${roleId}`, roleData, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Supprimer un rôle
   */
  deleteRole(roleId: string): Observable<void> {
    return this.http.delete<ApiResultFormat<void>>(`${this.apiUrl}/${roleId}`, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Assigner des permissions à un rôle (via toggleRolePermission en lot)
   */
  assignPermissions(roleId: string, permissionIds: string[]): Observable<AdminRole> {
    return this.http.put<ApiResultFormat<AdminRole>>(`${this.apiUrl}/${roleId}/permissions/bulk`, { permissions: permissionIds }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Retirer des permissions d'un rôle via bulk update
   */
  removePermissions(roleId: string, permissionIdsToRemove: string[]): Observable<AdminRole> {
    return this.getRoleById(roleId).pipe(
      switchMap(role => {
        const remaining = (role.permissions as any[])
          .map((p: any) => p._id?.toString() || p.toString())
          .filter((id: string) => !permissionIdsToRemove.includes(id));
        return this.assignPermissions(roleId, remaining);
      })
    );
  }

  /**
   * Obtenir les utilisateurs avec un rôle spécifique
   */
  getUsersWithRole(roleId: string): Observable<any[]> {
    return this.http.get<ApiResultFormat<any[]>>(`${this.apiUrl}/${roleId}/users`).pipe(
      map(response => response.data)
    );
  }

  /**
   * Dupliquer un rôle (endpoint /clone côté backend)
   */
  duplicateRole(roleId: string, newName: string): Observable<AdminRole> {
    return this.http.post<ApiResultFormat<AdminRole>>(`${this.apiUrl}/${roleId}/clone`, { name: newName }, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Activer/Désactiver un rôle (via updateRole — pas d'endpoint dédié)
   */
  toggleRoleStatus(roleId: string, isDisabled: boolean): Observable<AdminRole> {
    return this.updateRole(roleId, { isDisabled });
  }

  /**
   * Obtenir les permissions par module (via getPermissions + groupement local)
   */
  getPermissionsByModule(): Observable<{ [module: string]: AdminPermission[] }> {
    return this.getPermissions().pipe(
      map(permissions => {
        return permissions.reduce((acc: { [module: string]: AdminPermission[] }, perm) => {
          const mod = (perm as any).module || 'other';
          if (!acc[mod]) acc[mod] = [];
          acc[mod].push(perm);
          return acc;
        }, {});
      })
    );
  }

  /**
   * Synchroniser les permissions système
   */
  syncSystemPermissions(): Observable<{ created: number, updated: number }> {
    return this.http.post<ApiResultFormat<{ created: number, updated: number }>>(`${this.apiUrl}/permissions/sync`, {}, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }

  /**
   * Basculer une permission pour un rôle
   * @param roleId - ID du rôle
   * @param permissionCode - Code de la permission
   * @param granted - Optionnel: true pour accorder, false pour retirer, undefined pour basculer
   */
  toggleRolePermission(roleId: string, permissionCode: string, granted?: boolean): Observable<AdminRole> {
    const body = granted !== undefined ? { granted } : {};
    return this.http.put<ApiResultFormat<AdminRole>>(`${this.apiUrl}/${roleId}/permissions/${permissionCode}/toggle`, body, { context: silentHttp() }).pipe(
      map(response => response.data)
    );
  }
}
