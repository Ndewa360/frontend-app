import { lastValueFrom } from 'rxjs';
import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { LanguageUrlService } from 'src/app/shared/services/language-url.service';
import { Store } from '@ngxs/store';
import { UserProfileState } from 'src/app/shared/store/user-profile/user-profile.state';
import { environment } from 'src/environments/environment';
import { NgIf, DatePipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-pending-approval',
  templateUrl: './pending-approval.component.html',
  styleUrls: ['./pending-approval.component.scss'],
  standalone: true,
  imports: [NgIf, DatePipe, RouterLink, TranslatePipe]
})
export class PendingApprovalComponent implements OnInit {
  agentProfile: any = null;
  isLoading = true;

  constructor(
    private http: HttpClient,
    private store: Store,
    private languageUrl: LanguageUrlService,
  ) {}

  get rejected(): boolean { return this.agentProfile?.status === 'REJECTED'; }
  get lang(): string { return this.languageUrl.getCurrentLanguage(); }

  ngOnInit(): void {
    this.loadAgentProfile();
  }

  async loadAgentProfile(): Promise<void> {
    const user = this.store.selectSnapshot(UserProfileState.selectStateUserProfile);
    
    try {
      const response: any = await lastValueFrom(this.http.get(`${environment.apiUrl}/agents/${user._id}`), { defaultValue: undefined });
      this.agentProfile = response.data || response;
    } catch (error) {
    } finally {
      this.isLoading = false;
    }
  }
}