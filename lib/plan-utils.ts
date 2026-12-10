import type {
  Plan,
  SubscriptionPlan,
  VenueMembershipPlan,
  SubscriptionPlanUpdatePayload,
  VenueMembershipPlanUpdatePayload,
  ApiErrorResponseData,
  PlansFilterParams,
  PlanVenue,
  PlanVenueLink,
  VenueAddress,
  CreatePlanVenuePayload,
  UpdatePlanVenuePayload,
} from '@/types/plan';

/**
 * Validates a display price.
 * Must be a number greater than zero with at most two decimal places.
 */
export function validateDisplayPrice(value: unknown): string | null {
  if (value === undefined || value === null || value === '') {
    return 'Price is required and must be greater than zero.';
  }

  const num = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(num) || !Number.isFinite(num)) {
    return 'Price must be a valid number.';
  }

  if (num <= 0) {
    return 'Price must be greater than zero.';
  }

  // Check decimal places (at most 2 decimals)
  const str = String(value).trim();
  // Match standard decimal format with at most 2 digits after decimal
  if (!/^\d+(\.\d{1,2})?$/.test(str) && Math.round(num * 100) !== num * 100) {
    return 'Price supports at most two decimal places.';
  }

  return null;
}

/**
 * Validates a plan label.
 * Required and cannot be empty.
 */
export function validateLabel(label: unknown): string | null {
  if (typeof label !== 'string' || label.trim().length === 0) {
    return 'Plan label is required and cannot be empty.';
  }
  return null;
}

/**
 * Validates subscription features list.
 * Must contain between 1 and 25 non-empty strings.
 */
export function validateSubscriptionFeatures(features: unknown): string | null {
  if (!Array.isArray(features)) {
    return 'Features must be a list.';
  }

  if (features.length === 0) {
    return 'Subscription must have at least 1 feature.';
  }

  // Check if any original items were empty
  const hasEmpty = features.some((f) => typeof f !== 'string' || f.trim().length === 0);
  if (hasEmpty) {
    return 'All feature items must be non-empty.';
  }

  if (features.length > 25) {
    return 'Subscription cannot have more than 25 features.';
  }

  return null;
}

/**
 * Validates venue-membership description.
 * Cannot be empty.
 */
export function validateVenueDescription(description: unknown): string | null {
  if (typeof description !== 'string' || description.trim().length === 0) {
    return 'Description is required and cannot be empty.';
  }
  return null;
}

/**
 * Cleanly compares arrays of strings for equality.
 */
function areStringArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].trim() !== b[i].trim()) return false;
  }
  return true;
}

/**
 * Computes delta for subscription plan update.
 * Returns only changed editable fields: label, features, displayPrice.
 * Protected fields are strictly never included.
 */
export function computeSubscriptionDelta(
  original: SubscriptionPlan,
  current: { label: string; features: string[]; displayPrice: number | string }
): SubscriptionPlanUpdatePayload | null {
  const payload: SubscriptionPlanUpdatePayload = {};
  let hasChanges = false;

  const currentLabel = current.label.trim();
  if (currentLabel !== original.label.trim()) {
    payload.label = currentLabel;
    hasChanges = true;
  }

  const currentFeatures = current.features.map((f) => f.trim()).filter((f) => f.length > 0);
  if (!areStringArraysEqual(currentFeatures, original.features)) {
    payload.features = currentFeatures;
    hasChanges = true;
  }

  const currentPrice = Number(Number(current.displayPrice).toFixed(2));
  const originalPrice = Number(Number(original.displayPrice).toFixed(2));
  if (currentPrice !== originalPrice) {
    payload.displayPrice = currentPrice;
    hasChanges = true;
  }

  return hasChanges ? payload : null;
}

/**
 * Computes delta for venue-membership plan update.
 * Returns only changed editable fields: label, description, displayPrice.
 * Protected fields are strictly never included.
 */
