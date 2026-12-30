import { PropertyModel } from 'src/app/shared/store';

/** Chiffres réels du portefeuille d'un agent, calculés sur les biens qu'il gère. */
export interface AgentPortfolio {
  properties: number;
  units: number;
  occupied: number;
  free: number;
  /** Taux d'occupation en % (0 sans unité). */
  occupancyRate: number;
  /** Loyers mensuels des unités occupées. */
  monthlyRevenue: number;
}

export function computePortfolio(properties: PropertyModel[] | null | undefined): AgentPortfolio {
  const list = properties ?? [];
  const sum = (pick: (p: PropertyModel) => number | undefined) =>
    list.reduce((total, property) => total + (Number(pick(property)) || 0), 0);
  const units = sum((p) => p.roomLength);
  const occupied = sum((p) => p.occupiedRooms);
  return {
    properties: list.length,
    units,
    occupied,
    free: Math.max(0, units - occupied),
    occupancyRate: units > 0 ? Math.round((occupied / units) * 100) : 0,
    monthlyRevenue: sum((p) => p.monthlyRevenue)
  };
}
