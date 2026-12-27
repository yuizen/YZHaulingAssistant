# YX Hauling Assistant — Desktop Telemetry Bridge Protocol (`v1`)

Optional read-only WebSocket contract for forwarding Star Citizen 5.0 gRPC telemetry (`sc.game.telemetry.v1`) from your local desktop bridge to the web app. The web app works 100% without this bridge.

## Endpoint
- Default URL: `ws://127.0.0.1:47821/telemetry` (configurable inside the **Bridge** modal)
- Direction: Server → Client JSON text frames
- Cadence: ~`1–2 Hz` (throttle from the game's ~20 Hz stream), plus immediate push when `location`, `ship`, `showLocation`, or `trackedContract.revision` changes.
- Security: Keep the Star Citizen Comms `Bearer <passphrase>` strictly inside your desktop bridge. Never send it to the browser. Validate the WebSocket `Origin` header on localhost.

## Message Shape (`protocolVersion: 1`)
Every field except `protocolVersion` and `bridgeConnectedToGame` is optional:

```json
{
  "protocolVersion": 1,
  "bridgeConnectedToGame": true,
  "location": {
    "system": "Pyro",
    "name": "Ruin Station"
  },
  "ship": {
    "name": "Drake Ironclad",
    "className": "DRAK_Ironclad"
  },
  "uecBalance": 12450800,
  "quantumTravel": {
    "state": "TRAVELING",
    "destinationName": "Bloom",
    "remainingDistanceM": 51950000000,
    "etaSeconds": 42.5
  },
  "trackedContract": {
    "revision": 4,
    "contractId": "redwind_large_01",
    "title": "Senior | Stellar Large Haul | to Ruin Station",
    "giverName": "Red Wind Linehaul",
    "currentObjectiveText": "Deliver Carbon to Ruin Station above Pyro VI: 230/460 SCU",
    "objectivesCompleted": 1,
    "objectivesTotal": 3,
    "endsAtUnixMs": null
  },
  "showLocation": {
    "x": -48118273977,
    "y": 48503131052,
    "z": 0,
    "raw": "Coordinates: x:-48118273977 y:48503131052 z:0"
  }
}
```

## Mapping from `sc.game.telemetry.v1` (`types.proto`)
| Bridge JSON Field | `.proto` Source | Notes |
| --- | --- | --- |
| `location.system` | `actor.state.location.hierarchy[0].display_name` | `"Stanton"`, `"Pyro"`, or `"Nyx"` |
| `location.name` | Last element of `actor.state.location.hierarchy[].display_name` | Canonical station/city/outpost name |
| `ship.name` / `ship.className` | `vehicle.state.name` / `vehicle.state.class_name` | Used to auto-match cargo bay preset |
| `uecBalance` | `actor.state.uec_balance` | Int64 aUEC balance (used for session delta) |
| `quantumTravel.state` | `vehicle.state.quantum_travel.state` | Strip `QUANTUM_TRAVEL_STATE_` prefix |
| `quantumTravel.destinationName` | `vehicle.state.quantum_travel.destination.display_name` | Shown live on `NavMap` |
| `quantumTravel.remainingDistanceM` | `vehicle.state.quantum_travel.remaining_distance_m` | Cached on jump start to calibrate `Gm` legs |
| `quantumTravel.etaSeconds` | `vehicle.state.quantum_travel.eta_seconds` | Seconds remaining |
| `trackedContract` | `actor.state.tracked_contract` | Cache `details` on bridge side—game only sends `details` once per `revision` |
| `showLocation` | Optional clipboard watcher for `/showlocation` | App also accepts manual paste with no bridge |
