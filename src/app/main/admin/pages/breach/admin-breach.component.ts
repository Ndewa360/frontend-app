import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { Subject, interval } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';

import { AdminDialogComponent } from '../../components/admin-dialog/admin-dialog.component';
import { AdminAccessService } from '../../services/admin-access.service';
import { AdminBreachService, BreachIncident, UpdateBreachStatusDto } from '../../services/admin-breach.service';
import { serverMessage } from '../../utils/server-message';
import { trackByFn } from '../../../../shared/utils/track-by.util';

/** Étapes d'un incident, dans l'ordre (le serveur refuse un retour en arrière). */
const STATUSES = ['detected', 'investigating', 'notified', 'resolved'];

/** Valeur d'un champ « datetime-local » : heure de l'appareil, pas l'heure UTC. */
function toLocalInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/**
 * Registre des violations de données : déclaration, compte à rebours légal de
 * 72 h pour prévenir l'autorité, suivi jusqu'à la résolution.
 */
@Component({
  selector: 'app-admin-breach',
  templateUrl: './admin-breach.component.html',
  styleUrls: ['./admin-breach.component.scss'],
  standalone: true,
  imports: [NgIf, NgFor, FormsModule, DatePipe, DecimalPipe, TranslateModule, AdminDialogComponent]
})
export class AdminBreachComponent implements OnInit, OnDestroy {
  trackByFn = trackByFn;
  private destroy$ = new Subject<void>();

  readonly types = ['unauthorized_access', 'data_leak', 'bulk_export', 'ransomware', 'accidental_exposure', 'other'];
  readonly severities = ['low', 'medium', 'high', 'critical'];
  readonly statuses = STATUSES;

  /** Tous les incidents ; le filtre s'applique à l'écran pour que l'alerte des 72 h reste complète. */
  private all: BreachIncident[] = [];
  incidents: BreachIncident[] = [];
  /** Autorité pas encore notifiée, du plus urgent au moins urgent. */
  pending: BreachIncident[] = [];

  filterStatus = '';
  isLoading = false;
  loadFailed = false;
  isSaving = false;
  /** Rafraîchie chaque minute pour le compte à rebours. */
  now = Date.now();

  showDeclare = false;
  form = this.emptyForm();

  selected: BreachIncident | null = null;
  update = { status: '', resolutionNotes: '', authorityNotifiedAt: '' };

  constructor(
    private breach: AdminBreachService,
    private access: AdminAccessService,
    private toastr: ToastrService,
    private translate: TranslateService
  ) {}

  get canManage(): boolean {
    return this.access.can('breach.manage');
  }

  /** Dernière date acceptée dans les formulaires. */
  get maxDate(): string {
    return toLocalInput(new Date(this.now));
  }

