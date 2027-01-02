import type { RouteObject } from 'react-router';
import { StopEmailsPage } from './features/announcements/stop-emails-page.tsx';
import { SupportPostsPage } from './features/announcements/support-posts-page.tsx';
import { ForgotPasswordPage } from './features/auth/forgot-password-page.tsx';
import { AccountPage } from './features/auth/account-page.tsx';
import { AuditTrailPage } from './features/auth/audit-trail-page.tsx';
import { ContactDetailsPage } from './features/auth/contact-details-page.tsx';
import { CreateHoaPage } from './features/auth/create-hoa-page.tsx';
import { EstatesPage } from './features/auth/estates-page.tsx';
import { HoasPage } from './features/auth/hoas-page.tsx';
import { InvitePage } from './features/auth/invite-page.tsx';
import { JoinPage } from './features/auth/join-page.tsx';
import { LotsPage } from './features/auth/lots-page.tsx';
import { MembersPage } from './features/auth/members-page.tsx';
import { ProductOwnersPage } from './features/auth/product-owners-page.tsx';
import { RequestsPage } from './features/auth/requests-page.tsx';
import {
  DeskOfAdmins,
  MemberTabs,
  RequireAdmin,
  RequireFeature,
  RequireHoa,
  RequireNotified,
  RequireRole,
} from './features/auth/require-role.tsx';
import { HomeScreenPage } from './features/auth/home-screen-guide.tsx';
import { RequireSignIn } from './features/auth/require-sign-in.tsx';
import { ResetPasswordPage } from './features/auth/reset-password-page.tsx';
import { SignInPage } from './features/auth/sign-in-page.tsx';
import { SupportPage } from './features/auth/support-page.tsx';
import { VerifyEmailPage } from './features/auth/verify-email-page.tsx';
import {
  EstateGateLogPage,
  HoaGateLogPage,
  SupportGateLogPage,
} from './features/gate-pass/gate-log-page.tsx';
import {
  PassApprovalsPage,
  PassLotsPage,
  PassRulesPage,
} from './features/gate-pass/gate-passes-page.tsx';
import { LogbookPage } from './features/gate-pass/logbook-page.tsx';
import { LotPassesPage } from './features/gate-pass/lot-passes-page.tsx';
import { NewLotPassPage, NewPassPage } from './features/gate-pass/new-pass-page.tsx';
import { LotPassPage, PassPage } from './features/gate-pass/pass-page.tsx';
import { PassesPage } from './features/gate-pass/passes-page.tsx';
import { TodayPage } from './features/gate-pass/today-page.tsx';
import { BillsPage } from './features/payments/bills-page.tsx';
import { DuesPage } from './features/payments/dues-page.tsx';
import { LotBillsPage } from './features/payments/lot-bills-page.tsx';
import { EditPaymentPage, PayPage } from './features/payments/pay-page.tsx';
import { SupportPaymentsPage } from './features/payments/support-payments-page.tsx';
import { PaymentPage } from './features/payments/payment-page.tsx';
import { PaymentsToReviewPage } from './features/payments/payments-to-review-page.tsx';
import { ReviewPage } from './features/payments/review-page.tsx';
import type { HoaFeature } from './lib/hoa-features.ts';
import {
  AnnouncementPage,
  AnnouncementsPage,
  EditAnnouncementPage,
  NewAnnouncementPage,
} from './pages/announcements-page.tsx';
import { FrontDoor } from './pages/front-door.tsx';
import { GateWithMapPage } from './pages/gate-page.tsx';
import { GuardsAndGatesPage } from './pages/guards-and-gates-page.tsx';
import { HomePage } from './pages/home-page.tsx';
import { NotificationsPage } from './pages/notifications-page.tsx';
import { NotFoundPage, ProblemPage } from './pages/problem-page.tsx';
import { PublicPages } from './pages/public-pages.tsx';
import { VisitorPage } from './pages/visitor-page.tsx';

/** The map engine is large, so it loads with the pages that need it (WEB-13). */
const loadMapPages = () => import('./pages/edit-map-page.tsx');
const loadMapPage = () => import('./pages/map-page.tsx');
/** Few people read them, so they load when someone does (WEB-13). */
const loadPolicyPages = () => import('./features/site/policy-page.tsx');
/** Only the Product Owner opens these. */
const loadAppPages = () => import('./features/site/app-pages-page.tsx');
const loadSeePages = () => import('./features/site/see-pages-page.tsx');

