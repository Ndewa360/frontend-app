import { Injectable } from '@angular/core';
import { State, Action, StateContext, Selector } from '@ngxs/store';
import { tap, catchError } from 'rxjs/operators';
import { throwError } from 'rxjs';

// Models
import { AdminUsersStateModel, AdminUser, AdminUserStats } from './admin-users.model';

// Actions
import { AdminUsersAction } from './admin-users.actions';

// Services
import { AdminUsersService } from '../../services/admin-users.service';
import { downloadCsv } from '../../utils/csv-download';

@State<AdminUsersStateModel>({
  name: 'adminUsers',
  defaults: {
    users: [],
    selectedUser: null,
    stats: null,
    filters: {
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc'
    },
    pagination: {
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0
    },
    loading: false,
    error: null,
    lastUpdated: null,
    lastEmailSent: null,
    lastBulkResult: null
  }
})
@Injectable()
export class AdminUsersState {

  constructor(private adminUsersService: AdminUsersService) {}

  // Selectors
  @Selector()
  static selectUsers(state: AdminUsersStateModel): AdminUser[] {
    return state.users;
  }

  @Selector()
  static selectSelectedUser(state: AdminUsersStateModel): AdminUser | null {
    return state.selectedUser;
  }

  @Selector()
  static selectStats(state: AdminUsersStateModel): AdminUserStats | null {
    return state.stats;
  }

  @Selector()
  static selectFilters(state: AdminUsersStateModel) {
    return state.filters;
  }

  @Selector()
  static selectPagination(state: AdminUsersStateModel) {
    return state.pagination;
  }

  @Selector()
  static selectIsLoading(state: AdminUsersStateModel): boolean {
    return state.loading;
  }

  @Selector()
  static selectError(state: AdminUsersStateModel): any {
    return state.error;
  }

  @Selector()
  static selectLastEmailSent(state: AdminUsersStateModel): boolean | null {
    return state.lastEmailSent;
  }

  @Selector()
  static selectLastBulkResult(state: AdminUsersStateModel) {
    return state.lastBulkResult;
  }

  @Selector()
  static selectLastUpdated(state: AdminUsersStateModel): Date | null {
    return state.lastUpdated;
  }

  // Actions

  // Une nouvelle recherche annule la précédente : une réponse lente ne remplace pas la plus récente.
  @Action(AdminUsersAction.LoadUsers, { cancelUncompleted: true })
  loadUsers(ctx: StateContext<AdminUsersStateModel>) {
    ctx.patchState({ loading: true, error: null });

    return this.adminUsersService.getUsers(ctx.getState().filters).pipe(
      tap(response => {
        ctx.dispatch(new AdminUsersAction.LoadUsersSuccess(
          response.data,
          response.meta.total,
          response.meta
        ));
      }),
      catchError(error => {
        ctx.dispatch(new AdminUsersAction.LoadUsersFailure(error));
        return throwError(error);
      })
    );
  }

  @Action(AdminUsersAction.LoadUsersSuccess)
  loadUsersSuccess(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.LoadUsersSuccess) {
    ctx.patchState({
      users: action.users || [],
      pagination: {
        page: action.meta?.page || 1,
        limit: action.meta?.limit || 20,
        total: action.total || 0,
        totalPages: action.meta?.totalPages || 0
      },
      loading: false,
      error: null,
      lastUpdated: new Date()
    });
  }

  @Action(AdminUsersAction.LoadUsersFailure)
  loadUsersFailure(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.LoadUsersFailure) {
    ctx.patchState({
      loading: false,
      error: action.error
    });
  }

  @Action(AdminUsersAction.LoadUserStats)
  loadUserStats(ctx: StateContext<AdminUsersStateModel>) {
    return this.adminUsersService.getUsersStats().pipe(
      tap(stats => {
        ctx.dispatch(new AdminUsersAction.LoadUserStatsSuccess(stats));
      }),
      catchError(error => {
        ctx.dispatch(new AdminUsersAction.LoadUserStatsFailure(error));
        return throwError(error);
      })
    );
  }

  @Action(AdminUsersAction.LoadUserStatsSuccess)
  loadUserStatsSuccess(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.LoadUserStatsSuccess) {
    ctx.patchState({
      stats: action.stats
    });
  }

