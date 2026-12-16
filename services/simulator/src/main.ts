import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import mqtt from 'mqtt';
import { deviceId, parseDeviceCount, parseDuration } from './args.js';
import { VirtualDevice } from './virtual-device.js';

const USAGE = `Usage: simulate [--devices 5] [--interval 10s] [--prefix sim] [--door-open sim-002]

  --devices    number of virtual cold rooms (1-1000, default 1)
  --interval   time between readings of each room: 500ms, 10s, 1m (default 10s)
  --prefix     device id prefix: sim -> sim-001, sim-002 (default sim)
  --door-open  device id whose door is left open, so it warms up (repeatable)

Connection: MQTT_URL, MQTT_USER and MQTT_PASSWORD, from the environment or deploy/.env.`;

function loadLocalEnv(): void {
  // Running from the repo, reuse deploy/.env. In a container the file does not
  // exist and the variables come from the environment instead.
  const envPath = fileURLToPath(
    new URL('../../../../deploy/.env', import.meta.url),
  );
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

function readOptions() {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      devices: { type: 'string', default: '1' },
      interval: { type: 'string', default: '10s' },
      prefix: { type: 'string', default: 'sim' },
      'door-open': { type: 'string', multiple: true, default: [] },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  return {
    help: values.help,
    devices: parseDeviceCount(values.devices),
    intervalMs: parseDuration(values.interval),
    prefix: values.prefix,
    doorOpen: new Set(values['door-open']),
  };
}

function main(): void {
  let options: ReturnType<typeof readOptions>;
  try {
    options = readOptions();
  } catch (error) {
    // Show the message, not a stack trace: the user typed a bad argument.
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(1);
  }

  if (options.help) {
    console.log(USAGE);
    return;
  }

  loadLocalEnv();
  const url = process.env.MQTT_URL;
  if (!url) {
    console.error('MQTT_URL is not set: see services/simulator/README.md');
    process.exit(1);
  }

  // Spread the rooms evenly around the compressor cycle, so the chart shows
  // rooms at different temperatures instead of identical lines.
  const devices = Array.from({ length: options.devices }, (_, i) => {
    const device = new VirtualDevice({
      id: deviceId(options.prefix, i + 1),
      phase: (2 * Math.PI * i) / options.devices,
    });
    device.doorOpen = options.doorOpen.has(device.id);
    return device;
  });

  const client = mqtt.connect(url, {
    username: process.env.MQTT_USER,
    password: process.env.MQTT_PASSWORD,
  });

  const timers: NodeJS.Timeout[] = [];
  let published = 0;

  const publish = (device: VirtualDevice) => {
    const reading = device.nextReading();
    client.publish(device.topic, JSON.stringify(reading), { qos: 1 }, (err) => {
      if (err) {
        console.error(`publish failed for ${device.id}: ${err.message}`);
      } else {
        published++;
      }
    });
  };

  client.once('connect', () => {
    console.log(
      `connected to ${url}: ${devices.length} device(s), one reading every ${options.intervalMs} ms each`,
    );

    for (const device of devices) {
      // Random start delay (jitter) so N devices do not publish in the same
      // millisecond every interval, like real sensors that were not switched
      // on at the same time.
      const jitter = Math.random() * options.intervalMs;
      timers.push(
        setTimeout(() => {
          publish(device);
          timers.push(setInterval(() => publish(device), options.intervalMs));
        }, jitter),
      );
    }

    timers.push(
      setInterval(() => console.log(`${published} readings published`), 30_000),
    );
  });

  client.on('error', (err) => console.error(`mqtt error: ${err.message}`));

  // Ctrl+C or `docker stop`: stop the timers, then let the client flush the
  // QoS 1 messages still waiting for an acknowledgement before exiting.
  const shutdown = () => {
    for (const timer of timers) clearTimeout(timer);
    console.log(`stopping after ${published} readings`);
    client.end(false, {}, () => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main();