export function computeVenueDelta(
  original: VenueMembershipPlan,
  current: { label: string; description: string; displayPrice: number | string }
): VenueMembershipPlanUpdatePayload | null {
  const payload: VenueMembershipPlanUpdatePayload = {};
  let hasChanges = false;

  const currentLabel = current.label.trim();
  if (currentLabel !== original.label.trim()) {
    payload.label = currentLabel;
    hasChanges = true;
  }

  const currentDesc = current.description.trim();
  if (currentDesc !== (original.description || '').trim()) {
    payload.description = currentDesc;
    hasChanges = true;
  }

  const currentPrice = Number(Number(current.displayPrice).toFixed(2));
  const originalPrice = Number(Number(original.displayPrice).toFixed(2));
  if (currentPrice !== originalPrice) {
    payload.displayPrice = currentPrice;
    hasChanges = true;
  }

  return hasChanges ? payload : null;
}

/**
 * Calculates price change details for confirmation dialog.
 */
export function calculatePriceChange(
  oldPrice: number,
  newPrice: number,
  currency = 'USD'
): {
  oldPrice: number;
  newPrice: number;
  diff: number;
  percentChange: number;
  isIncrease: boolean;
  isDecrease: boolean;
  formattedDiff: string;
} {
  const diff = Number((newPrice - oldPrice).toFixed(2));
  const percentChange = oldPrice > 0 ? Number(((diff / oldPrice) * 100).toFixed(1)) : 0;
  const isIncrease = diff > 0;
  const isDecrease = diff < 0;

  const sign = isIncrease ? '+' : isDecrease ? '-' : '';
  const absDiff = Math.abs(diff).toFixed(2);
  const formattedPercent = `${sign}${Math.abs(percentChange).toFixed(1)}%`;
  const formattedDiff = `${sign}${currency.toUpperCase()} ${absDiff} (${formattedPercent})`;

  return {
    oldPrice,
    newPrice,
    diff,
    percentChange,
    isIncrease,
    isDecrease,
    formattedDiff,
  };
}

/**
 * Parses field-level validation errors from Resvor API response.
 * Handles shapes like:
 * {
 *   success: false,
 *   message: "Error message",
 *   error: [{ path: "body.displayPrice", message: "Validation message" }]
 * }
 */
export function parseApiValidationErrors(
  error: unknown
): {
  fieldErrors: Record<string, string>;
  generalMessage: string;
  isHttp503: boolean;
} {
  const fieldErrors: Record<string, string> = {};
  let generalMessage = 'An unexpected error occurred while saving the plan.';
  let isHttp503 = false;

  if (!error || typeof error !== 'object') {
    return { fieldErrors, generalMessage, isHttp503 };
  }

  const axiosError = error as {
    response?: {
      status?: number;
      data?: ApiErrorResponseData | { message?: string; error?: unknown };
    };
    message?: string;
  };

  if (axiosError.response?.status === 503) {
    isHttp503 = true;
    generalMessage =
      (axiosError.response.data as { message?: string })?.message ||
      'Some subscriptions could not be migrated at this time. Please retry the price update.';
  } else if (axiosError.response?.data?.message) {
    generalMessage = axiosError.response.data.message;
  } else if (axiosError.message) {
    generalMessage = axiosError.message;
  }

  const errorData = axiosError.response?.data as ApiErrorResponseData | undefined;
  if (Array.isArray(errorData?.error)) {
    for (const item of errorData.error) {
      if (item && typeof item.path === 'string' && typeof item.message === 'string') {
        // Strip prefixes like "body." or "body.features[0]" -> "features"
        const cleanPath = item.path.replace(/^body\./, '').split('[')[0];
        fieldErrors[cleanPath] = item.message;
      }
    }
  }

  return { fieldErrors, generalMessage, isHttp503 };
}

/**
 * Filter plans locally if needed or when full list is in memory.
 */
