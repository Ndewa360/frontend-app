import { isPlatformBrowser, NgIf } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { AfterViewInit, Component, ElementRef, EventEmitter, Inject, Input, OnDestroy, OnInit, Output, PLATFORM_ID, ViewChild } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, Subject } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import { CodeSent, PhoneAuthApiService } from '../../services/phone-auth/phone-auth.service';

const CODE_LENGTH = 6;

/** Saisie du code à six chiffres reçu par WhatsApp, avec renvoi après un délai. */
@Component({
  selector: 'app-phone-code',
  standalone: true,
  imports: [NgIf, TranslatePipe],
  templateUrl: './phone-code.component.html',
  styleUrls: ['./phone-code.component.scss'],
})
export class PhoneCodeComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) phone!: string;
  /** Réponse du premier envoi, fait par l'écran appelant. */
  @Input({ required: true }) sent!: CodeSent;
  @Input({ required: true }) resend!: () => Observable<CodeSent>;
  @Input({ required: true }) verify!: (code: string) => Observable<unknown>;
  /** L'appelant termine l'opération (création du compte…). */
  @Input() busy = false;
  @Output() verified = new EventEmitter<any>();
  @Output() cancelled = new EventEmitter<void>();

  @ViewChild('input') input?: ElementRef<HTMLInputElement>;

  code = '';
  error = '';
  checking = false;
  sending = false;
  wait = 0;

  private timer?: ReturnType<typeof setInterval>;
  private readonly destroy$ = new Subject<void>();

  constructor(private api: PhoneAuthApiService, @Inject(PLATFORM_ID) private platformId: object) {}

  ngOnInit(): void {
    this.countdown(this.sent?.resendIn ?? 60);
  }

  ngAfterViewInit(): void {
    this.input?.nativeElement.focus();
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
    this.destroy$.next();
    this.destroy$.complete();
  }

  get complete(): boolean { return this.code.length === CODE_LENGTH; }

  onInput(event: Event): void {
    const field = event.target as HTMLInputElement;
    const code = field.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    field.value = code;
    if (code === this.code) return;
    this.code = code;
    this.error = '';
    // Six chiffres : la vérification part d'elle-même.
    if (this.complete) this.submit();
  }

  submit(): void {
    if (!this.complete || this.checking || this.busy) return;
    this.checking = true;
    this.error = '';
    this.verify(this.code).pipe(takeUntil(this.destroy$), finalize(() => (this.checking = false))).subscribe({
      next: (result) => this.verified.emit(result),
      error: (error: HttpErrorResponse) => {
        this.error = this.api.errorText(error);
        this.code = '';
        if (this.input) {
          this.input.nativeElement.value = '';
          this.input.nativeElement.focus();
        }
      },
    });
  }

  sendAgain(): void {
    if (this.wait || this.sending) return;
    this.sending = true;
    this.error = '';
    this.resend().pipe(takeUntil(this.destroy$), finalize(() => (this.sending = false))).subscribe({
      next: (sent) => this.countdown(sent.resendIn),
      error: (error: HttpErrorResponse) => {
        this.error = this.api.errorText(error);
        this.countdown(Number(error?.error?.retryIn) || 0);
      },
    });
  }

  private countdown(seconds: number): void {
    clearInterval(this.timer);
    this.wait = Math.max(0, Math.ceil(seconds));
    if (!this.wait || !isPlatformBrowser(this.platformId)) return;
    // Heure de fin plutôt qu'un décompte : juste même si l'onglet a été mis en veille.
    const end = Date.now() + this.wait * 1000;
    this.timer = setInterval(() => {
      this.wait = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (!this.wait) clearInterval(this.timer);
    }, 1000);
  }
}