/** A page that breaks leaves the tabs and the menu around it, so that there is a way on. */
const inFrame = (pages: RouteObject[]): RouteObject[] => [
  { errorElement: <ProblemPage />, children: pages },
];

/** Pages that an HOA has only while the feature is on. */
const ifOn = (needs: HoaFeature, pages: RouteObject[]): RouteObject[] => [
  { element: <RequireFeature needs={needs} />, children: pages },
];

/** Every page of the app. A page that needs a session goes under `RequireSignIn`. */
export const routes: RouteObject[] = [
  {
    element: <PublicPages />,
    errorElement: <ProblemPage />,
    children: [
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      // The three addresses below, `/requests`, `/bills`, `/dues` and `/dues/monthly` are in emails the backend sends. Do not rename them.
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
      { path: '/invite', element: <InvitePage /> },
      // On paper and in chats, wherever an HOA hands out its join link. Do not rename it.
      { path: '/join/:joinCode', element: <JoinPage /> },
      // For visitors, who have no account. The address is in the link and the QR code of every pass, with the token after the `#`. Do not rename it.
      { path: '/visit', element: <VisitorPage /> },
      // For the link at the end of an Important email, with the token after the `#`. Nobody is signed in there. Do not rename it.
      { path: '/stop-emails', element: <StopEmailsPage /> },
      // For everyone. Google's sign-in screen and the home page link to them. Do not rename them.
      {
        path: '/privacy',
        lazy: async () => ({ Component: (await loadPolicyPages()).PrivacyPage }),
      },
      { path: '/terms', lazy: async () => ({ Component: (await loadPolicyPages()).TermsPage }) },
    ],
  },
  {
    // `/` is the public home page for someone who is not signed in. Every other address passes through.
    element: <FrontDoor />,
    errorElement: <ProblemPage />,
    children: [
      {
        element: <RequireSignIn />,
        errorElement: <ProblemPage />,
        children: [
          { path: '/', element: <HomePage /> },
          // All of the screen, because it points at a button of the browser.
          { path: '/account/home-screen', element: <HomeScreenPage /> },
          // A draft or an earlier version of the public pages as a page, without the menu around it.
          {
            path: '/app-pages/see/:version/:page',
            lazy: async () => ({ Component: (await loadSeePages()).SeePagesPage }),
          },
          {
            element: <MemberTabs />,
            children: inFrame([
              // For every role. It is here so that the tabs of a member stay where they are.
              {
                element: <DeskOfAdmins />,
                children: [{ path: '/account', element: <AccountPage /> }],
              },
              {
                element: <RequireRole only="hoa_member" />,
                children: [
                  ...ifOn('gate_passes', [
                    { path: '/passes', element: <PassesPage group="active" /> },
                    { path: '/passes/history', element: <PassesPage group="history" /> },
                  ]),
                  ...ifOn('dues', [
                    { path: '/bills', element: <BillsPage shown="bills" /> },
                    { path: '/bills/payments', element: <BillsPage shown="payments" /> },
                  ]),
                ],
              },
              {
                element: <RequireRole only="security" />,
                children: [
                  // It says so itself while the HOA has gate passes off: a guard has no other first page.
                  { path: '/gate', element: <GateWithMapPage /> },
                  ...ifOn('gate_passes', [{ path: '/today', element: <TodayPage /> }]),
                ],
              },
            ]),
          },
          {
            element: <RequireHoa />,
            children: inFrame([
              // `/announcements/:id` is in the emails of Important announcements. Do not rename it.
              ...ifOn('announcements', [
                { path: '/announcements', element: <AnnouncementsPage /> },
                { path: '/announcements/ended', element: <AnnouncementsPage part="ended" /> },
              ]),
              ...ifOn('map', [
                // One page for both, so that the map stays where it is between the two.
                {
                  path: '/map/dues?',
                  lazy: async () => ({ Component: (await loadMapPage()).MapPage }),
                },
              ]),
            ]),
          },
          {
            // Reached by Back, so a phone shows no tabs under them.
            element: <RequireHoa isSubPage />,
            children: inFrame([
              ...ifOn('announcements', [
                { path: '/announcements/new', element: <NewAnnouncementPage /> },
                { path: '/announcements/:id', element: <AnnouncementPage /> },
                { path: '/announcements/:id/edit', element: <EditAnnouncementPage /> },
              ]),
            ]),
          },
          {
            element: <MemberTabs isSubPage />,
            children: inFrame([
              {
                element: <RequireRole only="hoa_member" />,
                children: [
                  ...ifOn('gate_passes', [
                    { path: '/passes/new', element: <NewPassPage /> },
                    { path: '/passes/:id', element: <PassPage /> },
                  ]),
                  ...ifOn('dues', [
                    { path: '/bills/pay', element: <PayPage /> },
                    { path: '/bills/payments/:id', element: <PaymentPage /> },
                    { path: '/bills/payments/:id/edit', element: <EditPaymentPage /> },
                  ]),
                ],
              },
            ]),
          },
          {
            element: <RequireRole only="product_owner" />,
            children: inFrame([
              { path: '/estates', element: <EstatesPage /> },
              { path: '/product-owners', element: <ProductOwnersPage /> },
              { path: '/hoas/new', element: <CreateHoaPage /> },
              // One page for both, so that the list stays where it is.
              { path: '/hoas/:id?', element: <HoasPage /> },
              {
                path: '/app-pages/:part?',
                lazy: async () => ({ Component: (await loadAppPages()).AppPagesPage }),
              },
              { path: '/hoas/:id/support', element: <SupportPage /> },
              { path: '/hoas/:id/support/payments', element: <SupportPaymentsPage /> },
              { path: '/hoas/:id/support/gate-log', element: <SupportGateLogPage /> },
              { path: '/hoas/:id/support/announcements', element: <SupportPostsPage /> },
              {
                path: '/hoas/:id/map/edit',
                lazy: async () => ({ Component: (await loadMapPages()).SupportEditMapPage }),
              },
            ]),
          },
          {
            element: <RequireRole only="hoa_admin" />,
            children: inFrame([
              { path: '/requests', element: <RequestsPage /> },
              ...ifOn('dues', [
                { path: '/payments', element: <PaymentsToReviewPage /> },
                { path: '/payments/:id', element: <ReviewPage /> },
              ]),
              ...ifOn('gate_passes', [
                { path: '/gate-passes', element: <PassApprovalsPage /> },
                { path: '/gate-passes/lots', element: <PassLotsPage /> },
                { path: '/gate-passes/rules', element: <PassRulesPage /> },
                { path: '/gate-passes/log', element: <HoaGateLogPage /> },
                { path: '/gate-passes/:id', element: <LotPassPage /> },
                { path: '/gate-passes/lots/:id', element: <LotPassesPage /> },
                { path: '/gate-passes/lots/:id/new', element: <NewLotPassPage /> },
              ]),
              { path: '/members', element: <MembersPage part="residents" /> },
              { path: '/members/removed', element: <MembersPage part="removed" /> },
              { path: '/lots', element: <LotsPage /> },
              { path: '/contact-details', element: <ContactDetailsPage /> },
              ...ifOn('map', [
                {
                  path: '/map/edit',
                  lazy: async () => ({ Component: (await loadMapPages()).EditMapPage }),
                },
              ]),
              ...ifOn('dues', [
                { path: '/dues', element: <DuesPage part="balances" /> },
                { path: '/dues/monthly', element: <DuesPage part="monthly" /> },
                { path: '/dues/charge', element: <DuesPage part="charge" /> },
                { path: '/dues/lots/:id', element: <LotBillsPage /> },
              ]),
            ]),
          },
          {
            element: <RequireRole only="estate_admin" />,
            children: inFrame([{ path: '/gate-log', element: <EstateGateLogPage /> }]),
          },
          {
            element: <RequireNotified />,
            children: inFrame([{ path: '/notifications', element: <NotificationsPage /> }]),
          },
          {
            element: <RequireAdmin />,
            children: inFrame([
              { path: '/guards-and-admins', element: <GuardsAndGatesPage part="gates" /> },
              { path: '/guards-and-admins/people', element: <GuardsAndGatesPage part="people" /> },
              {
                path: '/guards-and-admins/invites',
                element: <GuardsAndGatesPage part="invites" />,
              },
              ...ifOn('gate_passes', [{ path: '/logbook', element: <LogbookPage /> }]),
              { path: '/audit-trail', element: <AuditTrailPage /> },
            ]),
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];
