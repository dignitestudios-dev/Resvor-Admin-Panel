'use client';

import React, { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { StatusBadge } from '@/components/status-badge';
import {
  usePlan,
  useCreatePlanVenue,
  useUpdatePlanVenue,
  useDeletePlanVenue,
} from '@/hooks/use-plans';
import {
  EMPTY_VENUE_FORM,
  MAX_VENUE_BENEFITS,
  MAX_VENUE_CATEGORIES,
  buildCreateVenuePayload,
  computePlanVenueDelta,
  formatVenueAddress,
  normalizePlanVenues,
  parseVenueApiErrors,
  validateVenueForm,
  venueToFormValues,
  type PlanVenueFormValues,
} from '@/lib/plan-utils';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  Edit3,
  Gift,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { PlanVenue, VenueAddress, VenueMembershipPlan } from '@/types/plan';

interface PlanVenuesDialogProps {
  planId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type View = { mode: 'list' } | { mode: 'create' } | { mode: 'edit'; venue: PlanVenue };

export function PlanVenuesDialog({ planId, open, onOpenChange }: PlanVenuesDialogProps) {
  const [view, setView] = useState<View>({ mode: 'list' });
  const [isFormDirty, setIsFormDirty] = useState(false);

  const {
    data: plan,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = usePlan('venue_membership', planId ?? undefined, {
    enabled: open && Boolean(planId),
  });

  const venuePlan = plan?.planType === 'venue_membership' ? (plan as VenueMembershipPlan) : null;
  const venues = useMemo(() => normalizePlanVenues(venuePlan?.venues), [venuePlan?.venues]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setView({ mode: 'list' });
      setIsFormDirty(false);
    }
    onOpenChange(next);
  };

  const backToList = () => {
    setView({ mode: 'list' });
    setIsFormDirty(false);
  };

  if (!open) return null;

  const title =
    view.mode === 'create'
      ? 'Add Venue'
      : view.mode === 'edit'
        ? `Edit ${view.venue.name}`
        : 'Participating Venues';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden"
        aria-describedby="plan-venues-description"
        onInteractOutside={(e) => {
          // Guard against losing unsaved form input on accidental outside clicks
          if (view.mode !== 'list' && isFormDirty) e.preventDefault();
        }}
      >
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-center gap-2">
            {view.mode !== 'list' ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0"
                onClick={backToList}
                aria-label="Back to venues"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            ) : (
              <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                <Building2 className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <DialogTitle className="text-xl font-bold truncate">{title}</DialogTitle>
              <DialogDescription
                id="plan-venues-description"
                className="text-xs text-muted-foreground truncate"
              >
                {venuePlan
                  ? `Venues where "${venuePlan.label}" members receive benefits.`
                  : 'Manage venues included in this membership plan.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="p-6 space-y-3 flex-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-muted/50 animate-pulse" />
            ))}
          </div>
        ) : isError || !venuePlan ? (
          <div className="p-8 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <p className="text-sm font-semibold">Failed to load venues</p>
            <p className="text-xs text-muted-foreground">
              {(error as { message?: string })?.message || 'Unable to retrieve plan from server.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RotateCcw className="mr-2 h-4 w-4" /> Retry
            </Button>
          </div>
        ) : view.mode === 'list' ? (
          <VenueList
            planId={venuePlan._id}
            venues={venues}
            isRefreshing={isFetching}
            onAdd={() => setView({ mode: 'create' })}
            onEdit={(venue) => setView({ mode: 'edit', venue })}
            onClose={() => handleOpenChange(false)}
          />
        ) : (
          <VenueForm
            key={view.mode === 'edit' ? view.venue._id : 'create'}
            planId={venuePlan._id}
            venue={view.mode === 'edit' ? view.venue : null}
            onCancel={backToList}
            onSaved={backToList}
            onDirtyChange={setIsFormDirty}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// List view
// ---------------------------------------------------------------------------

interface VenueListProps {
  planId: string;
  venues: PlanVenue[];
  isRefreshing: boolean;
  onAdd: () => void;
  onEdit: (venue: PlanVenue) => void;
  onClose: () => void;
}

function VenueList({ planId, venues, isRefreshing, onAdd, onEdit, onClose }: VenueListProps) {
  const [search, setSearch] = useState('');
  const [venueToDelete, setVenueToDelete] = useState<PlanVenue | null>(null);
  const deleteMutation = useDeletePlanVenue();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return venues;
    return venues.filter((v) =>
      [
        v.name,
        v.key,
        formatVenueAddress(v.address),
        ...(v.categories ?? []),
        ...(v.benefits ?? []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [venues, search]);

  const activeCount = venues.filter((v) => v.isActive).length;

  const handleDelete = async () => {
    if (!venueToDelete) return;
    try {
      const result = await deleteMutation.mutateAsync({ planId, venueId: venueToDelete._id });
      toast.success(result?.message || `"${venueToDelete.name}" removed from plan.`);
      setVenueToDelete(null);
    } catch (err) {
      toast.error(parseVenueApiErrors(err).generalMessage);
    }
  };

  return (
    <>
      <div className="px-6 pt-4 flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search venues by name, city, category..."
            className="pl-9 h-9 text-xs"
            disabled={venues.length === 0}
          />
        </div>
        <Button size="sm" onClick={onAdd} className="h-9 gap-1.5 shrink-0 cursor-pointer">
          <Plus className="h-4 w-4" /> Add Venue
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium uppercase tracking-wider">
          <span>
            {search ? `${filtered.length} of ${venues.length}` : venues.length} venue
            {venues.length !== 1 ? 's' : ''}
            {venues.length > 0 && (
              <span className="normal-case tracking-normal"> · {activeCount} active</span>
            )}
          </span>
          {isRefreshing && (
            <span className="flex items-center gap-1 normal-case tracking-normal">
              <Loader2 className="h-3 w-3 animate-spin" /> Syncing…
            </span>
          )}
        </div>

        {venues.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 flex flex-col items-center">
            <EmptyState
              title="No venues yet"
              description="Add the first venue where members of this plan can redeem benefits."
              icon={<Building2 className="h-10 w-10 text-muted-foreground" />}
            />
            <Button size="sm" variant="outline" onClick={onAdd} className="mt-2 gap-1.5">
              <Plus className="h-4 w-4" /> Add Venue
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No venues match &ldquo;{search}&rdquo;.
          </p>
        ) : (
          filtered.map((venue) => (
            <VenueRow
              key={venue._id}
              venue={venue}
              onEdit={() => onEdit(venue)}
              onDelete={() => setVenueToDelete(venue)}
            />
          ))
        )}
      </div>

      <DialogFooter className="px-6 py-4 border-t bg-muted/20">
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>

      <ConfirmDialog
        open={!!venueToDelete}
        onOpenChange={(o) => !o && !deleteMutation.isPending && setVenueToDelete(null)}
        title="Remove Venue"
        description={`Are you sure you want to remove "${venueToDelete?.name ?? 'this venue'}" from this membership plan? Members will no longer see it as a participating venue.`}
        confirmLabel="Remove Venue"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  );
}

function VenueRow({
  venue,
  onEdit,
  onDelete,
}: {
  venue: PlanVenue;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const address = formatVenueAddress(venue.address);
  const benefits = venue.benefits ?? [];

  return (
    <div
      className={`group rounded-xl border bg-card p-4 hover:border-amber-300 dark:hover:border-amber-800 transition-colors ${
        venue.isActive ? '' : 'opacity-75 border-dashed'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="font-semibold text-sm text-foreground truncate">{venue.name}</h4>
            <StatusBadge status={venue.isActive ? 'active' : 'inactive'} />
          </div>
          {venue.key && (
            <span className="inline-block text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
              {venue.key}
            </span>
          )}
          {address && (
            <p className="text-xs text-muted-foreground flex items-start gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 mt-px" />
              <span className="line-clamp-1">{address}</span>
            </p>
          )}
          {(venue.categories?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {venue.categories!.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-secondary text-secondary-foreground"
                >
                  <Tag className="h-2.5 w-2.5" /> {c}
                </span>
              ))}
            </div>
          )}
          {benefits.length > 0 && (
            <p className="text-xs text-foreground/80 flex items-start gap-1.5 pt-0.5">
              <Gift className="h-3.5 w-3.5 shrink-0 mt-px text-amber-600 dark:text-amber-400" />
              <span className="line-clamp-2">
                {benefits.slice(0, 3).join(' • ')}
                {benefits.length > 3 && ` +${benefits.length - 3} more`}
              </span>
            </p>
          )}
          {benefits.length === 0 && (
            <p className="text-xs text-muted-foreground italic">No member benefits configured.</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            title="Edit venue"
            aria-label={`Edit ${venue.name}`}
            onClick={onEdit}
          >
            <Edit3 className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:bg-destructive/10"
            title="Remove venue"
            aria-label={`Remove ${venue.name}`}
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Create / Edit form view
// ---------------------------------------------------------------------------

interface VenueFormProps {
  planId: string;
  venue: PlanVenue | null;
  onCancel: () => void;
  onSaved: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-destructive font-medium">{message}</p> : null;
}

const ADDRESS_INPUTS: Array<{
  field: keyof VenueAddress;
  label: string;
  placeholder: string;
  className: string;
}> = [
  { field: 'line1', label: 'Street Address', placeholder: '123 Main St', className: 'sm:col-span-6' },
  { field: 'city', label: 'City', placeholder: 'Bowie', className: 'sm:col-span-3' },
  { field: 'state', label: 'State', placeholder: 'MD', className: 'sm:col-span-3' },
  { field: 'postalCode', label: 'Postal Code', placeholder: '20715', className: 'sm:col-span-3' },
  { field: 'country', label: 'Country', placeholder: 'US', className: 'sm:col-span-3' },
];

function VenueForm({ planId, venue, onCancel, onSaved, onDirtyChange }: VenueFormProps) {
  const isEdit = Boolean(venue);
  const createMutation = useCreatePlanVenue();
  const updateMutation = useUpdatePlanVenue();
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const [values, setValues] = useState<PlanVenueFormValues>(() => venueToFormValues(venue));
  const [categoryDraft, setCategoryDraft] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  const delta = useMemo(
    () => (venue ? computePlanVenueDelta(venue, values) : null),
    [venue, values]
  );
  const isDirty = isEdit
    ? Boolean(delta)
    : JSON.stringify(values) !== JSON.stringify(EMPTY_VENUE_FORM) || categoryDraft.trim() !== '';

  React.useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

  const update = (patch: Partial<PlanVenueFormValues>) =>
    setValues((prev) => ({ ...prev, ...patch }));

  const updateAddress = (field: keyof VenueAddress, value: string) => {
    setValues((prev) => ({ ...prev, address: { ...prev.address, [field]: value } }));
    clearError(`address.${field}`);
  };

  // Categories (chip input)
  const addCategory = (raw: string) => {
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setValues((prev) => {
      const existing = new Set(prev.categories.map((c) => c.toLowerCase()));
      const additions = parts.filter((p) => !existing.has(p.toLowerCase()));
      const next = [...prev.categories, ...additions].slice(0, MAX_VENUE_CATEGORIES);
      if (prev.categories.length + additions.length > MAX_VENUE_CATEGORIES) {
        toast.error(`At most ${MAX_VENUE_CATEGORIES} categories are allowed.`);
      }
      return { ...prev, categories: next };
    });
    setCategoryDraft('');
    clearError('categories');
  };

  const removeCategory = (index: number) => {
    update({ categories: values.categories.filter((_, i) => i !== index) });
    clearError('categories');
  };

  // Benefits (editable list)
  const addBenefit = () => {
    if (values.benefits.length >= MAX_VENUE_BENEFITS) {
      toast.error(`At most ${MAX_VENUE_BENEFITS} benefits are allowed.`);
      return;
    }
    update({ benefits: [...values.benefits, ''] });
    clearError('benefits');
  };

  const changeBenefit = (index: number, value: string) => {
    const next = [...values.benefits];
    next[index] = value;
    update({ benefits: next });
    clearError('benefits');
  };

  const removeBenefit = (index: number) => {
    update({ benefits: values.benefits.filter((_, i) => i !== index) });
    clearError('benefits');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);

    // Commit any pending category text so it isn't silently dropped
    const pendingCategory = categoryDraft.trim();
    const effectiveValues: PlanVenueFormValues = pendingCategory
      ? {
          ...values,
          categories: [
            ...values.categories,
            ...pendingCategory
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean),
          ],
        }
      : values;
    if (pendingCategory) {
      setValues(effectiveValues);
      setCategoryDraft('');
    }

    const clientErrors = validateVenueForm(effectiveValues);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) {
      toast.error('Please fix the validation errors before saving.');
      return;
    }

    try {
      if (venue) {
        const payload = computePlanVenueDelta(venue, effectiveValues);
        if (!payload) {
          toast.info('No changes were made to the venue.');
          return;
        }
        const result = await updateMutation.mutateAsync({
          planId,
          venueId: venue._id,
          payload,
        });
        toast.success(result?.message || 'Venue updated successfully.');
      } else {
        const result = await createMutation.mutateAsync({
          planId,
          payload: buildCreateVenuePayload(effectiveValues),
        });
        toast.success(result?.message || 'Venue added successfully.');
      }
      onSaved();
    } catch (err) {
      const parsed = parseVenueApiErrors(err);
      setErrors(parsed.fieldErrors);
      setGeneralError(parsed.generalMessage);
      toast.error(parsed.generalMessage);
    }
  };

  const fieldClass = (key: string) =>
    errors[key] ? 'border-destructive focus-visible:ring-destructive/30' : '';

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-4">
        <form id="plan-venue-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
          {generalError && (
            <div className="p-3.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1">{generalError}</div>
            </div>
          )}

          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="venue-name" className="text-xs font-semibold">
              Venue Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="venue-name"
              value={values.name}
              onChange={(e) => {
                update({ name: e.target.value });
                clearError('name');
              }}
              placeholder="e.g. Example Lounge"
              disabled={isSubmitting}
              maxLength={120}
              autoFocus
              className={fieldClass('name')}
            />
            <FieldError message={errors.name} />
          </div>

          {/* Address */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold flex items-center gap-1.5 mb-2">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> Address
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 rounded-lg border bg-muted/20 p-3">
              {ADDRESS_INPUTS.map(({ field, label, placeholder, className }) => (
                <div key={field} className={`space-y-1.5 ${className}`}>
                  <Label htmlFor={`venue-${field}`} className="text-[11px] font-medium">
                    {label} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id={`venue-${field}`}
                    value={values.address[field]}
                    onChange={(e) =>
                      updateAddress(
                        field,
                        field === 'country' ? e.target.value.toUpperCase() : e.target.value
                      )
                    }
                    placeholder={placeholder}
                    maxLength={field === 'country' ? 2 : undefined}
                    disabled={isSubmitting}
                    className={`h-9 text-sm bg-background ${fieldClass(`address.${field}`)}`}
                  />
                  <FieldError message={errors[`address.${field}`]} />
                </div>
              ))}
            </div>
            <FieldError message={errors.address} />
          </fieldset>

          {/* Categories */}
          <div className="space-y-1.5">
            <Label htmlFor="venue-category-input" className="text-xs font-semibold">
              Categories ({values.categories.length}/{MAX_VENUE_CATEGORIES})
            </Label>
            <div
              className={`flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 min-h-9 focus-within:ring-1 focus-within:ring-ring ${
                errors.categories ? 'border-destructive' : ''
              }`}
            >
              {values.categories.map((category, index) => (
                <span
                  key={`${category}-${index}`}
                  className="inline-flex items-center gap-1 text-xs font-medium pl-2 pr-1 py-0.5 rounded bg-secondary text-secondary-foreground"
                >
                  {category}
                  <button
                    type="button"
                    onClick={() => removeCategory(index)}
                    disabled={isSubmitting}
                    className="h-4 w-4 inline-flex items-center justify-center rounded hover:bg-muted-foreground/20 cursor-pointer"
                    aria-label={`Remove category ${category}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                id="venue-category-input"
                value={categoryDraft}
                onChange={(e) => setCategoryDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addCategory(categoryDraft);
                  } else if (e.key === 'Backspace' && !categoryDraft && values.categories.length) {
                    removeCategory(values.categories.length - 1);
                  }
                }}
                onBlur={() => addCategory(categoryDraft)}
                placeholder={values.categories.length ? '' : 'e.g. Lounge, Rooftop'}
                disabled={isSubmitting || values.categories.length >= MAX_VENUE_CATEGORIES}
                className="flex-1 min-w-[120px] bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </div>
            <p className="text-[11px] text-muted-foreground">Press Enter or comma to add.</p>
            <FieldError message={errors.categories} />
          </div>

          {/* Benefits */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">
                Member Benefits ({values.benefits.length}/{MAX_VENUE_BENEFITS})
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addBenefit}
                disabled={values.benefits.length >= MAX_VENUE_BENEFITS || isSubmitting}
                className="h-7 text-xs px-2 gap-1"
              >
                <Plus className="h-3 w-3" /> Add Benefit
              </Button>
            </div>
            {values.benefits.length === 0 ? (
              <p className="text-xs text-muted-foreground rounded-lg border border-dashed p-3 text-center">
                No benefits added. e.g. &ldquo;Priority seating&rdquo;, &ldquo;Member-only discounts&rdquo;.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {values.benefits.map((benefit, index) => (
                  <div key={index} className="flex items-center gap-1.5">
                    <span className="text-[11px] text-muted-foreground w-5 text-right font-mono">
                      {index + 1}.
                    </span>
                    <Input
                      value={benefit}
                      onChange={(e) => changeBenefit(index, e.target.value)}
                      placeholder={`Benefit ${index + 1}`}
                      disabled={isSubmitting}
                      autoFocus={!benefit && index === values.benefits.length - 1}
                      className="h-8 text-xs flex-1"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeBenefit(index)}
                      disabled={isSubmitting}
                      className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                      aria-label={`Remove benefit ${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <FieldError message={errors.benefits} />
          </div>
        </form>
      </div>

      <DialogFooter className="px-6 py-4 border-t bg-muted/20">
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="plan-venue-form"
          disabled={isSubmitting || (isEdit && !isDirty)}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {isEdit ? 'Saving changes…' : 'Adding venue…'}
            </>
          ) : (
            <>
              {isEdit ? <Check className="mr-2 h-4 w-4" /> : <Plus className="mr-2 h-4 w-4" />}
              {isEdit ? 'Save Changes' : 'Add Venue'}
            </>
          )}
        </Button>
      </DialogFooter>
    </>
  );
}
