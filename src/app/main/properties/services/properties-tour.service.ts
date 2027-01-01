import { Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

interface TourStep {
  id: string;
  title: string;
  text: string;
  element: string;
  position: 'top' | 'bottom' | 'left' | 'right' | 'center';
  showSkip?: boolean;
  showPrevious?: boolean;
  showNext?: boolean;
  isLast?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class PropertiesTourService {
  private currentTour: any = null;
  private tourSteps: TourStep[] = [];

  constructor(private translate: TranslateService) {}

  // Tour principal du module propriétés
  startPropertiesMainTour(): void {
    if (this.hasTourBeenSeen('properties_main')) {
      return;
    }
    const text = (key: string) => this.translate.instant(`PROPERTIES_TOUR.${key}`);
    this.tourSteps = [
      { id: 'welcome', title: text('WELCOME_TITLE'), text: text('WELCOME_TEXT'), element: 'body', position: 'center', showSkip: true, showNext: true },
      { id: 'metrics', title: text('METRICS_TITLE'), text: text('METRICS_TEXT'), element: '.lp-stats-bar', position: 'bottom', showSkip: true, showPrevious: true, showNext: true },
      { id: 'property-card', title: text('CARD_TITLE'), text: text('CARD_TEXT'), element: '.lp-grid > *', position: 'right', showSkip: true, showPrevious: true, showNext: true },
      { id: 'completion', title: text('DONE_TITLE'), text: text('DONE_TEXT'), element: 'body', position: 'center', showPrevious: true, isLast: true }
    ];

    this.startTour('properties_main');
  }

  private startTour(tourId: string): void {
    this.showTourStep(0, tourId);
  }

  private showTourStep(stepIndex: number, tourId: string): void {
    if (stepIndex >= this.tourSteps.length) {
      this.completeTour(tourId);
      return;
    }

    const step = this.tourSteps[stepIndex];
    const element = document.querySelector(step.element);

    if (!element && step.element !== 'body') {
      // Si l'élément n'existe pas, passer à l'étape suivante
      setTimeout(() => this.showTourStep(stepIndex + 1, tourId), 100);
      return;
    }

    this.createTourOverlay(step, stepIndex, tourId);
  }

  /** Étape précédente dont l'élément est affiché (liste de biens vide : on la saute). */
  private previousVisibleStep(currentIndex: number): number {
    for (let i = currentIndex - 1; i > 0; i--) {
      if (this.tourSteps[i].element === 'body' || document.querySelector(this.tourSteps[i].element)) return i;
    }
    return 0;
  }

  private createTourOverlay(step: TourStep, stepIndex: number, tourId: string): void {
    // Supprimer l'overlay existant
    this.removeTourOverlay();

    const label = (key: string) => this.translate.instant(`PROPERTIES_TOUR.${key}`);
    // Créer l'overlay
    const overlay = document.createElement('div');
    overlay.className = 'tour-overlay';
    overlay.innerHTML = `
      <div class="tour-backdrop"></div>
      <div class="tour-popup" id="tour-popup">
        <div class="tour-header">
          <h3 class="tour-title">${step.title}</h3>
          <button class="tour-close" onclick="window.tourService.skipTour('${tourId}')" title="${label('CLOSE')}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        <div class="tour-content">
          <p class="tour-text">${step.text}</p>
        </div>
        <div class="tour-footer">
          <div class="tour-progress">
            <span class="tour-step-counter">${stepIndex + 1} / ${this.tourSteps.length}</span>
          </div>
          <div class="tour-buttons">
            ${step.showSkip ? `<button class="tour-btn tour-btn-skip" onclick="window.tourService.skipTour('${tourId}')">${label('SKIP')}</button>` : ''}
            ${step.showPrevious ? `<button class="tour-btn tour-btn-prev" onclick="window.tourService.previousStep(${stepIndex}, '${tourId}')">${label('PREVIOUS')}</button>` : ''}
            ${step.showNext ? `<button class="tour-btn tour-btn-next" onclick="window.tourService.nextStep(${stepIndex}, '${tourId}')">${label('NEXT')}</button>` : ''}
            ${step.isLast ? `<button class="tour-btn tour-btn-finish" onclick="window.tourService.completeTour('${tourId}')">${label('FINISH')}</button>` : ''}
          </div>
        </div>
      </div>
    `;

    // Ajouter les styles
    this.addTourStyles();

    // Ajouter l'overlay au DOM
    document.body.appendChild(overlay);

    // Positionner le popup
    this.positionTourPopup(step);

    // Exposer les méthodes globalement pour les boutons
    (window as any).tourService = {
      nextStep: (currentIndex: number, tourId: string) => this.showTourStep(currentIndex + 1, tourId),
      previousStep: (currentIndex: number, tourId: string) => this.showTourStep(this.previousVisibleStep(currentIndex), tourId),
      skipTour: (tourId: string) => this.skipTour(tourId),
      completeTour: (tourId: string) => this.completeTour(tourId)
    };
  }

  private positionTourPopup(step: TourStep): void {
    const popup = document.getElementById('tour-popup');
    const element = step.element === 'body' ? null : document.querySelector(step.element);

    if (!popup) return;

    if (!element || step.element === 'body') {
      // Centrer le popup
      popup.style.position = 'fixed';
      popup.style.top = '50%';
      popup.style.left = '50%';
      popup.style.transform = 'translate(-50%, -50%)';
      return;
    }

    const rect = element.getBoundingClientRect();
    popup.style.position = 'fixed';

    switch (step.position) {
      case 'top':
        popup.style.top = `${rect.top - popup.offsetHeight - 10}px`;
        popup.style.left = `${rect.left + rect.width / 2 - popup.offsetWidth / 2}px`;
        break;
      case 'bottom':
        popup.style.top = `${rect.bottom + 10}px`;
        popup.style.left = `${rect.left + rect.width / 2 - popup.offsetWidth / 2}px`;
        break;
      case 'left':
        popup.style.top = `${rect.top + rect.height / 2 - popup.offsetHeight / 2}px`;
        popup.style.left = `${rect.left - popup.offsetWidth - 10}px`;
        break;
      case 'right':
        popup.style.top = `${rect.top + rect.height / 2 - popup.offsetHeight / 2}px`;
        popup.style.left = `${rect.right + 10}px`;
        break;
      default:
        popup.style.top = '50%';
        popup.style.left = '50%';
        popup.style.transform = 'translate(-50%, -50%)';
    }

    // Le cadre reste entièrement visible, y compris sur téléphone
    if (popup.style.transform !== 'translate(-50%, -50%)') {
      const clamp = (value: number, size: number, max: number) => Math.max(10, Math.min(value, max - size - 10));
      popup.style.top = `${clamp(parseFloat(popup.style.top), popup.offsetHeight, window.innerHeight)}px`;
      popup.style.left = `${clamp(parseFloat(popup.style.left), popup.offsetWidth, window.innerWidth)}px`;
    }

    // Highlight de l'élément
    element.classList.add('tour-highlight');
  }

  private addTourStyles(): void {
    if (document.getElementById('tour-styles')) return;

    const styles = document.createElement('style');
    styles.id = 'tour-styles';
    styles.textContent = `
      @keyframes tourFadeIn {
        from { opacity: 0; transform: scale(0.95); }
        to { opacity: 1; transform: scale(1); }
      }
      
      @keyframes tourSlideIn {
        from { opacity: 0; transform: translateY(-10px); }
        to { opacity: 1; transform: translateY(0); }
      }
      
      @keyframes tourPulse {
        0%, 100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.4); }
        50% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
      }
      
      .tour-overlay {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 10000;
        pointer-events: none;
        animation: tourFadeIn 0.3s ease-out;
      }
      
      .tour-backdrop {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.1), rgba(59, 130, 246, 0.1));
        backdrop-filter: blur(2px);
        pointer-events: auto;
      }
      
      .tour-popup {
        background: linear-gradient(145deg, #ffffff, #f8fafc);
        border-radius: 16px;
        box-shadow: 
          0 25px 50px -12px rgba(0, 0, 0, 0.25),
          0 0 0 1px rgba(255, 255, 255, 0.8),
          inset 0 1px 0 rgba(255, 255, 255, 0.9);
        max-width: 420px;
        min-width: 320px;
        pointer-events: auto;
        border: 1px solid rgba(16, 185, 129, 0.2);
        animation: tourSlideIn 0.4s ease-out;
        position: relative;
        overflow: hidden;
      }
      
      .tour-popup::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 4px;
        background: linear-gradient(90deg, #10b981, #3b82f6, #8b5cf6);
      }
      
      .tour-header {
        padding: 24px 24px 0;
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        position: relative;
      }
      
      .tour-title {
        font-size: 20px;
        font-weight: 700;
        background: linear-gradient(135deg, #10b981, #3b82f6);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        margin: 0;
        line-height: 1.3;
        letter-spacing: -0.025em;
      }
      
      .tour-close {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid rgba(239, 68, 68, 0.2);
        border-radius: 8px;
        font-size: 18px;
        color: #ef4444;
        cursor: pointer;
        padding: 6px;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;
      }
      
      .tour-close:hover {
        background: rgba(239, 68, 68, 0.15);
        transform: scale(1.05);
      }
      
      .tour-content {
        padding: 20px 24px;
      }
      
      .tour-text {
        color: #374151;
        line-height: 1.7;
        margin: 0;
        font-size: 15px;
        font-weight: 400;
      }
      
      .tour-footer {
        padding: 0 24px 24px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-top: 1px solid rgba(229, 231, 235, 0.5);
        margin-top: 16px;
        padding-top: 20px;
      }
      
      .tour-progress {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        color: #6b7280;
        font-weight: 500;
      }
      
      .tour-step-counter {
        background: linear-gradient(135deg, #10b981, #3b82f6);
        color: white;
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 600;
      }
      
      .tour-buttons {
        display: flex;
        gap: 10px;
      }
      
      .tour-btn {
        padding: 10px 18px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        border: 1px solid;
        transition: all 0.3s ease;
        position: relative;
        overflow: hidden;
      }
      
      .tour-btn::before {
        content: '';
        position: absolute;
        top: 0;
        left: -100%;
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
        transition: left 0.5s ease;
      }
      
      .tour-btn:hover::before {
        left: 100%;
      }
      
      .tour-btn-skip {
        background: rgba(107, 114, 128, 0.1);
        color: #6b7280;
        border-color: rgba(107, 114, 128, 0.2);
      }
      
      .tour-btn-skip:hover {
        background: rgba(107, 114, 128, 0.15);
        color: #374151;
        transform: translateY(-1px);
      }
      
      .tour-btn-prev {
        background: linear-gradient(135deg, #f3f4f6, #e5e7eb);
        color: #374151;
        border-color: #d1d5db;
      }
      
      .tour-btn-prev:hover {
        background: linear-gradient(135deg, #e5e7eb, #d1d5db);
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
      }
      
      .tour-btn-next, .tour-btn-finish {
        background: linear-gradient(135deg, #10b981, #3b82f6);
        color: white;
        border-color: transparent;
        box-shadow: 0 4px 14px rgba(16, 185, 129, 0.3);
      }
      
      .tour-btn-next:hover, .tour-btn-finish:hover {
        background: linear-gradient(135deg, #059669, #2563eb);
        transform: translateY(-2px);
        box-shadow: 0 6px 20px rgba(16, 185, 129, 0.4);
      }
      
      .tour-highlight {
        position: relative;
        z-index: 10001;
        border-radius: 12px;
        animation: tourPulse 2s infinite;
        transition: all 0.3s ease;
      }
      
      .tour-highlight::after {
        content: '';
        position: absolute;
        top: -4px;
        left: -4px;
        right: -4px;
        bottom: -4px;
        background: linear-gradient(135deg, #10b981, #3b82f6);
        border-radius: 16px;
        z-index: -1;
        opacity: 0.3;
      }
      
      /* Responsive design */
      @media (max-width: 640px) {
        .tour-popup {
          max-width: 90vw;
          min-width: 280px;
          margin: 20px;
        }
        
        .tour-header, .tour-content, .tour-footer {
          padding-left: 20px;
          padding-right: 20px;
        }
        
        .tour-buttons {
          flex-wrap: wrap;
          gap: 8px;
        }
        
        .tour-btn {
          padding: 8px 14px;
          font-size: 13px;
        }
      }
    `;
    document.head.appendChild(styles);
  }

  private removeTourOverlay(): void {
    const overlay = document.querySelector('.tour-overlay');
    if (overlay) {
      overlay.remove();
    }

    // Supprimer les highlights
    document.querySelectorAll('.tour-highlight').forEach(el => {
      el.classList.remove('tour-highlight');
    });
  }

  private completeTour(tourId: string): void {
    this.markTourAsSeen(tourId);
    this.removeTourOverlay();
    this.removeTourStyles();
  }

  private skipTour(tourId: string): void {
    this.markTourAsSeen(tourId);
    this.removeTourOverlay();
    this.removeTourStyles();
  }

  private removeTourStyles(): void {
    const styles = document.getElementById('tour-styles');
    if (styles) {
      styles.remove();
    }
    // Nettoyer les références globales
    delete (window as any).tourService;
  }

  private hasTourBeenSeen(tourId: string): boolean {
    const seen = localStorage.getItem(`ndewa_tour_${tourId}`) === 'completed';
    return seen;
  }

  private markTourAsSeen(tourId: string): void {
    localStorage.setItem(`ndewa_tour_${tourId}`, 'completed');
  }

  // Méthodes publiques pour réinitialiser les tours
  resetTour(tourId: string): void {
    localStorage.removeItem(`ndewa_tour_${tourId}`);
  }

  resetAllTours(): void {
    const keys = Object.keys(localStorage).filter(key => key.startsWith('ndewa_tour_'));
    keys.forEach(key => localStorage.removeItem(key));
  }
}