'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getPlans,
  getPlanById,
  updatePlan,
  createPlanVenue,
  updatePlanVenue,
  deletePlanVenue,
} from '@/lib/api/plans.api';
import type {
  Plan,
  PlanType,
  PlansFilterParams,
  SubscriptionPlanUpdatePayload,
  VenueMembershipPlanUpdatePayload,
  PlanUpdateResponse,
  CreatePlanVenuePayload,
  UpdatePlanVenuePayload,
  PlanVenueMutationResponse,
} from '@/types/plan';

export const PLAN_KEYS = {
  all: ['plans'] as const,
  lists: () => [...PLAN_KEYS.all, 'list'] as const,
  list: (params?: PlansFilterParams) => [...PLAN_KEYS.lists(), params] as const,
  details: () => [...PLAN_KEYS.all, 'detail'] as const,
  detail: (type?: PlanType, id?: string) => [...PLAN_KEYS.details(), type, id] as const,
};

export function usePlans(params?: PlansFilterParams) {
  return useQuery<Plan[]>({
    queryKey: PLAN_KEYS.list(params),
    queryFn: () => getPlans(params),
    staleTime: 1000 * 60 * 2,
  });
}

export function usePlan(type?: PlanType, id?: string, options?: { enabled?: boolean }) {
  const isEnabled = Boolean(type && id) && (options?.enabled ?? true);

  return useQuery<Plan>({
    queryKey: PLAN_KEYS.detail(type, id),
    queryFn: () => {
      if (!type || !id) {
        throw new Error('Type and ID are required to fetch a plan.');
      }
      return getPlanById(type, id);
    },
    enabled: isEnabled,
    staleTime: 1000 * 60 * 1, // 1 minute
  });
}

export function useUpdatePlan() {
  const queryClient = useQueryClient();

  return useMutation<
    PlanUpdateResponse,
    unknown,
    {
      type: PlanType;
      id: string;
      payload: SubscriptionPlanUpdatePayload | VenueMembershipPlanUpdatePayload;
    }
  >({
    mutationFn: ({ type, id, payload }) => updatePlan(type, id, payload),
    onSuccess: (result, variables) => {
      // Invalidate the plans list to ensure fresh data
      queryClient.invalidateQueries({ queryKey: PLAN_KEYS.lists() });

      // Update detail cache immediately with fresh updated plan
      if (result.data) {
        queryClient.setQueryData(
          PLAN_KEYS.detail(variables.type, variables.id),
          result.data
        );
      }
    },
  });
}


// ---------------------------------------------------------------------------
// Venue-membership plan venues
// ---------------------------------------------------------------------------

/**
 * Venues live on the venue-membership plan document, so after any venue
 * mutation we refresh both the plan detail (source of the venues list)
 * and the plans list (venue counts on cards).
 */
function useInvalidatePlanVenues() {
  const queryClient = useQueryClient();
  return (planId: string) =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: PLAN_KEYS.detail('venue_membership', planId),
      }),
      queryClient.invalidateQueries({ queryKey: PLAN_KEYS.lists() }),
    ]);
}

export function useCreatePlanVenue() {
  const invalidate = useInvalidatePlanVenues();
  return useMutation<
    PlanVenueMutationResponse,
    unknown,
    { planId: string; payload: CreatePlanVenuePayload }
  >({
    mutationFn: ({ planId, payload }) => createPlanVenue(planId, payload),
    onSuccess: (_result, { planId }) => invalidate(planId),
  });
}

export function useUpdatePlanVenue() {
  const invalidate = useInvalidatePlanVenues();
  return useMutation<
    PlanVenueMutationResponse,
    unknown,
    { planId: string; venueId: string; payload: UpdatePlanVenuePayload }
  >({
    mutationFn: ({ planId, venueId, payload }) => updatePlanVenue(planId, venueId, payload),
    onSuccess: (_result, { planId }) => invalidate(planId),
  });
}

export function useDeletePlanVenue() {
  const invalidate = useInvalidatePlanVenues();
  return useMutation<PlanVenueMutationResponse, unknown, { planId: string; venueId: string }>({
    mutationFn: ({ planId, venueId }) => deletePlanVenue(planId, venueId),
    onSuccess: (_result, { planId }) => invalidate(planId),
  });
}
