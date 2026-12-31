import { AnnualFinance, financeOf } from './annual-finance';

const row = (year: number, total: number): AnnualFinance => ({
  year, subscriptions: { revenue: total, count: 2 }, manualSubscriptions: 10, premiumAccess: { revenue: 0, count: 0 },
  withdrawalFees: { revenue: 0, count: 0 }, total, withdrawals: { amount: 5, count: 1 }, previousTotal: 1, growth: 50,
});

describe('financeOf', () => {
  const annual = [row(2026, 300), row(2025, 100)];

  it('donne l\'année choisie', () => expect(financeOf(annual, 2025).total).toBe(100));

  it('additionne toutes les années, sans évolution', () => {
    expect(financeOf(annual, null)).toMatchObject({
      total: 400, subscriptions: { revenue: 400, count: 4 }, manualSubscriptions: 20, withdrawals: { amount: 10, count: 2 }, growth: null,
    });
  });

  it('vaut 0 pour une année sans donnée', () => expect(financeOf([], 2024)).toMatchObject({ year: 2024, total: 0, growth: null }));
});
