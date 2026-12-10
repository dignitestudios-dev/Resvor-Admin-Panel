// TypeScript interfaces and types for Resvor Plan Management

export type PlanType = 'subscription' | 'venue_membership';

export type PlanRole = 'user' | 'lounge_manager';

export interface SubscriptionLimitations {
  campaignsPerBillingPeriod?: number | null;
  recipientsPerCampaign?: number | null;
  campaignChannels?: string[];
  [key: string]: unknown;
}

export interface BasePlan {
  _id: string;
  key: string;
  label: string;
  displayPrice: number;
  currency: string;
  interfaces?: string[];
  isActive: boolean;
  sortOrder: number;
  planType: PlanType;
  createdAt?: string;
  updatedAt?: string;
}

export interface SubscriptionPlan extends BasePlan {
  planType: 'subscription';
  durationDays: number;
  features: string[];
  allowedRoles: string[];
  trialDays?: number;
  limitations?: SubscriptionLimitations;
}

export interface VenueAddress {
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

/** Venue document as returned by the API (nested under a plan-venue link). */
export interface Venue {
  _id: string;
  key?: string;
  name: string;
  address?: Partial<VenueAddress>;
  categories?: string[];
  isActive?: boolean;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Plan <-> venue link as returned in `GET /admin/plans/venue_membership/:id`
 * under `data.venues`. Benefits are plan-specific and live on the link;
 * name/address/categories live on the nested `venue` document.
 */
export interface PlanVenueLink {
  _id: string;
  planId: string;
  venueId: string;
  benefits?: string[];
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  venue?: Venue | null;
}

/** Flattened view model used by the admin UI (built from a PlanVenueLink). */
export interface PlanVenue {
  /** Venue document ID — used as `:venueId` in PATCH/DELETE routes. */
  _id: string;
  /** Plan-venue link document ID. */
  linkId: string;
  key?: string;
  name: string;
  address?: Partial<VenueAddress>;
  categories?: string[];
  benefits?: string[];
  isActive: boolean;
  sortOrder?: number;
  updatedAt?: string;
}

export interface VenueMembershipPlan extends BasePlan {
  planType: 'venue_membership';
  description: string;
  billingInterval: string;
  isPriceProvisional?: boolean;
  stripePriceId?: string;
  stripeProductId?: string;
  venues?: PlanVenueLink[];
}

export type Plan = SubscriptionPlan | VenueMembershipPlan;

export interface PriceMigrationSummary {
  matched: number;
  migrated: number;
  alreadyMigrated: number;
  noLongerBillable: number;
  failed: number;
  oldPriceArchived: boolean;
}

export interface PlanUpdateResponse {
  success: boolean;
  message: string;
  data: Plan;
  priceMigration?: PriceMigrationSummary;
}

export interface PlansFilterParams {
  type?: PlanType;
  role?: PlanRole;
  isActive?: boolean;
  search?: string;
}

// Editable payloads - ONLY allowed fields
export interface SubscriptionPlanUpdatePayload {
  label?: string;
  features?: string[];
  displayPrice?: number;
}

export interface VenueMembershipPlanUpdatePayload {
  label?: string;
  description?: string;
  displayPrice?: number;
}

export type PlanUpdatePayload =
  | SubscriptionPlanUpdatePayload
  | VenueMembershipPlanUpdatePayload;

// Venue payloads for POST/PATCH /admin/plans/venue_membership/:planId/venues
export interface CreatePlanVenuePayload {
  name: string;
  address: VenueAddress;
  categories: string[];
  benefits: string[];
}

export type UpdatePlanVenuePayload = Partial<CreatePlanVenuePayload>;

export interface PlanVenueMutationResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

export interface ApiValidationErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorResponseData {
  success: boolean;
  message: string;
  error?: ApiValidationErrorDetail[];
}
