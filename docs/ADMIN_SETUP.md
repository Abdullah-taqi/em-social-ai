# Super Admin set-up and recovery (ADM-11 to ADM-14)

Plain steps for the person who runs the servers. Nothing here is reachable from the web app. No password is ever typed into a script, saved, printed or committed.

## 1. First Super Admin (one time)

1. Run the database update first. The app applies new database changes by itself when it starts, so deploy the latest version and wait for Render to show "Live".
2. Make sure the person has an account: they open the app, press "Create account", and use the email that will be the administrator. They choose their own password. (Skip this if they already use the app.)
3. On your computer, in the project folder, with `DATABASE_URL` in the `.env` file (it is the same one the app uses; it stays on your computer and is never committed), run:

   `npm run bootstrap-admin -- the-admin@email.com`

   - If that account exists, it becomes a Super Admin at once. The script says "Done".
   - If it does not exist yet, the script prints a one-time link instead. It works once, only for that email, and expires in 24 hours. It is shown only on your screen, and only a scrambled copy is stored. Send it only to that person. They create the account, sign in, open the link, and press "Accept invitation".
4. The administrator opens **Admin**. Before anything else opens, the app asks them to set up two-step sign-in: scan the picture with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) and type the 6-digit code. From then on every sign-in to Admin asks for a code.

Running the script again for the same person says "already" and changes nothing.

**Alternative without your computer:** in the Supabase dashboard, open SQL Editor and run `select private.bootstrap_admin('the-admin@email.com');`. The result is `granted`, `already`, or `invite:` followed by the one-time code. The link is then `https://em-social-ai.onrender.com/admin-invite#` followed by that code. Do not save the query result.

Turn on two-step sign-in in Supabase first (Authentication, Multi-Factor, allow "TOTP"). Without it the Admin area cannot be opened, because the app requires a code.

## 2. More administrators

Only from **Admin, Administrators**. An administrator who can manage administrators:
- invites by email and chooses permissions: *customers and businesses*, *platform switches*, *administrators*;
- gets a one-time link to send (the app does not send email yet). It works once, only for that email, and expires in 3 days;
- can cancel an invitation, suspend, restore, remove access, or change permissions.

Each of those asks for a reason, a confirmation, and a two-step code from the last 30 minutes. A suspended or removed administrator is locked out on their very next click.

## 3. Cannot lock yourself out

- Nobody can change their own access.
- The last active administrator who can manage administrators cannot be suspended, removed or reduced by anyone. The database refuses it.
- If everyone is somehow locked out (for example, the only administrator lost their phone and their authenticator backup), run `npm run bootstrap-admin -- the-admin@email.com --recover` with `DATABASE_URL`. This is the recovery mechanism. It is logged as "admin recovered". The recovered person must set up two-step sign-in again; remove the old authenticator device in Supabase, Authentication, Users, if needed.

## 4. Forgotten password

Administrators use the normal "Forgot password" on the sign-in page. Supabase emails a reset link. After the reset they still need their two-step code.

## 5. Activity log

**Admin, Activity log** shows who did what, to whom and why. It can be searched. Lines cannot be edited or deleted, and never hold passwords, links or codes.

## Not built yet (owner sections 33 and 34, saved in this folder)

Plans and manual payments, entitlements, renewals, feature controls at five levels, a separate admin web address, emailed invitations and ending a suspended administrator's sign-in at Supabase (the app already refuses them on every request). See `PROJECT_STATUS.md`.
