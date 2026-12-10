import { API } from './axios';
import type { ApiResponse } from '@/types/common';
import type {
  Plan,
  PlanType,
  PlansFilterParams,
  SubscriptionPlanUpdatePayload,
  VenueMembershipPlanUpdatePayload,
  PlanUpdateResponse,
  PriceMigrationSummary,
  CreatePlanVenuePayload,
  UpdatePlanVenuePayload,
  PlanVenueMutationResponse,
} from '@/types/plan';

const venuesBasePath = (planId: string) =>
  `/admin/plans/venue_membership/${encodeURIComponent(planId)}/venues`;

/**
 * Fetch all plans with optional query filters.
 * GET /admin/plans?type=...&role=...&isActive=...
 */
export const getPlans = async (params?: PlansFilterParams): Promise<Plan[]> => {
  const queryParams: Record<string, string | boolean> = {};

  if (params?.type) {
    queryParams.type = params.type;
  }
  if (params?.role) {
    queryParams.role = params.role;
  }
  if (typeof params?.isActive === 'boolean') {
    queryParams.isActive = params.isActive;
  }

  const response = await API.get<ApiResponse<Plan[]> | Plan[]>('/admin/plans', {
    params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
  });

  // Handle both standard Resvor ApiResponse shape: { success: true, message, data: [...] }
  // and direct array format if returned directly
  if (Array.isArray(response.data)) {
    return response.data;
  }

  const data = (response.data as ApiResponse<Plan[]>)?.data;
  if (Array.isArray(data)) {
    return data;
  }

  // Fallback for wrapped items object if present
  if (data && Array.isArray((data as unknown as { items?: Plan[] }).items)) {
    return (data as unknown as { items: Plan[] }).items;
  }

  return [];
};

/**
 * Fetch a single plan by type and ID.
 * GET /admin/plans/:type/:id
 */
export const getPlanById = async (type: PlanType, id: string): Promise<Plan> => {
  const response = await API.get<ApiResponse<Plan>>(`/admin/plans/${type}/${id}`);
  return response.data.data;
};

/**
 * Update an existing plan.
 * PATCH /admin/plans/:type/:id
 * Only changed editable fields are sent in payload.
 * Timeout is extended for price migrations as subscriber batch migrations can take longer.
 */
export const updatePlan = async (
  type: PlanType,
  id: string,
  payload: SubscriptionPlanUpdatePayload | VenueMembershipPlanUpdatePayload
): Promise<PlanUpdateResponse> => {
  const isPriceUpdate = 'displayPrice' in payload && payload.displayPrice !== undefined;

  const response = await API.patch<
    PlanUpdateResponse & {
      data: Plan & { priceMigration?: PriceMigrationSummary };
    }
  >(`/admin/plans/${type}/${id}`, payload, {
    timeout: isPriceUpdate ? 60000 : 15000,
  });

  const responseData = response.data;
  // Look for priceMigration at root or inside data
  const priceMigration =
    responseData.priceMigration ||
    responseData.data?.priceMigration ||
    undefined;

  return {
    success: responseData.success,
    message: responseData.message,
    data: responseData.data,
    priceMigration,
  };
};

/**
 * Add a participating venue to a venue-membership plan.
 * POST /admin/plans/venue_membership/:planId/venues
 */
export const createPlanVenue = async (
  planId: string,
  payload: CreatePlanVenuePayload
): Promise<PlanVenueMutationResponse> => {
  const response = await API.post<PlanVenueMutationResponse>(venuesBasePath(planId), payload);
  return response.data;
};

/**
 * Update a participating venue. Only changed fields are sent.
 * PATCH /admin/plans/venue_membership/:planId/venues/:venueId
 */
export const updatePlanVenue = async (
  planId: string,
  venueId: string,
  payload: UpdatePlanVenuePayload
): Promise<PlanVenueMutationResponse> => {
  const response = await API.patch<PlanVenueMutationResponse>(
    `${venuesBasePath(planId)}/${encodeURIComponent(venueId)}`,
    payload
  );
  return response.data;
};

/**
 * Remove a participating venue from a venue-membership plan.
 * DELETE /admin/plans/venue_membership/:planId/venues/:venueId
 */
export const deletePlanVenue = async (
  planId: string,
  venueId: string
): Promise<PlanVenueMutationResponse> => {
  const response = await API.delete<PlanVenueMutationResponse>(
    `${venuesBasePath(planId)}/${encodeURIComponent(venueId)}`
  );
  return response.data;
};
