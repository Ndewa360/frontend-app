import { monthName } from 'src/app/shared/utils/local-date';
import {
  Component,
  ViewEncapsulation,
  ElementRef,
  ViewChild,
  OnInit,
  OnDestroy,
  HostListener, inject
} from '@angular/core';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { TranslationService } from 'src/app/shared/services/localization/translation.service';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environments/environment';
import { SeoService } from 'src/app/shared/services/seo/seo.service';
import { isPlatformBrowser, NgFor, NgIf, NgClass } from '@angular/common';
import { Inject, PLATFORM_ID } from '@angular/core';
import { SelectModule } from 'carbon-components-angular';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { PublicConfigService } from 'src/app/shared/services/public-config/public-config.service';
import { FREE_MAX_OCCUPIED_UNITS, GOLD_THRESHOLD, MIN_OCCUPATION_DAYS, PRO_BRACKETS, TRIAL_DURATION_DAYS, formatFcfa } from 'src/app/shared/pricing/pricing-grid';

@Component({
  selector: 'home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  standalone: true,
  imports: [
    NgFor,
    NgIf,
    NgClass,
    ExtendedModule,
    RouterLink,
    FormsModule,
    SelectModule
  ]
})
export class HomeComponent implements OnInit, OnDestroy {
  @ViewChild('modalVideo') modalVideo!: ElementRef<HTMLVideoElement>;

  isVideoModalOpen    = false;
  isDemoSubmitting    = false;
  demoSubmitted       = false;
  demoError           = false;

  activeProfile: 'owner' | 'agent' | 'seeker' | null = null;

  agentDemoForm = { name: '', email: '', phone: '', agency: '', portfolio: '' };

  // ── Application Android (section toujours visible, hors profil) ─────────────

  private readonly publicConfig = inject(PublicConfigService);

  readonly androidApp = {
    url: this.publicConfig.value().apkUrl,
    fileName: 'Ndewa360.apk',
    sizeLabel: '134,5 Mo'
  };

  readonly androidFeatures = [
    { icon: 'fas fa-camera',  key: 'FEATURES.VISIT_360'  },
    { icon: 'fas fa-bell',    key: 'FEATURES.ALERTS'     },
    { icon: 'fas fa-receipt', key: 'FEATURES.RECEIPTS'   }
  ];

  // ── Données statiques par profil ───────────────────────────────────────────

  readonly ownerPains = [
    { key: 'WHO_PAID',          icon: 'fas fa-question-circle', bg: 'bg-red-100',    color: 'text-red-600'    },
    { key: 'UNTIL_WHEN',        icon: 'fas fa-calendar-xmark',  bg: 'bg-orange-100', color: 'text-orange-600' },
    { key: 'NO_PROOF',          icon: 'fas fa-file-lines',       bg: 'bg-red-100',    color: 'text-red-600'    },
    { key: 'MENTAL_MANAGEMENT', icon: 'fas fa-brain',            bg: 'bg-gray-100',   color: 'text-gray-600'   }
  ];

  readonly ownerFaqs = [
    { key: 'PAYMENT',   icon: 'fas fa-credit-card' },
    { key: 'IMPORT',    icon: 'fas fa-download'    },
    { key: 'SECURITY',  icon: 'fas fa-lock'        },
    { key: 'ACCESS',    icon: 'fas fa-mobile-screen'  }
  ];

  // ── Offre « Loyers sous contrôle » (grille partagée avec la facturation) ──
  readonly proTiers = PRO_BRACKETS;
  readonly pricingContact = this.publicConfig.contact();
  readonly fcfa = formatFcfa;
  readonly pricingParams = {
    units: FREE_MAX_OCCUPIED_UNITS,
    nextUnit: FREE_MAX_OCCUPIED_UNITS + 1,
    gold: formatFcfa(GOLD_THRESHOLD),
    days: MIN_OCCUPATION_DAYS,
    trialDays: TRIAL_DURATION_DAYS,
    minPrice: formatFcfa(PRO_BRACKETS[0].price),
  };
  readonly offerBonuses = [
    { key: 'SETUP_48H',        icon: 'fas fa-bolt'                 },
    { key: 'ONBOARDING_30',    icon: 'fas fa-chalkboard-user'      },
    { key: 'MONTHLY_SUMMARY',  icon: 'fas fa-envelope'             },
    { key: 'ANNUAL_STATEMENT', icon: 'fas fa-file-invoice'         },
    { key: 'PRIVACY',          icon: 'fas fa-user-shield'          },
    { key: 'MOMO_AT_COST',     icon: 'fas fa-mobile-screen-button' }
  ];

