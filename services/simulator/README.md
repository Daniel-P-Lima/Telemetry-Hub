# Simulator

Node.js CLI that simulates a fleet of virtual cold rooms publishing readings over MQTT (FR-11). Used to test the pipeline without the firmware, for the demo, and for load testing.

## In Docker Compose

`docker compose -f deploy/docker-compose.yml up -d` already runs it, with 20 rooms (`SIM_DEVICES`), a reading every 10 s (`SIM_INTERVAL`), and the doors of `sim-003` and `sim-011` open. See [deploy/README.md](../../deploy/README.md).

The image works on its own too: options after the image name replace the default `--devices 5 --interval 10s`.

```bash
docker build -f services/simulator/Dockerfile -t telemetry-hub/simulator .
docker run --rm -e MQTT_URL=mqtt://host.docker.internal:1883 -e MQTT_USER=... -e MQTT_PASSWORD=... \
  telemetry-hub/simulator --devices 50 --interval 1s
```

## Run it from the repository

Stop the simulator container first, or both publish for the same rooms.

1. Start the broker (see [deploy/README.md](../../deploy/README.md)):

   ```bash
   docker compose -f deploy/docker-compose.yml up -d
   docker compose -f deploy/docker-compose.yml stop simulator
   ```

2. Make sure `deploy/.env` has `MQTT_URL` (for example `mqtt://localhost:1883`), `MQTT_USER` and `MQTT_PASSWORD`. The simulator reads that file; variables already set in the environment win.

3. Build the shared package once, then start the simulator from the repository root:

   ```bash
   npm run build -w @telemetry-hub/shared
   npm run simulate -w @telemetry-hub/simulator -- --devices 5 --interval 10s
   ```

   **PowerShell removes the `--` separator**, so npm swallows the flags. Use `npm.cmd` or quote the separator:

   ```powershell
   npm.cmd run simulate -w @telemetry-hub/simulator -- --devices 5 --interval 10s
   npm run simulate -w @telemetry-hub/simulator '--' --devices 5 --interval 10s
   ```

4. Check that readings arrive:

   ```bash
   docker compose -f deploy/docker-compose.yml exec mosquitto mosquitto_sub -u <MQTT_USER> -P <MQTT_PASSWORD> -t 'telemetry/+/readings' -v
   ```

Stop it with Ctrl+C: it waits for the broker to acknowledge the messages in flight (QoS 1) before exiting.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `--devices` | `1` | Number of virtual cold rooms, from 1 to 1000 |
| `--interval` | `10s` | Time between two readings of the same room: `500ms`, `10s`, `1m` |
| `--prefix` | `sim` | Device id prefix: `sim-001`, `sim-002`, ... |
| `--door-open` | none | Device id whose door is left open, so it runs about 6 °C warmer. Repeat it for several rooms |
| `-h`, `--help` | | Shows the usage |

## How the readings are generated

Each room publishes a `TelemetryPayloadV1` (the shared payload type) to `telemetry/<device_id>/readings` with QoS 1. `seq` starts at 0 and increases by one per reading of that room.

| Field | Model |
| --- | --- |
| `temperature_c` | A compressor cycle: 4 °C ± 1.5 °C as a sine wave with a 20-minute period, plus ±0.2 °C of random noise |
| `humidity_pct` | About 88 %, slightly lower when the room is warmer |
| `power_w` | About 350 W while the compressor is cooling (temperature going down), about 40 W otherwise |

Each room starts at a different point of the cycle, so a chart shows them at different temperatures, and each one waits a random delay before its first reading, so the fleet does not publish in the same millisecond.

The model lives in `src/cold-room.ts` and takes the time and the random source as parameters, so the tests pin them and check the curve exactly.
