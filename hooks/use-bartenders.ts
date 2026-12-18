'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getBartenders,
  getBartenderById,
  suspendBartender,
  activateBartender,
  deleteBartender,
} from '@/lib/api/bartenders.api';
import type { BartendersListParams } from '@/types/bartender';
import { toast } from 'sonner';

export const BARTENDER_KEYS = {
  all: ['bartenders'] as const,
  list: (params?: BartendersListParams) =>
    ['bartenders', 'list', params] as const,
  detail: (id: string) => ['bartenders', 'detail', id] as const,
};

export function useBartenders(params?: BartendersListParams) {
  return useQuery({
    queryKey: BARTENDER_KEYS.list(params),
    queryFn: () => getBartenders(params),
    staleTime: 1000 * 60 * 2,
  });
}

export function useBartender(id: string) {
  return useQuery({
    queryKey: BARTENDER_KEYS.detail(id),
    queryFn: () => getBartenderById(id),
    enabled: !!id,
    staleTime: 1000 * 60 * 2,
  });
}

export function useSuspendBartender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => suspendBartender(id),
    onSuccess: (data) => {
      toast.success(data.message || 'Bartender suspended successfully');
      queryClient.invalidateQueries({ queryKey: BARTENDER_KEYS.all });
    },
    onError: (error: unknown) => {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Something went wrong.';
      toast.error(msg);
    },
  });
}

export function useActivateBartender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => activateBartender(id),
    onSuccess: (data) => {
      toast.success(data.message || 'Bartender activated successfully');
      queryClient.invalidateQueries({ queryKey: BARTENDER_KEYS.all });
    },
    onError: (error: unknown) => {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Something went wrong.';
      toast.error(msg);
    },
  });
}

export function useDeleteBartender() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteBartender(id),
    onSuccess: (data, id) => {
      toast.success(data.message || 'Bartender deleted successfully');
      // Mark the deleted record stale without refetching it (it would 404 while still on screen)
      queryClient.invalidateQueries({ queryKey: BARTENDER_KEYS.detail(id), refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['lounges'] });
      // Drop cached lists so the deleted row never flashes back, then wait for the visible one to refetch
      const lists = { queryKey: [...BARTENDER_KEYS.all, 'list'] };
      queryClient.removeQueries({ ...lists, type: 'inactive' });
      return queryClient.invalidateQueries(lists);
    },
    onError: (error: unknown) => {
      const msg =
        (error as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Something went wrong.';
      toast.error(msg);
    },
  });
}
