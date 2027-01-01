export class FormUtils
{
    /**
     * Création : retire les champs laissés vides (le serveur applique ses
     * valeurs par défaut). Les 0 et les « non » sont de vraies réponses, gardées.
     */
    static removeNullAttribut<T extends Record<string, any>>(obj: T): any {
        return Object.fromEntries(Object.entries(obj).filter(([, value]) => !FormUtils.isBlank(value)));
    }

    /** Modification : un champ vidé est envoyé à `null`, sinon l'ancienne valeur revenait. */
    static emptyToNull<T extends Record<string, any>>(obj: T): any {
        return Object.fromEntries(Object.entries(obj).map(([key, value]) => [key, FormUtils.isBlank(value) ? null : value]));
    }

    private static isBlank(value: unknown): boolean {
        return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
    }
}
