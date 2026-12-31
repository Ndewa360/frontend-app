/** Finance d'une année civile, en XAF (serveur : GET /admin/platform-finance/annual). */
export interface AnnualFinance {
  year: number;
  subscriptions: { revenue: number; count: number };
  /** Part réglée hors de la plateforme, comprise dans `subscriptions`. */
  manualSubscriptions: number;
  premiumAccess: { revenue: number; count: number };
  withdrawalFees: { revenue: number; count: number };
  total: number;
  withdrawals: { amount: number; count: number };
  /** Année précédente ; à la même date pour l'année en cours. */
  previousTotal: number;
  /** En %, null sans revenu à comparer. */
  growth: number | null;
}

/** Chiffres de l'année choisie, ou somme de toutes les années (`null`). */
export function financeOf(annual: AnnualFinance[], year: number | null): AnnualFinance {
  const empty: AnnualFinance = {
    year: year || 0, subscriptions: { revenue: 0, count: 0 }, manualSubscriptions: 0, premiumAccess: { revenue: 0, count: 0 },
    withdrawalFees: { revenue: 0, count: 0 }, total: 0, withdrawals: { amount: 0, count: 0 }, previousTotal: 0, growth: null,
  };
  if (year !== null) return annual.find((a) => a.year === year) || empty;
  const add = (a: { revenue: number; count: number }, b: { revenue: number; count: number }) => ({ revenue: a.revenue + b.revenue, count: a.count + b.count });
  return annual.reduce((sum, a) => ({
    ...sum,
    subscriptions: add(sum.subscriptions, a.subscriptions),
    manualSubscriptions: sum.manualSubscriptions + a.manualSubscriptions,
    premiumAccess: add(sum.premiumAccess, a.premiumAccess),
    withdrawalFees: add(sum.withdrawalFees, a.withdrawalFees),
    total: sum.total + a.total,
    withdrawals: { amount: sum.withdrawals.amount + a.withdrawals.amount, count: sum.withdrawals.count + a.withdrawals.count },
  }), empty);
}
