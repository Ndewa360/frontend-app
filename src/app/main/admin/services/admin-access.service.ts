import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { ApiResultFormat } from '../../../shared/store/global/api-result-format.model';

export interface AdminAccess {
  hasAccess: boolean;
  isSuperAdmin: boolean;
  permissions: string[];
}

/** Pages de l'administration, dans l'ordre du menu, avec la permission qui les ouvre. */
export const ADMIN_PAGES: ReadonlyArray<{ id: string; permission: string }> = [
  { id: 'dashboard',        permission: 'dashboard.view' },
  { id: 'users',            permission: 'users.read' },
  { id: 'subscriptions',    permission: 'subscriptions.view' },
  { id: 'payments',         permission: 'payments.view' },
  { id: 'premium-sales',    permission: 'payments.view' },
  { id: 'platform-finance', permission: 'platform-finance.view' },
  { id: 'agents',           permission: 'agents.view' },
  { id: 'roles',            permission: 'roles.view' },
  { id: 'geography',        permission: 'geography.view' },
  { id: 'breach',           permission: 'breach.view' },
  { id: 'errors',           permission: 'monitoring.view' },
  { id: 'audit',            permission: 'audit.view' },
  { id: 'settings',         permission: 'settings.view' },
];

/**
 * Droits d'administration du compte connecté, tels que le serveur les applique.
 * Le menu, les pages et les boutons s'appuient dessus ; ils sont relus à chaque
 * entrée dans l'administration.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccessService {
  private access: AdminAccess = { hasAccess: false, isSuperAdmin: false, permissions: [] };

  constructor(private http: HttpClient) {}

  load(): Observable<AdminAccess> {
    return this.http.get<ApiResultFormat<AdminAccess>>(`${environment.apiUrl}/admin/me`).pipe(
      map((response) => response.data),
      tap((access) => (this.access = access)),
    );
  }

  get isSuperAdmin(): boolean {
    return this.access.isSuperAdmin;
  }

  can(permission: string): boolean {
    return this.access.permissions.includes(permission);
  }

  canOpen(pageId: string): boolean {
    const page = ADMIN_PAGES.find((p) => p.id === pageId);
    return !page || this.can(page.permission);
  }

  /** Première page autorisée (l'accueil de l'administration n'est pas ouvert à tous les rôles). */
  firstPage(): string | null {
    return ADMIN_PAGES.find((p) => this.can(p.permission))?.id ?? null;
  }
}
