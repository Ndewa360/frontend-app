import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { currentRouteLang } from '../../route-lang';

@Component({
  selector: 'app-payment-error',
  templateUrl: './payment-error.component.html',
  styleUrls: ['./payment-error.component.scss'],
  standalone: true,
  imports: [RouterLink, TranslatePipe]
})
export class PaymentErrorComponent implements OnInit {
  readonly currentYear = new Date().getFullYear();
  token = '';
  lang = 'fr';
  /**
   * Message précis du serveur, transmis par la navigation (jamais par l'URL :
   * n'importe qui aurait pu y écrire un faux message) ; à défaut, le message
   * général traduit est affiché.
   */
  serverMessage: string | null = null;

  constructor(private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    this.lang = currentRouteLang(this.route);
    this.token = this.route.snapshot.paramMap.get('token') || '';
    this.serverMessage = typeof window !== 'undefined' ? window.history.state?.message ?? null : null;
  }

  /** « session » : la session n'a pas pu être créée, il n'y a pas de page de paiement à rouvrir. */
  get hasPaymentLink(): boolean {
    return !!this.token && this.token !== 'session';
  }

  retryPayment(): void {
    if (this.hasPaymentLink) {
      this.router.navigate(['/', this.lang, 'payment', this.token]);
    } else {
      window.history.back();
    }
  }
}
