# RouteDesk

**New: [RouteDesk Ops](https://routedesk-ops.vercel.app/)** adds shipment imports, dispatch, exception handling, COD reconciliation, and sign-in for private workspaces. [See the Ops source and deployment guide](https://github.com/ADII1205/RouteDesk/tree/routedesk-ops). The original simulator stays below.

**[Open the live demo on Vercel ↗](https://routedesk-lac.vercel.app/)** · [GitHub Pages mirror](https://adii1205.github.io/RouteDesk/)

**A courier dispatch simulator inspired by small-town depot operations in Baramati.**

![RouteDesk dispatch dashboard after assigning the sample parcels](docs/dispatch-dashboard.png)

A shift opens with 30 synthetic parcels. Assign them to three riders, inspect the proposed runs, simulate an unsuccessful attempt and see what a retry does to planned distance and handling margin.

## Try a shift

1. Choose **Assign routes**. The app builds a route for each rider.
2. Open a parcel from the manifest and choose **Simulate failure**. The stop leaves the active route and creates a handling cost.
3. Choose **Assign pending**, then **Mark delivered**. Compare recorded fees, handling margin and future fuel.
4. Filter the manifest by rider and status (the map and metrics still cover the entire shift) or edit fuel and handling assumptions. Use **Export visible CSV** to download the filtered manifest with rider, status, attempts and fee in INR. Reset to replay the scenario.

## Run and verify

Start the static server and leave it running:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 in your browser. In a separate terminal, run the Node unit tests and, with Chromium installed, the browser smoke test:

```sh
node --test
CHROMIUM=chromium node scripts/smoke.mjs
```

On Windows PowerShell, set `CHROMIUM` to the full path of your installed Chrome or Chromium executable before running the browser smoke test:

```powershell
$env:CHROMIUM = "C:\\path\\to\\chrome.exe"
node scripts/smoke.mjs
```

To manually verify the simulator, reset the sample shift, assign routes, simulate a failed delivery and reassign the pending parcel. Check that failed attempts add handling costs and that the remaining-route forecast changes when the stop leaves or rejoins the route.

The app has no dependencies, accounts, location permissions or backend. Serve the repository root on a static web host; no build command or secrets are required. The browser test uses Node 24 and a locally installed Chromium or Chrome binary.

## Design notes

| Area | Implementation |
| --- | --- |
| Manifest | Deterministic synthetic data, six sectors, COD/prepaid indicators |
| Allocation | Priority-first sorting and a distance-plus-workload assignment score |
| Routing | Nearest-neighbour ordering starting and ending at the depot |
| Economics | Fees on successful deliveries, handling charged for every attempt, fuel forecast on remaining runs |
| Interface | SVG routes, keyboard-operable manifest, live action feedback and responsive dashboard |

This is a portfolio simulator, not fleet software. The map is schematic, distance is a synthetic estimate, and the algorithm has no road graph, time windows, traffic or rider capacity limits. Handling rates are scenario assumptions, not courier prices. No real parcels or customer information are included.

See [domain notes](docs/DOMAIN.md) for the state model and economics.
