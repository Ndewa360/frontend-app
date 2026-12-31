import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgFor, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ToastrService } from 'ngx-toastr';
import { finalize } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../components/admin-dialog/admin-dialog.component';
import { AdminCountry, AdminGeographyService } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';

/** Import des villes les plus peuplées d'un pays depuis GeoNames. */
@Component({
  selector: 'app-city-import-dialog',
  standalone: true,
  imports: [NgIf, NgFor, FormsModule, TranslateModule, AdminDialogComponent],
  templateUrl: './city-import-dialog.component.html',
  styleUrls: ['../geography-dialogs.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityImportDialogComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly toastr = inject(ToastrService);
  private readonly destroyRef = inject(DestroyRef);

  @Input() countries: AdminCountry[] = [];
  @Input() countryId = '';
  @Output() closed = new EventEmitter<void>();
  @Output() imported = new EventEmitter<void>();

  readonly counts = [20, 50, 100, 200, 500];
  count = 50;
  activate = true;
  saving = false;
  error = '';

  ngOnInit(): void {
    this.onCountry();
  }

  get country(): AdminCountry | undefined {
    return this.countries.find((c) => c._id === this.countryId);
  }

  onCountry(): void {
    this.activate = !!this.country?.isActive;
  }

  save(): void {
    if (!this.countryId) return;
    this.saving = true;
    this.error = '';
    this.api.importCities(this.countryId, this.count, this.activate).pipe(
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ country, imported, already }) => {
        const key = imported ? 'IMPORT.DONE' : 'IMPORT.NOTHING';
        this.toastr[imported ? 'success' : 'info'](this.translate.instant(`ADMIN.GEOGRAPHY.${key}`, { country, imported, already }));
        this.imported.emit();
      },
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.CITY_SEARCH.ERROR'))),
    });
  }
}
