import { appLocale } from '../services/localization/app-locale';

/**
 * Date au format AAAA-MM-JJ dans le fuseau de l'utilisateur.
 *
 * `toISOString()` donne la date UTC : au Cameroun (UTC+1) elle vaut la veille
 * entre minuit et 1 h, et pour un propriétaire de la diaspora (UTC-5) le
 * lendemain chaque soir après 19 h.
 */
export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Jour au format de la langue affichée (« 31/12/2026 » ou « 31 Dec 2026 »). */
export function formatDay(value: Date | string | number | null | undefined): string {
  const date = value === null || value === undefined || value === '' ? null : new Date(value);
  if (!date || isNaN(date.getTime())) return '';
  return date.toLocaleDateString(appLocale(), appLocale() === 'fr-FR' ? {} : { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Nom du mois (0 à 11) dans la langue affichée : « Janvier » / « January ». */
export function monthName(index: number, style: 'long' | 'short' = 'long'): string {
  if (!(index >= 0 && index <= 11)) return '—';
  const name = new Intl.DateTimeFormat(appLocale(), { month: style }).format(new Date(2026, index, 1));
  return name.charAt(0).toUpperCase() + name.slice(1);
}
