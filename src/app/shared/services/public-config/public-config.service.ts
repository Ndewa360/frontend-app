import { isPlatformServer } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID, computed, makeStateKey, signal, TransferState } from '@angular/core';
import { environment } from 'src/environments/environment';

export interface PublicConfig {
  contact: { email: string; supportEmail: string; phone: string; whatsapp: string; dpoEmail: string };
  /** Connexion Google : identifiant du site, vide si elle est coupée ou pas configurée. */
  google: { clientId: string };
  googleAnalyticsId: string;
  tinyMceApiKey: string;
  tinyMceLicenseKey: string;
  apkUrl: string;
  /** Comptes par numéro de téléphone : l'envoi de codes par WhatsApp fonctionne. */
  phoneAuth: boolean;
  payment: {
    methods: { mtn: boolean; orange: boolean; card: boolean };
    withdrawals: { mtn: boolean; orange: boolean };
  };
}

/** Valeurs affichées tant que le serveur n'a pas répondu (ou s'il est injoignable). */
export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  contact: {
    email: 'contact@ndewa-360.com',
    supportEmail: 'support@ndewa-360.com',
    phone: '+237 698 29 53 68',
    whatsapp: '+237 698 29 53 68',
    dpoEmail: 'dpo@ndewa-360.com',
  },
  google: { clientId: environment.googleClientId },
  googleAnalyticsId: 'G-MKEB3L7EXL',
  tinyMceApiKey: environment.tinyMceApiKey,
  tinyMceLicenseKey: environment.tinyMceLicenseKey,
  apkUrl: environment.apkUrl,
  phoneAuth: false,
  payment: {
    methods: { mtn: true, orange: true, card: true },
    withdrawals: { mtn: true, orange: true },
  },
};

const STATE_KEY = makeStateKey<PublicConfig>('public-config');
/** Au-delà, la page s'affiche avec les valeurs par défaut. */
const BROWSER_WAIT_MS = 2500;
const BROWSER_TIMEOUT_MS = 10_000;
const SERVER_TIMEOUT_MS = 1500;
/** Rendu serveur : une seule lecture par minute, et pas d'attente à chaque page si l'API ne répond pas. */
const SERVER_CACHE_MS = 60_000;
const SERVER_FAILURE_CACHE_MS = 15_000;

let serverCache: { expiresAt: number; value: PublicConfig | null } | null = null;

/** Complète la réponse du serveur : une valeur absente garde la valeur par défaut. */
export function mergePublicConfig(data: any): PublicConfig {
  const d = DEFAULT_PUBLIC_CONFIG;
  const pick = (value: unknown, fallback: string) => (typeof value === 'string' && value.trim() ? value.trim() : fallback);
  const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
  const contact = data?.contact ?? {};
  const methods = data?.payment?.methods ?? {};
  const withdrawals = data?.payment?.withdrawals ?? {};
  return {
    contact: {
      email: pick(contact.email, d.contact.email),
      supportEmail: pick(contact.supportEmail, d.contact.supportEmail),
      phone: pick(contact.phone, d.contact.phone),
      whatsapp: pick(contact.whatsapp, d.contact.whatsapp),
      dpoEmail: pick(contact.dpoEmail, d.contact.dpoEmail),
    },
    // `google` absent : serveur antérieur à ce réglage.
    google: { clientId: data?.google ? pick(data.google.web?.clientId, '') : pick(data?.googleClientId, d.google.clientId) },
    googleAnalyticsId: pick(data?.googleAnalyticsId, d.googleAnalyticsId),
    tinyMceApiKey: pick(data?.tinyMceApiKey, d.tinyMceApiKey),
    tinyMceLicenseKey: pick(data?.tinyMceLicenseKey, d.tinyMceLicenseKey),
    apkUrl: pick(data?.apkUrl, d.apkUrl),
    phoneAuth: flag(data?.phoneAuth, d.phoneAuth),
    payment: {
      methods: { mtn: flag(methods.mtn, true), orange: flag(methods.orange, true), card: flag(methods.card, true) },
      withdrawals: { mtn: flag(withdrawals.mtn, true), orange: flag(withdrawals.orange, true) },
    },
  };
}

