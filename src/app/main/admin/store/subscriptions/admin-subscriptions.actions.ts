import { SubscriptionFilters } from './admin-subscriptions.model';

export namespace AdminSubscriptionsAction {

  export class LoadSubscriptions {
    static readonly type = '[Admin Subscriptions] Load Subscriptions';
    constructor(public filters?: SubscriptionFilters) {}
  }

  export class LoadStats {
    static readonly type = '[Admin Subscriptions] Load Stats';
  }

  /** Recharge la liste (avec les filtres en cours) et les chiffres. */
  export class RefreshData {
    static readonly type = '[Admin Subscriptions] Refresh Data';
  }

  export class SuspendAccount {
    static readonly type = '[Admin Subscriptions] Suspend Account';
    constructor(public subscriptionId: string, public reason: string) {}
  }

  export class ReactivateAccount {
    static readonly type = '[Admin Subscriptions] Reactivate Account';
    constructor(public subscriptionId: string) {}
  }

  export class SendPaymentReminder {
    static readonly type = '[Admin Subscriptions] Send Payment Reminder';
    constructor(public subscriptionId: string) {}
  }

  export class ExportSubscriptions {
    static readonly type = '[Admin Subscriptions] Export Subscriptions';
    constructor(public filters?: SubscriptionFilters) {}
  }
}
