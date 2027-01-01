import { Injectable } from '@angular/core';
import { PropertyModel, RoomModel } from 'src/app/shared/store';
import { HistoryItem } from './property-data.service';

export interface PropertyMetrics {
  totalUnits: number;
  occupiedUnits: number;
  availableUnits: number;
  occupancyRate: number;
  monthlyRevenue: number;
  averageRent: number;
  /** Encaissements du mois par rapport au mois dernier, en % ; null si rien à comparer. */
  revenueGrowth: number | null;
}

export interface FinancialSummary {
  monthlyExpenses: number;
  managementFees: number;
  netProfit: number;
  netProfitMargin: number;
  /** null tant que la valeur du bien n'est pas renseignée. */
  propertyValue: number | null;
  annualYield: number | null;
}

/** Chiffres de l'aperçu d'un bien : uniquement des valeurs saisies ou calculées, jamais estimées. */
@Injectable({
  providedIn: 'root'
})
export class PropertyMetricsService {

  /** `units` doit porter le loyer réellement dû (voir `withLeaseRents`). */
  calculatePropertyMetrics(property: PropertyModel | null, units: RoomModel[] = [], history: HistoryItem[] = []): PropertyMetrics {
    const totalUnits = units.length || property?.roomLength || 0;
    const occupied = units.filter((unit) => !unit.isFree);
    const monthlyRevenue = occupied.reduce((total, unit) => total + (unit.price || 0), 0);
    return {
      totalUnits,
      occupiedUnits: occupied.length,
      availableUnits: totalUnits - occupied.length,
      occupancyRate: totalUnits > 0 ? Math.round((occupied.length / totalUnits) * 100) : 0,
      monthlyRevenue,
      averageRent: occupied.length > 0 ? monthlyRevenue / occupied.length : 0,
      revenueGrowth: this.getRevenueGrowth(history)
    };
  }

  calculateFinancialSummary(metrics: PropertyMetrics, property: PropertyModel | null): FinancialSummary {
    const managementFees = property?.managementFees || 0;
    const monthlyExpenses = (property?.monthlyCharges || 0) + (property?.insuranceCost || 0) / 12 + (property?.propertyTax || 0) / 12;
    const netProfit = metrics.monthlyRevenue - monthlyExpenses - managementFees;
    const propertyValue = property?.currentValue || property?.acquisitionPrice || null;
    return {
      monthlyExpenses,
      managementFees,
      netProfit,
      netProfitMargin: metrics.monthlyRevenue > 0 ? Math.round((netProfit / metrics.monthlyRevenue) * 100) : 0,
      propertyValue,
      annualYield: propertyValue ? Math.round(((metrics.monthlyRevenue * 12) / propertyValue) * 1000) / 10 : null
    };
  }

  getRevenueGrowth(history: HistoryItem[] = [], now = new Date()): number | null {
    const received = (offset: number) => {
      const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      return (history || [])
        .filter((item) => item.type === 'payment' && item.date.getMonth() === month.getMonth() && item.date.getFullYear() === month.getFullYear())
        .reduce((sum, item) => sum + (item.amount || 0), 0);
    };
    const previous = received(-1);
    return previous > 0 ? Math.round(((received(0) - previous) / previous) * 100) : null;
  }

  getRentRange(units: RoomModel[] = []): { min: number; max: number } {
    const prices = units.map((unit) => unit.price || 0).filter((price) => price > 0);
    return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : { min: 0, max: 0 };
  }
}
