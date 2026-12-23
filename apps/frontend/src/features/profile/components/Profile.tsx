import React, { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  RiAlertLine,
  RiNotification3Line,
  RiServerLine,
  RiSettings3Line,
  RiShieldKeyholeLine,
  RiUser3Line,
} from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import { useSystem } from '@/context/SystemContext';
import { Avatar, Badge, PageHeader, Tabs } from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { AccountSection } from './AccountSection';
import { DangerSection } from './DangerSection';
import { EnterpriseSection } from './EnterpriseSection';
import { NotificationsSection, useBrowserPushState } from './NotificationsSection';
import { ProfileNav, type ProfileNavItem } from './ProfileNav';
import { SecuritySection } from './SecuritySection';
import { SystemSection } from './SystemSection';

type SectionId = 'account' | 'security' | 'notifications' | 'enterprise' | 'system' | 'danger';

const SECTION_COMPONENTS: Record<SectionId, React.FC> = {
  account: AccountSection,
  security: SecuritySection,
  notifications: NotificationsSection,
  enterprise: EnterpriseSection,
  system: SystemSection,
  danger: DangerSection,
};

const Profile: React.FC = () => {
  const { user } = useAuth();
  const { isSelfHosted } = useSystem();
  const push = useBrowserPushState();
  const [params, setParams] = useSearchParams();
  const content = useRef<HTMLDivElement>(null);
  const lastSection = useRef<SectionId | null>(null);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const items: Array<ProfileNavItem<SectionId> & { hidden?: boolean }> = [
    { id: 'account', label: 'Account', Icon: RiUser3Line },
    { id: 'security', label: 'Password', Icon: RiShieldKeyholeLine },
    {
      id: 'notifications',
      label: 'Notifications',
      Icon: RiNotification3Line,
      aside:
        push.tone === 'ok' || push.tone === 'bad' ? (
          <Badge tone={push.tone} className="h-5 px-2">
            {push.label}
          </Badge>
        ) : undefined,
    },
    {
      id: 'enterprise',
      label: 'Enterprise license',
      Icon: RiServerLine,
      hidden: isSelfHosted,
      aside: user?.enterprise_key ? (
        <Badge tone="ok" className="h-5 px-2">
          Active
        </Badge>
      ) : user?.enterprise_key_requested ? (
        <Badge tone="signal" className="h-5 px-2">
          Requested
        </Badge>
      ) : undefined,
    },
    { id: 'system', label: 'System', Icon: RiSettings3Line, hidden: !isSuperAdmin },
    {
      id: 'danger',
      label: 'Delete account',
      Icon: RiAlertLine,
      hidden: isSuperAdmin,
      danger: true,
    },
  ];
  const visible = items.filter((i) => !i.hidden);

  // `?section=` is canonical; `?tab=` is read for links made before the redesign.
  const raw = (params.get('section') ?? params.get('tab')) as SectionId | null;
  const section: SectionId = visible.some((i) => i.id === raw) ? (raw as SectionId) : 'account';

  const onChange = (id: SectionId) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('tab');
        next.set('section', id);
        return next;
      },
      { replace: true }
    );
  };

  const index = visible.findIndex((i) => i.id === section);

  // A section switch slides the new content in from the direction of travel: from below
  // or above beside the vertical nav (desktop), from the right or left under the tabs
  // (mobile). Nothing on first load (RouteTransition handles that).
  useGSAP(
    () => {
      const previous = lastSection.current;
      lastSection.current = section;
      const from = visible.findIndex((i) => i.id === previous);
      if (from === -1 || from === index || !content.current || motion.reduced()) {
        return;
      }
      const dir = index > from ? 1 : -1;
      const vertical = window.matchMedia('(min-width: 768px)').matches;
      gsap.fromTo(
        content.current,
        vertical ? { opacity: 0, y: 16 * dir, x: 0 } : { opacity: 0, x: 24 * dir, y: 0 },
        {
          opacity: 1,
          x: 0,
          y: 0,
          duration: DUR.enter + 0.08,
          ease: EASE.out,
          overwrite: 'auto',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [section], scope: content }
  );

  const Section = SECTION_COMPONENTS[section];

  return (
    <div>
      <PageHeader
        title="Account settings"
        description="Your profile, password, notifications and license. Super admins also manage the installation here."
      />

      <div className="mb-6 md:hidden">
        <Tabs
          label="Account settings sections"
          tabs={visible.map((i) => ({ id: i.id, label: i.label }))}
          value={section}
          onChange={onChange}
        />
      </div>

      <div className="grid gap-8 md:grid-cols-[15rem_1fr] lg:grid-cols-[16rem_1fr]">
        <aside className="hidden md:block">
          <div className="sticky top-20 space-y-6 lg:top-6">
            <div className="flex items-center gap-3 px-1">
              <Avatar name={user?.name} email={user?.email} size={40} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{user?.name}</p>
                <p className="truncate text-xs text-ink-muted">{user?.email}</p>
              </div>
            </div>
            <ProfileNav items={visible} value={section} onChange={onChange} />
            <p className="px-1 text-xs text-ink-muted">
              {isSuperAdmin ? 'Super admin' : 'Admin'} on{' '}
              {isSelfHosted ? 'a self-hosted install' : 'Vibe Message cloud'}
            </p>
          </div>
        </aside>

        {/* Clip box: the horizontal slide never widens the page. */}
        <div className="min-w-0 overflow-x-clip">
          <div ref={content}>
            <Section />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
