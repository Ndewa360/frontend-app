import { Injectable } from "@angular/core";
import { CityModel } from "./city.model";
import { HttpClient } from "@angular/common/http";
import { Observable } from "rxjs";
import { ApiResultFormat } from "../global";
import { map } from "rxjs/operators";
import { environment } from "src/environments/environment";

@Injectable({
    providedIn:'root'
})
export class CityService
{
    /**
     * Constructor
     */
    constructor(
        private _httpClient: HttpClient
    )
    {}

    /**
     * Create city
     */
    createCity(city:CityModel): Observable<ApiResultFormat<CityModel>>
    {
        return this._httpClient.post<ApiResultFormat<CityModel>>(`${environment.apiUrl}/localisation/city`, city)
    }

    getCity(cityId):Observable<ApiResultFormat<CityModel>>
    {
        return this._httpClient.get<ApiResultFormat<CityModel>>(`${environment.apiUrl}/localisation/city/${cityId}`)
    }

    /**
     * Get cities by country
     */
    getCitiesByCountry(countryId: string): Observable<ApiResultFormat<CityModel[]>>
    {
        return this._httpClient.get<ApiResultFormat<CityModel[]>>(`${environment.apiUrl}/localisation/city/country/${countryId}`)
    }

    /** Villes de tous les pays ouverts, chacune avec son pays (celles du Cameroun seulement étaient proposées). */
    getAllCities(): Observable<ApiResultFormat<CityModel[]>>
    {
        return this._httpClient.get<any>(`${environment.apiUrl}/localisation/country`).pipe(
            map((response) => ({
                statusCode: 200,
                message: 'List of cities',
                data: (response?.data || []).flatMap(({ cities, ...country }: any) => (cities || []).map((city: any) => ({ ...city, country }))),
            }) as ApiResultFormat<CityModel[]>)
        );
    }
}
