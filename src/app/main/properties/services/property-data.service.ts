import { Injectable } from '@angular/core';
import { Store } from '@ngxs/store';
import { Observable, combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';
import { 
  PropertyModel, 
  PropertyState,
  RoomState,
  LocataireState,
  LocationPaymentState
} from 'src/app/shared/store';

export interface HistoryItem {
  id: string;
  date: Date;
  type: 'payment';
  amount?: number;
  unitId?: string;
  tenantId?: string;
}

@Injectable({
  providedIn: 'root'
})
export class PropertyDataService {

  constructor(private store: Store) { }

  /**
   * Récupère une propriété par son ID
   */
  getProperty(propertyId: string): Observable<PropertyModel | null> {
    return this.store.select(PropertyState.selectStateProperties).pipe(
      map(properties => properties.find(p => p._id === propertyId) || null)
    );
  }

  /**
   * Récupère l'historique d'une propriété
   */
  getPropertyHistory(propertyId: string): Observable<HistoryItem[]> {
    return this.store.select(LocationPaymentState.selectStateLocationPaymentByPropertyId(propertyId)).pipe(
      map(payments => {
        if (!payments || payments.length === 0) return [];

        return payments.map(payment => ({
          id: payment._id,
          // Date du versement (et non de la saisie)
          date: new Date(payment.datePayment || payment.createdAt),
          type: 'payment' as const,
          amount: payment.locationPaymentPrice || 0,
          unitId: payment.room || null,
          tenantId: payment.locataire || null
        }));
      })
    );
  }

  /**
   * Récupère les états de chargement
   */
  getLoadingStates(): Observable<{
    property: boolean;
    units: boolean;
    tenants: boolean;
  }> {
    return combineLatest([
      this.store.select(PropertyState.selectStateLoading),
      this.store.select(RoomState.selectStateLoading),
      this.store.select(LocataireState.selectStateLoading)
    ]).pipe(
      map(([propertyLoading, unitsLoading, tenantsLoading]) => ({
        property: propertyLoading,
        units: unitsLoading,
        tenants: tenantsLoading
      }))
    );
  }

}
