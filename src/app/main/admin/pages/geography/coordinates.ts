import { AbstractControl, ValidationErrors } from '@angular/forms';

const filled = (value: unknown) => value !== null && value !== undefined && value !== '';

/** Latitude et longitude vont ensemble : les deux, ou aucune. */
export function completeCoordinates(group: AbstractControl): ValidationErrors | null {
  return filled(group.get('latitude')?.value) === filled(group.get('longitude')?.value) ? null : { coordinates: true };
}

export function toCoordinates(latitude: number | null, longitude: number | null) {
  return latitude !== null && longitude !== null ? { coordinates: { latitude, longitude } } : {};
}