  get goldMailto(): string {
    return `mailto:${this.pricingContact.email}?subject=${encodeURIComponent('Offre Gold Ndewa360')}`;
  }

  readonly agentPains = [
    { key: 'NO_TOOLS',    icon: 'fas fa-screwdriver-wrench' },
    { key: 'NO_PROFILE',  icon: 'fas fa-id-card'            },
    { key: 'NO_TRACKING', icon: 'fas fa-chart-line'  },
    { key: 'NO_TRUST',    icon: 'fas fa-handshake'   }
  ];

  readonly seekerPains = [
    { key: 'FAKE_ADS',    icon: 'fas fa-ban'          },
    { key: 'NO_VISIT',    icon: 'fas fa-eye-slash'    },
    { key: 'UNREACHABLE', icon: 'fas fa-phone-slash'  },
    { key: 'WASTED_TIME', icon: 'fas fa-clock'        }
  ];

  readonly agentAdvantages = [
    { titleKey: 'ADV_1_TITLE', descKey: 'ADV_1_DESC', icon: 'fas fa-id-card',   bg: 'bg-green-100',  color: 'text-green-600'  },
    { titleKey: 'ADV_2_TITLE', descKey: 'ADV_2_DESC', icon: 'fas fa-building',  bg: 'bg-blue-100',   color: 'text-blue-600'   },
    { titleKey: 'ADV_3_TITLE', descKey: 'ADV_3_DESC', icon: 'fas fa-chart-bar', bg: 'bg-purple-100', color: 'text-purple-600' },
    { titleKey: 'ADV_4_TITLE', descKey: 'ADV_4_DESC', icon: 'fas fa-users',     bg: 'bg-yellow-100', color: 'text-yellow-600' }
  ];

  readonly agentSteps = [1, 2, 3, 4]; // utilisé pour le parcours validation

  readonly agentPricingFeatures = ['MAX_PROPERTIES', 'ALL_FEATURES', 'VERIFIED_PROFILE', 'EMAIL_SUPPORT'];

  readonly agentFaqs = [
    { key: 'AGENT_REGISTER',  icon: 'fas fa-user-plus'   },
    { key: 'AGENT_VALIDATION', icon: 'fas fa-shield-alt' },
    { key: 'AGENT_PAYMENT',    icon: 'fas fa-credit-card'},
    { key: 'SUPPORT',          icon: 'fas fa-headset'    }
  ];

  readonly seekerFeatures = [
    { titleKey: 'FEAT_1_TITLE', descKey: 'FEAT_1_DESC', icon: 'fas fa-search',       premium: false },
    { titleKey: 'FEAT_2_TITLE', descKey: 'FEAT_2_DESC', icon: 'fas fa-street-view',  premium: false },
    { titleKey: 'FEAT_3_TITLE', descKey: 'FEAT_3_DESC', icon: 'fas fa-filter',       premium: false },
    { titleKey: 'FEAT_4_TITLE', descKey: 'FEAT_4_DESC', icon: 'fas fa-phone',        premium: true  }
  ];

  readonly seekerPricingFeatures = ['FREE_SEARCH', 'TOURS_360', 'VERIFIED_LISTINGS', 'PREMIUM_ACCESS'];

