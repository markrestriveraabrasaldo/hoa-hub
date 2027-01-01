# Tasks: add-announcements

Mark chooses the look from samples before task 2.1 starts. Task 3.1 writes that look down once the screens of 2.1 to 2.5 follow it.

- [ ] 1.1 The two tables by a generated migration, with row security on the HOA, forced; verify the test that lists every table of an HOA. Posts of an HOA: write, list, open, edit, also by two admins after each other, end by hand and show again, delete, each with its audit entry, and a request key that is unique for each HOA and admin; verify API tests, also for another HOA, and for an edit, an end and a delete by a member, a guard, a Product Owner and an Estate Admin
- [ ] 1.2 Who sees a post, fixed when it goes out, and guards without posts for residents, in the list, by address and for the photo; verify API tests
- [ ] 1.3 The photo: checked for its type and for at most 10 MB, made smaller, cleaned of hidden details, stored, and served only to readers, and removed when the post fails or is deleted, with the daily job for what was left behind, which can run twice without harm; verify API tests with a wrong file, with storage down, with a failed post and with a delete
- [ ] 1.4 Pinned post, with its audit entries, also with two admins at once; verify API tests
- [ ] 1.5 The list in pages of 10. Seen marks, deleted with the post and when a person is removed, what is new, also for someone who joined after a post went out, the news in the bell only for posts the person may see now, and the count without names; verify API tests
- [ ] 1.6 Important emails: once, to one person each, the limit of 3 a day that also counts deleted posts, tried again, fixed when posted, and not sent to people who are removed, locked or not approved, or for deleted posts; verify API tests with the email service down, with an edit that tries to change Important, and with two admins at the same moment
- [ ] 1.7 The switch: starts off, every route refused while off, the count before turning off, emails wait; verify the test that goes through all routes
- [ ] 1.8 Reading in the support view, recorded; verify API tests
- [ ] 1.9 Logs with ids only for posts, emails and links; verify a test that reads the log lines. Stopping the emails: the link with its token, pressed once or twice, the one-click headers and their request, the limit of 10 wrong links in 10 minutes for each address on the public route, the choice on the membership, and nobody else seeing it; verify API tests with a wrong token, with a link that is only opened, with a second email, and with too many tries from one address
- [ ] 2.1 The list and a post for members and guards, with what is new, the pinned one, the HOA office contact, the empty list, a web address as plain text, and a photo that does not load; verify unit tests
- [ ] 2.2 Writing, editing, pinning, ending and deleting for admins, with the count, Ended, and the line about not naming residents; verify unit tests, also for what the form refuses
- [ ] 2.3 Menus, the bell and the Features page with Announcements; verify unit tests
- [ ] 2.4 The whole story in a browser: an admin posts, a member reads it, a guard does not see a post for residents; verify a browser test
- [ ] 2.5 The page of the link that stops the emails, and the switch on the Account page; verify unit tests
- [ ] 3.1 The look that Mark chose, in `docs/design/paper-pass.md`; verify that the screens of 2.1 to 2.5 use only tokens of the theme, in review
