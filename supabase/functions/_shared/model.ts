export type Search = {
  origins: string[]; destinations: string[]; depart: string; back?: string;
  adults: number; children: number; infants: number;
  cabin: 'economy'|'premium'|'business'|'first'; flex: number;
}
export type Category = 'flight'|'transfer'|'purchase'|'club'|'shopping'|'redemption'|'balance'|'partner'
export type Tier = {
  club?: string; level?: string; bank?: string; bonusBps: number
}
export type Offer = {
  title: string; category: Category; source: string; url?: string;
  kind: 'announcement'|'quote'|'coupon'|'editorial'|'alert';
  freshness: 'manual'|'cached'|'announced'|'live_observed'|'stale';
  observedAt: string; startsAt?: string; expiresAt?: string; details?: string;
  origin?: string; destination?: string; region?: string; depart?: string; back?: string;
  airline?: string; seller?: string; cabin?: Search['cabin'];
  adults?: number; children?: number; infants?: number; seats?: number;
  departureTime?: string; arrivalTime?: string; duration?: number; stops?: number; bags?: number;
  segments?: string[]; complete?: boolean;
  unit?: 'total'|'per_person'|'from'|'unknown'; currency?: string;
  price?: number; fees?: number; feesIncluded?: boolean; extras?: number; points?: number;
  fx?: {rateMicros:number;at:string;source:string};
  program?: string; partner?: string; bonusBps?: number; tiers?: Tier[];
  requiresRegistration?: boolean; excluded?: string[]; min?: number; multiple?: number; cap?: number; usedBonus?: number;
  ratioIn?: number; ratioOut?: number; creditAt?: string; validMonths?: number;
  code?: string; review?: boolean;
}
export type AlertRule = {
  name: string; category?: Category; origin?: string; destination?: string; region?:string;
  program?: string; partner?: string; maxPrice?: number; maxPoints?: number; minBonusBps?: number;
  minSeats?: number; maxPerThousand?: number; from?:string; to?:string; tripId?:string;
  mode:'immediate'|'digest'|'off'; telegram:boolean; quietFrom?:number; quietTo?:number;
}
