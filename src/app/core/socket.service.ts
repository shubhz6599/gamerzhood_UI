import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { io, type Socket } from 'socket.io-client';
import { environment } from '../../environments/environment';
import type { SlotUpdate } from './models';

export type ConnectionStatus = 'idle' | 'connecting' | 'live' | 'offline';

/**
 * Thin signal/stream wrapper around Socket.IO.
 * - remembers what we are watching and re-subscribes after every reconnect
 * - emits `reconnected$` so stores can pull a fresh snapshot (events may have been missed while offline)
 */
@Injectable({ providedIn: 'root' })
export class SocketService {
  readonly status = signal<ConnectionStatus>('idle');
  readonly slotUpdate$ = new Subject<SlotUpdate>();
  readonly holdExpired$ = new Subject<{ groupId: string }>();
  readonly bookingUpdated$ = new Subject<{ groupId: string; status: string }>();
  readonly reconnected$ = new Subject<void>();

  private socket: Socket | null = null;
  private hasConnectedBefore = false;
  private readonly dates = new Set<string>();
  private group: { groupId: string; phone: string } | null = null;

  connect(): void {
    if (this.socket) return;
    this.status.set('connecting');
    const socket = io(environment.socketUrl, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnectionDelay: 800,
      reconnectionDelayMax: 6000,
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.status.set('live');
      for (const d of this.dates) socket.emit('subscribe:date', { date: d });
      if (this.group) socket.emit('subscribe:group', this.group);
      if (this.hasConnectedBefore) this.reconnected$.next();
      this.hasConnectedBefore = true;
    });
    socket.on('disconnect', () => this.status.set('offline'));
    socket.on('connect_error', () => this.status.set('offline'));
    socket.io.on('reconnect_attempt', () => this.status.set('connecting'));

    socket.on('slot:updated', (u: SlotUpdate) => this.slotUpdate$.next(u));
    socket.on('hold:expired', (p: { groupId: string }) => this.holdExpired$.next(p));
    socket.on('booking:updated', (p: { groupId: string; status: string }) => this.bookingUpdated$.next(p));
  }

  watchDate(date: string): void {
    this.connect();
    this.dates.add(date);
    if (this.socket?.connected) this.socket.emit('subscribe:date', { date });
  }

  unwatchDate(date: string): void {
    this.dates.delete(date);
    if (this.socket?.connected) this.socket.emit('unsubscribe:date', { date });
  }

  watchGroup(groupId: string, phone: string): void {
    this.connect();
    this.group = { groupId, phone };
    if (this.socket?.connected) this.socket.emit('subscribe:group', this.group);
  }

  unwatchGroup(): void {
    this.group = null;
  }
}
