import { baseApi, CACHE_TIME, LIST_ID } from './baseApi';
import { unwrapData, unwrapList } from './transform';
import type {
  ApiEnvelope,
  CreateCronJobRequest,
  CronJob,
  CronJobLog,
  GetCronJobLogsArg,
  MessageResult,
  UpdateCronJobArg,
} from './types';

/**
 * HTTP cron jobs of the signed-in user (`/cron-jobs`).
 *
 * Tags: `CronJob:LIST`, `CronJob:<id>`, `CronJobLogs:<id>`.
 */
export const cronJobsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /cron-jobs: newest first, with the latest run status of each. */
    getCronJobs: build.query<CronJob[], void>({
      query: () => '/cron-jobs',
      transformResponse: (response: ApiEnvelope<CronJob[]>) => unwrapList(response),
      providesTags: (result) => [
        { type: 'CronJob', id: LIST_ID },
        ...(result ?? []).map((job) => ({ type: 'CronJob' as const, id: job.id })),
      ],
    }),

    /** GET /cron-jobs/:id */
    getCronJob: build.query<CronJob, number>({
      query: (id) => `/cron-jobs/${id}`,
      transformResponse: (response: ApiEnvelope<CronJob>) => unwrapData(response),
      providesTags: (_result, _error, id) => [{ type: 'CronJob', id }],
    }),

    /** POST /cron-jobs. Fails with `cron-job.limit-reached` / `cron-job.invalid-*`. */
    createCronJob: build.mutation<CronJob, CreateCronJobRequest>({
      query: (body) => ({ url: '/cron-jobs', method: 'POST', data: body }),
      transformResponse: (response: ApiEnvelope<CronJob>) => unwrapData(response),
      invalidatesTags: (_result, error) => (error ? [] : [{ type: 'CronJob', id: LIST_ID }]),
    }),

    /** PATCH /cron-jobs/:id. The saved job is written into the list and detail caches. */
    updateCronJob: build.mutation<CronJob, UpdateCronJobArg>({
      query: ({ id, data }) => ({ url: `/cron-jobs/${id}`, method: 'PATCH', data }),
      transformResponse: (response: ApiEnvelope<CronJob>) => unwrapData(response),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data: saved } = await queryFulfilled;
          writeCronJob(dispatch, id, saved);
        } catch {
          // Nothing was patched.
        }
      },
    }),

    /** DELETE /cron-jobs/:id: stops its scheduler. Optimistic, rolled back on error. */
    deleteCronJob: build.mutation<MessageResult, number>({
      query: (id) => ({ url: `/cron-jobs/${id}`, method: 'DELETE' }),
      transformResponse: (response: { message?: string }) => ({
        message: response?.message ?? '',
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          cronJobsApi.util.updateQueryData('getCronJobs', undefined, (draft) =>
            draft.filter((job) => job.id !== id)
          )
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /**
     * PATCH /cron-jobs/:id/toggle: pause or resume. Optimistic (flips
     * `is_enabled` at once), then the server's job replaces it, or rolls back.
     */
    toggleCronJob: build.mutation<CronJob, number>({
      query: (id) => ({ url: `/cron-jobs/${id}/toggle`, method: 'PATCH' }),
      transformResponse: (response: ApiEnvelope<CronJob>) => unwrapData(response),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        const flip = (job: CronJob) => {
          job.is_enabled = !job.is_enabled;
        };
        const patches = [
          dispatch(
            cronJobsApi.util.updateQueryData('getCronJobs', undefined, (draft) => {
              const job = draft.find((j) => j.id === id);
              if (job) {
                flip(job);
              }
            })
          ),
          dispatch(cronJobsApi.util.updateQueryData('getCronJob', id, flip)),
        ];
        try {
          const { data: saved } = await queryFulfilled;
          writeCronJob(dispatch, id, saved);
        } catch {
          patches.forEach((p) => p.undo());
        }
      },
    }),

    /**
     * POST /cron-jobs/:id/run: queues an immediate run. The run itself is
     * asynchronous; the job's logs are marked stale so the next view refetches.
     */
    runCronJobNow: build.mutation<MessageResult, number>({
      query: (id) => ({ url: `/cron-jobs/${id}/run`, method: 'POST' }),
      transformResponse: (response: { message?: string }) => ({
        message: response?.message ?? '',
      }),
      invalidatesTags: (_result, error, id) => (error ? [] : [{ type: 'CronJobLogs', id }]),
    }),

    /** GET /cron-jobs/:id/logs?limit= (default 50), newest first. Short cache. */
    getCronJobLogs: build.query<CronJobLog[], GetCronJobLogsArg>({
      query: ({ id, limit }) => ({
        url: `/cron-jobs/${id}/logs`,
        params: limit ? { limit } : undefined,
      }),
      transformResponse: (response: ApiEnvelope<CronJobLog[]>) => unwrapList(response),
      providesTags: (_result, _error, { id }) => [{ type: 'CronJobLogs', id }],
      keepUnusedDataFor: CACHE_TIME.SHORT,
    }),
  }),
  overrideExisting: false,
});

/** Writes the server's copy of a job into the list and detail caches. */
function writeCronJob(dispatch: (action: any) => any, id: number, saved: CronJob): void {
  dispatch(
    cronJobsApi.util.updateQueryData('getCronJobs', undefined, (draft) => {
      const index = draft.findIndex((j) => j.id === id);
      if (index !== -1) {
        draft[index] = saved;
      }
    })
  );
  dispatch(cronJobsApi.util.updateQueryData('getCronJob', id, () => saved));
}

export const {
  useGetCronJobsQuery,
  useGetCronJobQuery,
  useCreateCronJobMutation,
  useUpdateCronJobMutation,
  useDeleteCronJobMutation,
  useToggleCronJobMutation,
  useRunCronJobNowMutation,
  useGetCronJobLogsQuery,
} = cronJobsApi;