export function filterPlans(plans: Plan[], filters: PlansFilterParams): Plan[] {
  return plans.filter((plan) => {
    // Type filter
    if (filters.type && plan.planType !== filters.type) {
      return false;
    }

    // Active status filter
    if (typeof filters.isActive === 'boolean' && plan.isActive !== filters.isActive) {
      return false;
    }

    // Role / interface filter
    if (filters.role) {
      const targetRole = filters.role.toLowerCase();
      const planInterfaces = (plan.interfaces || []).map((i) => i.toLowerCase());
      const allowedRoles =
        plan.planType === 'subscription'
          ? (plan.allowedRoles || []).map((r) => r.toLowerCase())
          : [];

      const matchesInterface = planInterfaces.includes(targetRole);
      const matchesAllowedRoles = allowedRoles.includes(targetRole);

      if (!matchesInterface && !matchesAllowedRoles) {
        return false;
      }
    }

    // Search filter
    if (filters.search && filters.search.trim().length > 0) {
      const q = filters.search.toLowerCase().trim();
      const labelMatch = plan.label.toLowerCase().includes(q);
      const keyMatch = plan.key.toLowerCase().includes(q);
      const descMatch =
        plan.planType === 'venue_membership'
          ? (plan.description || '').toLowerCase().includes(q)
          : false;
      const featuresMatch =
        plan.planType === 'subscription'
          ? plan.features.some((f) => f.toLowerCase().includes(q))
          : false;

      if (!labelMatch && !keyMatch && !descMatch && !featuresMatch) {
        return false;
      }
    }

    return true;
  });
}

// ---------------------------------------------------------------------------
// Venue-membership plan venues
// ---------------------------------------------------------------------------

export const VENUE_ADDRESS_FIELDS: ReadonlyArray<keyof VenueAddress> = [
  'line1',
  'city',
  'state',
  'postalCode',
  'country',
];

export const MAX_VENUE_CATEGORIES = 10;
export const MAX_VENUE_BENEFITS = 25;

export interface PlanVenueFormValues {
  name: string;
  address: VenueAddress;
  categories: string[];
  benefits: string[];
}

export const EMPTY_VENUE_FORM: PlanVenueFormValues = {
  name: '',
  address: { line1: '', city: '', state: '', postalCode: '', country: 'US' },
  categories: [],
  benefits: [],
};

/**
 * Flattens the API's plan-venue link (`{ _id, venueId, benefits, isActive, venue: {...} }`)
 * into the UI view model. The route `:venueId` is the venue document ID
 * (`venueId`, falling back to `venue._id`).
 */
export function normalizePlanVenue(link: PlanVenueLink): PlanVenue {
  const venue = link.venue ?? null;
  return {
    _id: link.venueId || venue?._id || link._id,
    linkId: link._id,
    key: venue?.key,
    name: venue?.name || 'Unnamed venue',
    address: venue?.address,
    categories: venue?.categories ?? [],
    benefits: link.benefits ?? [],
    // A venue is effectively active only if both the link and the venue are active
    isActive: link.isActive !== false && venue?.isActive !== false,
    sortOrder: venue?.sortOrder,
    updatedAt: link.updatedAt ?? venue?.updatedAt,
  };
}

/** Normalizes and sorts a plan's venues by the venue `sortOrder`, then name. */
export function normalizePlanVenues(links?: PlanVenueLink[] | null): PlanVenue[] {
  return (links ?? [])
    .map(normalizePlanVenue)
    .sort(
      (a, b) =>
        (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name)
    );
}

/** Normalizes a list of strings: trims, drops empties, de-duplicates (case-insensitive). */
export function normalizeStringList(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    const key = value.toLowerCase();
    if (value && !seen.has(key)) {
      seen.add(key);
      result.push(value);
    }
  }
  return result;
}

/** Builds initial form values from an existing venue (edit mode). */
export function venueToFormValues(venue?: PlanVenue | null): PlanVenueFormValues {
  if (!venue) {
    return {
      ...EMPTY_VENUE_FORM,
      address: { ...EMPTY_VENUE_FORM.address },
    };
  }
  return {
    name: venue.name ?? '',
    address: {
      line1: venue.address?.line1 ?? '',
      city: venue.address?.city ?? '',
      state: venue.address?.state ?? '',
      postalCode: venue.address?.postalCode ?? '',
      country: venue.address?.country ?? 'US',
    },
    categories: [...(venue.categories ?? [])],
    benefits: [...(venue.benefits ?? [])],
  };
}

/**
 * Client-side validation for the venue form.
 * Error keys mirror API error paths (e.g. `address.city`) so server and
 * client errors can be rendered by the same field.
 */
