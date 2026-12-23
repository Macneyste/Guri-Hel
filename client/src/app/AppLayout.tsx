import { House, Menu, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router';
import { cx } from '../ui/cx';
import { LogoMark } from '../ui/Logo';
import { ToastProvider } from '../ui/Toast';

// A tab is added here in the milestone that builds its page, so no tab leads nowhere.
const TABS = [
  { to: '/account', key: 'account', Icon: UserRound },
  { to: '/', key: 'properties', Icon: House },
  { to: '/more', key: 'more', Icon: Menu },
] as const;

/** One navigation: a fixed bar at the bottom on phones, inside the header from 768px. */
export function AppLayout() {
  const { t } = useTranslation();
  return (
    <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] md:pt-16 md:pb-0">
      <a
        href="#main"
        className="fixed top-2 left-2 z-20 -translate-y-20 rounded-control bg-action px-4 py-3 text-on-action focus:translate-y-0"
      >
        {t('app.skip')}
      </a>
      <header className="flex h-16 items-center border-b border-line bg-surface px-4 md:fixed md:inset-x-0 md:top-0 md:px-6">
        <Link to="/" className="flex min-h-11 items-center gap-2 font-heading text-title font-bold">
          <LogoMark className="h-9 w-8" />
          GuriHel
        </Link>
      </header>
      <nav
        aria-label={t('nav.label')}
        className={cx(
          'fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]',
          'md:top-0 md:right-6 md:bottom-auto md:left-auto md:h-16 md:items-center md:gap-2 md:border-0 md:bg-transparent',
        )}
      >
        {TABS.map(({ to, key, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              cx(
                'flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-meta font-semibold',
                'md:min-h-11 md:flex-row md:gap-2 md:rounded-control md:px-4 md:text-label',
                isActive ? 'text-action md:bg-action md:text-on-action' : 'text-muted',
              )
            }
          >
            <Icon size={22} aria-hidden="true" />
            {t(`nav.${key}`)}
          </NavLink>
        ))}
      </nav>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-5xl p-4 has-data-wide:max-w-[100rem] outline-none md:p-6"
      >
        <ToastProvider dismissLabel={t('common.dismiss')}>
          <Outlet />
        </ToastProvider>
      </main>
      <ScrollRestoration />
    </div>
  );
}
