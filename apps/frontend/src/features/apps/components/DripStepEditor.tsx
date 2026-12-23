import React, { useEffect, useRef, useState } from 'react';
import type { DripStep } from '@/store/api';
import { Button, Field, Input, Modal, NotificationCard, Textarea } from '@/components/ui';
import { gsap, useGSAP, motion } from '@/lib/gsap';

/** A step as the editor holds it (the server's step number is derived from its position). */
export type DripStepPayload = Pick<DripStep, 'id' | 'dayDelay' | 'time' | 'title' | 'body'>;

export interface DripStepEditorProps {
  open: boolean;
  onClose: () => void;
  /** The step being edited, or the draft of a new one. */
  step: DripStepPayload | null;
  isNew: boolean;
  /** 1-based position, for the title. */
  position: number;
  appName: string;
  onSave: (step: DripStepPayload) => void;
}

type StepErrors = Partial<Record<'dayDelay' | 'time' | 'title', string>>;

/** Rules a step must meet before the campaign can be saved. */
export function validateDripStep(step: DripStepPayload): StepErrors {
  const errors: StepErrors = {};
  if (!Number.isInteger(step.dayDelay) || step.dayDelay < 0) {
    errors.dayDelay = 'Use a whole number of days, 0 or more';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(step.time)) {
    errors.time = 'Pick a send time';
  }
  if (!step.title.trim()) {
    errors.title = 'Title is required';
  }
  return errors;
}

/** Edit one drip step: when it sends and what it says, with a live preview. */
export const DripStepEditor: React.FC<DripStepEditorProps> = ({
  open,
  onClose,
  step,
  isNew,
  position,
  appName,
  onSave,
}) => {
  const [draft, setDraft] = useState<DripStepPayload | null>(step);
  const [dayText, setDayText] = useState(String(step?.dayDelay ?? 0));
  const [errors, setErrors] = useState<StepErrors>({});
  const preview = useRef<HTMLDivElement>(null);
  const shownTitle = useRef<string | null>(null);

  useEffect(() => {
    if (open && step) {
      // Seed the wobble tracker so opening the dialog does not wobble the preview.
      shownTitle.current = step.title;
      setDraft(step);
      setDayText(String(step.dayDelay));
      setErrors({});
    }
  }, [open, step]);

  // The preview card wobbles gently as the title is typed (not when the dialog opens).
  const title = draft?.title ?? '';
  useGSAP(
    () => {
      const was = shownTitle.current;
      shownTitle.current = title;
      if (was === null || was === title || !preview.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        preview.current,
        { rotation: title.length % 2 === 0 ? 0.6 : -0.6, y: -2 },
        { rotation: 0, y: 0, duration: 0.42, ease: 'back.out(2.6)', overwrite: 'auto' }
      );
    },
    { dependencies: [title] }
  );
  if (!draft) {
    return null;
  }

  const update = (patch: Partial<DripStepPayload>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((k) => delete next[k as keyof StepErrors]);
      return next;
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = dayText.trim() === '' ? NaN : Number(dayText);
    const next = { ...draft, dayDelay: parsed };
    const found = validateDripStep(next);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    onSave({ ...next, title: next.title.trim(), body: next.body.trim() });
  };

  const formId = 'drip-step-editor';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isNew ? 'Add step' : `Edit step ${position}`}
      description="Changes apply to the campaign when you save it."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId}>
            {isNew ? 'Add step' : 'Update step'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-5">
        <div className="rounded-panel bg-canvas p-4">
          <div ref={preview}>
            <NotificationCard
              title={draft.title}
              body={draft.body || (draft.title ? undefined : 'Your step message appears here.')}
              appName={appName}
              time={draft.time || 'now'}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Send on day"
            error={errors.dayDelay}
            hint="Days after the device registers. 0 is the same day."
          >
            {(p) => (
              <Input
                {...p}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={dayText}
                onChange={(e) => {
                  setDayText(e.target.value);
                  setErrors((prev) => ({ ...prev, dayDelay: undefined }));
                }}
                className="tabular"
              />
            )}
          </Field>
          <Field label="Local send time" error={errors.time} hint="In each device's own time zone.">
            {(p) => (
              <Input
                {...p}
                type="time"
                value={draft.time}
                onChange={(e) => update({ time: e.target.value })}
                className="tabular"
              />
            )}
          </Field>
        </div>

        <Field label="Title" error={errors.title} aside={`${draft.title.length} characters`}>
          {(p) => (
            <Input
              {...p}
              value={draft.title}
              onChange={(e) => update({ title: e.target.value })}
              placeholder="Welcome aboard"
            />
          )}
        </Field>
        <Field label="Body" aside="Optional">
          {(p) => (
            <Textarea
              {...p}
              rows={3}
              value={draft.body}
              onChange={(e) => update({ body: e.target.value })}
              placeholder="Here is one thing worth trying today."
            />
          )}
        </Field>
      </form>
    </Modal>
  );
};
