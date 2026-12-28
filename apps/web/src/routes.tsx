import type { RouteObject } from 'react-router';
import { ForgotPasswordPage } from './features/auth/forgot-password-page.tsx';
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
  // The two addresses below are in emails the backend sends. Do not rename them.
  { path: '/reset-password', element: <ResetPasswordPage />, errorElement: <ProblemPage /> },
  { path: '/verify-email', element: <VerifyEmailPage />, errorElement: <ProblemPage /> },
  {
    element: <RequireSignIn />,
    errorElement: <ProblemPage />,
    children: [{ path: '/', element: <HomePage />, errorElement: <ProblemPage /> }],
  },
  { path: '*', element: <NotFoundPage /> },
];
