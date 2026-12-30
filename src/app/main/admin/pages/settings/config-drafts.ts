import { ConfigSetting, ConfigValues } from '../../services/admin-configuration.service';

/** Saisies non enregistrées, par réglage. `null` : effacer la valeur de l'administration. */
export type ConfigDrafts = Record<string, string | null | undefined>;

const listItems = (text: string) => text.split(/[\n,]/).map((item) => item.trim()).filter(Boolean);

/** Une ligne par élément à l'écran, des virgules côté serveur. */
export const listToText = (value: string | null | undefined): string => listItems(value || '').join('\n');
export const textToList = (text: string): string => listItems(text).join(',');

/** Le réglage a une valeur propre à l'administration, qu'il est possible d'effacer. */
export const canReset = (setting: ConfigSetting): boolean => setting.source === 'admin' || setting.unreadable;

/** Valeur à envoyer pour ce réglage, `undefined` s'il ne change pas. */
export function changeOf(setting: ConfigSetting, draft: string | null | undefined): string | null | undefined {
  if (draft === undefined) return undefined;
  if (draft === null) return canReset(setting) ? null : undefined;
  // Un secret laissé vide reste inchangé : il n'est jamais effacé par mégarde.
  if (setting.secret) return draft.trim() ? draft.trim() : undefined;
  const value = setting.type === 'list' ? textToList(draft) : draft.trim();
  if (!value) return canReset(setting) ? null : undefined;
  return value === (setting.value ?? '') ? undefined : value;
}

export function changesOf(settings: ConfigSetting[], drafts: ConfigDrafts): ConfigValues {
  const changes: ConfigValues = {};
  for (const setting of settings) {
    const change = changeOf(setting, drafts[setting.key]);
    if (change !== undefined) changes[setting.key] = change;
  }
  return changes;
}
