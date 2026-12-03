# RouteDesk Ops

Courier operations software for a small depot. Import the manifest, assign riders, resolve failed deliveries, and reconcile collected COD. The old RouteDesk simulator is preserved separately on the default branch.

## How to try it

1. Open the sample workspace and visit **Shipments**.
2. Create a shipment or use **Import CSV** with the downloadable template. Every row is validated before the batch is accepted.
3. Assign the shipment to a rider. Record a delivery exception, queue it for retry, then dispatch it again.
4. Mark it delivered and open **COD ledger**. An owner can confirm the handover once. **Activity** records each write.

The sample workspace starts with synthetic data and stores changes on the device only. Do not enter customer data in demo mode. The shift brief and Copilot’s exact workspace answers use explicit rules. Optional AI tips do not receive workspace records.

## Run and test

Requires Node 24 and Python 3 for the development server.

    npm ci
    npm test
    npm run build
    python3 -m http.server 8080 --directory dist

The integration test runs the actual migration on embedded PostgreSQL (PGlite), then checks anonymous denial, tenant isolation, atomic batch rejection, optimistic locking and owner-only reconciliation. Public route smoke checks are separate from signing into a hosted Auth account.

## Deploy a private pilot

- Use a dedicated Supabase project. Apply [sql/001_workspace.sql](sql/001_workspace.sql) once. Keep **rd_private** out of the PostgREST exposed schema list.
- Configure the actual production origin in Authentication → URL Configuration. Set up the auth mail sender, signup policy, password recovery and optional MFA before onboarding an external customer. An administrator can alternatively provision a confirmed user in the Supabase Auth dashboard.
- Add the exact, verified owner email to **rd_private.owner_allowlist** via the SQL editor. Use the private admin console, not a public repository. Only authenticated and confirmed emails on this allowlist can create workspaces.
- After provisioning and verifying additional users, an administrator can grant access by inserting their **auth.users.id** and the target workspace’s ID into **public.rd_members** with role **operator**. An owner can reconcile cash; an operator can manage shipments but cannot settle cash. Removing membership denies data at the next request.
- In Vercel, set **RD_SUPABASE_URL** to the project HTTPS URL and **RD_SUPABASE_PUBLISHABLE_KEY** to its **sb_publishable_** key. Do not use a Supabase secret/service-role key here; the build accepts only a public client key. If neither setting is present, the production build is demo-only. The included configuration runs **npm ci**, then **npm run build**, and serves **dist**.
- Confirm anonymous access is denied, then sign in with a test owner and test operator and run the workflow above using synthetic records. Before importing real data, confirm backup, retention, access review, and recovery procedures for your organization.

## Product boundaries

This is a private operational pilot, not a billing or carrier integration. It has a limit of 400 shipments per workspace and 200 per import. It accepts a recipient label, not a phone number or full address. No route optimization, live driver location, SMS, payments, subscriptions or automatic reconciliation. All amounts are INR integer minor units. CSV output neutralizes spreadsheet formulas. Database audit events are append-only through the browser API. Workspace history displays the latest 100 events; the database retains the full log until an administrator applies a retention policy.

## Copilot and voice

Open **Copilot** from any workspace screen. The default read-only assistant answers from the exact record totals already shown in RouteDesk. It does not change shipments and it does not save chat history. **Use mic** provides browser dictation when supported, and **Read replies** uses speech synthesis. The browser may send microphone audio to its own speech service, so do not speak customer details. Review the transcript before tapping **Send**. Unsupported devices can type the same questions.

**Privacy and AI options** offers optional Chrome Prompt API tips on supported devices. If Chrome needs its on-device model, select **Set up on-device AI**. The default assistant always works without a key, model download, or connection to an AI provider.

### Optional Gemini API

The live deployment does not enable Gemini by default. To enable it, use a Gemini API project that has the approved quota and billing controls, and enter these as server-side Vercel environment variables (never in `config.js` or a commit):

- `RD_GEMINI_ENABLED=true`
- `RD_GEMINI_API_KEY`
- `RD_GEMINI_MODEL` (select a model eligible for your plan)
- `RD_SUPABASE_URL` and `RD_SUPABASE_PUBLISHABLE_KEY` for the membership check

Apply `sql/002_copilot_budget.sql` after the base migration. The endpoint must be deployed as a Vercel function. Requests require a signed-in member and are capped at six per user per hour, 24 per workspace per UTC day, and 100 across the pilot per UTC day. These are application caps, not a provider billing guarantee. The endpoint has an allowlist of fixed workflow prompts. It never forwards chat text, names, shipment data, COD values, account tokens, or workspace IDs to Gemini. [Check Gemini pricing and terms](https://ai.google.dev/gemini-api/docs/pricing) before enabling the provider.