export function validateVenueForm(values: PlanVenueFormValues): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!values.name.trim()) {
    errors.name = 'Venue name is required.';
  } else if (values.name.trim().length > 120) {
    errors.name = 'Venue name must be 120 characters or fewer.';
  }

  const labels: Record<keyof VenueAddress, string> = {
    line1: 'Street address',
    city: 'City',
    state: 'State',
    postalCode: 'Postal code',
    country: 'Country',
  };
  for (const field of VENUE_ADDRESS_FIELDS) {
    if (!values.address[field]?.trim()) {
      errors[`address.${field}`] = `${labels[field]} is required.`;
    }
  }

  const country = values.address.country.trim();
  if (country && !/^[A-Za-z]{2}$/.test(country)) {
    errors['address.country'] = 'Use a 2-letter ISO country code (e.g. US).';
  }

  if (values.categories.length > MAX_VENUE_CATEGORIES) {
    errors.categories = `At most ${MAX_VENUE_CATEGORIES} categories are allowed.`;
  }

  if (values.benefits.some((b) => !b.trim())) {
    errors.benefits = 'Benefit items cannot be empty.';
  } else if (values.benefits.length > MAX_VENUE_BENEFITS) {
    errors.benefits = `At most ${MAX_VENUE_BENEFITS} benefits are allowed.`;
  }

  return errors;
}

function normalizeAddress(address: VenueAddress): VenueAddress {
  return {
    line1: address.line1.trim(),
    city: address.city.trim(),
    state: address.state.trim(),
    postalCode: address.postalCode.trim(),
    country: address.country.trim().toUpperCase(),
  };
}

/** Builds the POST body from form values. */
export function buildCreateVenuePayload(values: PlanVenueFormValues): CreatePlanVenuePayload {
  return {
    name: values.name.trim(),
    address: normalizeAddress(values.address),
    categories: normalizeStringList(values.categories),
    benefits: normalizeStringList(values.benefits),
  };
}

/**
 * Computes the PATCH body: only changed fields are sent.
 * When any address field changes, the full address object is sent to avoid
 * partially-merged nested documents on the server.
 */
export function computePlanVenueDelta(
  original: PlanVenue,
  values: PlanVenueFormValues
): UpdatePlanVenuePayload | null {
  const next = buildCreateVenuePayload(values);
  const prev = venueToFormValues(original);
  const payload: UpdatePlanVenuePayload = {};

  if (next.name !== prev.name.trim()) {
    payload.name = next.name;
  }

  const prevAddress = normalizeAddress(prev.address);
  const addressChanged = VENUE_ADDRESS_FIELDS.some((f) => next.address[f] !== prevAddress[f]);
  if (addressChanged) {
    payload.address = next.address;
  }

  if (!areStringArraysEqual(next.categories, normalizeStringList(prev.categories))) {
    payload.categories = next.categories;
  }

  if (!areStringArraysEqual(next.benefits, normalizeStringList(prev.benefits))) {
    payload.benefits = next.benefits;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}

/** Single-line, human-readable address for list display. */
export function formatVenueAddress(address?: Partial<VenueAddress>): string {
  if (!address) return '';
  const cityState = [address.city, address.state].filter(Boolean).join(', ');
  const region = [cityState, address.postalCode].filter(Boolean).join(' ');
  return [address.line1, region, address.country].filter(Boolean).join(', ');
}

/**
 * Venue-specific API error parser. Reuses the shared parser but keeps nested
 * paths (e.g. `body.address.city` -> `address.city`) intact.
 */
export function parseVenueApiErrors(error: unknown): {
  fieldErrors: Record<string, string>;
  generalMessage: string;
} {
  const { generalMessage } = parseApiValidationErrors(error);
  const fieldErrors: Record<string, string> = {};

  const data = (error as { response?: { data?: ApiErrorResponseData } })?.response?.data;
  if (Array.isArray(data?.error)) {
    for (const item of data.error) {
      if (item && typeof item.path === 'string' && typeof item.message === 'string') {
        const cleanPath = item.path.replace(/^body\./, '').replace(/\[\d+\]$/, '');
        fieldErrors[cleanPath] = item.message;
      }
    }
  }

  return {
    fieldErrors,
    generalMessage:
      generalMessage === 'An unexpected error occurred while saving the plan.'
        ? 'An unexpected error occurred while saving the venue.'
        : generalMessage,
  };
}
