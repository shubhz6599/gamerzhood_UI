import { HttpClient, HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { SILENT, SKIP_LOADER } from './http.interceptor';
import type {
  AdminResource,
  AdminSettings,
  AdminUser,
  Board,
  BlockInfo,
  BookingRow,
  BookingStatus,
  DayAvailability,
  GroupView,
  HoldRequest,
  Paged,
  PublicResource,
  PublicSettings,
  Summary,
} from './models';

type Query = Record<string, string | number | undefined | null>;
interface Envelope<T> {
  success: true;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  private params(q?: Query): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(q ?? {})) if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
    return p;
  }
  private get<T>(path: string, q?: Query, opts: { headers?: HttpHeaders; background?: boolean } = {}): Observable<T> {
    const context = new HttpContext().set(SKIP_LOADER, !!opts.background).set(SILENT, !!opts.background);
    return this.http
      .get<Envelope<T>>(`${this.base}${path}`, { params: this.params(q), headers: opts.headers, context })
      .pipe(map((r) => r.data));
  }
  private post<T>(path: string, body: unknown = {}, headers?: HttpHeaders): Observable<T> {
    return this.http.post<Envelope<T>>(`${this.base}${path}`, body, { headers }).pipe(map((r) => r.data));
  }
  private patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<Envelope<T>>(`${this.base}${path}`, body).pipe(map((r) => r.data));
  }
  private delete<T>(path: string): Observable<T> {
    return this.http.delete<Envelope<T>>(`${this.base}${path}`).pipe(map((r) => r.data));
  }

  /* ------------------------------ public ------------------------------ */
  resources = () => this.get<PublicResource[]>('/resources');
  settings = () => this.get<PublicSettings>('/settings/public');
  availability = (date: string, resourceType?: string, background = false) =>
    this.get<DayAvailability>('/availability', { date, resourceType }, { background });
  snapshot = (date: string, background = true) => this.get<DayAvailability>('/availability/snapshot', { date }, { background });

  requestOtp = (phone: string) => this.post<{ expiresInSeconds: number; devCode?: string }>('/otp/request', { phone });
  verifyOtp = (phone: string, code: string) =>
    this.post<{ otpToken: string; expiresInSeconds: number }>('/otp/verify', { phone, code });

  hold = (req: HoldRequest, otpToken?: string | null) =>
    this.post<GroupView>('/bookings/hold', req, otpToken ? new HttpHeaders({ 'x-otp-token': otpToken }) : undefined);
  getBooking = (groupId: string, phone: string) => this.get<GroupView>(`/bookings/${groupId}`, { phone });
  confirm = (groupId: string, phone: string) => this.post<GroupView>(`/bookings/${groupId}/confirm`, { phone });
  cancel = (groupId: string, phone: string) => this.post<GroupView>(`/bookings/${groupId}/cancel`, { phone });
  myBookings = (otpToken: string, scope: 'upcoming' | 'past') =>
    this.get<GroupView[]>('/my-bookings', { scope }, { headers: new HttpHeaders({ 'x-otp-token': otpToken }) });

  /* ------------------------------ auth ------------------------------ */
  login = (email: string, password: string) =>
    this.post<{ user: AdminUser; accessToken: string; expiresInSeconds: number }>('/auth/login', { email, password });
  logout = () => this.post<{ loggedOut: boolean }>('/auth/logout');
  me = () => this.get<{ user: AdminUser }>('/auth/me', undefined, { background: true });

  /* ------------------------------ admin ------------------------------ */
  board = (date: string, background = false) => this.get<Board>('/admin/board', { date }, { background });
  adminBookings = (q: Query) => this.get<Paged<BookingRow>>('/admin/bookings', q);
  adminBooking = (groupId: string) => this.get<GroupView>(`/admin/bookings/${groupId}`);
  walkIn = (body: unknown) => this.post<GroupView>('/admin/bookings/walk-in', body);
  adminCancel = (groupId: string) => this.post<GroupView>(`/admin/bookings/${groupId}/cancel`);
  setOutcome = (groupId: string, status: Extract<BookingStatus, 'completed' | 'no_show'>) =>
    this.patch<GroupView>(`/admin/bookings/${groupId}/status`, { status });
  blocks = (date: string) => this.get<BlockInfo[]>('/admin/blocks', { date });
  block = (body: unknown) =>
    this.post<{ groupId: string; blocked: number; skipped: Array<{ slotStart: string; unitNo: number }> }>('/admin/blocks', body);
  unblock = (groupId: string) => this.delete<{ released: number }>(`/admin/blocks/${groupId}`);
  adminResources = () => this.get<AdminResource[]>('/admin/resources');
  patchResource = (key: string, patch: unknown) => this.patch<AdminResource>(`/admin/resources/${key}`, patch);
  adminSettings = () => this.get<AdminSettings>('/admin/settings');
  patchSettings = (patch: unknown) => this.patch<AdminSettings>('/admin/settings', patch);
  summary = (from: string, to: string) => this.get<Summary>('/admin/reports/summary', { from, to });
}
