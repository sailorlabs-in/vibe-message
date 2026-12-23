import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowUpLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiPencilLine,
  RiRefreshLine,
  RiSave3Line,
  RiSortAsc,
} from '@remixicon/react';
import {
  getApiErrorMessage,
  useGetAppQuery,
  useGetDripCampaignQuery,
  useSaveDripCampaignMutation,
  type DripCampaign,
} from '@/store/api';
import {
  Badge,
  Button,
  Callout,
  EmptyState,
  IconButton,
  LoadingBlock,
  NotificationCard,
  PanelHeader,
  Switch,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { DripStepEditor, validateDripStep, type DripStepPayload } from './DripStepEditor';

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

const SAVED_FLASH_MS = 2200;

const snapshot = (steps: DripStepPayload[], isActive: boolean) =>
  JSON.stringify({
    isActive,
    steps: steps.map(({ dayDelay, time, title, body }) => ({ dayDelay, time, title, body })),
  });

const toEditorSteps = (campaign: DripCampaign): DripStepPayload[] =>
  campaign.steps.map(({ id, dayDelay, time, title, body }) => ({
    id,
    dayDelay,
    time,
    title,
    body,
  }));

export const DripCampaigns: React.FC<DripCampaignsProps> = ({ appId }) => {
  const { data: app } = useGetAppQuery(appId);
  const isViewer = app?.currentUserRole === 'viewer';
  const appName = app?.name || 'Vibe Message';

  // `currentData` is this app's campaign only (never the previous app's while loading).
  const {
    currentData: campaign,
    isFetching,
    isError,
    error: loadError,
    refetch,
  } = useGetDripCampaignQuery(appId);
  const [saveCampaign, { isLoading: saving }] = useSaveDripCampaignMutation();

  const firstLoad = campaign === undefined && !isError;
  const refreshing = isFetching && campaign !== undefined;

  // Local editable copies; the campaign is replaced as a whole on save.
  const [steps, setSteps] = useState<DripStepPayload[]>([]);
  const [isActive, setIsActive] = useState(false);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<Set<string>>(new Set());
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(0);

  const [editing, setEditing] = useState<DripStepPayload | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);

  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  /** True once the user changes the local copy: background refetches must not overwrite it. */
  const edited = useRef(false);

  const syncFrom = useCallback((record: DripCampaign | null) => {
    if (record) {
      const next = toEditorSteps(record);
      setSteps(next);
      setIsActive(record.is_active);
      // A saved campaign with no steps stays empty; only a missing campaign gets the defaults.
      setBaseline(snapshot(next, record.is_active));
    } else {
      setSteps(DEFAULT_STEPS);
      setIsActive(false);
      setBaseline(null);
    }
    setInvalid(new Set());
    edited.current = false;
  }, []);

  useEffect(() => {
    edited.current = false;
  }, [appId]);

  useEffect(() => {
    if (campaign === undefined || edited.current) {
      return;
    }
    syncFrom(campaign);
  }, [campaign, syncFrom]);

  /** Every user change goes through here, so a refetch never discards unsaved work. */
  const change = (update: (prev: DripStepPayload[]) => DripStepPayload[]) => {
    edited.current = true;
    setSteps(update);
  };

  const dirty = baseline === null || snapshot(steps, isActive) !== baseline;
  const outOfOrder = steps.some((s, i) => i > 0 && s.dayDelay < steps[i - 1].dayDelay);
  const span = steps.reduce((max, s) => Math.max(max, s.dayDelay), 0);

  const posById = useMemo(() => new Map(steps.map((s, i) => [s.id, i + 1])), [steps]);
  const stepKey = steps.map((s) => s.id).join('|');

  const { contextSafe } = useGSAP({ scope: root });

  // ── Motion ────────────────────────────────────────────────────────────────

  // First paint of the timeline: the rail draws down step by step, dots pop, cards slide in.
  const played = useRef<string | null>(null);
  useGSAP(
    () => {
      if (firstLoad || !list.current || played.current === appId || steps.length === 0) {
        return;
      }
      played.current = appId;
      if (motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(list);
      const items = q('[data-step]');
      const tl = gsap.timeline({ defaults: { ease: EASE.out } });
      items.forEach((item, i) => {
        const at = i * 0.16;
        const sel = gsap.utils.selector(item);
        tl.fromTo(
          sel('[data-when]'),
          { autoAlpha: 0, y: 6 },
          { autoAlpha: 1, y: 0, duration: DUR.enter },
          at
        )
          .fromTo(
            sel('[data-dot]'),
            { scale: 0 },
            { scale: 1, duration: 0.4, ease: 'back.out(3)' },
            at + 0.04
          )
          .fromTo(
            sel('[data-card]'),
            { autoAlpha: 0, x: -14 },
            { autoAlpha: 1, x: 0, duration: 0.36, clearProps: 'transform,opacity,visibility' },
            at + 0.06
          )
          .fromTo(
            sel('[data-rail]'),
            { scaleY: 0 },
            { scaleY: 1, transformOrigin: 'top center', duration: 0.32, ease: 'power1.inOut' },
            at + 0.14
          );
      });
    },
    { scope: list, dependencies: [firstLoad, appId, stepKey] }
  );

  // Reorder, sort and remove: steps glide from where they were (manual FLIP on transforms).
  const flipFrom = useRef<Map<string, number> | null>(null);
  const captureFlip = () => {
    if (!list.current || motion.reduced()) {
      return;
    }
    const items = Array.from(list.current.querySelectorAll<HTMLElement>('[data-step]'));
    flipFrom.current = new Map(
      items.map((el) => [el.dataset.step as string, el.getBoundingClientRect().top])
    );
  };
  const moved = useRef<string[]>([]);
  useGSAP(
    () => {
      const before = flipFrom.current;
      flipFrom.current = null;
      const highlight = moved.current;
      moved.current = [];
      if (!before || !list.current) {
        return;
      }
      const items = Array.from(list.current.querySelectorAll<HTMLElement>('[data-step]'));
      items.forEach((el) => {
        const top = before.get(el.dataset.step as string);
        if (top === undefined) {
          return;
        }
        const dy = top - el.getBoundingClientRect().top;
        if (Math.abs(dy) < 0.5) {
          return;
        }
        gsap.fromTo(
          el,
          { y: dy },
          { y: 0, duration: 0.5, ease: 'power3.inOut', clearProps: 'transform' }
        );
      });
      // The step the user moved lifts a little while it travels.
      highlight.forEach((id) => {
        const card = list.current?.querySelector(`[data-step="${CSS.escape(id)}"] [data-card]`);
        if (card) {
          gsap.fromTo(
            card,
            { scale: 1 },
            {
              keyframes: [
                { scale: 1.03, duration: 0.2, ease: 'power2.out' },
                { scale: 1, duration: 0.3, ease: 'power2.inOut' },
              ],
              clearProps: 'transform',
            }
          );
        }
      });
    },
    { scope: list, dependencies: [stepKey] }
  );

  // "Add step": the new step drops in, its dot pops and the rail above extends to it.
  useGSAP(
    () => {
      if (!lastAdded || !list.current || motion.reduced()) {
        return;
      }
      const el = list.current.querySelector<HTMLElement>(`[data-step="${CSS.escape(lastAdded)}"]`);
      if (!el) {
        return;
      }
      const sel = gsap.utils.selector(el);
      const prev = el.previousElementSibling;
      const tl = gsap.timeline();
      if (prev) {
        tl.fromTo(
          prev.querySelector('[data-rail]'),
          { scaleY: 0 },
          { scaleY: 1, transformOrigin: 'top center', duration: 0.28, ease: 'power1.inOut' }
        );
      }
      tl.fromTo(
        el,
        { autoAlpha: 0, y: -22, scale: 0.96 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.5,
          ease: EASE.spring,
          clearProps: 'transform,opacity,visibility',
        },
        prev ? '-=0.1' : 0
      ).fromTo(
        sel('[data-dot]'),
        { scale: 0 },
        { scale: 1, duration: 0.4, ease: 'back.out(3)' },
        '<0.15'
      );
      el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    },
    { scope: list, dependencies: [lastAdded] }
  );

  // Turning the campaign on or off ripples down the dots.
  const lastActive = useRef<boolean | null>(null);
  useGSAP(
    () => {
      const was = lastActive.current;
      lastActive.current = isActive;
      if (was === null || was === isActive || !list.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        gsap.utils.selector(list)('[data-dot]'),
        { scale: 0.4 },
        { scale: 1, duration: 0.45, stagger: 0.06, ease: 'back.out(3)' }
      );
    },
    { scope: list, dependencies: [isActive] }
  );

  // Save confirmed: the "Saved" tag pops in next to the button.
  useGSAP(
    () => {
      if (!savedFlash || !root.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        gsap.utils.selector(root)('[data-saved]'),
        { scale: 0.4, autoAlpha: 0 },
        { scale: 1, autoAlpha: 1, duration: 0.45, ease: 'back.out(3)' }
      );
    },
    { scope: root, dependencies: [savedFlash] }
  );
  useEffect(() => {
    if (!savedFlash) {
      return;
    }
    const timer = window.setTimeout(() => setSavedFlash(0), SAVED_FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [savedFlash]);

  // ── Actions ───────────────────────────────────────────────────────────────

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
      change((prev) => [...prev, step]);
      setLastAdded(step.id);
    } else {
      change((prev) => prev.map((s) => (s.id === step.id ? step : s)));
    }
    setInvalid((prev) => {
      const next = new Set(prev);
      next.delete(step.id);
      return next;
    });
    setEditorOpen(false);
  };

  /** The step collapses out first, then the ones below glide up into its place. */
  const removeStep = contextSafe((id: string) => {
    if (isViewer) {
      return;
    }
    const drop = () => {
      captureFlip();
      change((prev) => prev.filter((s) => s.id !== id));
    };
    const el = list.current?.querySelector<HTMLElement>(`[data-step="${CSS.escape(id)}"]`);
    if (!el || motion.reduced()) {
      drop();
      return;
    }
    gsap.to(el, {
      autoAlpha: 0,
      x: -16,
      scale: 0.96,
      duration: 0.22,
      ease: EASE.in,
      onComplete: drop,
    });
  });

  const moveStep = (index: number, delta: -1 | 1) => {
    if (isViewer) {
      return;
    }
    const target = index + delta;
    if (target < 0 || target >= steps.length) {
      return;
    }
    captureFlip();
    moved.current = [steps[index].id];
    change((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const sortByDay = () => {
    captureFlip();
    change((prev) => [...prev].sort((a, b) => a.dayDelay - b.dayDelay));
  };

  const toggleActive = (v: boolean) => {
    if (isViewer) {
      return;
    }
    edited.current = true;
    setIsActive(v);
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
    setSaveError(null);
    try {
      const saved = await saveCampaign({ appId, isActive, steps }).unwrap();
      syncFrom(saved);
      setSavedFlash(Date.now());
      toast.success('Drip campaign saved');
    } catch (error) {
      const message = getApiErrorMessage(error, 'Failed to save drip campaign');
      setSaveError(message);
      toast.error(message);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (firstLoad) {
    return (
      <section
        className="rounded-panel border border-line bg-surface"
        aria-busy="true"
        aria-label="Loading drip campaign"
      >
        <LoadingBlock size="sm" label="Loading drip campaign" />
      </section>
    );
  }

  if (isError && campaign === undefined) {
    return (
      <section className="rounded-panel border border-line bg-surface" aria-label="Drip campaign">
        <PanelHeader title="Drip campaign" />
        <div className="px-5 py-5">
          <Callout
            tone="bad"
            title="The drip campaign could not be loaded"
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={<RiRefreshLine size={16} />}
                onClick={() => refetch()}
                loading={isFetching}
              >
                Retry
              </Button>
            }
          >
            {getApiErrorMessage(loadError, 'Check your connection and try again.')}
          </Callout>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={root}
      className="rounded-panel border border-line bg-surface"
      aria-label="Drip campaign"
    >
      <PanelHeader
        title="Drip campaign"
        description="A sequence sent to every new device, counted from the day it registers and delivered at the device's local time."
        actions={
          !isViewer && (
            <>
              {savedFlash ? (
                <span data-saved className="inline-flex">
                  <Badge tone="ok">
                    <RiCheckLine size={12} /> Saved
                  </Badge>
                </span>
              ) : (
                dirty &&
                baseline !== null && (
                  <Badge tone="signal" dot>
                    Unsaved changes
                  </Badge>
                )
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
          onChange={toggleActive}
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
        {saveError && <Callout tone="bad">{saveError}</Callout>}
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
            {refreshing && (
              <span className="ml-2 animate-pulse text-2xs text-ink-muted">Refreshing…</span>
            )}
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
                  className="relative grid grid-cols-[4.5rem_1fr] gap-x-4 sm:grid-cols-[6rem_1fr] sm:gap-x-6"
                >
                  <div data-when className="pt-1 text-right">
                    <p className="tabular text-base font-extrabold text-ink">Day {step.dayDelay}</p>
                    <p className="tabular text-xs text-ink-muted">{step.time || '--:--'} local</p>
                  </div>

                  <div className={cn('relative pl-5 sm:pl-6', last ? 'pb-2' : 'pb-8')}>
                    {/* The rail runs to the next step's dot; the last step has none. */}
                    {!last && (
                      <span
                        data-rail
                        aria-hidden
                        className="absolute -bottom-2 left-0 top-2 w-0.5 origin-top bg-line"
                      />
                    )}
                    <span
                      data-dot
                      aria-hidden
                      className={cn(
                        'absolute -left-[5px] top-2 h-3 w-3 rounded-full ring-4 ring-surface transition-colors duration-300',
                        isInvalid ? 'bg-bad' : isActive ? 'bg-primary' : 'bg-line-strong'
                      )}
                    />

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                      {/* GSAP moves this wrapper; the button keeps its CSS hover lift. */}
                      <div data-card className="w-full max-w-md">
                        <button
                          type="button"
                          onClick={() => openEditor(step, false)}
                          disabled={isViewer}
                          aria-label={`Edit step ${index + 1}, day ${step.dayDelay}`}
                          className={cn(
                            'w-full rounded-[12px] text-left outline-none transition-transform duration-150',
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
                      </div>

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
