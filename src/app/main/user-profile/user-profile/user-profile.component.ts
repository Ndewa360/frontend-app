import { Component, OnInit, OnDestroy, HostListener, ElementRef, ViewChild } from '@angular/core';
import { Select, Store } from '@ngxs/store';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subject } from 'rxjs';
import { UserProfileModel, UserProfileState, UserProfileAction } from 'src/app/shared/store';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AppLoaderComponent } from '../../../../@youpez/components/app-loader/app-loader.component';
import { UserProfileInfosComponent } from '../components/user-profile-infos/user-profile-infos.component';
import { IbmIconComponent } from '../../../../@youpez/components/ibm-icon/ibm-icon.component';
import { NgFor, NgIf, AsyncPipe } from '@angular/common';

interface ProfileSection {
  id: string;
  label: string;
  labelKey: string;
  icon: string;
}

@Component({
  selector: 'user-profile',
  templateUrl: './user-profile.component.html',
  styleUrls: ['./user-profile.component.css'],
  standalone: true,
  imports: [NgFor, NgIf, IbmIconComponent, UserProfileInfosComponent, AppLoaderComponent, AsyncPipe, TranslatePipe]
})
export class UserProfileComponent implements OnInit, OnDestroy {
  @ViewChild('profileContent', { static: false }) profileContent: ElementRef;

  @Select(UserProfileState.selectStateUserProfile) userProfile$: Observable<UserProfileModel>;
  @Select(UserProfileState.selectStateLoading) profileStateLoading$: Observable<boolean>;

  title = this.translate.instant('PROFILE_MENU.MY_PROFILE');
  activeSection = 'personal';
  isAgent = false;

  // Propriétés pour la détection de scroll
  private isScrolling = false;
  private scrollTimeout: any;
  private sectionOffsets: Map<string, number> = new Map();
  private intersectionObserver: IntersectionObserver;

  profileSections: ProfileSection[] = [
    { id: 'personal', label: this.translate.instant('PROFILE_MENU.PERSONAL_INFORMATION'), labelKey: 'PROFILE.SECTIONS.PERSONAL', icon: 'user' },
    { id: 'access', label: this.translate.instant('PROFILE_MENU.SIGN_IN_AND_WHATSAPP'), labelKey: 'PROFILE.SECTIONS.ACCESS', icon: 'security' },
    { id: 'contact', label: this.translate.instant('PROFILE_MENU.CONTACTS_NETWORKS'), labelKey: 'PROFILE.SECTIONS.CONTACT', icon: 'phone' },
    { id: 'location', label: 'Localisation', labelKey: 'PROFILE.SECTIONS.LOCATION', icon: 'location' },
    { id: 'localization', label: 'Langue & Devise', labelKey: 'PROFILE.SECTIONS.LOCALIZATION', icon: 'globe' },
    { id: 'display', label: 'Affichage', labelKey: 'PROFILE.SECTIONS.DISPLAY', icon: 'view' },
    { id: 'agent', label: this.translate.instant('PROFILE_MENU.AGENT'), labelKey: 'PROFILE.SECTIONS.AGENT', icon: 'userAvatar' },
    { id: 'privacy', label: this.translate.instant('PROFILE_MENU.MY_DATA_COOKIES'), labelKey: 'PROFILE.SECTIONS.PRIVACY', icon: 'security' },
    { id: 'report', label: this.translate.instant('PROFILE_MENU.REPORT_A_PROBLEM'), labelKey: 'PROFILE.SECTIONS.REPORT', icon: 'warning' },
    { id: 'danger', label: this.translate.instant('PROFILE_MENU.DANGER_ZONE'), labelKey: 'PROFILE.SECTIONS.DANGER', icon: 'warning' }
  ];

  private destroy$ = new Subject<void>();

  constructor(private translate: TranslateService, 
    private _store: Store,
    private route: ActivatedRoute,
  ){}

  ngOnInit(): void {
    // Charger le profil utilisateur au démarrage
    this._store.dispatch(new UserProfileAction.FetchUserProfile());

    // Détecter si l'utilisateur est un agent pour la navigation
    this.userProfile$.subscribe(user => {
      this.isAgent = user?.userType === 'AGENT';
    });

    // Initialiser la détection de scroll après le rendu
    setTimeout(() => {
      this.calculateSectionOffsets();
      this.setupIntersectionObserver();
      this.detectCurrentSection();
      // Ouverture directe d'une section (?tab=report, ?tab=notifications…)
      const tab = this.route.snapshot.queryParamMap.get('tab');
      const target = tab === 'notifications' ? 'access' : tab;
      if (target && this.profileSections.some((section) => section.id === target)) this.scrollToSection(target);
    }, 100);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();

    // Nettoyer l'intersection observer
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
    }

