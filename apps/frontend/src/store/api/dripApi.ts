import { baseApi } from './baseApi';
import type {
  ApiEnvelope,
  DripCampaign,
  DripCampaignRecord,
  DripStep,
  DripStepRecord,
  SaveDripCampaignArg,
} from './types';

/** Stored step row → editor step (`{ title, body }` parsed, time cut to `HH:MM`). */
function toDripStep(step: DripStepRecord, index: number): DripStep {
  let payload: { title?: unknown; body?: unknown } = {};
  try {
    payload = JSON.parse(step.notification_payload_json ?? '{}') ?? {};
  } catch {
    // Malformed payload JSON: show the step with empty text.
  }
  return {
    id: String(step.id ?? index),
    stepNumber: step.step_number ?? index + 1,
    dayDelay: step.delay_days ?? 0,
    time: (step.scheduled_at_local_time ?? '09:00').substring(0, 5),
    title: typeof payload.title === 'string' ? payload.title : '',
    body: typeof payload.body === 'string' ? payload.body : '',
  };
}

/** Stored campaign → editor campaign, steps in send order. */
export function toDripCampaign(record: DripCampaignRecord | null | undefined): DripCampaign | null {
  if (!record) {
    return null;
  }
  const steps = [...(record.steps ?? [])]
    .sort((a, b) => (a.step_number ?? 0) - (b.step_number ?? 0))
    .map(toDripStep);
  return {
    id: record.id,
    name: record.name,
    is_active: record.is_active,
    created_at: record.created_at,
    updated_at: record.updated_at,
    steps,
  };
}

/**
 * The app's drip campaign (`/apps/:id/drip-campaign`). Tag: `Drip:<publicId>`.
 */
export const dripApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /**
     * GET /apps/:id/drip-campaign: the app's ACTIVE campaign in editor form,
     * or `null` when there is none (a paused campaign also reads as `null`).
     */
    getDripCampaign: build.query<DripCampaign | null, string>({
      query: (appId) => `/apps/${encodeURIComponent(appId)}/drip-campaign`,
      transformResponse: (response: ApiEnvelope<DripCampaignRecord | null>) =>
        toDripCampaign(response?.data),
      providesTags: (_result, _error, appId) => [{ type: 'Drip', id: appId }],
    }),

    /**
     * POST /apps/:id/drip-campaign (not viewers): replaces the campaign and all
     * its steps. The saved campaign is written straight into the cache.
     */
    saveDripCampaign: build.mutation<DripCampaign, SaveDripCampaignArg>({
      query: ({ appId, name, isActive, steps }) => ({
        url: `/apps/${encodeURIComponent(appId)}/drip-campaign`,
        method: 'POST',
        data: {
          name: name ?? 'Drip Campaign',
          is_active: isActive,
          steps: steps.map((s) => ({
            dayDelay: s.dayDelay,
            time: s.time,
            title: s.title,
            body: s.body,
          })),
        },
      }),
      transformResponse: (response: ApiEnvelope<DripCampaignRecord>) =>
        toDripCampaign(response.data) as DripCampaign,
      async onQueryStarted({ appId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(dripApi.util.upsertQueryData('getDripCampaign', appId, data));
        } catch {
          // Nothing was patched.
        }
      },
    }),
  }),
  overrideExisting: false,
});

export const { useGetDripCampaignQuery, useSaveDripCampaignMutation } = dripApi;
