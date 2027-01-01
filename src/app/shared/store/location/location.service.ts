import { Injectable } from "@angular/core";
import {LeaseTermination, LocationModel } from "./location.model";
import { HttpClient } from "@angular/common/http";
import { Observable, combineLatest, of, } from "rxjs";
import { ApiResultFormat } from "../global";
import { switchMap } from "rxjs/operators";
import { environment } from "src/environments/environment";

@Injectable({
    providedIn:'root'
})
export class LocationService
{
    /**
     * Constructor
     */
    constructor(
        private _httpClient: HttpClient
    )
    {}

    /**
     * Create location
     */
    createLocation(location:LocationModel): Observable<ApiResultFormat<LocationModel>>
    {
        return this._httpClient.post<ApiResultFormat<LocationModel>>(`${environment.apiUrl}/location`, location)
    }

    /**
     * Create assignation with assistant
     */
    createAssignationWithAssistant(assignationConfig:any): Observable<ApiResultFormat<any>>
    {
        return this._httpClient.post<ApiResultFormat<any>>(`${environment.apiUrl}/location/assistant`, assignationConfig)
    }

    /**
     * Update location
     */
    updateLocation(location:LocationModel,id:string): Observable<ApiResultFormat<LocationModel>>
    {
        return this._httpClient.put<ApiResultFormat<LocationModel>>(`${environment.apiUrl}/location/${id}`, location)
    }

    /** Restitution de la caution d'un bail terminé (montants : totaux rendu et conservé). */
    refundCaution(
        locationId: string,
        refund: { refundedAmount: number; retainedAmount?: number; note?: string; refundedAt?: string }
    ): Observable<ApiResultFormat<LocationModel>>
    {
        return this._httpClient.put<ApiResultFormat<LocationModel>>(`${environment.apiUrl}/location/caution-refund/${locationId}`, refund)
    }

    getLocationByLocataireId(locataireID):Observable<ApiResultFormat<LocationModel[]>>
    {
        return this._httpClient.get<ApiResultFormat<LocationModel[]>>(`${environment.apiUrl}/location/locataire/${locataireID}`)

    }

    removeAssignationLocation(locationId: string, termination: LeaseTermination): Observable<ApiResultFormat<LocationModel>>
    {
        return this._httpClient.put<ApiResultFormat<LocationModel>>(`${environment.apiUrl}/location/remove-assignation/${locationId}`, termination);
    }

    cancelScheduledEnd(locationId: string): Observable<ApiResultFormat<LocationModel>>
    {
        return this._httpClient.put<ApiResultFormat<LocationModel>>(`${environment.apiUrl}/location/cancel-scheduled-end/${locationId}`, {});
    }

    getLocations(propertyId:string):Observable<ApiResultFormat<LocationModel[]>>
    {       
        return this._httpClient.get<ApiResultFormat<LocationModel[]>>(`${environment.apiUrl}/location/property/${propertyId}`)
    }
}