export type SlotStatus = 'available' | 'limited' | 'full' | 'blocked' | 'closed' | 'past';

export interface SlotAvailability {
  start: string;
  end: string;
  total: number;
  available: number;
  status: SlotStatus;
  bookable: boolean;
}

export interface ResourceAvailability {
  resourceType: string;
  name: string;
  unitCount: number;
  pricePerSlot: number;
  peakPricePerSlot: number | null;
  slots: SlotAvailability[];
}

export interface DayAvailability {
  date: string;
  timezone: string;
  serverTime: string;
  resources: ResourceAvailability[];
}

export interface PublicResource {
  key: string;
  name: string;
  description: string;
  image: string;
  unitCount: number;
  maxPlayers: number;
  pricePerSlot: number;
  peakPricePerSlot: number | null;
}

export interface PublicSettings {
  businessName: string;
  timezone: string;
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  minSlots: number;
  maxSlots: number;
  bookingWindowDays: number;
  holdMinutes: number;
  cancelCutoffMinutes: number;
  peakStart: string | null;
  peakEnd: string | null;
  otpRequiredForBooking: boolean;
}

export type BookingStatus = 'held' | 'confirmed' | 'cancelled' | 'expired' | 'completed' | 'no_show';

export interface GroupSlot {
  slotStart: string;
  slotEnd: string;
  unitNo: number;
  status: BookingStatus;
  price: number;
}

export interface GroupView {
  groupId: string;
  resourceType: string;
  dateKey: string;
  status: BookingStatus | 'partial';
  holdExpiresAt: string | null;
  total: number;
  players: number;
  source: 'online' | 'walk_in' | 'block';
  customer: { name: string; phone: string; email?: string };
  slots: GroupSlot[];
  createdAt: string;
  replay?: boolean;
  serverTime?: string;
}

export interface SlotUpdate {
  resourceType: string;
  slotStart: string;
  total: number;
  available: number;
  status: 'available' | 'limited' | 'full' | 'blocked';
}

export interface HoldRequest {
  resourceType: string;
  date: string;
  slotStarts: string[];
  customer: { name: string; phone: string; email?: string };
  players: number;
  idempotencyKey: string;
}

/* ------------------------------ admin ------------------------------ */

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'staff';
}

export interface BoardCell {
  slotStart: string;
  booking: {
    groupId: string;
    status: BookingStatus;
    source: 'online' | 'walk_in' | 'block';
    customerName: string;
    phone: string;
    players: number;
    holdExpiresAt: string | null;
  } | null;
}

export interface Board {
  date: string;
  serverTime: string;
  slots: Array<{ start: string; end: string }>;
  resources: Array<{
    resourceType: string;
    name: string;
    units: Array<{ unitNo: number; label: string; cells: BoardCell[] }>;
  }>;
}

export interface BookingRow {
  _id: string;
  resourceType: string;
  dateKey: string;
  customer: { name: string; phone: string; email?: string };
  players: number;
  source: 'online' | 'walk_in';
  createdAt: string;
  firstSlot: string;
  lastSlotEnd: string;
  total: number;
  slotCount: number;
  statuses: BookingStatus[];
  units: number[];
}

export interface Paged<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface AdminResource extends PublicResource {
  active: boolean;
  sortOrder: number;
}

export interface AdminSettings extends PublicSettings {
  maxActiveHoldsPerPhone: number;
  bookingBufferMinutes: number;
}

export interface Summary {
  from: string;
  to: string;
  totalRevenue: number;
  totalBookedSlots: number;
  perResource: Array<{
    resourceType: string;
    name: string;
    revenue: number;
    bookedSlots: number;
    capacitySlots: number;
    occupancyPercent: number;
  }>;
  perDay: Array<{ date: string; revenue: number; bookedSlots: number }>;
}

export interface BlockInfo {
  groupId: string;
  resourceType: string;
  reason: string;
  slotStarts: string[];
  units: number[];
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
