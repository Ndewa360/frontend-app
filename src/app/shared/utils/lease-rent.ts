import type { LocationModel, RentPeriod } from '../store/location/location.model';

/**
 * Loyer d'un bail. Mêmes règles que le serveur (locations/utils/lease-rent.ts) :
 * quand le prix d'une unité change, le bail en cours garde son loyer jusqu'à la
 * fin du mois et prend le nouveau prix le mois suivant ; les baux terminés ne
 * changent jamais. Le prix de l'unité ne sert donc qu'à défaut de bail.
 */
export type RentInput = number | RentPeriod[];

type Lease = Pick<LocationModel, 'locationPriceUnit' | 'rentHistory'> | null | undefined;
type Priced = { price?: number } | null | undefined;

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export function leaseRentSchedule(lease: Lease, room?: Priced): RentInput {
  const history = (lease?.rentHistory ?? [])
    .filter((p) => p?.fromMonth && Number(p.price) > 0)
    .map((p) => ({ fromMonth: p.fromMonth, price: Number(p.price) }))
    .sort((a, b) => a.fromMonth.localeCompare(b.fromMonth));
  if (history.length) return history;
  return Number(lease?.locationPriceUnit) || Number(room?.price) || 0;
}

/** Loyer du mois auquel appartient `date`. */
export function rentAt(rent: RentInput, date: Date): number {
  if (!Array.isArray(rent)) return rent;
  const key = monthKey(date);
  return rent.reduce((price, period) => (period.fromMonth <= key ? period.price : price), rent[0]?.price ?? 0);
}

/** Loyer appliqué ce mois-ci (loyer du dernier mois pour un bail terminé). */
export function currentRent(lease: Lease & { endedAt?: Date | string } | null | undefined, room?: Priced, now = new Date()): number {
  return rentAt(leaseRentSchedule(lease, room), lease?.endedAt ? new Date(lease.endedAt) : now);
}

/** Changement de loyer prévu et pas encore appliqué. */
export function upcomingRentChange(lease: Lease, now = new Date()): RentPeriod | null {
  const rent = leaseRentSchedule(lease);
  return Array.isArray(rent) ? rent.find((p) => p.fromMonth > monthKey(now)) ?? null : null;
}

/** Date anniversaire du bail, `offset` mois après l'entrée (mois courts compris). */
export function anniversaryDate(entryDate: Date, offset: number): Date {
  const month = entryDate.getMonth() + offset;
  const lastDay = new Date(entryDate.getFullYear(), month + 1, 0).getDate();
  return new Date(entryDate.getFullYear(), month, Math.min(entryDate.getDate(), lastDay));
}

/** Mois entiers couverts par `amount` depuis l'entrée, chaque mois à son propre loyer. */
export function coveredMonths(entryDate: Date, rent: RentInput, amount: number): number {
  let remaining = amount;
  let months = 0;
  let next = rentAt(rent, anniversaryDate(entryDate, 0));
  while (next > 0 && remaining + 0.01 >= next && months < 1200) {
    remaining -= next;
    months++;
    next = rentAt(rent, anniversaryDate(entryDate, months));
  }
  return months;
}

/** Montant payé corrigé du solde de départ du bail (arriéré ou avance). */
export function adjustForInitialBalance(
  lease: Pick<LocationModel, 'initialFinancialState' | 'initialSolde'> | null | undefined, amount: number
): number {
  const balance = Number(lease?.initialSolde) || 0;
  switch (String(lease?.initialFinancialState ?? '').toLowerCase()) {
  case 'avec_arriere': return Math.max(0, amount - balance);
  case 'en_avance': return amount + balance;
  default: return amount;
  }
}

const refId = (value: unknown): string => String((value as { _id?: unknown })?._id ?? value ?? '');

/** Bail en cours d'une unité ; à défaut, bail à venir (non terminé). */
export function openLeaseOfRoom<T extends { room?: unknown; endedAt?: unknown; isRunning?: boolean }>(
  roomId: string | undefined, leases: T[] | null | undefined
): T | null {
  const open = (leases ?? []).filter((lease) => !lease.endedAt && refId(lease.room) === roomId);
  return open.find((lease) => lease.isRunning) ?? open[0] ?? null;
}

/**
 * Unités avec, pour celles qui sont occupées, le loyer réellement dû par le
 * locataire à la place du prix de l'unité. Réservé aux calculs et à
 * l'affichage : le prix de l'unité elle-même n'est pas modifié.
 */
export function withLeaseRents<R extends { _id?: string; price?: number; isFree?: boolean }>(
  rooms: R[] | null | undefined, leases: LocationModel[] | null | undefined
): R[] {
  return (rooms ?? []).map((room) => {
    if (room.isFree) return room;
    const lease = openLeaseOfRoom(room._id, leases);
    return lease ? { ...room, price: currentRent(lease, room) } : room;
  });
}