  ngOnInit(): void {
    this.load();
    interval(60_000).pipe(takeUntil(this.destroy$)).subscribe(() => (this.now = Date.now()));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  load(): void {
    this.isLoading = true;
    this.loadFailed = false;
    this.breach.getAll()
      .pipe(finalize(() => (this.isLoading = false)), takeUntil(this.destroy$))
      .subscribe({
        next: (incidents) => this.setIncidents(incidents || []),
        error: () => (this.loadFailed = true)
      });
  }

  applyFilter(): void {
    this.incidents = this.filterStatus ? this.all.filter((i) => i.status === this.filterStatus) : this.all;
  }

  // ── Déclaration ───────────────────────────────────────────────────────────

  openDeclare(): void {
    this.form = this.emptyForm();
    this.showDeclare = true;
  }

  get canDeclare(): boolean {
    const f = this.form;
    return !!f.type && !!f.severity && !!f.description.trim() && !!f.detectedAt && Number(f.affectedUsersCount) >= 0;
  }

  declare(): void {
    if (!this.canDeclare || this.isSaving) return;
    const { dataTypes, detectedAt, affectedUsersCount, description, type, severity } = this.form;
    this.isSaving = true;
    this.breach.declare({
      type,
      severity,
      description: description.trim(),
      affectedUsersCount: Number(affectedUsersCount) || 0,
      affectedDataTypes: dataTypes.split(',').map((s) => s.trim()).filter(Boolean),
      detectedAt: new Date(detectedAt).toISOString()
    }).pipe(finalize(() => (this.isSaving = false)), takeUntil(this.destroy$)).subscribe({
      next: (incident) => {
        this.setIncidents([incident, ...this.all]);
        this.showDeclare = false;
        this.toastr.success(this.translate.instant('ADMIN.BREACH.DECLARED'));
      },
      // La fenêtre reste ouverte : rien de ce qui a été saisi n'est perdu.
      error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('ADMIN.BREACH.DECLARE_ERROR')))
    });
  }

  // ── Suivi ─────────────────────────────────────────────────────────────────

  open(incident: BreachIncident): void {
    this.selected = incident;
    this.update = {
      status: incident.status,
      resolutionNotes: incident.resolutionNotes || '',
      authorityNotifiedAt: incident.authorityNotifiedAt ? toLocalInput(new Date(incident.authorityNotifiedAt)) : ''
    };
  }

  /** Étapes possibles : l'étape actuelle et les suivantes. */
  nextStatuses(incident: BreachIncident): string[] {
    return STATUSES.slice(Math.max(0, STATUSES.indexOf(incident.status)));
  }

  get asksNotification(): boolean {
    return this.update.status === 'notified' || this.update.status === 'resolved';
  }

  get canUpdate(): boolean {
    return !!this.update.status && (this.update.status !== 'notified' || !!this.update.authorityNotifiedAt);
  }

  onStatusChange(): void {
    if (this.update.status === 'notified' && !this.update.authorityNotifiedAt) this.update.authorityNotifiedAt = this.maxDate;
  }

  save(): void {
    if (!this.selected || !this.canUpdate || this.isSaving) return;
    const dto: UpdateBreachStatusDto = { status: this.update.status };
    const notes = this.update.resolutionNotes.trim();
    if (this.update.status === 'resolved' && notes) dto.resolutionNotes = notes;
    if (this.asksNotification && this.update.authorityNotifiedAt) dto.authorityNotifiedAt = new Date(this.update.authorityNotifiedAt).toISOString();
    this.isSaving = true;
    this.breach.updateStatus(this.selected._id, dto)
      .pipe(finalize(() => (this.isSaving = false)), takeUntil(this.destroy$))
      .subscribe({
        next: (updated) => {
          this.setIncidents(this.all.map((i) => (i._id === updated._id ? updated : i)));
          this.selected = null;
          this.toastr.success(this.translate.instant('ADMIN.BREACH.UPDATED'));
        },
        error: (e) => this.toastr.error(serverMessage(e, this.translate.instant('ADMIN.BREACH.UPDATE_ERROR')))
      });
  }

  // ── Délai de 72 h ─────────────────────────────────────────────────────────

  /** Heures restantes (arrondi inférieur, jamais négatif). */
  hoursLeft(incident: BreachIncident): number {
    return Math.max(0, Math.floor((new Date(incident.notificationDeadline).getTime() - this.now) / 3600_000));
  }

  isOverdue(incident: BreachIncident): boolean {
    return this.needsNotification(incident) && new Date(incident.notificationDeadline).getTime() < this.now;
  }

  needsNotification(incident: BreachIncident): boolean {
    return !incident.authorityNotifiedAt && incident.status !== 'notified' && incident.status !== 'resolved';
  }

  deadlineClass(incident: BreachIncident): string {
    if (!this.needsNotification(incident)) return 'adm-pill';
    return `adm-pill ${this.isOverdue(incident) ? 'adm-pill--danger' : this.hoursLeft(incident) < 24 ? 'adm-pill--warning' : 'adm-pill--info'}`;
  }

  severityClass(severity: string): string {
    return `adm-pill ${severity === 'critical' || severity === 'high' ? 'adm-pill--danger' : severity === 'medium' ? 'adm-pill--warning' : 'adm-pill--info'}`;
  }

  statusClass(status: string): string {
    const classes: Record<string, string> = { detected: '--danger', investigating: '--warning', notified: '--info', resolved: '--success' };
    return `adm-pill ${classes[status] ? 'adm-pill' + classes[status] : ''}`;
  }

  private setIncidents(incidents: BreachIncident[]): void {
    this.all = incidents;
    this.pending = incidents
      .filter((i) => this.needsNotification(i))
      .sort((a, b) => new Date(a.notificationDeadline).getTime() - new Date(b.notificationDeadline).getTime());
    this.applyFilter();
  }

  private emptyForm() {
    return { type: '', severity: '', description: '', dataTypes: '', affectedUsersCount: 0, detectedAt: toLocalInput(new Date()) };
  }
}
