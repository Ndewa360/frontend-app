import { AdminAccessService } from '../../services/admin-access.service';
import { serverMessage } from '../../utils/server-message';
import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject, firstValueFrom } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { ToastrService } from 'ngx-toastr';
import { TranslateService, TranslateModule } from '@ngx-translate/core';
import { AdminRolesService } from '../../services/admin-roles.service';

import { AdminRolesAction } from '../../store/roles/admin-roles.actions';
import { AdminRolesState } from '../../store/roles/admin-roles.state';
import { AdminRole, AdminPermission, MatrixPermission, PermissionsMatrix } from '../../store/roles/admin-roles.model';
import { SelectModule } from 'carbon-components-angular';
import { NgIf, NgFor, AsyncPipe, DecimalPipe } from '@angular/common';
import { ConfirmDeleteComponent } from 'src/app/shared/components/confirm-delete/confirm-delete.component';

/** Même règle que le serveur. */
const ROLE_NAME = /^[a-z0-9][a-z0-9_-]*$/;

@Component({
  selector: 'app-admin-roles',
  templateUrl: './admin-roles.component.html',
  styleUrls: ['./admin-roles.component.scss'],
  standalone: true,
  imports: [TranslateModule, NgIf, FormsModule, SelectModule, NgFor, ReactiveFormsModule, AsyncPipe, DecimalPipe, ConfirmDeleteComponent]
})
export class AdminRolesComponent implements OnInit, OnDestroy {
  /** Modifier les rôles et permissions : réservé au super-admin (le serveur refuse sinon). */
  superAdmin = false;
  private destroy$ = new Subject<void>();

  roles$       = this.store.select(AdminRolesState.selectRoles);
  permissions$ = this.store.select(AdminRolesState.selectPermissions);
  stats$       = this.store.select(AdminRolesState.selectStats);
  isLoading$   = this.store.select(AdminRolesState.selectIsLoading);

  filteredPermissions: AdminPermission[] = [];
  /** Permissions attribuables, groupées par module (formulaire d'un rôle). */
  assignableGroups: { name: string; permissions: AdminPermission[] }[] = [];
  formPermissions = new Set<string>();
  loadFailed = false;

  matrix$ = this.store.select(AdminRolesState.selectPermissionsMatrix);

  // Matrice locale en mode édition (copie indépendante du store)
  localMatrix: { [roleId: string]: { [permId: string]: boolean } } | null = null;
  matrixDirty = false;

  selectedTab     = 'roles';
  showCreateModal = false;
  showEditModal   = false;
  selectedRole: AdminRole | null = null;

  roleSearchQuery  = '';
  roleStatusFilter = '';
  roleTypeFilter   = '';

  isSaving            = false;
  isRefreshing        = false;
  matrixLoading       = false;
  isEditMode          = false;
  selectedModule      = '';
  permissionSearchTerm = '';

  selectedPermissionModule = '';
  selectedPermissionType   = '';
  permissionSearchQuery    = '';

  openMenuId: string | null = null;

  roleForm: FormGroup;

  showDeleteRoleModal    = false;
  showDuplicateRoleModal = false;
  showToggleStatusModal  = false;
  duplicateRoleName      = '';
  roleToAction: AdminRole | null = null;

  constructor(
    private store: Store,
    private fb: FormBuilder,
    private adminRolesService: AdminRolesService,
    private toastr: ToastrService,
    private translate: TranslateService,
    private access: AdminAccessService,
  ) {}

