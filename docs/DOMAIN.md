# Dispatch domain notes

## Attempt lifecycle

`queued → out → delivered` is the successful path. A failed attempt enters `failed`. The next assignment can return that parcel to `out`, preserving its attempt count. Recording an outcome for a parcel that is not out has no effect. A delivered parcel is terminal unless the shift is reset.

## Heuristics

The dispatcher groups nearby stops without applying strict capacity limits. For each pending parcel, rider score is current stop count multiplied by 0.75 plus distance to that rider's closest existing stop or the depot. Riders are compared in a fixed order to make ties reproducible. Within one route, the next closest stop is visited, with parcel ID breaking ties.

## Ledger

Revenue is the sum of fees for delivered parcels. Handling cost multiplies recorded attempts by the current per-attempt assumption. Handling margin is revenue less handling cost, not net profit. Remaining route distance × fuel rate is a separate planning estimate. Changing a rate recalculates the simulation; this is not transaction history.
