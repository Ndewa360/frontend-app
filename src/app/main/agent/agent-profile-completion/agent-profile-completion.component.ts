import { NgClass, NgFor, NgIf } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Store } from '@ngxs/store';
import { lastValueFrom, tap } from 'rxjs';
import { silentHttp } from 'src/app/shared/http/http-error-context';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { UserProfileAction, UserProfileModel, UserProfileState } from 'src/app/shared/store';
import { environment } from 'src/environments/environment';

interface AgentDocument {
  key: 'identity' | 'card' | 'license' | 'logo';
  /** Champ du profil agent et dossier de rangement sur le serveur. */
  field: string;
  storage: string;
  accept: string;
  maxMb: number;
  required?: boolean;
  file?: File;
  /** Document déjà envoyé (profil complété une première fois). */
  url?: string;
  progress?: number;
  error?: string;
}

/** Profil d'agence et pièces justificatives, soumis à la validation de l'administration. */
@Component({
  selector: 'app-agent-profile-completion',
  templateUrl: './agent-profile-completion.component.html',
  standalone: true,
  imports: [NgClass, NgFor, NgIf, ReactiveFormsModule, TranslatePipe],
})
export class AgentProfileCompletionComponent implements OnInit {
  readonly form = this.fb.nonNullable.group({
    businessName: ['', [Validators.required, Validators.minLength(2)]],
    businessAddress: ['', [Validators.required, Validators.minLength(10)]],
    businessDescription: [''],
    verificationType: ['NATIONAL_ID', Validators.required],
    verificationNumber: ['', Validators.required],
  });

  readonly documents: AgentDocument[] = [
    { key: 'identity', field: 'verificationDocumentUrl', storage: 'verification_document', accept: '.pdf,.jpg,.jpeg,.png', maxMb: 5, required: true },
    { key: 'card', field: 'professionalCardUrl', storage: 'professional_card', accept: '.pdf,.jpg,.jpeg,.png', maxMb: 5 },
    { key: 'license', field: 'businessLicenseUrl', storage: 'business_license', accept: '.pdf,.jpg,.jpeg,.png', maxMb: 5 },
    { key: 'logo', field: 'businessLogoUrl', storage: 'business_logo', accept: '.jpg,.jpeg,.png', maxMb: 2 },
  ];

  submitting = false;
  /** Agent déjà validé : seule la présentation de l'agence est modifiable. */
  approved = false;
  error = '';

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private http: HttpClient,
    private store: Store,
    private translate: TranslateService,
    private languageUrl: LanguageUrlService,
  ) {}

  async ngOnInit(): Promise<void> {
    // Adresse et description saisies à l'inscription (onboarding agent).
    const signup = (typeof history !== 'undefined' ? history.state : null) || {};
    this.form.patchValue({ businessAddress: signup.businessAddress || '', businessDescription: signup.businessDescription || '' });
    const user = await this.user().catch(() => null);
    if (!user) return;
    if (!this.form.value.businessName) this.form.patchValue({ businessName: user.businessName || '' });
    await this.prefill(user._id);
  }

  private async user(): Promise<UserProfileModel | null> {
    const read = () => this.store.selectSnapshot(UserProfileState.selectStateUserProfile);
    if (!read()) await lastValueFrom(this.store.dispatch(new UserProfileAction.FetchUserProfile()));
    return read();
  }

  /** Demande refusée ou profil à modifier : reprendre ce qui a déjà été envoyé. */
  private async prefill(userId: string): Promise<void> {
    const response: any = await lastValueFrom(
      this.http.get(`${environment.apiUrl}/agents/${userId}`, { context: silentHttp() }), { defaultValue: null },
    ).catch(() => null);
    const profile = response?.data || response;
    if (!profile?.isProfileCompleted) return;
    this.approved = profile.status === 'APPROVED';
    this.form.patchValue({
      businessName: profile.businessName || this.form.value.businessName,
      businessAddress: profile.businessAddress || '',
      businessDescription: profile.businessDescription || '',
      verificationType: profile.verificationType || 'NATIONAL_ID',
      verificationNumber: profile.verificationNumber || '',
    });
    for (const document of this.documents) document.url = profile[document.field] || undefined;
  }

  get visibleDocuments(): AgentDocument[] {
    return this.approved ? this.documents.filter((d) => d.key === 'logo') : this.documents;
  }

  invalid(field: string): boolean {
    const control = this.form.get(field);
    return !!control && control.invalid && control.touched;
  }

  choose(event: Event, document: AgentDocument): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > document.maxMb * 1024 * 1024) {
      document.error = this.translate.instant('AGENT_PROFILE.FILE_TOO_BIG', { max: document.maxMb });
      return;
    }
    document.error = undefined;
    document.progress = undefined;
    document.file = file;
  }

  async submit(): Promise<void> {
    if (this.submitting) return;
    this.error = '';
    this.form.markAllAsTouched();
    for (const document of this.visibleDocuments) {
      if (document.required && !document.file && !document.url) document.error = this.translate.instant('AGENT_PROFILE.FILE_REQUIRED');
    }
    if (this.form.invalid || this.visibleDocuments.some((d) => d.required && !d.file && !d.url)) {
      this.error = this.translate.instant('AGENT_PROFILE.INCOMPLETE');
      return;
    }

    this.submitting = true;
    try {
      const user = await this.user();
      if (!user) throw new Error();
      // Un document déjà envoyé n'est pas renvoyé quand on réessaie.
      await Promise.all(this.visibleDocuments.filter((d) => d.file).map((d) => this.upload(d, user._id)));
      const urls = Object.fromEntries(this.documents.map((d) => [d.field, d.url || '']));
      await lastValueFrom(this.http.post(`${environment.apiUrl}/agents/${user._id}/complete-profile`, { ...this.form.getRawValue(), ...urls }, { context: silentHttp() }));
      const target = this.approved ? 'dashboard' : 'pending-approval';
      await this.router.navigateByUrl(`/${this.languageUrl.getCurrentLanguage()}/app/agent/${target}`);
    } catch (error) {
      this.error = this.messageOf(error);
    } finally {
      this.submitting = false;
    }
  }

  private async upload(document: AgentDocument, userId: string): Promise<void> {
    const body = new FormData();
    body.append('file', document.file!);
    body.append('contentType', 'for_agent_document');
    body.append('contentID', userId);
    body.append('agentDocumentType', document.storage);
    try {
      const done: any = await lastValueFrom(
        this.http.post<any>(`${environment.apiUrl}/upload/post`, body, { reportProgress: true, observe: 'events', context: silentHttp() }).pipe(
          tap((event) => {
            if (event.type === HttpEventType.UploadProgress && event.total) document.progress = Math.round((event.loaded / event.total) * 100);
          }),
        ),
      );
      const url = done?.body?.data?.fileUrl || done?.body?.data?.generatedUrl;
      if (!url) throw new Error();
      document.url = url;
      document.file = undefined;
    } catch (error) {
      document.error = this.translate.instant('AGENT_PROFILE.UPLOAD_FAILED');
      throw error;
    } finally {
      document.progress = undefined;
    }
  }

  private messageOf(error: unknown): string {
    const message = error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 ? error.error?.message : null;
    return (Array.isArray(message) ? message[0] : message) || this.translate.instant('AGENT_PROFILE.SEND_FAILED');
  }
}
