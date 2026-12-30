import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface DonationPledge {
  amount: number;
  name: string;
  email: string;
  message?: string;
}

export interface NewsletterRequest {
  name: string;
  email: string;
  interests?: string[];
}

/**
 * Campagne de financement. Aucun paiement en ligne n'est branché ici : la
 * promesse de don et l'inscription à la newsletter sont transmises à l'équipe
 * par le formulaire de contact, qui recontacte la personne.
 */
@Injectable({
  providedIn: 'root'
})
export class FundraisingService {
  private readonly url = `${environment.apiUrl}/prospection/new-contact`;

  constructor(private http: HttpClient) {}

  sendDonationPledge(pledge: DonationPledge, lang: string): Observable<unknown> {
    return this.http.post(this.url, {
      name: pledge.name,
      email: pledge.email,
      tel: '',
      object: `Promesse de don : ${pledge.amount} FCFA`,
      message: `Montant proposé : ${pledge.amount} FCFA\n\n${pledge.message?.trim() || 'Aucun message.'}`,
      lang
    });
  }

  requestNewsletter(request: NewsletterRequest, lang: string): Observable<unknown> {
    const interests = Array.isArray(request.interests) ? request.interests.join(', ') : '';
    return this.http.post(this.url, {
      name: request.name,
      email: request.email,
      tel: '',
      object: 'Inscription à la newsletter',
      message: `Demande d'inscription à la newsletter.\nCentres d'intérêt : ${interests || 'non précisés'}`,
      lang
    });
  }
}
