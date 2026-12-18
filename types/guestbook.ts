import type { Pagination } from './common';

export interface GuestbookSpecialDate {
  _id?: string;
  title: string;
  date: string;
}

export interface GuestbookPhoto {
  _id?: string;
  location?: string;
  url?: string;
  secure_url?: string;
}

export interface GuestbookLounge {
  _id: string;
  name: string;
}

export interface GuestbookEntry {
  _id: string;
  loungeId: GuestbookLounge;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  birthMonth?: number;
  specialDates?: GuestbookSpecialDate[];
  photo?: GuestbookPhoto;
  createdAt: string;
  updatedAt?: string;
}

export type GuestbookSortOption = 'newest' | 'oldest' | 'name_asc' | 'name_desc';

export const GUESTBOOK_SORT_OPTIONS: ReadonlyArray<{
  value: GuestbookSortOption;
  label: string;
}> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name_asc', label: 'Name (A–Z)' },
  { value: 'name_desc', label: 'Name (Z–A)' },
];

export const DEFAULT_GUESTBOOK_SORT: GuestbookSortOption = 'newest';

export function isGuestbookSortOption(value: unknown): value is GuestbookSortOption {
  return GUESTBOOK_SORT_OPTIONS.some((o) => o.value === value);
}

export interface GuestbookListParams {
  page?: number;
  limit?: number;
  search?: string;
  loungeId?: string;
  sort?: GuestbookSortOption;
}

export interface ExportGuestbookParams {
  search?: string;
  loungeId?: string;
}

export interface GuestbookSummaryItem {
  loungeId: string;
  loungeName: string;
  entryCount: number;
}
