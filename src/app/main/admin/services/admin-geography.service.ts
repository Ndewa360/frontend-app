import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { EMPTY, Observable } from 'rxjs';
import { expand, map, reduce } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import { silentHttp } from '../../../shared/http/http-error-context';

export type Continent = 'Africa' | 'Americas' | 'Asia' | 'Europe' | 'Oceania';
export const CONTINENTS: readonly Continent[] = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania'];

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface AdminCountry {
  _id: string;
  name: string;
  code: string;
  iso3?: string;
  flag?: string;
  continent?: string;
  region?: string;
  capital?: string;
  currency?: string;
  currencyName?: string;
  currencySymbol?: string;
  phoneCode?: string;
  timezone?: string;
  languages: string[];
  population: number;
  area: number;
  coordinates?: Coordinates;
  isActive: boolean;
  cityCount: number;
  propertyCount: number;
  userCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCity {
  _id: string;
  name: string;
  country: { _id: string; name: string; code: string; flag?: string; isActive: boolean } | null;
  region?: string;
  population: number;
  coordinates?: Coordinates;
  timezone?: string;
  isCapital: boolean;
  isActive: boolean;
  propertyCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCurrency {
  _id: string;
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  symbolPosition: 'before' | 'after';
  isActive: boolean;
  isDefault: boolean;
  countryCount: number;
  /** Valeur du jour d'une unité en francs CFA ; null si le taux est inconnu. */
  valueInXaf: number | null;
}

export interface GeographyStats {
  countries: { total: number; active: number; inactive: number; withProperties: number };
  cities: { total: number; active: number; inactive: number; withProperties: number };
  currencies: { total: number; active: number; inactive: number; defaultCurrency: string };
}

/** Pays du service externe, avec son état dans l'application. */
export interface CatalogCountry {
  iso2: string;
  iso3: string;
  name: string;
  nameEn: string;
  continent: Continent;
  region: string;
  capital: string;
  currency: { code: string; name: string; symbol: string; decimals: number };
  languages: string[];
  timezone: string;
  phoneCode: string;
  latitude: number;
  longitude: number;
  population: number;
  area: number;
  flag: string;
  status: 'available' | 'active' | 'inactive';
}

export interface CountryCatalog {
  countries: CatalogCountry[];
  source: string;
  updatedAt: string;
  stale: boolean;
}

export interface GeonamesCity {
  geonameId: number;
  name: string;
  region: string;
  latitude: number;
  longitude: number;
  timezone: string;
  population: number;
  elevation: number;
  isCapital: boolean;
  added: boolean;
}

export interface GeographyQuery {
  search?: string;
  isActive?: boolean;
  continent?: string;
  currency?: string;
  countryId?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  totalPages: number;
}

export type GeographyKind = 'countries' | 'cities' | 'currencies';

/** Plus grande page acceptée par le serveur. */
const MAX_LIMIT = 500;

@Injectable({ providedIn: 'root' })
export class AdminGeographyService {
  private readonly url = `${environment.apiUrl}/admin/geography`;

  constructor(private http: HttpClient) {}

  stats(): Observable<GeographyStats> {
    return this.http.get<any>(`${this.url}/stats`, { context: silentHttp() }).pipe(map((r) => r.data));
  }

  list<T>(kind: GeographyKind, query: GeographyQuery = {}): Observable<Page<T>> {
    return this.http.get<any>(`${this.url}/${kind}`, { params: this.params(query), context: silentHttp() }).pipe(
      map((r) => ({
        rows: r.data ?? [],
        total: r.meta?.total ?? 0,
        page: r.meta?.page ?? 1,
        totalPages: r.meta?.totalPages ?? 1,
      })),
    );
  }

  /** Toutes les lignes qui correspondent aux filtres (export, listes de choix). */
  listAll<T>(kind: GeographyKind, query: GeographyQuery = {}): Observable<T[]> {
    const page = (n: number) => this.list<T>(kind, { ...query, page: n, limit: MAX_LIMIT });
    return page(1).pipe(
      expand((p) => (p.page < p.totalPages ? page(p.page + 1) : EMPTY)),
      reduce((rows, p) => rows.concat(p.rows), [] as T[]),
    );
  }

  create<T>(kind: 'cities' | 'currencies', body: object): Observable<T> {
    return this.http.post<any>(`${this.url}/${kind}`, body, { context: silentHttp() }).pipe(map((r) => r.data));
  }

  update<T>(kind: GeographyKind, id: string, body: object): Observable<T> {
    return this.http.put<any>(`${this.url}/${kind}/${id}`, body, { context: silentHttp() }).pipe(map((r) => r.data));
  }

  remove(kind: GeographyKind, id: string): Observable<void> {
    return this.http.delete<any>(`${this.url}/${kind}/${id}`, { context: silentHttp() }).pipe(map(() => undefined));
  }

  setActive(kind: GeographyKind, id: string, isActive: boolean): Observable<unknown> {
    return kind === 'currencies'
      ? this.update(kind, id, { isActive })
      : this.http.patch(`${this.url}/${kind}/${id}/toggle`, { isActive }, { context: silentHttp() });
  }

  setDefaultCurrency(id: string): Observable<unknown> {
    return this.http.patch(`${this.url}/currencies/${id}/set-default`, {}, { context: silentHttp() });
  }

  /** Pays du service externe. */
  catalog(): Observable<CountryCatalog> {
    return this.http.get<any>(`${this.url}/catalog`, { context: silentHttp() }).pipe(map((r) => ({ countries: r.data ?? [], ...r.meta })));
  }

  addCountries(codes: string[]): Observable<{ added: string[]; already: string[] }> {
    return this.http.post<any>(`${this.url}/countries`, { codes }, { context: silentHttp() }).pipe(map((r) => r.data));
  }

  countryUsage(id: string): Observable<{ properties: number; cities: number }> {
    return this.http.get<any>(`${this.url}/countries/${id}/usage`, { context: silentHttp() }).pipe(map((r) => r.data));
  }

  /** Recherche GeoNames ; sans nom, les villes les plus peuplées du pays. */
  searchGeonames(countryId: string, name: string, startRow = 0, maxRows = 20): Observable<{ cities: GeonamesCity[]; total: number }> {
    return this.http.get<any>(`${this.url}/geonames`, { params: this.params({ countryId, name, startRow, maxRows }), context: silentHttp() }).pipe(
      map((r) => ({ cities: r.data ?? [], total: r.meta?.total ?? 0 })),
    );
  }

  importCities(countryId: string, count: number, activate: boolean): Observable<{ country: string; imported: number; already: number }> {
    return this.http.post<any>(`${this.url}/countries/${countryId}/import-cities`, { count, activate }, { context: silentHttp() }).pipe(map((r) => r.data));
  }

  private params(query: object): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return params;
  }
}
