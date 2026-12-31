import { Injectable } from '@angular/core';
import { State, Action, StateContext, Selector } from '@ngxs/store';
import { EMPTY, Observable } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { ToastrService } from 'ngx-toastr';
import { TranslateService } from '@ngx-translate/core';

import { AdminSubscriptionsAction } from './admin-subscriptions.actions';
import { AdminSubscriptionsStateModel, AdminUserSubscription, SubscriptionFilters, SubscriptionStats } from './admin-subscriptions.model';
import { AdminSubscriptionsService } from '../../services/admin-subscriptions.service';
import { downloadCsv } from '../../utils/csv-download';
import { serverMessage } from '../../utils/server-message';
import { reminderMessageKey } from '../../utils/reminder-message';

const DEFAULT_FILTERS: SubscriptionFilters = { page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' };

type Ctx = StateContext<AdminSubscriptionsStateModel>;

@State<AdminSubscriptionsStateModel>({
  name: 'adminSubscriptions',
  defaults: {
    subscriptions: [],
    stats: null,
    filters: DEFAULT_FILTERS,
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    loading: false,
    loadFailed: false
  }
})
@Injectable()
export class AdminSubscriptionsState {

  constructor(
    private service: AdminSubscriptionsService,
    private toastr: ToastrService,
    private translate: TranslateService
  ) {}

  @Selector() static selectSubscriptions(state: AdminSubscriptionsStateModel): AdminUserSubscription[] { return state.subscriptions; }
  @Selector() static selectStats(state: AdminSubscriptionsStateModel): SubscriptionStats | null { return state.stats; }
  @Selector() static selectFilters(state: AdminSubscriptionsStateModel): SubscriptionFilters { return state.filters; }
  @Selector() static selectPagination(state: AdminSubscriptionsStateModel) { return state.pagination; }
  @Selector() static selectIsLoading(state: AdminSubscriptionsStateModel): boolean { return state.loading; }
  @Selector() static selectLoadFailed(state: AdminSubscriptionsStateModel): boolean { return state.loadFailed; }

  @Action(AdminSubscriptionsAction.LoadSubscriptions, { cancelUncompleted: true })
  loadSubscriptions(ctx: Ctx, action: AdminSubscriptionsAction.LoadSubscriptions) {
    // Les filtres sont retenus : « Actualiser » et les actions rechargent la même page.
    const filters = { ...DEFAULT_FILTERS, ...action.filters };
    ctx.patchState({ loading: true, loadFailed: false, filters });
    return this.service.getSubscriptions(filters).pipe(
      tap(({ subscriptions, total }) => ctx.patchState({
        subscriptions,
        pagination: { page: filters.page!, limit: filters.limit!, total, totalPages: Math.ceil(total / filters.limit!) },
        loading: false
      })),
      catchError(() => {
        ctx.patchState({ loading: false, loadFailed: true, subscriptions: [] });
        return EMPTY;
      })
    );
  }

  @Action(AdminSubscriptionsAction.LoadStats)
  loadStats(ctx: Ctx) {
    return this.service.getSubscriptionsStats().pipe(
      tap((stats) => ctx.patchState({ stats })),
      catchError((error) => this.fail(error, 'ADMIN.TOASTS.SUBSCRIPTION_STATS_FAILED'))
    );
  }

  @Action(AdminSubscriptionsAction.RefreshData)
  refreshData(ctx: Ctx) {
    return ctx.dispatch([
      new AdminSubscriptionsAction.LoadSubscriptions(ctx.getState().filters),
      new AdminSubscriptionsAction.LoadStats()
    ]);
  }

  @Action(AdminSubscriptionsAction.SuspendAccount)
  suspendAccount(ctx: Ctx, action: AdminSubscriptionsAction.SuspendAccount) {
    return this.service.suspendAccount(action.subscriptionId, action.reason).pipe(
      tap(() => this.done(ctx, 'ADMIN.TOASTS.ACCOUNT_SUSPENDED')),
      catchError((error) => this.fail(error, 'ADMIN.TOASTS.ACCOUNT_SUSPEND_FAILED'))
    );
  }

  @Action(AdminSubscriptionsAction.ReactivateAccount)
  reactivateAccount(ctx: Ctx, action: AdminSubscriptionsAction.ReactivateAccount) {
    return this.service.reactivateAccount(action.subscriptionId).pipe(
      tap(() => this.done(ctx, 'ADMIN.TOASTS.ACCOUNT_REACTIVATED')),
      catchError((error) => this.fail(error, 'ADMIN.TOASTS.ACCOUNT_REACTIVATE_FAILED'))
    );
  }

  @Action(AdminSubscriptionsAction.SendPaymentReminder)
  sendPaymentReminder(_ctx: Ctx, action: AdminSubscriptionsAction.SendPaymentReminder) {
    return this.service.sendPaymentReminder(action.subscriptionId).pipe(
      tap((result) => this.toastr.success(this.translate.instant(reminderMessageKey(result?.channels)))),
      catchError((error) => this.fail(error, 'ADMIN.TOASTS.REMINDER_FAILED'))
    );
  }

  @Action(AdminSubscriptionsAction.ExportSubscriptions)
  exportSubscriptions(_ctx: Ctx, action: AdminSubscriptionsAction.ExportSubscriptions) {
    return this.service.exportSubscriptions(action.filters).pipe(
      tap((file) => {
        if (!file?.recordCount) {
          this.toastr.info(this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.EXPORT_EMPTY'));
          return;
        }
        downloadCsv(file);
        this.toastr.success(this.translate.instant('ADMIN.SUBSCRIPTIONS.TS.EXPORT_DONE', { count: file.recordCount }));
      }),
      catchError((error) => this.fail(error, 'ADMIN.TOASTS.EXPORT_FAILED'))
    );
  }

  private done(ctx: Ctx, key: string): void {
    this.toastr.success(this.translate.instant(key));
    ctx.dispatch(new AdminSubscriptionsAction.RefreshData());
  }

  private fail(error: any, key: string): Observable<never> {
    this.toastr.error(serverMessage(error, this.translate.instant(key)));
    return EMPTY;
  }
}
