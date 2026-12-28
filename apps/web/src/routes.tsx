import type { RouteObject } from 'react-router';
import { ForgotPasswordPage } from './features/auth/forgot-password-page.tsx';
import { CreateHoaPage } from './features/auth/create-hoa-page.tsx';
import { GuardsAndAdminsPage } from './features/auth/guards-and-admins-page.tsx';
import { HoaPage } from './features/auth/hoa-page.tsx';
import { HoasPage } from './features/auth/hoas-page.tsx';
import { InvitePage } from './features/auth/invite-page.tsx';
import { LotsPage } from './features/auth/lots-page.tsx';
import { RequireRole } from './features/auth/require-role.tsx';
import { RequireSignIn } from './features/auth/require-sign-in.tsx';
import { ResetPasswordPage } from './features/auth/reset-password-page.tsx';
import { SignInPage } from './features/auth/sign-in-page.tsx';
import { VerifyEmailPage } from './features/auth/verify-email-page.tsx';
import { HomePage } from './pages/home-page.tsx';
import { NotFoundPage, ProblemPage } from './pages/problem-page.tsx';

/** Every page of the app. A page that needs a session goes under `RequireSignIn`. */
export const routes: RouteObject[] = [
  { path: '/sign-in', element: <SignInPage />, errorElement: <ProblemPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage />, errorElement: <ProblemPage /> },
  // The three addresses below are in emails the backend sends. Do not rename them.
  { path: '/reset-password', element: <ResetPasswordPage />, errorElement: <ProblemPage /> },
  { path: '/verify-email', element: <VerifyEmailPage />, errorElement: <ProblemPage /> },
  { path: '/invite', element: <InvitePage />, errorElement: <ProblemPage /> },
  {
    element: <RequireSignIn />,
    errorElement: <ProblemPage />,
    children: [
      { path: '/', element: <HomePage />, errorElement: <ProblemPage /> },
      {
        element: <RequireRole only="product_owner" />,
        children: [
          { path: '/hoas', element: <HoasPage /> },
          { path: '/hoas/new', element: <CreateHoaPage /> },
          { path: '/hoas/:id', element: <HoaPage /> },
        ],
      },
      {
        element: <RequireRole only="hoa_admin" />,
        children: [
          { path: '/lots', element: <LotsPage /> },
          { path: '/guards-and-admins', element: <GuardsAndAdminsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
