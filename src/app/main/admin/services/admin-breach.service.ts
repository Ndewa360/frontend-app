import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { silentHttp } from '../../../shared/http/http-error-context';

export interface BreachIncident {
  _id: string;
  type: string;
  severity: string;
  description: string;
  affectedDataTypes: string[];
  affectedUsersCount: number;
  detectedAt: string;
  notificationDeadline: string;
  status: string;
  reportedBy: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  authorityNotifiedAt?: string;
  createdAt: string;
}

export interface CreateBreachDto {
  type: string;
  severity: string;
  description: string;
  affectedDataTypes: string[];
  affectedUsersCount: number;
  detectedAt: string;
}

export interface UpdateBreachStatusDto {
  status: string;
  resolutionNotes?: string;
  authorityNotifiedAt?: string;
}

@Injectable()
export class AdminBreachService {
  private base = `${environment.apiUrl}/admin/breach`;

  constructor(private http: HttpClient) {}

  getAll(): Observable<BreachIncident[]> {
    return this.http.get<any>(this.base, { context: silentHttp() }).pipe(map(r => r.data));
  }

  declare(dto: CreateBreachDto): Observable<BreachIncident> {
    return this.http.post<any>(this.base, dto, { context: silentHttp() }).pipe(map(r => r.data));
  }

  updateStatus(id: string, dto: UpdateBreachStatusDto): Observable<BreachIncident> {
    return this.http.patch<any>(`${this.base}/${id}/status`, dto, { context: silentHttp() }).pipe(map(r => r.data));
  }
}
