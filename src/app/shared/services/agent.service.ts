import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AgentProfile, AgentStats, AgentStatus } from '../models/agent.model';

@Injectable({
    providedIn: 'root'
})
export class AgentService {
    private readonly apiUrl = `${environment.apiUrl}/agents`;

    constructor(private http: HttpClient) {}

    /** Profil et statistiques de l'agent connecté (GET /agents/me). */
    getMyProfile(): Observable<{ data: { profile: AgentProfile; stats: AgentStats } }> {
        return this.http.get<{ data: { profile: AgentProfile; stats: AgentStats } }>(`${this.apiUrl}/me`);
    }

    // ─── Affichage (tableau de bord agent) ───────────────────────────────

    getStatusColor(status: AgentStatus): string {
        const colors = {
            [AgentStatus.PENDING]: 'warning',
            [AgentStatus.ADMIN_REVIEW]: 'info',
            [AgentStatus.APPROVED]: 'success',
            [AgentStatus.REJECTED]: 'danger',
            [AgentStatus.SUSPENDED]: 'danger'
        };
        return colors[status] || 'secondary';
    }

}