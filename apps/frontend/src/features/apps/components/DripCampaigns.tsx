import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowUpLine,
  RiDeleteBinLine,
  RiPencilLine,
  RiSave3Line,
  RiSortAsc,
} from '@remixicon/react';
import { useAppDispatch, useAppSelector } from '@/store/store';
import type { DripStepPayload } from '@/store/slices/dripSlice';
import { clearDrip, fetchDripCampaign, saveDripCampaign } from '@/store/slices/dripSlice';
import {
  Badge,
  Button,
  Callout,
  EmptyState,
  IconButton,
  NotificationCard,
  PanelHeader,
  Skeleton,
  Switch,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { DripStepEditor, validateDripStep } from './DripStepEditor';

interface DripCampaignsProps {
  appId: string; // public_app_id
}

/** Shown when the app has no campaign yet, so there is something to start from. */
const DEFAULT_STEPS: DripStepPayload[] = [
  {
    id: '1',
    dayDelay: 1,
    time: '09:00',
    title: 'Welcome to Vibe!',
    body: 'Thanks for joining us.',
  },
  {
    id: '2',
    dayDelay: 3,
    time: '10:00',
    title: 'Check out this feature',
    body: 'Did you know you can do X?',
  },
];

const snapshot = (steps: DripStepPayload[], isActive: boolean) =>
  JSON.stringify({
    isActive,
    steps: steps.map(({ dayDelay, time, title, body }) => ({ dayDelay, time, title, body })),
  });

export const DripCampaigns: React.FC<DripCampaignsProps> = ({ appId }) => {
  const dispatch = useAppDispatch();
  const {
    id: campaignId,
    steps: reduxSteps,
    is_active: reduxIsActive,
    loading,
    saving,
    error,
  } = useAppSelector((state) => state.drip);
  const { selectedApp } = useAppSelector((state) => state.apps);
  const isViewer = selectedApp?.currentUserRole === 'viewer';
  const appName = selectedApp?.name || 'Vibe Message';

  // Local editable copies; the campaign is replaced as a whole on save.
  const [steps, setSteps] = useState<DripStepPayload[]>([]);
  const [isActive, setIsActive] = useState(false);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());

  const [editing, setEditing] = useState<DripStepPayload | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const list = useRef<HTMLOListElement>(null);

  // A fresh slice per app: the previous app's campaign must not show while this one loads.
  useEffect(() => {
    dispatch(clearDrip());
    dispatch(fetchDripCampaign(appId));
  }, [appId, dispatch]);

  // Sync local state when redux state loads or saves.
  useEffect(() => {
    if (reduxSteps.length > 0) {
      setSteps(reduxSteps);
      setBaseline(snapshot(reduxSteps, reduxIsActive ?? false));
    } else if (!loading) {
      // A saved campaign with no steps stays empty; only a missing campaign gets the defaults.
      setSteps(campaignId !== null ? [] : DEFAULT_STEPS);
      setBaseline(campaignId !== null ? snapshot([], reduxIsActive ?? false) : null);
    }
    setIsActive(reduxIsActive ?? false);
    setInvalid(new Set());
  }, [reduxSteps, reduxIsActive, loading, campaignId]);

  const dirty = baseline === null || snapshot(steps, isActive) !== baseline;
  const outOfOrder = steps.some((s, i) => i > 0 && s.dayDelay < steps[i - 1].dayDelay);
  const span = steps.reduce((max, s) => Math.max(max, s.dayDelay), 0);

  const posById = useMemo(() => new Map(steps.map((s, i) => [s.id, i + 1])), [steps]);

  // The one piece of motion here answers "Add step": the new step settles into the timeline.
  useGSAP(
    () => {
      if (!lastAdded || !list.current || motion.reduced()) {
        return;
      }
      const el = list.current.querySelector(`[data-step="${CSS.escape(lastAdded)}"]`);
      if (el) {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: DUR.enter, ease: EASE.out, clearProps: 'all' }
        );
      }
    },
    { scope: list, dependencies: [lastAdded] }
  );

  const openEditor = (step: DripStepPayload, isNew: boolean) => {
    if (isViewer) {
      return;
    }
    setEditing(step);
    setEditingIsNew(isNew);
    setEditorOpen(true);
  };

  const addStep = () => {
    openEditor(
      {
        id: Date.now().toString(),
        dayDelay: steps.length > 0 ? steps[steps.length - 1].dayDelay + 2 : 1,
        time: '09:00',
        title: '',
        body: '',
      },
      true
    );
  };

  const commitStep = (step: DripStepPayload) => {
    if (editingIsNew) {
      setSteps((prev) => [...prev, step]);
      setLastAdded(step.id);
    } else {
      setSteps((prev) => prev.map((s) => (s.id === step.id ? step : s)));
    }
    setInvalid((prev) => {
      const next = new Set(prev);
      next.delete(step.id);
      return next;
    });
    setEditorOpen(false);
  };

  const removeStep = (id: string) => {
    if (isViewer) {
      return;
    }
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const moveStep = (index: number, delta: -1 | 1) => {
    if (isViewer) {
      return;
    }
    setSteps((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) {
        return prev;
      }
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const sortByDay = () => {
    setSteps((prev) => [...prev].sort((a, b) => a.dayDelay - b.dayDelay));
  };

  const handleSave = async () => {
    if (isViewer) {
      return;
    }
    const bad = steps.filter((s) => Object.keys(validateDripStep(s)).length > 0);
    if (bad.length > 0) {
      setInvalid(new Set(bad.map((s) => s.id)));
      const first = posById.get(bad[0].id);
      toast.error(
        bad.length === 1
          ? `Step ${first} is incomplete. Give it a title and a send time.`
          : `${bad.length} steps are incomplete. Give each a title and a send time.`
      );
      return;
    }
    const result = await dispatch(saveDripCampaign({ publicAppId: appId, isActive, steps }));
    if (saveDripCampaign.fulfilled.match(result)) {
      toast.success('Drip campaign saved');
    } else {
      toast.error((result.payload as string) || 'Failed to save drip campaign');
    }
  };

  if (loading) {
    return (
      <section
        className="rounded-panel border border-line bg-surface"
        aria-busy="true"
        aria-label="Loading drip campaign"
      >
        <div className="border-b border-line px-5 py-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3 w-72" />
        </div>
        <div className="space-y-6 px-5 py-6">
          {[0, 1].map((i) => (
            <div key={i} className="grid grid-cols-[4.5rem_1fr] gap-5">
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-[4.5rem] w-full max-w-md rounded-[12px]" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-panel border border-line bg-surface" aria-label="Drip campaign">
      <PanelHeader
        title="Drip campaign"
        description="A sequence sent to every new device, counted from the day it registers and delivered at the device's local time."
        actions={
          !isViewer && (
            <>
              {dirty && baseline !== null && (
                <Badge tone="signal" dot>
                  Unsaved changes
                </Badge>
              )}
              <Button
                onClick={handleSave}
                loading={saving}
                icon={<RiSave3Line size={16} />}
                size="sm"
              >
                Save campaign
              </Button>
            </>
          )
        }
      />

      <div className="space-y-4 border-b border-line px-5 py-4">
        <Switch
          checked={isActive}
          onChange={(v) => !isViewer && setIsActive(v)}
          disabled={isViewer}
          label={isActive ? 'Campaign is on' : 'Campaign is off'}
          description={
            isActive
              ? 'New devices get each step when its day and local time arrive.'
              : 'Nothing sends while the campaign is off. Turn it on and save to start.'
          }
        />
        {isViewer && (
          <Callout tone="signal" title="Read-only access">
            Viewers can see the campaign but cannot change it.
          </Callout>
        )}
        {error && <Callout tone="bad">{error}</Callout>}
        {baseline === null && !isViewer && (
          <Callout tone="info">
            This app has no campaign yet. These two steps are a starting point: edit them, then
            save.
          </Callout>
        )}
      </div>

      <div className="px-5 py-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="tabular text-sm text-ink-soft">
            {steps.length === 0
              ? 'No steps'
              : `${steps.length} step${steps.length === 1 ? '' : 's'} over ${span} day${span === 1 ? '' : 's'}`}
          </p>
          {outOfOrder && !isViewer && (
            <Button
              variant="secondary"
              size="sm"
              icon={<RiSortAsc size={16} />}
              onClick={sortByDay}
            >
              Sort by day
            </Button>
          )}
        </div>

        {steps.length === 0 ? (
          <EmptyState
            title="No steps yet"
            description="Add a first step, for example a welcome message on day 0."
            action={
              !isViewer && (
                <Button icon={<RiAddLine size={16} />} onClick={addStep}>
                  Add step
                </Button>
              )
            }
          />
        ) : (
          <ol ref={list} className="relative" aria-label="Campaign steps">
            {steps.map((step, index) => {
              const isInvalid = invalid.has(step.id);
              const last = index === steps.length - 1;
              return (
                <li
                  key={step.id}
                  data-step={step.id}
                  className="grid grid-cols-[4.5rem_1fr] gap-x-4 sm:grid-cols-[6rem_1fr] sm:gap-x-6"
                >
                  <div className="pt-1 text-right">
                    <p className="tabular text-base font-extrabold text-ink">Day {step.dayDelay}</p>
                    <p className="tabular text-xs text-ink-muted">{step.time || '--:--'} local</p>
                  </div>

                  <div
                    className={cn(
                      'relative border-l-2 pl-5 sm:pl-6',
                      last ? 'border-transparent pb-2' : 'border-line pb-8'
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'absolute -left-[7px] top-2 h-3 w-3 rounded-full ring-4 ring-surface',
                        isInvalid ? 'bg-bad' : isActive ? 'bg-primary' : 'bg-line-strong'
                      )}
                    />

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                      <button
                        type="button"
                        onClick={() => openEditor(step, false)}
                        disabled={isViewer}
                        aria-label={`Edit step ${index + 1}, day ${step.dayDelay}`}
                        className={cn(
                          'w-full max-w-md rounded-[12px] text-left outline-none transition-transform duration-150',
                          'focus-visible:ring-[3px] focus-visible:ring-primary/30',
                          !isViewer && 'hover:-translate-y-px',
                          isInvalid && 'ring-2 ring-bad/50'
                        )}
                      >
                        <NotificationCard
                          title={step.title || 'Untitled step'}
                          body={step.body}
                          appName={appName}
                          time={step.time}
                        />
                      </button>

                      {!isViewer && (
                        <div className="flex items-center gap-0.5 sm:flex-col sm:items-stretch">
                          <IconButton
                            label="Edit step"
                            size="sm"
                            onClick={() => openEditor(step, false)}
                          >
                            <RiPencilLine size={16} />
                          </IconButton>
                          <IconButton
                            label="Move step up"
                            size="sm"
                            onClick={() => moveStep(index, -1)}
                            disabled={index === 0}
                          >
                            <RiArrowUpLine size={16} />
                          </IconButton>
                          <IconButton
                            label="Move step down"
                            size="sm"
                            onClick={() => moveStep(index, 1)}
                            disabled={last}
                          >
                            <RiArrowDownLine size={16} />
                          </IconButton>
                          <IconButton
                            label="Remove step"
                            size="sm"
                            tone="danger"
                            onClick={() => removeStep(step.id)}
                          >
                            <RiDeleteBinLine size={16} />
                          </IconButton>
                        </div>
                      )}
                    </div>

                    {isInvalid && (
                      <p className="mt-2 text-xs font-medium text-bad">
                        Incomplete. Open the step and give it a title and a send time.
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {steps.length > 0 && !isViewer && (
          <div className="mt-2 grid grid-cols-[4.5rem_1fr] gap-x-4 sm:grid-cols-[6rem_1fr] sm:gap-x-6">
            <span />
            <div>
              <Button
                variant="secondary"
                size="sm"
                icon={<RiAddLine size={16} />}
                onClick={addStep}
              >
                Add step
              </Button>
            </div>
          </div>
        )}
      </div>

      <DripStepEditor
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        step={editing}
        isNew={editingIsNew}
        position={editing ? (posById.get(editing.id) ?? steps.length + 1) : 1}
        appName={appName}
        onSave={commitStep}
      />
    </section>
  );
};
