import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Store } from '@ngxs/store';
import { PropertyManagerAction, ManagerPermission, MANAGER_PERMISSIONS, PropertyManagerAssignment } from 'src/app/shared/store/property-manager';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { NgFor, NgIf, AsyncPipe } from '@angular/common';

export interface EditPermissionsModalData {
  assignment: PropertyManagerAssignment;
  propertyName: string;
}

@Component({
  selector: 'app-edit-permissions-modal',
  templateUrl: './edit-permissions-modal.component.html',
  styleUrls: ['./edit-permissions-modal.component.scss'],
  standalone: true,
  imports: [
    NgFor,
    NgIf,
    AsyncPipe,
    TranslatePipe
  ]
})
export class EditPermissionsModalComponent implements OnInit {

  readonly allPermissions = MANAGER_PERMISSIONS;

  selectedPermissions: ManagerPermission[] = [];
  loading$ = this.store.select((state: any) => state.propertyManager?.loading);
  hasChanges = false;

  constructor(
    private store: Store,
    private translate: TranslateService,
    public dialogRef: MatDialogRef<EditPermissionsModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: EditPermissionsModalData
  ) {}

  ngOnInit(): void {
    // Initialiser avec les permissions actuelles
    this.selectedPermissions = [...(this.data.assignment.permissions || [])];
  }

  togglePermission(perm: ManagerPermission): void {
    if (perm === 'FULL_ACCESS') {
      this.selectedPermissions = this.selectedPermissions.includes('FULL_ACCESS')
        ? ['VIEW_PROPERTY']
        : ['FULL_ACCESS'];
    } else {
      const idx = this.selectedPermissions.indexOf(perm);
      if (idx > -1) {
        this.selectedPermissions = this.selectedPermissions.filter(p => p !== perm);
      } else {
        this.selectedPermissions = [
          ...this.selectedPermissions.filter(p => p !== 'FULL_ACCESS'),
          perm
        ];
      }
      if (this.selectedPermissions.length === 0) {
        this.selectedPermissions = ['VIEW_PROPERTY'];
      }
    }
    this.hasChanges = true;
  }

  isPermissionSelected(perm: ManagerPermission): boolean {
    return this.selectedPermissions.includes(perm) || this.selectedPermissions.includes('FULL_ACCESS');
  }

  isOriginalPermission(perm: ManagerPermission): boolean {
    return (this.data.assignment.permissions || []).includes(perm);
  }

  isAdded(perm: ManagerPermission): boolean {
    return this.isPermissionSelected(perm) && !this.isOriginalPermission(perm);
  }

  isRemoved(perm: ManagerPermission): boolean {
    return !this.isPermissionSelected(perm) && this.isOriginalPermission(perm);
  }

  getManagerName(): string {
    return this.data.assignment.manager?.name || this.data.assignment.manager?.email || this.data.assignment.manager?.phoneNumber || this.translate.instant('PROPERTY_MANAGERS.MANAGED_PROPERTIES.MANAGER_BADGE');
  }

  getManagerEmail(): string {
    return this.data.assignment.manager?.email || this.data.assignment.manager?.phoneNumber || '';
  }

  getManagerAvatar(): string {
    const name = this.getManagerName();
    return name.charAt(0).toUpperCase();
  }

  /** Droits ajoutés et retirés, en clair. */
  getChangeSummary(): { added: string; removed: string } {
    const original = this.data.assignment.permissions || [];
    const names = (list: ManagerPermission[]) => list.map((p) => this.translate.instant('PROPERTY_MANAGERS.PERMISSIONS.' + p)).join(', ');
    return {
      added: names(this.selectedPermissions.filter(p => !original.includes(p))),
      removed: names(original.filter(p => !this.selectedPermissions.includes(p))),
    };
  }

  submit(): void {
    if (!this.hasChanges || this.selectedPermissions.length === 0) return;
    this.store.dispatch(
      new PropertyManagerAction.UpdatePermissions(
        this.data.assignment._id,
        this.selectedPermissions
      )
    ).subscribe({
      next: () => this.dialogRef.close(true),
      error: () => {}
    });
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
