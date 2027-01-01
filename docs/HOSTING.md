# Hosting: the online test version

The app runs at Render on its free plan, for testing only. `render.yaml` at the repo root says what Render sets up. This page is what a person does by hand, once.

> **Made-up people only.** The database is not backed up and expires after 30 days. Never run `pnpm db:seed` against it: the password of the seeded accounts is public, and the seed refuses to.

## The parts

| Part | Where | Cost |
| --- | --- | --- |
| Backend and PWA, one server on one address | Render, Singapore, free plan | $0 |
| Database, PostgreSQL 18 with PostGIS | Render, Singapore, free plan | $0 |
| Receipts and map pictures | Cloudflare R2, a private bucket | $0 up to 10 GB |
| Email | Resend | $0 up to 100 a day |
| Web address | A sub-address of a domain at Cloudflare | $0 extra |

What the free plan means:

- The server sleeps after 15 minutes without a visit. The next visit takes about a minute.
- Hourly work, such as reminders, waits while it sleeps.
- The database expires 30 days after it is made. Upgrade it within 14 days after that, or it is deleted.
- Render blocks the usual email ports (25, 465 and 587) on the free plan, so email goes out on port 2465.

## Set it up

The examples use `hoa-test.example.com`. Use your own domain wherever it says `example.com`. Keep every key in a password manager and in Render, never in chat, in GitHub or in a file in this repo.

### 1. File storage (Cloudflare R2)

1. In the Cloudflare dashboard, open **R2 object storage** and turn it on.
2. Create a bucket named `hoa-hub-test`. Leave public access off.
3. In the bucket, open **Settings**, then **CORS Policy**, then **Add CORS policy**. On the **JSON** tab, paste this with your own address:

   ```json
   [{ "AllowedOrigins": ["https://hoa-test.example.com"], "AllowedMethods": ["GET"] }]
   ```

4. Go back to the R2 overview. Next to **API Tokens**, choose **Manage**, then create a token with **Object Read & Write** for this bucket only.
5. Keep the **Access Key ID**, the **Secret Access Key** and the S3 address (`https://<account id>.r2.cloudflarestorage.com`). The secret is shown once.

### 2. Email (Resend)

1. Make an account at [resend.com](https://resend.com) and open **Domains**.
2. Add `hoa-test.example.com`. A sub-address keeps email you already have on the main domain apart.
3. Choose **Sign in to Cloudflare** so Resend adds the records itself, then wait until the domain says it is verified.
4. Under **API Keys**, create a key that may only send, for this domain only. It is shown once.

### 3. The app (Render)

1. Make an account at [render.com](https://render.com) with GitHub, and give it access to this repository only.
2. Choose **New**, then **Blueprint**, then this repository. Render reads `render.yaml` and asks for these values:

   | Name | Value |
   | --- | --- |
   | `APP_URL` | `https://hoa-test.example.com` |
   | `SMTP_URL` | `smtps://resend:<your Resend key>@smtp.resend.com:2465` |
   | `MAIL_FROM` | `HOA Hub <no-reply@hoa-test.example.com>` |
   | `STORAGE_ENDPOINT` | the S3 address from step 1 |
   | `STORAGE_BUCKET` | `hoa-hub-test` |
   | `STORAGE_ACCESS_KEY_ID` | from step 1 |
   | `STORAGE_SECRET_ACCESS_KEY` | from step 1 |
   | `FIRST_PRODUCT_OWNER_NAME` | the first Product Owner's name |
   | `FIRST_PRODUCT_OWNER_EMAIL` | their real email address |

3. Start it, and wait until the service says **Live**.

### 4. The web address

1. In Render, open the `hoa-hub` service, then **Settings**, then **Custom Domains**, and add `hoa-test.example.com`.
2. In Cloudflare, open the domain, then **DNS**, then **Records**. Add a **CNAME** named `hoa-test` that points to the service's `onrender.com` address, with **Proxy status** set to **DNS only**. Leave it so: another proxy would change `TRUSTED_PROXIES`.
3. Wait until Render says the certificate is issued, then open `https://hoa-test.example.com`. Always use this address. On the `onrender.com` one, sign-in is refused.

### 5. The first sign-in

1. Choose **Forgot password** and type the first Product Owner's email.
2. Set a password through the link in the email, then sign in. The app asks to set up a sign-in code. Have a free authenticator app ready on your phone, and keep the 8 backup codes somewhere else.
3. Create a made-up HOA and invite its first HOA Admin.
4. To add another Product Owner, open **Product owners** in the menu and choose **Invite**. Changing `FIRST_PRODUCT_OWNER_EMAIL` adds nobody once there is one.

If no email comes, look in the service's **Logs** for the line `first_product_owner`. `added` or `already_there` is right. `email_in_use` means the address already belongs to an account that is not a Product Owner.

#### If a sign-in code is lost

A Product Owner turns off the code of an admin on their Account page, under **Help an admin**. If the only Product Owner has lost both the phone and the backup codes, clear their code in the database, with their email in place of the example:

```sql
WITH who AS (SELECT id FROM accounts WHERE email = 'owner@example.com'),
  codes AS (DELETE FROM backup_codes WHERE account_id IN (SELECT id FROM who)),
  browsers AS (DELETE FROM trusted_browsers WHERE account_id IN (SELECT id FROM who))
DELETE FROM sign_in_codes WHERE account_id IN (SELECT id FROM who);
```

They set up a new one at the next sign-in. Changing `AUTH_SECRET` makes every sign-in code stop working, so do the same for everyone who has one after that.

### 6. Google sign-in

Optional. Without it the app says that Google sign-in is unavailable, and email and password keep working.

1. In the [Google Cloud console](https://console.cloud.google.com/), make a project. Google asks for 2-Step Verification on this account first.
2. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and choose **Get started**. Fill in the name of the app and an email for support, and pick **External**. Leave the logo out, because Google reviews it.
3. Under **Clients**, choose **Create client**, then **Web application**. Under **Authorized redirect URIs**, add `https://hoa-test.example.com/api/auth/callback/google`.
4. In Render, open the `hoa-hub` service, then **Environment**, and add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in one go. The app does not start with only one of them. Google shows the secret once.
5. Choose **Save and deploy**.

Leave the app on **Testing** at Google. We ask for the name, email and profile only, so [everyone can use it](https://support.google.com/cloud/answer/15549945) without being on a list. Before the real launch, fill in the [Branding page](https://support.google.com/cloud/answer/15549049) with a home page, a privacy policy and terms of service, and publish it.

Google deletes a client that nobody has used for 6 months, and emails 30 days before.

## Check it once it is live

- [ ] Sign up, verify an email and approve the person.
- [ ] Sign in with Google as someone who has an account, and as someone who has none.
- [ ] Sign in as an admin with a sign-in code, and once with a backup code.
- [ ] Send a receipt photo and open it as the admin.
- [ ] Open the map on a phone, with a plan image.
- [ ] Scan a visitor's QR code with a phone's camera.
- [ ] Check `TRUSTED_PROXIES`. Render does not document how many proxies it has, and 3 comes from [a report by another user](https://community.render.com/t/what-number-of-proxies-sit-in-front-of-an-express-app-deployed-on-render/35981). Too low, and all visitors share one sign-up limit. Too high, and a visitor can dodge it.

## Moving to a paid plan

In `render.yaml`, change `plan` to `starter` for the server and `basic-256mb` for the database, and move the setup step from `startCommand` to `preDeployCommand`. Do this before any real resident uses the app.
