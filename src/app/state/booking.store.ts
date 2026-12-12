import { DestroyRef, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { EMPTY, catchError, firstValueFrom, pipe, switchMap, tap } from 'rxjs';
import { ApiService } from '../core/api.service';
import {
  ApiError,
  type DayAvailability,
  type GroupView,
  type PublicResource,
  type PublicSettings,
  type ResourceAvailability,
  type SlotAvailability,
  type SlotUpdate,
} from '../core/models';
import { maskPhone, normalizeIndianPhone } from '../core/phone';
import { SocketService } from '../core/socket.service';
import { safeSession } from '../core/storage';
import { dateRange, hmToMinutes, minutesOfDayIST, todayKey } from '../core/time';
import { ToastService } from '../core/toast.service';

export type Step = 1 | 2 | 3 | 4 | 5;

export interface CustomerForm {
  name: string;
  phone: string;
  email: string;
  players: number;
}

interface BookingState {
  resources: PublicResource[];
  settings: PublicSettings | null;
  ready: boolean;
  date: string;
  resourceKey: string | null;
  availability: DayAvailability | null;
  loadingAvailability: boolean;
  availabilityError: string | null;
  selected: string[];
  idemKey: string | null;
  customer: CustomerForm;
  otpToken: string | null;
  otpPhone: string | null;
  otpSent: boolean;
  hold: GroupView | null;
  serverOffsetMs: number;
  step: Step;
  submitting: boolean;
  confirmed: GroupView | null;
  flashing: string[];
}

const HOLD_KEY = 'gh_hold';
const OTP_KEY = 'gh_otp';

const initialState: BookingState = {
  resources: [],
  settings: null,
  ready: false,
  date: todayKey(),
  resourceKey: null,
  availability: null,
  loadingAvailability: false,
  availabilityError: null,
  selected: [],
  idemKey: null,
  customer: { name: '', phone: '', email: '', players: 1 },
  otpToken: null,
  otpPhone: null,
  otpSent: false,
  hold: null,
  serverOffsetMs: 0,
  step: 1,
  submitting: false,
  confirmed: null,
  flashing: [],
};

export function priceFor(
  resource: Pick<PublicResource, 'pricePerSlot' | 'peakPricePerSlot'> | null | undefined,
  slotStart: string,
  settings: PublicSettings | null,
): number {
  if (!resource) return 0;
  if (resource.peakPricePerSlot == null || !settings?.peakStart || !settings.peakEnd) return resource.pricePerSlot;
  const m = minutesOfDayIST(slotStart);
  const peak = m >= hmToMinutes(settings.peakStart) && m < hmToMinutes(settings.peakEnd);
  return peak ? resource.peakPricePerSlot : resource.pricePerSlot;
}

const isBookable = (available: number, status: string) => available > 0 && status !== 'past' && status !== 'closed';

export const BookingStore = signalStore(
  { providedIn: 'root' },
  withState<BookingState>(initialState),

  withComputed((s) => {
    const resource = computed<ResourceAvailability | null>(
      () => s.availability()?.resources.find((r) => r.resourceType === s.resourceKey()) ?? null,
    );
    const slots = computed<SlotAvailability[]>(() => resource()?.slots ?? []);
    const selectedSlots = computed(() => slots().filter((x) => s.selected().includes(x.start)));
    const resourceInfo = computed(() => s.resources().find((r) => r.key === s.resourceKey()) ?? null);
    const estimate = computed(() =>
      selectedSlots().reduce((sum, sl) => sum + priceFor(resourceInfo(), sl.start, s.settings()), 0),
    );
    const dates = computed(() => dateRange(todayKey(), (s.settings()?.bookingWindowDays ?? 14) + 1));
    const phoneNormalized = computed(() => normalizeIndianPhone(s.customer().phone));
    const otpOk = computed(() => {
      if (!s.settings()?.otpRequiredForBooking) return true;
      return !!s.otpToken() && !!phoneNormalized() && s.otpPhone() === phoneNormalized();
    });
    const detailsValid = computed(
      () => s.customer().name.trim().length >= 2 && !!phoneNormalized() && s.customer().players >= 1,
    );
    return { resource, slots, selectedSlots, resourceInfo, estimate, dates, phoneNormalized, otpOk, detailsValid };
  }),

  withMethods((store) => {
    const api = inject(ApiService);
    const socket = inject(SocketService);
    const toast = inject(ToastService);

    const reportError = (e: unknown, fallback: string) => {
      const err = e as ApiError;
      // Network / 5xx problems were already toasted by the HTTP interceptor.
      if (err instanceof ApiError && (err.status === 0 || err.status >= 500)) return;
      toast.error(err instanceof ApiError ? err.message : fallback);
    };

    const clearHoldStorage = () => safeSession.remove(HOLD_KEY);

    const loadAvailability = rxMethod<{ date: string; background: boolean }>(
      pipe(
        tap(({ background }) => {
          if (!background) patchState(store, { loadingAvailability: true, availabilityError: null });
        }),
        // switchMap: if the player clicks another date, the older request is cancelled, so late answers can never overwrite fresh data.
        switchMap(({ date, background }) =>
          api.snapshot(date, background).pipe(
            tap((a) => {
              const bookable = new Set(
                a.resources.find((r) => r.resourceType === store.resourceKey())?.slots.filter((x) => x.bookable).map((x) => x.start),
              );
              patchState(store, {
                availability: a,
                loadingAvailability: false,
                serverOffsetMs: Date.parse(a.serverTime) - Date.now(),
                // Drop selections that stopped being bookable while we were away, unless they belong to our own hold.
                selected: store.hold() ? store.selected() : store.selected().filter((x) => bookable.has(x)),
              });
            }),
            catchError((e: unknown) => {
              patchState(store, {
                loadingAvailability: false,
                availabilityError: e instanceof ApiError ? e.message : 'Could not load slots',
              });
              return EMPTY;
            }),
          ),
        ),
      ),
    );

    const handleHoldExpired = () => {
      if (!store.hold()) return;
      clearHoldStorage();
      socket.unwatchGroup();
      patchState(store, { hold: null, selected: [], idemKey: null, step: 2 });
      toast.warning('Your hold expired and the slots were released. Please pick them again.');
      loadAvailability({ date: store.date(), background: true });
    };

    return {
      loadAvailability,
      handleHoldExpired,

      async init(): Promise<void> {
        if (store.ready()) return;
        try {
          const [resources, settings] = await Promise.all([firstValueFrom(api.resources()), firstValueFrom(api.settings())]);
          patchState(store, {
            resources,
            settings,
            ready: true,
            resourceKey: store.resourceKey() ?? resources[0]?.key ?? null,
          });
        } catch (e) {
          reportError(e, 'Could not load the store. Please refresh.');
          return;
        }
        const saved = safeSession.get<{ token: string; phone: string }>(OTP_KEY);
        if (saved) patchState(store, { otpToken: saved.token, otpPhone: saved.phone });

        socket.watchDate(store.date());
        loadAvailability({ date: store.date(), background: false });
        await this.restoreHold();
      },

      /** After a refresh: put the player back into their running hold (server is the source of truth). */
      async restoreHold(): Promise<void> {
        const saved = safeSession.get<{ groupId: string; phone: string }>(HOLD_KEY);
        if (!saved) return;
        try {
          const view = await firstValueFrom(api.getBooking(saved.groupId, saved.phone));
          const live = view.status === 'held' && view.holdExpiresAt && Date.parse(view.holdExpiresAt) > Date.now();
          if (!live) {
            clearHoldStorage();
            return;
          }
          this.setDate(view.dateKey, false);
          patchState(store, {
            hold: view,
            resourceKey: view.resourceType,
            selected: view.slots.map((x) => x.slotStart),
            customer: { ...store.customer(), name: view.customer.name, phone: view.customer.phone, email: view.customer.email ?? '', players: view.players },
            step: 4,
            serverOffsetMs: view.serverTime ? Date.parse(view.serverTime) - Date.now() : store.serverOffsetMs(),
          });
          socket.watchGroup(view.groupId, view.customer.phone);
          toast.info('We restored your held slots. Finish before the timer ends.');
        } catch {
          clearHoldStorage();
        }
      },

      setDate(date: string, reload = true): void {
        if (date === store.date() && store.availability()) return;
        socket.unwatchDate(store.date());
        patchState(store, { date, selected: [], idemKey: null, availability: reload ? store.availability() : null });
        socket.watchDate(date);
        if (reload) loadAvailability({ date, background: false });
      },

      refresh(background = true): void {
        loadAvailability({ date: store.date(), background });
      },

      selectResource(key: string): void {
        if (store.hold()) return;
        patchState(store, {
          resourceKey: key,
          selected: [],
          idemKey: null,
          customer: { ...store.customer(), players: 1 },
        });
      },

      /** Keeps the selection one consecutive block, capped at the shop's max slots. */
      toggleSlot(start: string): void {
        if (store.hold()) return;
        const all = store.slots();
        const idx = all.findIndex((x) => x.start === start);
        const slot = all[idx];
        if (!slot || !slot.bookable) return;

        const sel = store.selected();
        const max = store.settings()?.maxSlots ?? 4;
        const sorted = sel.map((x) => all.findIndex((y) => y.start === x)).sort((a, b) => a - b);

        let next: string[];
        if (sel.includes(start)) {
          // Clicking inside the block shortens it from that slot onward.
          next = sorted.filter((i) => i < idx).map((i) => all[i]!.start);
        } else if (sorted.length === 0) {
          next = [start];
        } else if (idx === sorted[sorted.length - 1]! + 1 || idx === sorted[0]! - 1) {
          if (sorted.length >= max) {
            toast.info(`You can book up to ${max} slots in a row.`);
            return;
          }
          next = [...sorted, idx].sort((a, b) => a - b).map((i) => all[i]!.start);
        } else {
          next = [start]; // not adjacent: start a new block
        }
        patchState(store, { selected: next, idemKey: null });
      },

      setCustomer(patch: Partial<CustomerForm>): void {
        patchState(store, { customer: { ...store.customer(), ...patch }, idemKey: null });
      },

      goToStep(step: Step): void {
        if (store.hold() && step < 4) return;
        patchState(store, { step });
      },

      /* ------------------------------ realtime ------------------------------ */

      applySlotUpdate(u: SlotUpdate): void {
        const a = store.availability();
        if (!a) return;
        patchState(store, {
          availability: {
            ...a,
            resources: a.resources.map((r) =>
              r.resourceType !== u.resourceType
                ? r
                : {
                    ...r,
                    slots: r.slots.map((sl) => {
                      if (sl.start !== u.slotStart) return sl;
                      const keepStatus = sl.status === 'past' || sl.status === 'closed';
                      const status = keepStatus ? sl.status : u.status;
                      return { ...sl, available: u.available, total: u.total, status, bookable: isBookable(u.available, status) };
                    }),
                  },
            ),
          },
        });

        const key = `${u.resourceType}|${u.slotStart}`;
        patchState(store, { flashing: [...store.flashing(), key] });
        setTimeout(() => patchState(store, { flashing: store.flashing().filter((k) => k !== key) }), 1600);

        // Someone else took a slot we had selected (and we have not secured it with a hold yet).
        if (!store.hold() && u.resourceType === store.resourceKey() && u.available === 0 && store.selected().includes(u.slotStart)) {
          patchState(store, { selected: store.selected().filter((x) => x !== u.slotStart), idemKey: null });
          toast.warning('Someone just grabbed one of your selected slots. Please choose another.');
        }
      },

      /* ------------------------------ OTP ------------------------------ */

      async requestOtp(): Promise<boolean> {
        const phone = store.phoneNormalized();
        if (!phone) return false;
        try {
          const res = await firstValueFrom(api.requestOtp(phone));
          patchState(store, { otpSent: true });
          toast.success(res.devCode ? `Dev code: ${res.devCode}` : `Code sent to ${maskPhone(phone)}`, 'Code sent');
          return true;
        } catch (e) {
          reportError(e, 'Could not send the code');
          return false;
        }
      },

      async verifyOtp(code: string): Promise<boolean> {
        const phone = store.phoneNormalized();
        if (!phone) return false;
        try {
          const res = await firstValueFrom(api.verifyOtp(phone, code));
          patchState(store, { otpToken: res.otpToken, otpPhone: phone });
          safeSession.set(OTP_KEY, { token: res.otpToken, phone });
          toast.success('Phone verified');
          return true;
        } catch (e) {
          reportError(e, 'Incorrect code');
          return false;
        }
      },

      /* ------------------------------ hold / confirm / cancel ------------------------------ */

      async createHold(): Promise<boolean> {
        if (store.submitting() || store.hold()) return false;
        const resource = store.resource();
        const phone = store.phoneNormalized();
        const sel = store.selectedSlots();
        if (!resource || !phone || sel.length === 0 || !store.detailsValid()) return false;
        if (!store.otpOk()) {
          toast.warning('Please verify your phone number first.');
          return false;
        }

        // One key per distinct payload: a double click / retry replays the same booking instead of making a second one.
        const idempotencyKey = store.idemKey() ?? crypto.randomUUID();
        patchState(store, { submitting: true, idemKey: idempotencyKey });
        try {
          const c = store.customer();
          const view = await firstValueFrom(
            api.hold(
              {
                resourceType: resource.resourceType,
                date: store.date(),
                slotStarts: sel.map((x) => x.start),
                customer: { name: c.name.trim(), phone, ...(c.email.trim() ? { email: c.email.trim() } : {}) },
                players: c.players,
                idempotencyKey,
              },
              store.otpToken(),
            ),
          );
          patchState(store, {
            hold: view,
            step: 4,
            serverOffsetMs: view.serverTime ? Date.parse(view.serverTime) - Date.now() : store.serverOffsetMs(),
          });
          safeSession.set(HOLD_KEY, { groupId: view.groupId, phone });
          socket.watchGroup(view.groupId, phone);
          return true;
        } catch (e) {
          const err = e as ApiError;
          if (err instanceof ApiError && err.code === 'SLOT_UNAVAILABLE') {
            const gone = new Set((err.details as { slots?: string[] } | undefined)?.slots ?? []);
            patchState(store, { selected: store.selected().filter((x) => !gone.has(x)), idemKey: null, step: 2 });
            toast.error('Too slow! Someone just booked that slot. Pick another one.');
            loadAvailability({ date: store.date(), background: true });
          } else if (err instanceof ApiError && (err.code === 'OTP_REQUIRED' || err.code === 'OTP_TOKEN_INVALID')) {
            patchState(store, { otpToken: null, otpPhone: null });
            safeSession.remove(OTP_KEY);
            toast.warning('Please verify your phone number again.');
          } else {
            reportError(e, 'Could not hold the slots');
          }
          return false;
        } finally {
          patchState(store, { submitting: false });
        }
      },

      async confirmBooking(): Promise<boolean> {
        const hold = store.hold();
        if (!hold || store.submitting()) return false;
        patchState(store, { submitting: true });
        try {
          const view = await firstValueFrom(api.confirm(hold.groupId, hold.customer.phone));
          clearHoldStorage();
          socket.unwatchGroup();
          patchState(store, { confirmed: view, hold: null, step: 5, selected: [], idemKey: null });
          toast.success('Your session is booked. See you at Gamerzhood!', 'Booking confirmed');
          return true;
        } catch (e) {
          if (e instanceof ApiError && e.code === 'HOLD_EXPIRED') handleHoldExpired();
          else reportError(e, 'Could not confirm the booking');
          return false;
        } finally {
          patchState(store, { submitting: false });
        }
      },

      async cancelHold(): Promise<void> {
        const hold = store.hold();
        if (!hold) return;
        try {
          await firstValueFrom(api.cancel(hold.groupId, hold.customer.phone));
        } catch (e) {
          reportError(e, 'Could not release the hold');
        }
        clearHoldStorage();
        socket.unwatchGroup();
        patchState(store, { hold: null, selected: [], idemKey: null, step: 2 });
        loadAvailability({ date: store.date(), background: true });
      },

      async cancelConfirmed(): Promise<void> {
        const c = store.confirmed();
        if (!c) return;
        try {
          const view = await firstValueFrom(api.cancel(c.groupId, c.customer.phone));
          patchState(store, { confirmed: view });
          toast.info('Booking cancelled.');
        } catch (e) {
          reportError(e, 'Could not cancel');
        }
      },

      newBooking(): void {
        patchState(store, { confirmed: null, hold: null, selected: [], idemKey: null, step: 1 });
        loadAvailability({ date: store.date(), background: false });
      },
    };
  }),

  withHooks({
    onInit(store) {
      const socket = inject(SocketService);
      const destroyRef = inject(DestroyRef);
      socket.slotUpdate$.pipe(takeUntilDestroyed(destroyRef)).subscribe((u) => store.applySlotUpdate(u));
      socket.holdExpired$.pipe(takeUntilDestroyed(destroyRef)).subscribe(({ groupId }) => {
        if (store.hold()?.groupId === groupId) store.handleHoldExpired();
      });
      // After a connection drop we may have missed events: pull a fresh snapshot and re-verify our hold.
      socket.reconnected$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
        if (!store.ready()) return;
        store.refresh(true);
        const hold = store.hold();
        if (hold && hold.holdExpiresAt && Date.parse(hold.holdExpiresAt) < Date.now() + store.serverOffsetMs()) store.handleHoldExpired();
      });
    },
  }),
);
