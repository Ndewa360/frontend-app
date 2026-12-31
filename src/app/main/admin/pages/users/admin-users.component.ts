import { trackByFn } from '../../../../shared/utils/track-by.util';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize, takeUntil } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { Router, ActivatedRoute } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { UserProfileState } from 'src/app/shared/store/user-profile/user-profile.state';
import { tierLabel } from '../../../../shared/pricing/pricing-grid';
import { AdminAccessService } from '../../services/admin-access.service';
import { serverMessage } from '../../utils/server-message';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { AdminUsersAction } from '../../store/users/admin-users.actions';
import { AdminUsersState } from '../../store/users/admin-users.state';
import { AdminUser, AdminUserFilters } from '../../store/users/admin-users.model';
import { AdminRolesState } from '../../store/roles/admin-roles.state';
import { AdminRolesAction } from '../../store/roles/admin-roles.actions';
import { SelectModule } from 'carbon-components-angular';
import { NgIf, NgFor, AsyncPipe, DecimalPipe, DatePipe } from '@angular/common';
import { ConfirmDeleteComponent } from 'src/app/shared/components/confirm-delete/confirm-delete.component';

@Component({
  selector: 'app-admin-users',
  templateUrl: './admin-users.component.html',
  styleUrls: ['./admin-users.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [NgIf, FormsModule, SelectModule, NgFor, ReactiveFormsModule, AsyncPipe, DecimalPipe, DatePipe, TranslateModule, ConfirmDeleteComponent]
})
export class AdminUsersComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;

  private destroy$ = new Subject<void>();

  users$      = this.store.select(AdminUsersState.selectUsers);
  stats$      = this.store.select(AdminUsersState.selectStats);
  pagination$ = this.store.select(AdminUsersState.selectPagination);
  isLoading$  = this.store.select(AdminUsersState.selectIsLoading);
  error$      = this.store.select(AdminUsersState.selectError);

  // Component state
  selectedUsers: string[] = [];
  isAllSelected  = false;
  showCreateModal = false;
  showEditModal   = false;
  selectedUser: AdminUser | null = null;

  // Modals de confirmation (remplace window.confirm)
  showDeleteModal      = false;
  showResetPwdModal    = false;
  showAssignRoleModal  = false;
  userToDelete: AdminUser | null = null;
  userToResetPwd: AdminUser | null = null;
  userToAssignRole: AdminUser | null = null;
  selectedRoleIds: string[] = [];

  // Filters
  searchTerm           = '';
  selectedStatus       = '';
  selectedRole         = '';
  selectedVerification = '';
  /** « canal:jours », vide pour tous. */
  selectedActivity     = '';
  readonly activities  = ['any:7', 'any:30', 'mobile:7', 'mobile:30', 'web:7', 'web:30'];
  selectedSort         = 'createdAt:desc';
  availableRoles: any[] = [];
  viewMode: 'list' | 'grid' = 'grid';

  /** Création, suppression et rôles : réservés au super-admin (le serveur refuse sinon). */
  superAdmin = false;
  canEdit = false;
  canSeeAgents = false;
  canSeeRoles = false;
  /** Compte de la personne connectée : elle ne peut ni le bloquer ni le supprimer. */
  ownId = '';
  isSaving = false;
  pendingBulk: 'activate' | 'deactivate' | 'delete' | null = null;
  readonly sorts = ['createdAt:desc', 'createdAt:asc', 'name:asc', 'lastActivityAt:desc', 'lastLoginAt:desc'];
  private readonly search$ = new Subject<string>();

  userForm: FormGroup;

  constructor(
    private store: Store,
    private router: Router,
    private route: ActivatedRoute,
    private languageUrlService: LanguageUrlService,
    private toastr: ToastrService,
    private translate: TranslateService,
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef,
    private access: AdminAccessService,
  ) {
    this.userForm = this.fb.group({
      name:        ['', [Validators.required, Validators.minLength(2)]],
      email:       ['', Validators.email],
      password:    ['', [Validators.minLength(8)]],
      phoneNumber: [''],
      status:      ['active'],
      country:     [''],
      sendWelcomeEmail: [true]
    }, {
      // Un compte se crée avec un e-mail ou un numéro de téléphone.
      validators: (form) => {
        if (!form.get('email')?.value && !form.get('phoneNumber')?.value) return { contactRequired: true };
        // Mot de passe facultatif seulement si la personne reçoit le lien pour choisir le sien.
        const invited = form.get('email')?.value && form.get('sendWelcomeEmail')?.value;
        return this.showEditModal || invited || form.get('password')?.value ? null : { passwordRequired: true };
      },
    });
  }

  ngOnInit(): void {
    this.superAdmin   = this.access.isSuperAdmin;
    this.canEdit      = this.access.can('users.update');
    this.canSeeAgents = this.access.can('agents.view');
    this.canSeeRoles  = this.access.can('roles.view');
    this.ownId        = this.store.selectSnapshot(UserProfileState.selectStateUserProfile)?._id || '';
    this.restoreFilters();
    this.search$.pipe(debounceTime(350), distinctUntilChanged(), takeUntil(this.destroy$)).subscribe(() => this.applyFilters());
    this.users$.pipe(takeUntil(this.destroy$)).subscribe((users) => {
      // La sélection ne garde que les comptes affichés.
      const shown = new Set((users || []).map((u) => u._id));
      this.selectedUsers = this.selectedUsers.filter((id) => shown.has(id));
      this.isAllSelected = shown.size > 0 && this.selectedUsers.length === shown.size;
    });
    this.loadData();
    if (this.canSeeRoles) this.loadAvailableRoles();
  }

  /** Au retour sur la page, les champs montrent les filtres réellement appliqués à la liste. */
  private restoreFilters(): void {
    const filters = this.store.selectSnapshot(AdminUsersState.selectFilters);
    this.searchTerm           = filters.search || '';
    this.selectedStatus       = filters.status || '';
    this.selectedRole         = filters.role || '';
    this.selectedVerification = filters.emailVerified === true ? 'verified' : filters.emailVerified === false ? 'unverified' : '';
    this.selectedActivity     = filters.activeOn ? `${filters.activeOn}:${filters.activeDays}` : '';
    this.selectedSort         = `${filters.sortBy || 'createdAt'}:${filters.sortOrder || 'desc'}`;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadData(): void {
    this.store.dispatch([
      new AdminUsersAction.LoadUsers(),
      new AdminUsersAction.LoadUserStats()
    ]);
  }

  private loadAvailableRoles(): void {
    this.store.dispatch(new AdminRolesAction.LoadRoles());
    this.store.select(AdminRolesState.selectRoles)
      .pipe(takeUntil(this.destroy$))
      .subscribe(roles => {
        this.availableRoles = (roles || []).map((r: any) => ({ id: r._id, name: r.name, isDisabled: r.isDisabled }));
        this.cdr.markForCheck();
      });
  }

  // ── Filtres ───────────────────────────────────────────────────────────────

  /** Tous les filtres partent ensemble ; un changement de filtre revient à la première page. */
  applyFilters(): void {
    const [sortBy, sortOrder] = this.selectedSort.split(':');
    const [activeOn, activeDays] = this.selectedActivity.split(':');
    this.load({
      search:        this.searchTerm.trim() || undefined,
      status:        this.selectedStatus    || undefined,
      role:          this.selectedRole      || undefined,
      emailVerified: this.selectedVerification === 'verified' ? true : this.selectedVerification === 'unverified' ? false : undefined,
      activeOn:      (activeOn || undefined) as AdminUserFilters['activeOn'],
      activeDays:    activeDays ? Number(activeDays) : undefined,
      sortBy,
      sortOrder:     sortOrder as 'asc' | 'desc',
      page:          1,
    });
  }

  onSearch(): void {
    this.search$.next(this.searchTerm);
  }

  get hasFilters(): boolean {
    return !!(this.searchTerm || this.selectedStatus || this.selectedRole || this.selectedVerification || this.selectedActivity);
  }

  onClearFilters(): void {
    this.searchTerm = '';
    this.selectedStatus = '';
    this.selectedRole = '';
    this.selectedVerification = '';
    this.selectedActivity = '';
    this.applyFilters();
  }

  onPageChange(page: any): void {
    if (typeof page === 'number' && page > 0) this.load({ page });
  }

  onPageSizeChange(event: any): void {
    this.load({ page: 1, limit: parseInt(event.target.value, 10) });
  }

  private load(changes: AdminUserFilters): void {
    this.store.dispatch(new AdminUsersAction.SetFilters(changes));
    this.store.dispatch(new AdminUsersAction.LoadUsers());
  }

  // ── Sélection ─────────────────────────────────────────────────────────────

  onUserSelect(userId: string, event: any): void {
    const checked = event?.target ? event.target.checked : event;
    if (checked) {
      if (!this.selectedUsers.includes(userId)) this.selectedUsers = [...this.selectedUsers, userId];
    } else {
      this.selectedUsers = this.selectedUsers.filter(id => id !== userId);
    }
    // Utiliser selectSnapshot pour éviter une subscription ouverte
    const users = this.store.selectSnapshot(AdminUsersState.selectUsers);
    this.isAllSelected = users.length > 0 && this.selectedUsers.length === users.length;
  }

  onSelectAll(event: any): void {
    const checked = event?.target ? event.target.checked : event;
    if (checked) {
      // selectSnapshot — pas de subscription ouverte
      const users = this.store.selectSnapshot(AdminUsersState.selectUsers);
      this.selectedUsers = users.map(u => u._id);
      this.isAllSelected = true;
    } else {
      this.selectedUsers = [];
      this.isAllSelected = false;
    }
  }

  isUserSelected(userId: string): boolean {
    return this.selectedUsers.includes(userId);
  }

  // ── CRUD ──────────────────────────────────────────────────────────────────

  onCreateUser(): void {
    this.showCreateModal = true;
    this.userForm.reset({ name: '', email: '', password: '', phoneNumber: '', country: '', status: 'active', sendWelcomeEmail: true });
  }

  onEditUser(user: AdminUser): void {
    this.selectedUser  = user;
    this.showEditModal = true;
    this.userForm.reset({
      name:        user.name,
      email:       user.email || '',
      password:    '',
      phoneNumber: user.phoneNumber || '',
      status:      user.status || 'active',
      country:     user.country || '',
      sendWelcomeEmail: false,
    });
  }

  /** Numéro d'un compte sans e-mail : identifiant de connexion, changé par un super-admin seulement. */
  get phoneLocked(): boolean {
    return this.showEditModal && !this.superAdmin && this.selectedUser?.loginMethod === 'phone';
  }

  onSubmitUser(): void {
    if (this.userForm.invalid) { this.userForm.markAllAsTouched(); return; }
    if (this.isSaving) return;
    const form = this.userForm.value;
    const editing = this.showEditModal && this.selectedUser;
    let action: any;
    if (editing) {
      // Seuls les champs modifiés partent : un numéro ou un e-mail inchangé n'est pas revérifié.
      const before: Record<string, string> = {
        name: editing.name, email: editing.email || '', phoneNumber: editing.phoneNumber || '',
        status: editing.status || 'active', country: editing.country || '',
      };
      const changes: any = {};
      for (const key of Object.keys(before)) {
        const value = (form[key] ?? '').toString().trim();
        if (value !== before[key]) changes[key] = value;
      }
      if (!Object.keys(changes).length) { this.onCloseModal(); return; }
      action = new AdminUsersAction.UpdateUser(editing._id, changes);
    } else {
      action = new AdminUsersAction.CreateUser({
        name: form.name.trim(), email: form.email?.trim() || undefined, password: form.password || undefined,
        phoneNumber: form.phoneNumber?.trim() || undefined, status: form.status || 'active',
        country: form.country?.trim() || undefined, sendWelcomeEmail: !!form.email && !!form.sendWelcomeEmail,
      });
    }
    this.isSaving = true;
    this.store.dispatch(action)
      .pipe(takeUntil(this.destroy$), finalize(() => { this.isSaving = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => {
          if (editing) this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_USER_UPDATED'));
          else this.announceCreation();
          this.onCloseModal();
        },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant(editing ? 'NOTIFICATIONS.ADMIN_UPDATE_ERROR' : 'NOTIFICATIONS.ADMIN_CREATE_ERROR')))
      });
  }

  private announceCreation(): void {
    const sent = this.store.selectSnapshot(AdminUsersState.selectLastEmailSent);
    if (sent === false) this.toastr.warning(this.translate.instant('ADMIN.USERS.CREATED_EMAIL_FAILED'));
    else this.toastr.success(this.translate.instant(sent ? 'ADMIN.USERS.CREATED_EMAIL_SENT' : 'NOTIFICATIONS.ADMIN_USER_CREATED'));
  }

  onViewUserDetails(user: AdminUser): void {
    this.router.navigate(['..', 'users', user._id], { relativeTo: this.route });
  }

  onOpenAssignRole(user: AdminUser): void {
    this.userToAssignRole = user;
    this.selectedRoleIds  = user.roles?.map((r: any) => r._id || r) || [];
    this.showAssignRoleModal = true;
  }

  onRoleToggle(roleId: string): void {
    const idx = this.selectedRoleIds.indexOf(roleId);
    if (idx === -1) this.selectedRoleIds = [...this.selectedRoleIds, roleId];
    else            this.selectedRoleIds = this.selectedRoleIds.filter(id => id !== roleId);
  }

  isRoleSelected(roleId: string): boolean {
    return this.selectedRoleIds.includes(roleId);
  }

  onConfirmAssignRole(): void {
    if (!this.userToAssignRole) return;
    this.store.dispatch(new AdminUsersAction.AssignRole(this.userToAssignRole._id, this.selectedRoleIds))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => { this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_ROLES_UPDATED')); this.onCancelAssignRole(); },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_ASSIGN_ERROR')))
      });
  }

  onCancelAssignRole(): void {
    this.showAssignRoleModal  = false;
    this.userToAssignRole     = null;
    this.selectedRoleIds      = [];
  }

  // Ouvre le modal de confirmation de suppression (remplace window.confirm)
  onDeleteUser(user: AdminUser): void {
    this.userToDelete = user;
    this.showDeleteModal = true;
  }

  confirmDeleteUser(): void {
    if (!this.userToDelete) return;
    const user = this.userToDelete;
    this.showDeleteModal = false;
    this.userToDelete = null;
    this.store.dispatch(new AdminUsersAction.DeleteUser(user._id))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_USER_DELETED')),
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_DELETE_ERROR')))
      });
  }

  cancelDeleteUser(): void {
    this.showDeleteModal = false;
    this.userToDelete = null;
  }

  // Ouvre le modal de confirmation reset password (remplace window.confirm)
  onResetPassword(user: AdminUser): void {
    this.userToResetPwd = user;
    this.showResetPwdModal = true;
  }

  confirmResetPassword(): void {
    if (!this.userToResetPwd) return;
    const user = this.userToResetPwd;
    this.showResetPwdModal = false;
    this.userToResetPwd = null;
    this.store.dispatch(new AdminUsersAction.ResetPassword(user._id))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => {
          if (this.store.selectSnapshot(AdminUsersState.selectLastEmailSent)) this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_RESET_EMAIL_SENT'));
          else this.toastr.error(this.translate.instant('ADMIN.USERS.RESET_EMAIL_FAILED'));
        },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_RESET_ERROR')))
      });
  }

  cancelResetPassword(): void {
    this.showResetPwdModal = false;
    this.userToResetPwd = null;
  }

  onBulkAction(action: 'activate' | 'deactivate' | 'delete'): void {
    if (this.selectedUsers.length === 0) {
      this.toastr.warning(this.translate.instant('NOTIFICATIONS.ADMIN_SELECT_AT_LEAST_ONE'));
      return;
    }
    this.pendingBulk = action;
  }

  confirmBulk(): void {
    const action = this.pendingBulk;
    if (!action) return;
    this.pendingBulk = null;
    this.store.dispatch(new AdminUsersAction.BulkAction(action, this.selectedUsers))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => {
          const refused = this.store.selectSnapshot(AdminUsersState.selectLastBulkResult)?.refused || [];
          if (refused.length) this.toastr.warning(this.translate.instant('ADMIN.USERS.BULK_REFUSED', { count: refused.length, reason: refused[0].reason }));
          else this.toastr.success(this.translate.instant('NOTIFICATIONS.ADMIN_BULK_ACTION_SUCCESS'));
          this.selectedUsers = [];
          this.cdr.markForCheck();
        },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('NOTIFICATIONS.ADMIN_BULK_ACTION_ERROR')))
      });
  }

  onExportUsers(): void {
    const filters = this.store.selectSnapshot(AdminUsersState.selectFilters);
    this.store.dispatch(new AdminUsersAction.ExportUsers(filters))
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next:  () => this.toastr.success(this.translate.instant('ADMIN.COMMON.EXPORT_DONE')),
        error: () => this.toastr.error(this.translate.instant('NOTIFICATIONS.ADMIN_EXPORT_ERROR'))
      });
  }

  onRefreshData(): void {
    this.store.dispatch(new AdminUsersAction.RefreshData());
  }

  onCloseModal(): void {
    this.showCreateModal = false;
    this.showEditModal   = false;
    this.selectedUser    = null;
  }

  onToggleView(): void {
    this.viewMode = this.viewMode === 'list' ? 'grid' : 'list';
  }

  navigateToAgentValidation(): void {
    const lang = this.languageUrlService.getCurrentLanguage();
    this.router.navigate([`/${lang}/admin/agents`]);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  getStatusLabel(status: string): string {
    const known = ['active', 'inactive', 'suspended'];
    return known.includes(status) ? this.translate.instant(`ADMIN.USERS.STATUS.${status}`) : (status || '—');
  }

  /** Palier de la grille (Gratuit, Pro 1-4, Gold) de l'abonnement en cours. */
  tier(user: AdminUser): string {
    if (!user.subscription) return this.translate.instant('ADMIN.USERS.NO_SUBSCRIPTION');
    return tierLabel(user.subscription.currentTier, user.subscription.plan, this.translate.currentLang);
  }

  isPaid(user: AdminUser): boolean {
    return !!user.subscription && user.subscription.plan === 'premium';
  }

  formatAmount(amount?: number | null): string {
    return `${new Intl.NumberFormat(this.translate.currentLang === 'en' ? 'en-US' : 'fr-FR').format(amount || 0)} FCFA`;
  }

  getInitials(name: string): string {
    if (!name) return '?';
    const words = name.trim().split(' ');
    if (words.length === 1) return words[0].charAt(0).toUpperCase();
    return (words[0].charAt(0) + words[words.length - 1].charAt(0)).toUpperCase();
  }

  getAvatarColor(name: string): string {
    if (!name) return '#6c757d';
    const colors = ['#007bff','#28a745','#dc3545','#ffc107','#17a2b8','#6f42c1','#e83e8c','#fd7e14','#20c997','#6c757d'];
    return colors[name.charCodeAt(0) % colors.length];
  }

  getDisplayRange(pagination: any): { start: number; end: number } {
    if (!pagination || pagination.total === 0) return { start: 0, end: 0 };
    return {
      start: (pagination.page - 1) * pagination.limit + 1,
      end:   Math.min(pagination.page * pagination.limit, pagination.total)
    };
  }

  getVisiblePages(pagination: any): (number | string)[] {
    if (!pagination || pagination.totalPages <= 1) return [];
    const current = pagination.page;
    const total   = pagination.totalPages;
    const pages: (number | string)[] = [];
    if (total <= 7) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else if (current <= 4) {
      for (let i = 1; i <= 5; i++) pages.push(i);
      pages.push('...'); pages.push(total);
    } else if (current >= total - 3) {
      pages.push(1); pages.push('...');
      for (let i = total - 4; i <= total; i++) pages.push(i);
    } else {
      pages.push(1); pages.push('...');
      for (let i = current - 1; i <= current + 1; i++) pages.push(i);
      pages.push('...'); pages.push(total);
    }
    return pages;
  }

  trackByUserId(_: number, user: AdminUser): string { return user._id; }
}
