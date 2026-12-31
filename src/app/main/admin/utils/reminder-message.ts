/** Canaux par lesquels un rappel de paiement est réellement parti. */
export interface ReminderChannels {
  email: boolean;
  whatsapp: boolean;
}

/** Clé du message de confirmation d'un rappel, selon ce qui est parti. */
export function reminderMessageKey(channels?: Partial<ReminderChannels> | null): string {
  if (channels?.email && channels?.whatsapp) return 'ADMIN.TOASTS.REMINDER_SENT_BOTH';
  if (channels?.whatsapp) return 'ADMIN.TOASTS.REMINDER_SENT_WHATSAPP';
  return 'ADMIN.TOASTS.REMINDER_SENT_EMAIL';
}