/** Chiffres d'un numéro avec l'indicatif du pays (Cameroun si absent). */
export function internationalDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^00/, '');
  return digits.length === 9 ? `237${digits}` : digits;
}

/**
 * Réglages publics saisis dans l'administration (coordonnées, moyens de
 * paiement proposés, identifiants publics), lus dans GET /public/config.
 *
 * Chargés avant le premier affichage. Le rendu serveur les transmet au
 * navigateur : pas de seconde lecture à l'ouverture d'une page publique.
 */
@Injectable({ providedIn: 'root' })
export class PublicConfigService {
  private readonly state = signal<PublicConfig>(DEFAULT_PUBLIC_CONFIG);
  readonly value = this.state.asReadonly();

  /** Coordonnées avec leurs liens prêts à l'emploi. */
  readonly contact = computed(() => {
    const contact = this.state().contact;
    return {
      ...contact,
      phoneLink: `tel:+${internationalDigits(contact.phone)}`,
      whatsappLink: `https://wa.me/${internationalDigits(contact.whatsapp)}`,
    };
  });

  /** Remplacements des textes traduits : « [[SUPPORT_EMAIL]] » dans la FAQ et les pages légales. */
  private readonly tokens = computed<Record<string, string>>(() => {
    const contact = this.contact();
    return {
      CONTACT_EMAIL: contact.email,
      SUPPORT_EMAIL: contact.supportEmail,
      DPO_EMAIL: contact.dpoEmail,
      CONTACT_PHONE: contact.phone,
      WHATSAPP: contact.whatsapp,
      WHATSAPP_LINK: contact.whatsappLink,
    };
  });

  constructor(@Inject(PLATFORM_ID) private platformId: object, private transfer: TransferState) {}

  /** Au démarrage : ne bloque jamais la page plus de quelques secondes, n'échoue jamais. */
  async load(): Promise<void> {
    if (isPlatformServer(this.platformId)) {
      const config = await this.loadOnServer();
      if (config) {
        this.state.set(config);
        this.transfer.set(STATE_KEY, config);
      }
      return;
    }
    const rendered = this.transfer.get(STATE_KEY, null);
    if (rendered) {
      this.state.set(rendered);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const wait = new Promise<void>((resolve) => { timer = setTimeout(resolve, BROWSER_WAIT_MS); });
    await Promise.race([this.refresh(), wait]);
    clearTimeout(timer!);
  }

  /** Relit les réglages (page de paiement, après un enregistrement dans l'administration). */
  async refresh(): Promise<void> {
    const config = await this.fetchConfig(BROWSER_TIMEOUT_MS);
    if (config) this.state.set(config);
  }

  /** Remplace les repères « [[CLÉ]] » d'un texte traduit. */
  replaceTokens(text: string): string {
    if (!text.includes('[[')) return text;
    return text.replace(/\[\[([A-Z_]+)\]\]/g, (token, key) => this.tokens()[key] ?? token);
  }

  private async loadOnServer(): Promise<PublicConfig | null> {
    if (serverCache && serverCache.expiresAt > Date.now()) return serverCache.value;
    const value = await this.fetchConfig(SERVER_TIMEOUT_MS);
    serverCache = { value: value ?? serverCache?.value ?? null, expiresAt: Date.now() + (value ? SERVER_CACHE_MS : SERVER_FAILURE_CACHE_MS) };
    return serverCache.value;
  }

  /**
   * `fetch` plutôt que HttpClient : ni jeton de session, ni message d'erreur
   * à l'écran, et un délai qui fonctionne aussi au rendu serveur (server.ts y
   * neutralise setInterval, dont dépend l'opérateur `timeout`).
   */
  private async fetchConfig(timeoutMs: number): Promise<PublicConfig | null> {
    if (typeof fetch !== 'function') return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${environment.apiUrl}/public/config`, { signal: controller.signal });
      if (!response.ok) return null;
      const body = await response.json();
      return body?.data ? mergePublicConfig(body.data) : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
