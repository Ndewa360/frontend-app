import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, EventEmitter, inject, Input, OnInit, Output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe, NgFor, NgIf } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { finalize } from 'rxjs/operators';
import { AdminDialogComponent } from '../../../components/admin-dialog/admin-dialog.component';
import { AdminAccessService } from '../../../services/admin-access.service';
import { AdminCity, AdminCountry, AdminGeographyService } from '../../../services/admin-geography.service';
import { serverMessage } from '../../../utils/server-message';
import { completeCoordinates, toCoordinates } from '../coordinates';

/** Fiche d'une ville, modification, ou saisie manuelle d'une nouvelle ville. */
@Component({
  selector: 'app-city-dialog',
  standalone: true,
  imports: [NgIf, NgFor, DatePipe, DecimalPipe, ReactiveFormsModule, TranslateModule, AdminDialogComponent],
  templateUrl: './city-dialog.component.html',
  styleUrls: ['../geography-dialogs.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CityDialogComponent implements OnInit {
  private readonly api = inject(AdminGeographyService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  /** Absente : création. */
  @Input() city: AdminCity | null = null;
  @Input() editing = false;
  @Input() countries: AdminCountry[] = [];
  @Input() countryId = '';
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<AdminCity>();

  readonly canManage = inject(AdminAccessService).can('geography.manage');
  saving = false;
  error = '';

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    countryId: ['', Validators.required],
    region: [''],
    population: [0, Validators.min(0)],
    timezone: [''],
    latitude: [null as number | null, [Validators.min(-90), Validators.max(90)]],
    longitude: [null as number | null, [Validators.min(-180), Validators.max(180)]],
    isCapital: [false],
    isActive: [true],
  }, { validators: completeCoordinates });

  ngOnInit(): void {
    const c = this.city;
    if (!c) {
      this.form.controls.countryId.setValue(this.countryId || (this.countries.length === 1 ? this.countries[0]._id : ''));
      return;
    }
    this.form.patchValue({
      name: c.name, countryId: c.country?._id || '', region: c.region || '', population: c.population,
      timezone: c.timezone || '', latitude: c.coordinates?.latitude ?? null, longitude: c.coordinates?.longitude ?? null,
      isCapital: c.isCapital, isActive: c.isActive,
    });
    // Le serveur refuse de déplacer une ville où des biens sont situés.
    if (c.propertyCount > 0) this.form.controls.countryId.disable();
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { latitude, longitude, isActive, timezone, population, name, ...rest } = this.form.getRawValue();
    const body = {
      ...rest,
      name: name.trim(),
      population: population || 0,
      ...(timezone.trim() ? { timezone: timezone.trim() } : {}),
      ...toCoordinates(latitude, longitude),
    };
    this.saving = true;
    this.error = '';
    // L'activation d'une ville existante passe par le bouton de la liste, qui vérifie le pays.
    const call = this.city
      ? this.api.update<AdminCity>('cities', this.city._id, body)
      : this.api.create<AdminCity>('cities', { ...body, isActive });
    call.pipe(
      finalize(() => { this.saving = false; this.cdr.markForCheck(); }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (city) => this.saved.emit(city),
      error: (error) => (this.error = serverMessage(error, this.translate.instant('ADMIN.GEOGRAPHY.SAVE_ERROR'))),
    });
  }
}
