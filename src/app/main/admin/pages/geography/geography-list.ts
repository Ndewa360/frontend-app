import { ChangeDetectorRef, DestroyRef, Directive, EventEmitter, inject, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { EMPTY, merge, Observable, Subject } from 'rxjs';
import { catchError, debounceTime, finalize, switchMap } from 'rxjs/operators';
import { trackByFn } from '../../../../shared/utils/track-by.util';
import { AdminAccessService } from '../../services/admin-access.service';
import { AdminGeographyService, GeographyKind, GeographyQuery } from '../../services/admin-geography.service';
import { buildCsv, downloadCsv } from '../../utils/csv-download';
import { serverMessage } from '../../utils/server-message';

interface Row {
  _id: string;
  name: string;
  isActive: boolean;
}

/** Recherche, tri, pagination, activation, suppression et export communs aux trois onglets. */
@Directive()
export abstract class GeographyList<T extends Row> implements OnInit {
  protected readonly api = inject(AdminGeographyService);
  protected readonly toastr = inject(ToastrService);
  protected readonly translate = inject(TranslateService);
  protected readonly cdr = inject(ChangeDetectorRef);
  protected readonly destroyRef = inject(DestroyRef);

  readonly canManage = inject(AdminAccessService).can('geography.manage');
  readonly trackByFn = trackByFn;

  /** Une donnée a changé : la page relit ses chiffres. */
  @Output() changed = new EventEmitter<void>();

  rows: T[] = [];
  total = 0;
  page = 1;
  totalPages = 1;
  loading = true;
  error = '';
  exporting = false;

  search = '';
  status: '' | 'true' | 'false' = '';
  sortBy = 'name';
  sortOrder: 'asc' | 'desc' = 'asc';

  /** Ligne en cours d'enregistrement. */
  busyId = '';
  /** Ligne à supprimer ou à désactiver, avec le message d'erreur du serveur. */
  confirm: { action: 'delete' | 'disable'; row: T } | null = null;
  confirmBusy = false;
  confirmError: string | null = null;

  private readonly typed$ = new Subject<void>();
  private readonly load$ = new Subject<void>();

  protected abstract readonly kind: GeographyKind;
  /** Filtres propres à l'onglet. */
  protected abstract extraFilters(): GeographyQuery;
  /** Cette désactivation touche des données existantes : la confirmer. */
  protected abstract needsConfirmation(row: T): boolean;
  /** Colonnes de l'export : clé de traduction, valeur. */
  protected abstract csvColumns(): Array<[string, (row: T) => unknown]>;

  ngOnInit(): void {
    merge(this.load$, this.typed$.pipe(debounceTime(350)))
      .pipe(
        switchMap(() => {
          this.loading = true;
          this.cdr.markForCheck();
          return this.api.list<T>(this.kind, { ...this.filters(), page: this.page, limit: 20 }).pipe(
            catchError((error) => {
              this.error = serverMessage(error, this.text('LOAD_ERROR'));
              this.loading = false;
              this.cdr.markForCheck();
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        // La dernière ligne de la dernière page vient d'être supprimée.
        if (!result.rows.length && this.page > 1) {
          this.goTo(Math.min(this.page - 1, result.totalPages));
          return;
        }
        this.rows = result.rows;
        this.total = result.total;
        this.totalPages = result.totalPages;
        this.error = '';
        this.loading = false;
        this.cdr.markForCheck();
      });
    this.load$.next();
  }

  /** Relit la liste (et les chiffres de la page si `modified`). */
  reload(modified = false): void {
    this.load$.next();
    if (modified) this.changed.emit();
  }

  onSearch(): void {
    this.page = 1;
    this.typed$.next();
  }

  onFilter(): void {
    this.page = 1;
    this.load$.next();
  }

  goTo(page: number): void {
    this.page = Math.max(1, page);
    this.load$.next();
  }

  sort(field: string): void {
    this.sortOrder = this.sortBy === field && this.sortOrder === 'asc' ? 'desc' : 'asc';
    this.sortBy = field;
    this.onFilter();
  }

  ariaSort(field: string): 'ascending' | 'descending' | 'none' {
    if (this.sortBy !== field) return 'none';
    return this.sortOrder === 'asc' ? 'ascending' : 'descending';
  }

  sortIcon(field: string): string {
    if (this.sortBy !== field) return 'fas fa-sort';
    return this.sortOrder === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
  }

  get hasFilters(): boolean {
    return !!this.search.trim() || !!this.status || Object.values(this.extraFilters()).some(Boolean);
  }

  clearFilters(): void {
    this.search = '';
    this.status = '';
    this.resetExtraFilters();
    this.onFilter();
  }

  protected resetExtraFilters(): void {}

  onToggle(row: T): void {
    if (row.isActive && this.needsConfirmation(row)) {
      this.ask('disable', row);
      return;
    }
    this.busyId = row._id;
    this.api.setActive(this.kind, row._id, !row.isActive).pipe(
      finalize(() => { this.busyId = ''; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => this.done(row.isActive ? 'DISABLED' : 'ENABLED', row),
      error: (error) => this.toastr.error(serverMessage(error, this.text('SAVE_ERROR'))),
    });
  }

  ask(action: 'delete' | 'disable', row: T): void {
    this.confirmError = null;
    this.confirm = { action, row };
  }

  onConfirm(): void {
    if (!this.confirm) return;
    const { action, row } = this.confirm;
    const call: Observable<unknown> = action === 'delete'
      ? this.api.remove(this.kind, row._id)
      : this.api.setActive(this.kind, row._id, false);
    this.confirmBusy = true;
    this.confirmError = null;
    call.pipe(
      finalize(() => { this.confirmBusy = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => {
        this.confirm = null;
        this.done(action === 'delete' ? 'DELETED' : 'DISABLED', row);
      },
      error: (error) => (this.confirmError = serverMessage(error, this.text('SAVE_ERROR'))),
    });
  }

  onExport(): void {
    this.exporting = true;
    this.api.listAll<T>(this.kind, this.filters()).pipe(
      finalize(() => { this.exporting = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (rows) => {
        const columns = this.csvColumns();
        downloadCsv(buildCsv(
          this.text(`FILE.${this.kind}`),
          columns.map(([key]) => this.text(key)),
          rows.map((row) => columns.map(([, value]) => value(row))),
        ));
        this.toastr.success(this.translate.instant('ADMIN.COMMON.EXPORT_DONE'));
      },
      error: (error) => this.toastr.error(serverMessage(error, this.translate.instant('ADMIN.COMMON.EXPORT_FAILED'))),
    });
  }

  protected done(message: string, row: { name: string }): void {
    this.toastr.success(this.text(`TOAST.${message}`, { name: row.name }));
    this.reload(true);
  }

  protected text(key: string, params?: object): string {
    return this.translate.instant(`ADMIN.GEOGRAPHY.${key}`, params);
  }

  protected statusLabel(isActive: boolean): string {
    return this.text(isActive ? 'ACTIVE' : 'INACTIVE');
  }

  protected yesNo(value: boolean): string {
    return this.translate.instant(value ? 'ADMIN.COMMON.YES' : 'ADMIN.COMMON.NO');
  }

  private filters(): GeographyQuery {
    return {
      ...this.extraFilters(),
      search: this.search.trim(),
      isActive: this.status === '' ? undefined : this.status === 'true',
      sortBy: this.sortBy,
      sortOrder: this.sortOrder,
    };
  }
}
