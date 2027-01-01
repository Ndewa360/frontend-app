import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { RoomModel } from 'src/app/shared/store';

export interface UnitDetailsViewState {
  isOpen: boolean;
  selectedRoom: RoomModel | null;
}

@Injectable({
  providedIn: 'root'
})
export class UnitDetailsViewService {
  private viewStateSubject = new BehaviorSubject<UnitDetailsViewState>({
    isOpen: false,
    selectedRoom: null
  });

  public viewState$: Observable<UnitDetailsViewState> = this.viewStateSubject.asObservable();

  openUnitDetails(room: RoomModel): void {
    this.viewStateSubject.next({
      isOpen: true,
      selectedRoom: room
    });
  }

  closeUnitDetails(): void {
    this.viewStateSubject.next({
      isOpen: false,
      selectedRoom: null
    });
  }

  selectRoom(room: RoomModel): void {
    const currentState = this.viewStateSubject.value;
    this.viewStateSubject.next({
      ...currentState,
      selectedRoom: room,
      isOpen: true
    });
  }

  getCurrentState(): UnitDetailsViewState {
    return this.viewStateSubject.value;
  }

  isOpen(): boolean {
    return this.viewStateSubject.value.isOpen;
  }

  getSelectedRoom(): RoomModel | null {
    return this.viewStateSubject.value.selectedRoom;
  }

  /**
   * Met à jour les données de l'unité sélectionnée
   */
  updateSelectedRoom(updatedRoom: RoomModel): void {
    const currentState = this.viewStateSubject.value;
    if (currentState.selectedRoom && currentState.selectedRoom._id === updatedRoom._id) {
      this.viewStateSubject.next({
        ...currentState,
        selectedRoom: updatedRoom
      });
    }
  }

  /**
   * Force la mise à jour de l'unité sélectionnée avec de nouvelles données
   */
  refreshSelectedRoom(room: RoomModel): void {
    const currentState = this.viewStateSubject.value;
    if (currentState.isOpen && currentState.selectedRoom?._id === room._id) {
      this.viewStateSubject.next({
        ...currentState,
        selectedRoom: room
      });
    }
  }
}
