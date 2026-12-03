# RouteDesk Ops

Courier operations software for a small depot. Import the manifest, assign riders, resolve failed deliveries, and reconcile collected COD. The old RouteDesk simulator is preserved separately on the default branch.

## How to try it

1. Open the sample workspace and visit **Shipments**.
2. Create a shipment or use **Import CSV** with the downloadable template. Every row is validated before the batch is accepted.
3. Assign the shipment to a rider. Record a delivery exception, queue it for retry, then dispatch it again.
4. Mark it delivered and open **COD ledger**. An owner can confirm the handover once. **Activity** records each write.

The sample workspace starts with synthetic data and stores changes on the device only. Do not enter customer data in demo mode. The shift brief uses explicit rules; it is not an AI model and does not send data to one.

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
