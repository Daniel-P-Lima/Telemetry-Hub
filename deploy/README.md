# Deploy

Docker Compose setup and configuration for the local stack: Mosquitto, TimescaleDB, Prometheus and Grafana (both will be added later).

All commands below run from the repository root.

## First-time setup

1. Create the environment file and fill in the values:

   ```bash
   cp deploy/.env.example deploy/.env
   ```

   Quote any value that contains `#`, for example `MQTT_PASSWORD="abc#123"`, or Compose reads the rest as a comment.

2. Create the Mosquitto password file. The broker refuses anonymous clients, and the healthcheck logs in with `MQTT_USER` and `MQTT_PASSWORD`, so use the same user and password as in `deploy/.env`:

   ```bash
   docker run --rm -it -v "$(pwd)/deploy/mosquitto/config:/mosquitto/config" eclipse-mosquitto \
     mosquitto_passwd -c /mosquitto/config/passwd <MQTT_USER>
   ```

   The command prompts for the password. `-c` overwrites an existing file: leave it out to add another user.

## Start

```bash
docker compose -f deploy/docker-compose.yml up -d
```

Check that every service reports `healthy`:

```bash
docker compose -f deploy/docker-compose.yml ps
```

Mosquitto is healthy after about 10 seconds. TimescaleDB can take up to a minute.

Follow the logs of one service:

```bash
docker compose -f deploy/docker-compose.yml logs -f mosquitto
```

## Stop

Stop the containers and keep them, to start them again later with `start`:

```bash
docker compose -f deploy/docker-compose.yml stop
docker compose -f deploy/docker-compose.yml start
```

Remove the containers. The data is kept:

```bash
docker compose -f deploy/docker-compose.yml down
```

Remove the containers **and delete the TimescaleDB data**:

```bash
docker compose -f deploy/docker-compose.yml down -v
```

`down -v` does not touch Mosquitto: its data and logs live in `deploy/mosquitto/data` and `deploy/mosquitto/log`. Delete those folders by hand to reset the broker.

## After changing the configuration

Compose reads `deploy/.env` when the containers are created. After you change it or `docker-compose.yml`, run `up -d` again to recreate the affected services.

Changes to `deploy/mosquitto/config/mosquitto.conf` or `passwd` need a restart:

```bash
docker compose -f deploy/docker-compose.yml restart mosquitto
```