    // Nettoyer le timeout
    if (this.scrollTimeout) {
      clearTimeout(this.scrollTimeout);
    }
  }



  scrollToSection(sectionId: string): void {
    // Marquer qu'on est en train de scroller programmatiquement
    this.isScrolling = true;
    this.activeSection = sectionId;

    // « Signaler un problème » : ouvre aussi le formulaire de signalement.
    if (sectionId === 'report') window.dispatchEvent(new Event('ndewa-open-report'));

    const element = document.getElementById(`section-${sectionId}`);
    if (element) {
      element.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
        inline: 'nearest'
      });

      // Réinitialiser le flag après l'animation de scroll
      setTimeout(() => {
        this.isScrolling = false;
      }, 1000);
    }
  }

  onSectionChange(sectionId: string): void {
    this.activeSection = sectionId;
  }

  trackBySection(_: number, section: ProfileSection): string {
    return section.id;
  }

  // Méthodes pour la détection automatique de scroll
  @HostListener('window:scroll', ['$event'])
  onWindowScroll(): void {
    // Ne pas détecter si on est en train de scroller programmatiquement
    if (this.isScrolling) return;

    // Debounce pour éviter trop d'appels
    if (this.scrollTimeout) {
      clearTimeout(this.scrollTimeout);
    }

    this.scrollTimeout = setTimeout(() => {
      this.detectCurrentSection();
    }, 50);
  }

  private calculateSectionOffsets(): void {
    this.sectionOffsets.clear();

    this.profileSections.forEach(section => {
      const element = document.getElementById(`section-${section.id}`);
      if (element) {
        const rect = element.getBoundingClientRect();
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        this.sectionOffsets.set(section.id, rect.top + scrollTop);
      }
    });
  }

  private detectCurrentSection(): void {
    const scrollPosition = window.pageYOffset || document.documentElement.scrollTop;
    const windowHeight = window.innerHeight;
    const offset = windowHeight * 0.3; // 30% de la hauteur de l'écran comme offset

    let currentSection = this.profileSections[0].id; // Section par défaut

    // Trouver la section actuellement visible
    for (const section of this.profileSections) {
      const element = document.getElementById(`section-${section.id}`);
      if (element) {
        const rect = element.getBoundingClientRect();
        const elementTop = rect.top + scrollPosition;
        const elementBottom = elementTop + rect.height;

        // Vérifier si la section est visible dans la zone de détection
        if (scrollPosition + offset >= elementTop && scrollPosition + offset < elementBottom) {
          currentSection = section.id;
          break;
        }
      }
    }

    // Mettre à jour la section active si elle a changé
    if (currentSection !== this.activeSection) {
      this.activeSection = currentSection;
    }
  }

  // Méthode pour recalculer les offsets quand le contenu change
  onContentChange(): void {
    setTimeout(() => {
      this.calculateSectionOffsets();
    }, 100);
  }

  // Configuration de l'Intersection Observer pour une détection plus précise
  private setupIntersectionObserver(): void {
    const options = {
      root: null, // Utilise la viewport
      rootMargin: '-20% 0px -60% 0px', // Zone de détection optimisée
      threshold: [0, 0.1, 0.5, 1.0] // Différents seuils de visibilité
    };

    this.intersectionObserver = new IntersectionObserver((entries) => {
      if (this.isScrolling) return; // Ne pas interférer avec le scroll programmatique

      let mostVisibleSection = '';
      let maxVisibilityRatio = 0;

      entries.forEach(entry => {
        if (entry.isIntersecting && entry.intersectionRatio > maxVisibilityRatio) {
          maxVisibilityRatio = entry.intersectionRatio;
          const sectionId = entry.target.id.replace('section-', '');
          mostVisibleSection = sectionId;
        }
      });

      // Mettre à jour la section active si on a trouvé une section plus visible
      if (mostVisibleSection && mostVisibleSection !== this.activeSection) {
        this.activeSection = mostVisibleSection;
      }
    }, options);

    // Observer toutes les sections
    this.profileSections.forEach(section => {
      const element = document.getElementById(`section-${section.id}`);
      if (element) {
        this.intersectionObserver.observe(element);
      }
    });
  }

  @HostListener('window:scroll', ['$event'])
  onScroll(): void {
    // Détecter la section visible pour mettre à jour la navigation
    const sections = this.profileSections.map(s => s.id);
    let currentSection = this.activeSection;

    for (const sectionId of sections) {
      const element = document.getElementById(`section-${sectionId}`);
      if (element) {
        const rect = element.getBoundingClientRect();
        if (rect.top <= 200 && rect.bottom >= 200) {
          currentSection = sectionId;
          break;
        }
      }
    }

    if (currentSection !== this.activeSection) {
      this.activeSection = currentSection;
    }
  }
}
