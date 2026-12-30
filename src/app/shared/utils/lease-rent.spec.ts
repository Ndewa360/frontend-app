import {
  adjustForInitialBalance, coveredMonths, currentRent, leaseRentSchedule, upcomingRentChange, withLeaseRents
} from './lease-rent';

describe('loyer du bail', () => {
  const lease: any = {
    _id: 'l1', room: 'r1', isRunning: true, locationPriceUnit: 50000,
    rentHistory: [{ fromMonth: '0000-00', price: 50000 }, { fromMonth: '2026-04', price: 60000 }]
  };

  it('garde le loyer actuel jusqu’à la fin du mois, puis applique le nouveau prix', () => {
    expect(currentRent(lease, { price: 60000 }, new Date(2026, 2, 31))).toBe(50000);
    expect(currentRent(lease, { price: 60000 }, new Date(2026, 3, 1))).toBe(60000);
    expect(upcomingRentChange(lease, new Date(2026, 2, 10))).toEqual({ fromMonth: '2026-04', price: 60000 });
    expect(upcomingRentChange(lease, new Date(2026, 3, 1))).toBeNull();
  });

  it('un bail terminé garde son dernier loyer', () => {
    expect(currentRent({ ...lease, endedAt: new Date(2026, 1, 15) }, { price: 60000 }, new Date(2026, 8, 1))).toBe(50000);
    expect(currentRent({ locationPriceUnit: 40000, endedAt: new Date(2025, 1, 1) } as any, { price: 60000 })).toBe(40000);
  });

  it('utilise le prix de l’unité seulement sans bail', () => {
    expect(leaseRentSchedule(null, { price: 45000 })).toBe(45000);
  });

  it('couvre chaque mois à son propre loyer', () => {
    const rent = leaseRentSchedule(lease);
    // février + mars à 50 000, avril à 60 000
    expect(coveredMonths(new Date(2026, 1, 1), rent, 159999)).toBe(2);
    expect(coveredMonths(new Date(2026, 1, 1), rent, 160000)).toBe(3);
    expect(coveredMonths(new Date(2026, 1, 1), 0, 160000)).toBe(0);
  });

  it('corrige le montant payé du solde de départ (valeurs enregistrées en minuscules)', () => {
    expect(adjustForInitialBalance({ initialFinancialState: 'avec_arriere' as any, initialSolde: 30 }, 100)).toBe(70);
    expect(adjustForInitialBalance({ initialFinancialState: 'en_avance' as any, initialSolde: 30 }, 100)).toBe(130);
    expect(adjustForInitialBalance({ initialFinancialState: 'initial' as any, initialSolde: 30 }, 100)).toBe(100);
  });

  it('remplace le prix des seules unités occupées', () => {
    const rooms = [{ _id: 'r1', price: 70000, isFree: false }, { _id: 'r2', price: 30000, isFree: true }];
    const result = withLeaseRents(rooms, [{ room: 'r1', isRunning: true, locationPriceUnit: 50000 } as any]);
    expect(result.map((r) => r.price)).toEqual([50000, 30000]);
    expect(rooms[0].price).toBe(70000);
  });
});