  readonly seekerFaqs = [
    { key: 'SEEKER_SEARCH',   icon: 'fas fa-search'      },
    { key: 'SEEKER_360',      icon: 'fas fa-street-view' },
    { key: 'SEEKER_PAYMENT',  icon: 'fas fa-credit-card' },
    { key: 'COUNTRIES',       icon: 'fas fa-globe'       }
  ];

  // Données illustration Hero
  readonly heroBarHeights = [40, 55, 45, 70, 60, 80, 95];
  get heroMonths(): string[] { return [5, 6, 7, 8, 9, 10, 11].map((i) => monthName(i, 'short')); }
  readonly heroPayments = [
    { initials: 'JD', name: 'Jean Dupont',    unit: 'Studio A2', amount: '85 000 FCFA', paid: true,  color: 'gold'  },
    { initials: 'MT', name: 'Mbamba Junior', unit: 'Appt B1',   amount: '120 000 FCFA', paid: true,  color: 'green' },
    { initials: 'SN', name: 'Jaures NGUEUTCHEU',    unit: 'Chambre 3', amount: '45 000 FCFA', paid: false, color: 'red'   }
  ];

  // Points clés de la démo propriétaire
  readonly ownerDemoPoints = [
    { key: 'DASHBOARD', icon: 'fas fa-chart-line'     },
    { key: 'PAYMENT',   icon: 'fas fa-credit-card'    },
    { key: 'CONTRACT',  icon: 'fas fa-file-contract'  },
    { key: 'ALERT',     icon: 'fas fa-bell'           }
  ];

  // Avantages démo agent (section inline)
  readonly agentDemoBenefits = [
    { key: 'DURATION',    icon: 'fas fa-clock'       },
    { key: 'PERSONAL',    icon: 'fas fa-user-tie'    },
    { key: 'QUESTIONS',   icon: 'fas fa-comments'    },
    { key: 'SETUP',       icon: 'fas fa-rocket'      }
  ];

  // ──────────────────────────────────────────────────────────────────────────

  private observer!: IntersectionObserver;
  private scrollListener!: () => void;

