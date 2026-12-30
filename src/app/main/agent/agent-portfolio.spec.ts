import { computePortfolio } from './agent-portfolio';

describe('computePortfolio', () => {
  it('additionne les biens gérés', () => {
    const result = computePortfolio([
      { roomLength: 4, occupiedRooms: 3, monthlyRevenue: 150000 },
      { roomLength: 2, occupiedRooms: 0, monthlyRevenue: 0 }
    ] as any);
    expect(result).toEqual({ properties: 2, units: 6, occupied: 3, free: 3, occupancyRate: 50, monthlyRevenue: 150000 });
  });

  it('ne divise pas par zéro sans bien ni unité', () => {
    expect(computePortfolio(null).occupancyRate).toBe(0);
    expect(computePortfolio([{ roomLength: 0 }] as any)).toMatchObject({ properties: 1, units: 0, occupancyRate: 0 });
  });
});