  ngOnInit(): void {
    this.superAdmin = this.access.isSuperAdmin;
    this.initRoleForm();
    this.loadData();
    // Réactivité de l'onglet permissions via observable
    this.store.select(AdminRolesState.selectPermissions)
      .pipe(takeUntil(this.destroy$))
      .subscribe(permissions => {
        this._allPermissions = permissions || [];
        this.assignableGroups = this.group(this._allPermissions.filter((p) => !p.reserved));
        this.recomputePermissions();
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!(event.target as HTMLElement).closest('.ar-actions-menu')) {
      this.openMenuId = null;
    }
  }

  private loadData(): void {
    this.loadFailed = false;
    this.store.dispatch([
      new AdminRolesAction.LoadRoles(),
      new AdminRolesAction.LoadPermissions(),
      new AdminRolesAction.LoadRoleStats(),
      new AdminRolesAction.LoadPermissionsMatrix()
    ]).pipe(takeUntil(this.destroy$)).subscribe({ error: () => (this.loadFailed = true) });
  }

  onTabChange(tab: string): void {
    this.selectedTab = tab;
    this.openMenuId  = null;
    if (tab === 'matrix' && !this.store.selectSnapshot(AdminRolesState.selectPermissionsMatrix)) {
      this.store.dispatch(new AdminRolesAction.LoadPermissionsMatrix());
    }
  }

  // ==================== ROLE FORM ====================

  private initRoleForm(): void {
    this.roleForm = this.fb.group({
      name:        ['', [Validators.required, Validators.minLength(2), Validators.pattern(ROLE_NAME)]],
      description: [''],
      color:       ['#6c757d'],
    });
  }

  onCreateRole(): void {
    this.roleForm.reset({ name: '', description: '', color: '#6c757d' });
    this.formPermissions = new Set();
    this.showCreateModal = true;
  }

  onEditRole(role: AdminRole): void {
    this.openMenuId  = null;
    this.selectedRole = role;
    this.roleForm.reset({ name: role.name, description: role.description || '', color: role.color || '#6c757d' });
    this.formPermissions = new Set(role.permissions.map((p) => p._id));
    this.showEditModal = true;
  }

  onFormPermission(id: string, event: Event): void {
    if ((event.target as HTMLInputElement).checked) this.formPermissions.add(id);
    else this.formPermissions.delete(id);
  }

  onSubmitRole(): void {
    if (this.roleForm.invalid) { this.roleForm.markAllAsTouched(); return; }
    if (this.isSaving) return;
    const editing = this.showEditModal ? this.selectedRole : null;
    const data = { ...this.roleForm.value, permissions: [...this.formPermissions] };
    this.isSaving = true;
    this.store.dispatch(editing ? new AdminRolesAction.UpdateRole(editing._id, data) : new AdminRolesAction.CreateRole(data))
      .pipe(takeUntil(this.destroy$), finalize(() => (this.isSaving = false)))
      .subscribe({
        next: () => {
          this.toastr.success(this.translate.instant(editing ? 'NOTIFICATIONS.ADMIN_ROLE_UPDATED' : 'NOTIFICATIONS.ADMIN_ROLE_CREATED'));
          this.onCloseModal();
          this.refreshFigures();
        },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('COMMON.ERROR')))
      });
  }

  /** Chiffres et matrice suivent chaque changement de rôle. */
  private refreshFigures(): void {
    this.store.dispatch([new AdminRolesAction.LoadRoleStats(), new AdminRolesAction.LoadPermissionsMatrix()]);
  }

  onCloseModal(): void {
    this.showCreateModal = false;
    this.showEditModal   = false;
    this.selectedRole    = null;
  }

  // ==================== ROLE ACTIONS ====================

  onDeleteRole(role: AdminRole): void {
    this.openMenuId = null;
    this.roleToAction = role;
    this.showDeleteRoleModal = true;
  }

  confirmDeleteRole(): void {
    if (!this.roleToAction) return;
    this.store.dispatch(new AdminRolesAction.DeleteRole(this.roleToAction._id))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => { this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_ROLE_DELETED')); this.refreshFigures(); },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_DELETE_ERROR')))
      });
    this.showDeleteRoleModal = false;
    this.roleToAction = null;
  }

  onToggleRoleStatus(role: AdminRole): void {
    this.openMenuId = null;
    this.roleToAction = role;
    this.showToggleStatusModal = true;
  }

  confirmToggleStatus(): void {
    if (!this.roleToAction) return;
    this.store.dispatch(new AdminRolesAction.UpdateRole(this.roleToAction._id, { isDisabled: !this.roleToAction.isDisabled }))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => { this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_STATUS_UPDATED')); this.refreshFigures(); },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('COMMON.ERROR')))
      });
    this.showToggleStatusModal = false;
    this.roleToAction = null;
  }

  onDuplicateRole(role: AdminRole): void {
    this.openMenuId = null;
    this.roleToAction = role;
    this.duplicateRoleName = `${role.name}_copy`;
    this.showDuplicateRoleModal = true;
  }

  get duplicateNameValid(): boolean {
    return this.duplicateRoleName.length >= 2 && ROLE_NAME.test(this.duplicateRoleName);
  }

  confirmDuplicateRole(): void {
    if (!this.roleToAction || !this.duplicateNameValid) return;
    this.adminRolesService.duplicateRole(this.roleToAction._id, this.duplicateRoleName)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  (role) => {
          const state = this.store.selectSnapshot(AdminRolesState.selectRoles);
          this.store.dispatch(new AdminRolesAction.LoadRolesSuccess([role, ...state]));
          this.refreshFigures();
          this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_ROLE_DUPLICATED'));
        },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_DUPLICATE_ERROR')))
      });
    this.showDuplicateRoleModal = false;
    this.roleToAction = null;
  }

  cancelRoleAction(): void {
    this.showDeleteRoleModal    = false;
    this.showDuplicateRoleModal = false;
    this.showToggleStatusModal  = false;
    this.roleToAction = null;
  }

  onRefreshData(): void {
    this.loadData();
  }

  // ==================== ROLES FILTERS ====================

  getFilteredRoles(roles: AdminRole[] | null): AdminRole[] {
    if (!roles) return [];
    let filtered = roles;
    if (this.roleSearchQuery) {
      const q = this.roleSearchQuery.toLowerCase();
      filtered = filtered.filter(r =>
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q))
      );
    }
    if (this.roleStatusFilter === 'active')   filtered = filtered.filter(r => !r.isDisabled);
    if (this.roleStatusFilter === 'inactive') filtered = filtered.filter(r =>  r.isDisabled);
    if (this.roleTypeFilter   === 'system')   filtered = filtered.filter(r =>  r.isSystemRole);
    if (this.roleTypeFilter   === 'custom')   filtered = filtered.filter(r => !r.isSystemRole);
    return filtered;
  }

  onClearRoleFilters(): void { this.roleSearchQuery = ''; this.roleStatusFilter = ''; this.roleTypeFilter = ''; }
  hasActiveRoleFilters(): boolean { return !!(this.roleSearchQuery || this.roleStatusFilter || this.roleTypeFilter); }

  // ==================== HELPERS ====================

  trackByRoleId(_i: number, r: { _id: string }): string { return r._id; }
  trackByPermissionId(_i: number, p: AdminPermission): string { return p._id; }
  trackByPermId(_i: number, p: MatrixPermission): string { return p._id; }
  trackByGroupName(_i: number, g: { name: string }): string { return g.name; }

  toggleRoleMenu(roleId: string, event: MouseEvent): void {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === roleId ? null : roleId;
  }

  shouldShowRolesEmptyState(isLoading: boolean | null, roles: AdminRole[] | null): boolean {
    return !isLoading && (!roles || roles.length === 0);
  }

  // ==================== MATRIX ====================

  isPermissionGranted(matrix: PermissionsMatrix | null, roleId: string, permId: string): boolean {
    if (this.isEditMode && this.localMatrix) return this.localMatrix[roleId]?.[permId] || false;
    if (!matrix) return false;
    return matrix.matrix?.[roleId]?.[permId] || false;
  }

  onEnterEditMode(matrix: PermissionsMatrix): void {
    // Cloner la matrice du store dans localMatrix
    this.localMatrix = {};
    for (const roleId of Object.keys(matrix.matrix)) {
      this.localMatrix[roleId] = { ...matrix.matrix[roleId] };
    }
    this.matrixDirty = false;
    this.isEditMode  = true;
  }

  onCancelEdit(): void {
    this.localMatrix = null;
    this.matrixDirty = false;
    this.isEditMode  = false;
  }

  onPermissionToggle(roleId: string, permId: string, event: Event): void {
    if (!this.isEditMode || !this.localMatrix) return;
    const granted = (event.target as HTMLInputElement).checked;
    if (!this.localMatrix[roleId]) this.localMatrix[roleId] = {};
    this.localMatrix[roleId][permId] = granted;
    this.matrixDirty = true;
  }

  async onSaveMatrix(matrix: PermissionsMatrix): Promise<void> {
    if (!this.localMatrix || this.isSaving) return;
    this.isSaving = true;

    // Identifier les rôles modifiés et construire les payloads bulk
    const saves: Promise<void>[] = [];
    for (const role of matrix.roles) {
      if (role.isSystemRole) continue;
      const original = matrix.matrix[role._id] || {};
      const local    = this.localMatrix[role._id] || {};
      const changed  = matrix.permissions.some(p => (original[p._id] || false) !== (local[p._id] || false));
      if (!changed) continue;

      const permIds = matrix.permissions
        .filter(p => local[p._id] && !p.reserved)
        .map(p => p._id);

      saves.push(
        firstValueFrom(
          this.adminRolesService.assignPermissions(role._id, permIds)
        ).then(() => {})
      );
    }

    try {
      await Promise.all(saves);
      // Recharger la matrice depuis le serveur
      await firstValueFrom(this.store.dispatch(new AdminRolesAction.LoadPermissionsMatrix()));
      this.store.dispatch([new AdminRolesAction.LoadRoles(), new AdminRolesAction.LoadRoleStats()]);
      this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_PERMISSIONS_SAVED'));
      this.localMatrix = null;
      this.matrixDirty = false;
      this.isEditMode  = false;
    } catch (e) {
      this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_SAVE_ERROR')));
    } finally {
      this.isSaving = false;
    }
  }

  async onRefreshMatrix(): Promise<void> {
    if (this.matrixLoading) return;
    this.matrixLoading = true;
    try {
      await firstValueFrom(this.store.dispatch(new AdminRolesAction.LoadPermissionsMatrix()));
    } catch {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.ADMIN_REFRESH_ERROR'));
    } finally {
      this.matrixLoading = false;
    }
  }

  getUniqueModules(permissions: MatrixPermission[] | undefined): string[] {
    if (!permissions) return [];
    return [...new Set(permissions.map(p => p.module))].sort();
  }

  getFilteredPermissions(permissions: MatrixPermission[] | undefined): MatrixPermission[] {
    if (!permissions) return [];
    let filtered = permissions;
    if (this.selectedModule) filtered = filtered.filter(p => p.module === this.selectedModule);
    if (this.permissionSearchTerm) {
      const t = this.permissionSearchTerm.toLowerCase();
      filtered = filtered.filter(p =>
        `${this.permLabel(p)} ${this.permHelp(p)} ${p.name} ${this.moduleLabel(p.module)}`.toLowerCase().includes(t)
      );
    }
    return filtered;
  }

  getGroupedPermissions(permissions: MatrixPermission[]): { name: string; permissions: MatrixPermission[] }[] {
    return this.group(permissions);
  }

  private group<T extends { module: string }>(permissions: T[]): { name: string; permissions: T[] }[] {
    const modules = [...new Set(permissions.map((p) => p.module))];
    return modules.map((name) => ({ name, permissions: permissions.filter((p) => p.module === name) }));
  }

  /** Nom et explication traduits ; à défaut, ceux du serveur. */
  permLabel(p: { name: string; displayName?: string }): string {
    return this.text(`ADMIN.PERMS.${p.name.replace('.', '_')}.LABEL`, p.displayName || p.name);
  }

  permHelp(p: { name: string; description?: string }): string {
    return this.text(`ADMIN.PERMS.${p.name.replace('.', '_')}.HELP`, p.description || '');
  }

  moduleLabel(module: string): string {
    return this.text(`ADMIN.PERM_MODULES.${module}`, module);
  }

  private text(key: string, fallback: string): string {
    const value = this.translate.instant(key);
    return value === key ? fallback : value;
  }

  // ==================== PERMISSIONS LIST (lecture seule) ====================

  private _allPermissions: AdminPermission[] = [];

  recomputePermissions(): void {
    const q = this.permissionSearchQuery.trim().toLowerCase();
    this.filteredPermissions = this._allPermissions.filter((p) =>
      (!this.selectedPermissionModule || p.module === this.selectedPermissionModule)
      && (!this.selectedPermissionType || !!p.reserved === (this.selectedPermissionType === 'reserved'))
      && (!q || `${this.permLabel(p)} ${this.permHelp(p)} ${p.name} ${this.moduleLabel(p.module)}`.toLowerCase().includes(q)));
  }

  getPermissionModules(): string[] {
    return [...new Set(this._allPermissions.map(p => p.module))].sort();
  }

  getModuleIcon(moduleName: string): string {
    const icons: { [k: string]: string } = {
      users: 'fas fa-users', roles: 'fas fa-user-shield', admin: 'fas fa-cogs',
      properties: 'fas fa-building', contracts: 'fas fa-file-contract',
      payments: 'fas fa-credit-card', billing: 'fas fa-receipt',
      settings: 'fas fa-sliders-h', dashboard: 'fas fa-chart-line',
      subscriptions: 'fas fa-crown', agents: 'fas fa-user-tie', geography: 'fas fa-globe-africa',
      breach: 'fas fa-shield-virus', monitoring: 'fas fa-bug', 'platform-finance': 'fas fa-wallet'
    };
    return icons[moduleName?.toLowerCase()] || 'fas fa-folder';
  }

  async onRefreshPermissions(): Promise<void> {
    if (this.isRefreshing) return;
    try {
      this.isRefreshing = true;
      await firstValueFrom(this.store.dispatch(new AdminRolesAction.LoadPermissions()));
    } catch {
      this.toastr.error(this.translate.instant('NOTIFICATIONS.ADMIN_REFRESH_ERROR'));
    } finally {
      setTimeout(() => this.isRefreshing = false, 300);
    }
  }

  hasActiveFilters(): boolean { return !!(this.selectedPermissionModule || this.selectedPermissionType || this.permissionSearchQuery); }
  onClearFilters(): void {
    this.selectedPermissionModule = '';
    this.selectedPermissionType   = '';
    this.permissionSearchQuery    = '';
    this.recomputePermissions();
  }
}
