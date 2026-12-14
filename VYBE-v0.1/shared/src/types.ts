import type { CategoryId, CollectionId } from './catalog';

export interface StampDesign {
  seed?: number;
  shape?: StampShape;
  glyph?: StampGlyph;
  mode?: 'line' | 'solid';
}
export type StampShape = 'circle' | 'ticket' | 'frame' | 'hexagon' | 'record' | 'scallop' | 'oval';
export type StampGlyph = 'waves' | 'film' | 'brush' | 'mountain' | 'vinyl' | 'needle' | 'star';

/** Fila de la vista public.event_feed */
export interface EventFeed {
  id: string;
  city_id: string;
  category_id: CategoryId;
  category_name: string;
  category_color: string;
  title: string;
  summary: string | null;
  description: string | null;
  cover_url: string | null;
  starts_at: string;
  ends_at: string | null;
  price_info: string | null;
  ticket_url: string | null;
  extra_info: string | null;
  status: 'draft' | 'published' | 'cancelled' | 'archived';
  is_featured: boolean;
  venue_id: string | null;
  venue_name: string | null;
  address: string | null;
  neighborhood: string | null;
  lat: number;
  lng: number;
  stamp_id: string | null;
  collection_id: CollectionId | null;
  stamp_design: StampDesign | null;
  stamp_label: string | null;
  stamp_date: string | null;
  stamp_place: string | null;
  stamp_image_url: string | null;
  images: { url: string; caption: string | null }[];
  timezone: string;
}

export interface Profile {
  id: string;
  public_id: string;
  display_name: string;
  avatar_url: string | null;
  home_location: string | null;
  home_lat: number | null;
  home_lng: number | null;
  city_id: string;
  preferences: Preferences;
  created_at: string;
}
export interface Preferences {
  notify_stamps: boolean;
  notify_favorites: boolean;
  reminder_minutes: number;
}

export interface Stamp {
  id: string;
  event_id: string;
  collection_id: CollectionId;
  label: string;
  stamp_date: string;
  place_label: string | null;
  design: StampDesign;
  image_url: string | null;
}

export interface UserStamp {
  stamp_id: string;
  unlocked_at: string;
  placed: boolean;
}

export interface Placement {
  stamp_id: string;
  collection_id: CollectionId;
  page: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  z: number;
}

export type RedeemResult =
  | { ok: true; result: 'ok'; event_id: string; stamp_id: string; collection_id: CollectionId; label: string; stamp_date: string; place: string | null; design: StampDesign; category_id: CategoryId; image_url: string | null }
  | { ok: false; result: 'invalid_code' | 'already' | 'not_available' | 'too_early' | 'too_late' | 'too_far' | 'location_required' | 'rate_limited'; event_id?: string; opens_at?: string; closes_at?: string; distance_m?: number };