  @Action(AdminUsersAction.LoadUserStatsFailure)
  loadUserStatsFailure(ctx: StateContext<AdminUsersStateModel>) {
    // Les chiffres du haut de page ne bloquent pas la liste.
    ctx.patchState({ stats: null });
  }

  @Action(AdminUsersAction.LoadUser)
  loadUser(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.LoadUser) {
    ctx.patchState({ loading: true, error: null });

    return this.adminUsersService.getUserById(action.userId).pipe(
      tap(user => {
        ctx.dispatch(new AdminUsersAction.LoadUserSuccess(user));
      }),
      catchError(error => {
        ctx.dispatch(new AdminUsersAction.LoadUserFailure(error));
        return throwError(error);
      })
    );
  }

  @Action(AdminUsersAction.LoadUserSuccess)
  loadUserSuccess(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.LoadUserSuccess) {
    ctx.patchState({
      selectedUser: action.user,
      loading: false,
      error: null
    });
  }

  @Action(AdminUsersAction.LoadUserFailure)
  loadUserFailure(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.LoadUserFailure) {
    ctx.patchState({
      loading: false,
      error: action.error
    });
  }

  // Les erreurs de ces actions s'affichent dans la page ; la liste reste en place.

  @Action(AdminUsersAction.CreateUser)
  createUser(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.CreateUser) {
    return this.adminUsersService.createUser(action.userData).pipe(
      tap(({ emailSent }) => {
        ctx.patchState({ lastEmailSent: emailSent });
        ctx.dispatch(new AdminUsersAction.RefreshData());
      })
    );
  }

  @Action(AdminUsersAction.UpdateUser)
  updateUser(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.UpdateUser) {
    return this.adminUsersService.updateUser(action.userId, action.userData).pipe(
      tap((user) => {
        ctx.patchState({ users: ctx.getState().users.map((u) => (u._id === user._id ? { ...u, ...user } : u)) });
        ctx.dispatch(new AdminUsersAction.LoadUserStats());
      })
    );
  }

  @Action(AdminUsersAction.DeleteUser)
  deleteUser(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.DeleteUser) {
    return this.adminUsersService.deleteUser(action.userId).pipe(
      tap(() => ctx.dispatch(new AdminUsersAction.RefreshData()))
    );
  }

  @Action(AdminUsersAction.BulkAction)
  bulkAction(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.BulkAction) {
    return this.adminUsersService.bulkAction({ userIds: action.userIds, action: action.action as any, data: action.data }).pipe(
      tap((result) => {
        ctx.patchState({ lastBulkResult: result });
        ctx.dispatch(new AdminUsersAction.RefreshData());
      })
    );
  }

  @Action(AdminUsersAction.AssignRole)
  assignRole(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.AssignRole) {
    return this.adminUsersService.assignRoles(action.userId, action.roleIds).pipe(
      tap((user) => ctx.patchState({ users: ctx.getState().users.map((u) => (u._id === user._id ? { ...u, roles: user.roles } : u)) }))
    );
  }

  @Action(AdminUsersAction.SetFilters)
  setFilters(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.SetFilters) {
    ctx.patchState({
      filters: { ...ctx.getState().filters, ...action.filters }
    });
  }

  @Action(AdminUsersAction.SetLoading)
  setLoading(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.SetLoading) {
    ctx.patchState({ loading: action.loading });
  }

  @Action(AdminUsersAction.ClearState)
  clearState(ctx: StateContext<AdminUsersStateModel>) {
    ctx.patchState({
      users: [],
      selectedUser: null,
      stats: null,
      error: null,
      lastUpdated: null
    });
  }

  @Action(AdminUsersAction.RefreshData)
  refreshData(ctx: StateContext<AdminUsersStateModel>) {
    return ctx.dispatch([
      new AdminUsersAction.LoadUsers(),
      new AdminUsersAction.LoadUserStats()
    ]);
  }

  @Action(AdminUsersAction.ExportUsers)
  exportUsers(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.ExportUsers) {
    return this.adminUsersService.exportUsers(action.filters).pipe(
      tap((file) => downloadCsv(file)),
      catchError(error => throwError(error))
    );
  }

  @Action(AdminUsersAction.ResetPassword)
  resetPassword(ctx: StateContext<AdminUsersStateModel>, action: AdminUsersAction.ResetPassword) {
    return this.adminUsersService.resetPassword(action.userId).pipe(
      tap((result) => ctx.patchState({ lastEmailSent: result.emailSent }))
    );
  }
}
