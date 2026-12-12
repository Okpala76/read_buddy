# ReadOn upgrade

8/8 verified on dev/readon-eight. Production excluded.

- [x] Physical copy and logs
- [x] Design skill
- [x] Book cards
- [x] Post-reading screens
- [x] Reminder delivery
- [x] Pending invitations
- [x] Responsive design
- [x] Regression suite

1. Attach physical editions to PDFs. Passed 28 targeted tests and typecheck.

2. Add ReadOn design skill. Validated metadata, paths and review checklist.

3. Promote reading actions on responsive book cards. Passed 14 tests.

4. Split celebration, note and buddy steps. Passed 13 reading flow tests.

5. Keep routine reminders out of the inbox. Passed 66 notification and delivery tests.

6. Surface pending invitations on launch. Passed seven panel and database tests.

7. Refresh shared layout, navigation and controls. Passed 19 UI tests and typecheck.

8. Cover legacy PDFs and complete post-reading transitions. pnpm verify passed with 621 tests in 79 files, including local PostgreSQL integration, formatting, lint, typecheck and optimized build. Signed-in device walkthroughs and real push delivery remain untested.
