/** Message d'erreur du serveur (texte ou tableau), sinon le texte de repli. */
export function serverMessage(error: any, fallback: string): string {
  const message = error?.error?.message;
  const text = Array.isArray(message) ? message[0] : message;
  return typeof text === 'string' && text ? text : fallback;
}
