import { createBrowserRouter, type RouteObject } from 'react-router';
import { AccountPage } from '../features/account/AccountPage';
import { SettingsPage } from '../features/account/SettingsPage';
import {
  ForgotPasswordPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from '../features/auth/AuthPages';
import { DiscoveryPage } from '../features/discovery/DiscoveryPage';
import { PropertyPage } from '../features/properties/PropertyPage';
import { AppLayout } from './AppLayout';
import { NotFoundPage } from './NotFoundPage';

// Vite removes this branch, and the kit with it, from production builds.
const developmentRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: 'ui-kit',
        lazy: async () => ({ Component: (await import('../features/ui-kit/UiKitPage')).UiKitPage }),
      },
    ]
  : [];

export const router = createBrowserRouter([
  {
    Component: AppLayout,
    HydrateFallback: () => null,
    children: [
      { index: true, Component: DiscoveryPage },
      { path: 'property/:codeSlug', Component: PropertyPage },
      { path: 'account', Component: AccountPage },
      { path: 'register', Component: RegisterPage },
      { path: 'forgot-password', Component: ForgotPasswordPage },
      { path: 'reset-password', Component: ResetPasswordPage },
      { path: 'verify-email', Component: VerifyEmailPage },
      { path: 'more', Component: SettingsPage },
      ...developmentRoutes,
      { path: '*', Component: NotFoundPage },
    ],
  },
]);