  constructor(
    private translationService: TranslationService,
    private languageUrlService: LanguageUrlService,
    private http: HttpClient,
    private seoService: SeoService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit() {
    const lang = this.languageUrlService.getCurrentLanguage() as 'fr' | 'en';
    this.seoService.setLandingPageSeo(lang);
    // IntersectionObserver / window / rAF n'existent pas en SSR — animations browser uniquement
    if (isPlatformBrowser(this.platformId)) this.initScrollAnimations();
  }

  ngOnDestroy() {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.observer) this.observer.disconnect();
    if (this.scrollListener) window.removeEventListener('scroll', this.scrollListener);
    if (this.parallaxRaf) cancelAnimationFrame(this.parallaxRaf);
    document.body.style.overflow = '';
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (this.isVideoModalOpen) this.closeVideoModal();
    }
  }

  // ── Sélection du profil ───────────────────────────────────────────────────

  selectProfile(profile: 'owner' | 'agent' | 'seeker'): void {
    // Toggle : re-cliquer sur le profil actif le ferme
    this.activeProfile = this.activeProfile === profile ? null : profile;
    if (this.activeProfile) {
      // Scroll vers le contenu après rendu
      setTimeout(() => {
        document.getElementById('profile-content')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      // Réinitialiser les animations scroll sur le nouveau contenu
      setTimeout(() => this.observeNewElements(), 200);
    }
  }

  // ── Vidéo ─────────────────────────────────────────────────────────────────

  openVideoModal() {
    this.isVideoModalOpen = true;
    if (this.modalVideo) {
      this.modalVideo.nativeElement.currentTime = 0;
      this.modalVideo.nativeElement.play();
    }
    document.body.style.overflow = 'hidden';
  }

  closeVideoModal() {
    this.isVideoModalOpen = false;
    if (this.modalVideo) this.modalVideo.nativeElement.pause();
    document.body.style.overflow = '';
  }

  // ── Démo agent ────────────────────────────────────────────────────────────

  /**
   * « Demander une démo personnalisée » : défilement jusqu'au formulaire de la
   * page (il ouvrait une modale, et l'utilisateur devait remonter lui-même),
   * puis focus sur le premier champ. La page défile dans le conteneur
   * ngx-scrollbar, sous l'en-tête fixe : le décalage en tient compte.
   */
  scrollToAgentDemoForm(): void {
    const form = document.getElementById('agent-demo-form');
    if (!form) return;
    this.demoSubmitted = false;
    this.demoError = false;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';
    const margin = 24;
    const viewport = form.closest<HTMLElement>('.ng-scroll-viewport');
    if (viewport) {
      const top = form.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop - margin;
      viewport.scrollTo({ top, behavior });
    } else {
      const header = document.querySelector<HTMLElement>('app-landing-header > *');
      const offset = (header?.getBoundingClientRect().bottom ?? 0) + margin;
      window.scrollTo({ top: form.getBoundingClientRect().top + window.scrollY - offset, behavior });
    }
    // Le formulaire apparaît en fondu au défilement : on l'affiche tout de suite.
    form.classList.add('animate');
    setTimeout(() => document.getElementById('agent-demo-name')?.focus({ preventScroll: true }), reduceMotion ? 0 : 600);
  }

  submitAgentDemoRequest() {
    if (!this.agentDemoForm.name || !this.agentDemoForm.email || !this.agentDemoForm.phone) return;
    this.isDemoSubmitting = true;
    this.demoSubmitted = false;
    this.demoError = false;
    this.http.post(`${environment.apiUrl}/prospection/new-contact`, {
      name: this.agentDemoForm.name,
      email: this.agentDemoForm.email,
      tel: this.agentDemoForm.phone,
      object: `Demande de démo agent${this.agentDemoForm.agency ? ` — ${  this.agentDemoForm.agency}` : ''}`,
      message: `Portefeuille : ${this.agentDemoForm.portfolio || 'non renseigné'}\nAgence : ${this.agentDemoForm.agency || 'non renseignée'}\nTéléphone : ${this.agentDemoForm.phone}`
    }).subscribe({
      next: () => this.onDemoSuccess(),
      // Un échec affichait « Demande envoyée ! » : la demande était perdue.
      error: () => {
        this.isDemoSubmitting = false;
        this.demoError = true;
      }
    });
  }

  private onDemoSuccess() {
    this.isDemoSubmitting = false;
    this.demoSubmitted = true;
    this.agentDemoForm = { name: '', email: '', phone: '', agency: '', portfolio: '' };
  }

  // ── Animations scroll ─────────────────────────────────────────────────────

  private initScrollAnimations() {
    const opts = { threshold: 0.1, rootMargin: '0px 0px -50px 0px' };
    this.observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('animate'); });
    }, opts);
    setTimeout(() => this.observeNewElements(), 100);
    this.initParallaxShapes();
  }

  private parallaxRaf = 0;
  private initParallaxShapes() {
    this.scrollListener = () => {
      if (this.parallaxRaf) return;
      this.parallaxRaf = requestAnimationFrame(() => {
        this.parallaxRaf = 0;
        document.querySelectorAll<HTMLElement>('.deco-bg, .deco-hex, .deco-grid').forEach((el) => {
          const rect = el.getBoundingClientRect();
          const center = rect.top + rect.height / 2;
          const offset = (window.innerHeight / 2 - center) * 0.06;
          el.style.setProperty('--deco-offset', `${offset}px`);
        });
      });
    };
    window.addEventListener('scroll', this.scrollListener, { passive: true });
  }

  private observeNewElements() {
    document.querySelectorAll(
      '.scroll-animate:not(.animate), .scroll-animate-left:not(.animate), .scroll-animate-right:not(.animate), .scroll-animate-scale:not(.animate)'
    ).forEach((el) => this.observer.observe(el));
  }

  // ── Utils ─────────────────────────────────────────────────────────────────

  t(key: string, params?: any): string {
    return this.translationService.instant(key, params);
  }

  getCurrentLanguage(): string {
    return this.languageUrlService.getCurrentLanguage();
  }
}
