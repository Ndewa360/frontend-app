import { Component, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Observable } from 'rxjs';
import { takeUntil, filter, take, switchMap } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { MatDialog } from '@angular/material/dialog';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import {
  ContractTemplateModel,
  ContractTemplateType,
  ContractTemplateStatus,
  ContractTemplateAction,
  ContractTemplateState
} from '../../../shared/store/contract-templates';
import { ContractTemplateService } from '../../../shared/services/contract-template.service';
import { DuplicateTemplateModalComponent } from '../components/duplicate-template-modal/duplicate-template-modal.component';
import { DeleteConfirmationModalComponent } from '../components/delete-confirmation-modal/delete-confirmation-modal.component';
import { LanguageUrlService } from '../../../shared/services/language-url.service';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ExtendedModule } from '@angular/flex-layout/extended';
import { NgIf, NgClass, AsyncPipe, DatePipe } from '@angular/common';

@Component({
  selector: 'app-contract-template-view',
  templateUrl: './contract-template-view.component.html',
  styleUrls: ['./contract-template-view.component.scss'],
  standalone: true,
  imports: [NgIf, NgClass, ExtendedModule, AsyncPipe, DatePipe, TranslatePipe]
})
export class ContractTemplateViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // Observables du store
  template$: Observable<ContractTemplateModel | null>;
  loading$: Observable<boolean>;
  
  // État local
  templateId: string = '';
  content: SafeHtml | string = '';
  iframeContent: SafeHtml = '';
  isLoadingContent = false;
  isDefaultTemplate = false;
  loadingError: string | null = null;

  // Énumérations pour le template
  ContractTemplateType = ContractTemplateType;
  ContractTemplateStatus = ContractTemplateStatus;

  constructor(
    private translate: TranslateService,
    private route: ActivatedRoute,
    private router: Router,
    private store: Store,
    private dialog: MatDialog,
    private contractTemplateService: ContractTemplateService,
    private sanitizer: DomSanitizer,
    private languageUrlService: LanguageUrlService
  ) {
    // Initialiser les observables
    this.template$ = this.store.select(ContractTemplateState.selectStateCurrentTemplate);
    this.loading$ = this.store.select(ContractTemplateState.selectStateLoadingTemplate);
  }

  ngOnInit(): void {
    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      if (params['id']) {
        this.templateId = params['id'];
        this.loadTemplate(params['id']);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Charger le modèle et son contenu
   */
  loadTemplate(templateId: string): void {
    this.isDefaultTemplate = templateId === 'default';
    this.loadingError = null;

    if (this.isDefaultTemplate) {
      this.store.dispatch(new ContractTemplateAction.LoadDefaultTemplate());
    } else {
      this.store.dispatch(new ContractTemplateAction.FetchTemplate(templateId));
    }

    // Charger le contenu dès que le template est disponible dans le store
    // (évite le setTimeout arbitraire)
    this.template$.pipe(
      filter(t => t !== null),
      take(1),
      takeUntil(this.destroy$),
      switchMap(() => {
        this.isLoadingContent = true;
        this.loadingError = null;
        return this.contractTemplateService.getTemplateContent(templateId);
      })
    ).subscribe({
      next: (response) => {
        const html = response.content || '<p>Aucun contenu disponible</p>';
        this.content = this.sanitizer.bypassSecurityTrustHtml(html);
        this.iframeContent = this.buildIframeContent(html);
        this.isLoadingContent = false;
      },
      error: (error) => {
        this.loadingError = this.translate.instant('APP_ERRORS.TEMPLATE_CONTENT_LOAD');
        this.content = `<p>${this.translate.instant('CONTRACT_EDITOR.CONTENT_ERROR')}</p>`;
        this.iframeContent = this.sanitizer.bypassSecurityTrustHtml(`<p>${this.translate.instant('CONTRACT_EDITOR.CONTENT_ERROR')}</p>`);
        this.isLoadingContent = false;
      }
    });
  }

  /**
   * Charger le contenu du modèle (méthode conservée pour compatibilité)
   */
  loadContent(templateId: string): void {
    this.isLoadingContent = true;
    this.loadingError = null;

    this.contractTemplateService.getTemplateContent(templateId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const html = response.content || '<p>Aucun contenu disponible</p>';
          this.content = this.sanitizer.bypassSecurityTrustHtml(html);
          this.iframeContent = this.buildIframeContent(html);
          this.isLoadingContent = false;
        },
        error: (error) => {
          this.loadingError = this.translate.instant('APP_ERRORS.TEMPLATE_CONTENT_LOAD');
          this.content = `<p>${this.translate.instant('CONTRACT_EDITOR.CONTENT_ERROR')}</p>`;
          this.iframeContent = this.sanitizer.bypassSecurityTrustHtml(`<p>${this.translate.instant('CONTRACT_EDITOR.CONTENT_ERROR')}</p>`);
          this.isLoadingContent = false;
        }
      });
  }

  /**
   * Construit le HTML complet pour l'iframe en préservant les styles du template.
   * Si le HTML reçu est déjà un document complet (<!DOCTYPE html>), on l'utilise tel quel.
   * Sinon on l'enveloppe dans un document minimal.
   */
  private buildIframeContent(html: string): SafeHtml {
    const isFullDocument = /<!DOCTYPE|<html/i.test(html);
    const fullHtml = isFullDocument
      ? html
      : `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><style>body{margin:0;padding:20px;font-family:sans-serif;}</style></head><body>${html}</body></html>`;
    return this.sanitizer.bypassSecurityTrustHtml(fullHtml);
  }

  /**
   * Modifier le modèle
   */
  editTemplate(): void {
    this.template$.pipe(take(1)).subscribe(template => {
      if (template && !template.isSystemDefault) {
        const currentLang = this.languageUrlService.getCurrentLanguage();
        this.router.navigate([`/${currentLang}/app/contract-templates/edit`, template._id]);
      }
    });
  }

  /**
   * Dupliquer le modèle
   */
  duplicateTemplate(): void {
    this.template$.pipe(
      takeUntil(this.destroy$),
      take(1)
    ).subscribe(template => {
      if (template) {
        const dialogRef = this.dialog.open(DuplicateTemplateModalComponent, {
          width: '600px',
          maxWidth: '90vw',
          data: { template },
          disableClose: true,
          panelClass: 'custom-dialog-container'
        });

        dialogRef.afterClosed().subscribe(result => {
          if (result?.success && result?.newTemplate) {
            const currentLang = this.languageUrlService.getCurrentLanguage();
            this.router.navigate([`/${currentLang}/app/contract-templates/edit`, result.newTemplate._id]);
          } else if (result?.success) {
            this.store.select(ContractTemplateState.selectStateCurrentTemplate).pipe(
              takeUntil(this.destroy$),
              filter((newTemplate: ContractTemplateModel | null) =>
                newTemplate && newTemplate._id !== template._id)
            ).subscribe((newTemplate: ContractTemplateModel | null) => {
              if (newTemplate) {
                const currentLang = this.languageUrlService.getCurrentLanguage();
                this.router.navigate([`/${currentLang}/app/contract-templates/edit`, newTemplate._id]);
              } else {
                const currentLang = this.languageUrlService.getCurrentLanguage();
                this.router.navigate([`/${currentLang}/app/contract-templates/list`]);
              }
            });
          }
        });
      }
    });
  }

  /**
   * Retour à la liste
   */
  goBack(): void {
    const currentLang = this.languageUrlService.getCurrentLanguage();
    this.router.navigate([`/${currentLang}/app/contract-templates`]);
  }

  /**
   * Obtenir l'icône selon le type
   */
  getTypeIcon(type: ContractTemplateType): string {
    switch (type) {
    case ContractTemplateType.DEFAULT:
      return 'fas fa-file-contract';
    case ContractTemplateType.CUSTOM:
      return 'fas fa-file-edit';
    case ContractTemplateType.DUPLICATED:
      return 'fas fa-copy';
    default:
      return 'fas fa-file';
    }
  }

  /**
   * Obtenir le libellé du type
   */
  getTypeLabel(type: ContractTemplateType): string {
    switch (type) {
    case ContractTemplateType.DEFAULT:
      return this.translate.instant('CONTRACT_EDITOR.DEFAULT');
    case ContractTemplateType.CUSTOM:
      return this.translate.instant('CONTRACT_EDITOR.CUSTOM');
    case ContractTemplateType.DUPLICATED:
      return this.translate.instant('CONTRACT_EDITOR.DUPLICATED');
    default:
      return this.translate.instant('CONTRACT_EDITOR.UNKNOWN');
    }
  }

  /**
   * Obtenir le libellé du statut
   */
  getStatusLabel(status: ContractTemplateStatus): string {
    switch (status) {
    case ContractTemplateStatus.ACTIVE:
      return this.translate.instant('CONTRACT_EDITOR.ACTIVE');
    case ContractTemplateStatus.INACTIVE:
      return this.translate.instant('CONTRACT_EDITOR.INACTIVE');
    case ContractTemplateStatus.ARCHIVED:
      return this.translate.instant('CONTRACT_EDITOR.ARCHIVED');
    default:
      return this.translate.instant('CONTRACT_EDITOR.UNKNOWN');
    }
  }

  /**
   * Convertir les variables personnalisées en tableau
   */
  getVariablesArray(customVariables: { [key: string]: string }): Array<{key: string, value: string}> {
    if (!customVariables) return [];
    return Object.entries(customVariables).map(([key, value]) => ({ key, value }));
  }

  /**
   * Formater la taille du fichier
   */
  formatFileSize(bytes: number): string {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))  } ${  sizes[i]}`;
  }

  /**
   * Imprimer le template
   */
  printTemplate(): void {
    window.print();
  }

  /**
   * Obtenir le label du type de template
   */
  getTemplateTypeLabel(type: string): string {
    const labels: { [key: string]: string } = {
      'DEFAULT': this.translate.instant('CONTRACT_EDITOR.DEFAULT'),
      'CUSTOM': this.translate.instant('CONTRACT_EDITOR.CUSTOM'),
      'SYSTEM': this.translate.instant('CONTRACT_EDITOR.SYSTEM')
    };
    return labels[type] || type;
  }



  /**
   * Exporter en PDF
   */
  exportPDF(): void {
    this.printTemplate();
  }

  /**
   * Supprimer le template
   */
  deleteTemplate(): void {
    this.template$.pipe(take(1), takeUntil(this.destroy$)).subscribe(template => {
      if (!template || template.isSystemDefault) return;

      const dialogRef = this.dialog.open(DeleteConfirmationModalComponent, {
        width: '500px',
        maxWidth: '90vw',
        data: {
          title: this.translate.instant('CONTRACT_EDITOR.DELETE_THE_TEMPLATE'),
          message: this.translate.instant('CONTRACT_EDITOR.ARE_YOU_SURE_YOU_WANT_TO', { p0: template.name }),
          warning: this.translate.instant('CONTRACT_EDITOR.THIS_ACTION_CANNOT_BE_UNDONE_THE'),
          confirmText: 'Supprimer',
          cancelText: 'Annuler'
        },
        disableClose: true,
        panelClass: ['custom-dialog-container', 'delete-confirmation-dialog'],
        hasBackdrop: true,
        backdropClass: 'delete-confirmation-backdrop'
      });

      dialogRef.afterClosed().subscribe(result => {
        if (result === true) {
          // Dispatch la suppression et rediriger immédiatement
          // Le store retire le template de la liste sans attendre
          this.store.dispatch(new ContractTemplateAction.DeleteTemplate(template._id)).subscribe({
            next: () => {
              const currentLang = this.languageUrlService.getCurrentLanguage();
              this.router.navigate([`/${currentLang}/app/contract-templates`]);
            },
            error: () => {
              // L'erreur est déjà affichée via toastr dans le state
            }
          });
        }
      });
    });
  }
}
