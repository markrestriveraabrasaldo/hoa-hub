# Design: add-public-pages

## Decisions

1. **One table, `site_versions`.** Each row is the whole content of the three pages as JSON: the details, the texts of the home page, and the parts of the policy and the terms. A row without `published_at` is the draft, and the database allows one. Putting it live stamps that row, so nothing is copied, and the newest stamped row is what the public sees. Rows that went live are never changed again (DB-12).
2. **The content is words only.** The layout, the photos and the sample pictures are in the PWA. The backend checks the shape and the length of every field with one schema, and refuses anything else (API-5, SEC-3).
3. **Details are filled into the text where it is shown.** A text says `{app name}`, `{run by}`, `{support email}`, `{data protection officer}` or `{address}`, and the page puts the detail there. Changing a detail changes every place at once.
4. **Small marks, not HTML.** A line that starts with `- ` is a dot, a line that starts with `= ` and has a colon is a row with a bold start, and words between two `*` are in italics. The PWA draws them as React elements (WEB-10).
5. **The table belongs to no HOA.** It has no `hoa_id`, so no row security. The public route reads the live row only. Every other route is for Product Owners.
6. **The date of the policy** is `policy_at` on the version. Putting a version live keeps the earlier date when the details, the policy and the terms are the same as in the version before it.
7. **Telling people** writes one notification for each active member and admin, in the transaction that stamps the version. It is not emailed. A guard and a Product Owner have no bell, so they get none.
8. **The public pages load apart from the app** (WEB-13). The home page, the policy, the terms and the owner's screen are their own chunks. `gsap`, `lenis` and the serif come with the home page, `three` only when the reader gets near the village. The service worker does not store these chunks or the photos ahead of time, so someone who only uses the app never downloads them.
9. **Motion on the home page is GSAP with ScrollTrigger**, set up in one effect that takes the page element and cleans up after itself. Under `prefers-reduced-motion` the page draws its still layout and loads none of the motion code.
10. **One breakpoint, 760px** (UI-9), in CSS and in the motion code. The sizes inside a part come from the size of the window where the design needs it.
11. **`/` is a front door.** When the session check says nobody is signed in, it shows the home page if the pages are live, and otherwise goes to `/sign-in`. A signed-in person never sees it and goes on to their first page, as before.
12. **The links in the app** are one shared component that asks for the live pages once and draws nothing until it knows they are live, so no screen ever links to a page that is not there.
13. **The owner's screen keeps what is typed in the page** and saves the draft when the owner says so, before a preview, and before putting it live. Leaving with unsaved changes asks first.

## What can go wrong

| Risk | How it is handled |
| --- | --- |
| Pages not live, or not loading | Decisions 11 and 12 |
| No 3D, slow connection | Decision 8, and a flat drawing in place of the village |
| Less motion | Decision 9 |
| An empty detail | The backend refuses to put a draft live with an empty detail |
| Bad or long input, scripts | Decisions 2 and 4 |
| Words that are not true | A note beside each part that states a fact. Accepted risk |
| Wrong role | Decision 5 |
| Two owners at once | Last save wins. Accepted |
| Only the home page changed | Decision 6 |
| Many people to tell | Decision 7 |
| The app pays for the home page | Decision 8 |
