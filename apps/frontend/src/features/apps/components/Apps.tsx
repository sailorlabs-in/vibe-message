import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  RiAddLine,
  RiApps2Line,
  RiArrowLeftLine,
  RiArrowRightSLine,
  RiSearchLine,
} from '@remixicon/react';
import {
  Badge,
  Button,
  Callout,
  CopyButton,
  EmptyState,
  Input,
  PageHeader,
  Panel,
  Segmented,
  SkeletonRows,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { useAppDispatch, useAppSelector } from '@/store/store';
import { fetchApps } from '@/store/slices/appsSlice';
import { useSystem } from '@/context/SystemContext';
import type { App } from '@/types';
import { AppListCreateModal } from './AppListCreateModal';

type Ownership = 'all' | 'owned' | 'shared';

const SEARCH_THRESHOLD = 6;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export const Apps: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { apps, loading, error } = useAppSelector((state) => state.apps);
  const { user } = useAppSelector((state) => state.auth);
  const { isSelfHosted } = useSystem();
  const [searchParams, setSearchParams] = useSearchParams();

  const targetUserId = searchParams.get('userId');
  const viewingUserId = targetUserId ? parseInt(targetUserId, 10) : undefined;
  const ownerId = viewingUserId ?? user?.id;

  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [ownership, setOwnership] = useState<Ownership>('all');
  const [flashId, setFlashId] = useState<string | null>(null);
  const scope = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dispatch(fetchApps(viewingUserId));
  }, [dispatch, viewingUserId]);

  useEffect(() => {
    if (searchParams.get('create') === 'true' && !viewingUserId) {
      setCreateOpen(true);
    }
  }, [searchParams, viewingUserId]);

  const closeCreate = () => {
    setCreateOpen(false);
    if (searchParams.has('create')) {
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    }
  };

  const list = useMemo(
    () =>
      (Array.isArray(apps) ? [...apps] : []).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    [apps]
  );

  const isOwned = (app: App) => app.user_id === ownerId;
  const ownedCount = list.filter(isOwned).length;
  const sharedCount = list.length - ownedCount;

  // Limits count only apps the user owns; self-hosted installs and null limits are unlimited.
  const limit =
    !viewingUserId && !isSelfHosted && user?.app_limit !== null && user?.app_limit !== undefined
      ? user.app_limit
      : null;
  const limitReached = limit !== null && ownedCount >= limit;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((app) => {
      if (ownership === 'owned' && app.user_id !== ownerId) {
        return false;
      }
      if (ownership === 'shared' && app.user_id === ownerId) {
        return false;
      }
      return (
        !q ||
        app.name.toLowerCase().includes(q) ||
        (app.description || '').toLowerCase().includes(q) ||
        app.public_app_id.toLowerCase().includes(q)
      );
    });
  }, [list, search, ownership, ownerId]);

  // The app just created slides into the top of the table with a marker.
  useGSAP(
    () => {
      if (!flashId || !scope.current) {
        return;
      }
      const row = scope.current.querySelector<HTMLElement>(`[data-row-id="${flashId}"]`);
      const mark = row?.querySelector<HTMLElement>('[data-flash]');
      if (!row || !mark) {
        return;
      }
      if (motion.reduced()) {
        gsap.set(mark, { opacity: 1 });
        gsap.set(mark, { opacity: 0, delay: 2 });
        return;
      }
      gsap
        .timeline()
        .fromTo(row, { opacity: 0, y: -6 }, { opacity: 1, y: 0, duration: DUR.enter })
        .fromTo(
          mark,
          { opacity: 1, scaleY: 0 },
          { scaleY: 1, duration: DUR.enter, ease: EASE.out },
          0
        )
        .to(mark, { opacity: 0, duration: 0.6 }, '+=1.6');
    },
    { scope, dependencies: [flashId] }
  );

  const onCreated = (app: App) => {
    setSearch('');
    setOwnership('all');
    setFlashId(app.public_app_id);
  };

  const openApp = (app: App) => navigate(`/apps/${app.public_app_id}`);

  const showToolbar = list.length >= SEARCH_THRESHOLD || sharedCount > 0;
  const firstLoad = loading && list.length === 0;

  return (
    <div ref={scope}>
      <PageHeader
        back={
          viewingUserId ? (
            <Link
              to="/super/users"
              className="inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-ink"
            >
              <RiArrowLeftLine size={16} />
              Users
            </Link>
          ) : undefined
        }
        title={viewingUserId ? `Apps of user #${viewingUserId}` : 'Apps'}
        description={
          viewingUserId
            ? 'You are viewing this user’s apps as a super admin.'
            : 'Each app has its own keys, devices and notification history.'
        }
        actions={
          !viewingUserId && (
            <>
              {limit !== null && (
                <span
                  className={cn('tabular text-sm', limitReached ? 'text-bad' : 'text-ink-muted')}
                >
                  {ownedCount} of {limit} used
                </span>
              )}
              <Button
                icon={<RiAddLine size={18} />}
                onClick={() => setCreateOpen(true)}
                disabled={limitReached}
                title={limitReached ? 'App limit reached' : undefined}
              >
                Create app
              </Button>
            </>
          )
        }
      />

      {limitReached && (
        <Callout tone="signal" title="App limit reached" className="mb-6">
          You own {limit} {limit === 1 ? 'app' : 'apps'}, the most your account allows. Delete one
          you no longer need, or ask a super admin to raise your limit.
        </Callout>
      )}

      {error && !loading && list.length === 0 && (
        <Callout
          tone="bad"
          className="mb-6"
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => dispatch(fetchApps(viewingUserId))}
            >
              Try again
            </Button>
          }
        >
          {error}
        </Callout>
      )}

      <Panel>
        {showToolbar && !firstLoad && (
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <RiSearchLine
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <Input
                type="search"
                aria-label="Search apps"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, description or app ID"
                className="pl-9"
              />
            </div>
            {sharedCount > 0 && (
              <Segmented
                label="Filter by access"
                value={ownership}
                onChange={setOwnership}
                options={[
                  { value: 'all', label: `All ${list.length}` },
                  { value: 'owned', label: `Owned ${ownedCount}` },
                  { value: 'shared', label: `Shared ${sharedCount}` },
                ]}
              />
            )}
          </div>
        )}

        {firstLoad ? (
          <SkeletonRows rows={4} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<RiApps2Line size={20} />}
            title={viewingUserId ? 'This user has no apps' : 'No apps yet'}
            description={
              viewingUserId
                ? 'Apps they create or are invited to will show up here.'
                : 'Create one to get your keys, then register browsers with the SDK.'
            }
            action={
              !viewingUserId && (
                <Button
                  icon={<RiAddLine size={18} />}
                  onClick={() => setCreateOpen(true)}
                  disabled={limitReached}
                >
                  Create app
                </Button>
              )
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No apps match"
            description="Change the search or the access filter to see more apps."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setOwnership('all');
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>App</TH>
                <TH className="hidden md:table-cell">App ID</TH>
                <TH className="hidden sm:table-cell">Access</TH>
                <TH>Status</TH>
                <TH className="hidden lg:table-cell">Created</TH>
                <TH>
                  <span className="sr-only">Open</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {filtered.map((app) => {
                const owned = isOwned(app);
                return (
                  <TR
                    key={app.id}
                    data-row-id={app.public_app_id}
                    interactive
                    onClick={() => openApp(app)}
                  >
                    <TD className="relative max-w-[16rem] sm:max-w-[22rem]">
                      <span
                        data-flash
                        aria-hidden
                        className="absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-r bg-primary opacity-0"
                      />
                      <Link
                        to={`/apps/${app.public_app_id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="block truncate font-semibold text-ink hover:text-primary"
                      >
                        {app.name}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {app.description || 'No description'}
                      </p>
                    </TD>
                    <TD className="hidden md:table-cell">
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <span className="font-mono text-xs text-ink-soft">{app.public_app_id}</span>
                        <CopyButton value={app.public_app_id} label="Copy app ID" />
                      </div>
                    </TD>
                    <TD className="hidden sm:table-cell">
                      {owned ? (
                        <Badge tone="primary">Owner</Badge>
                      ) : (
                        <Badge>Shared with {viewingUserId ? 'user' : 'you'}</Badge>
                      )}
                    </TD>
                    <TD>
                      {app.is_active ? (
                        <Badge tone="ok" dot>
                          Active
                        </Badge>
                      ) : (
                        <Badge dot>Inactive</Badge>
                      )}
                    </TD>
                    <TD className="tabular hidden whitespace-nowrap text-xs text-ink-soft lg:table-cell">
                      {formatDate(app.created_at)}
                    </TD>
                    <TD className="w-8 pl-0 text-right text-ink-muted">
                      <RiArrowRightSLine size={18} aria-hidden />
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Panel>

      <AppListCreateModal
        open={createOpen}
        onClose={closeCreate}
        onCreated={onCreated}
        limit={limit}
        limitReached={limitReached}
      />
    </div>
  );
};
