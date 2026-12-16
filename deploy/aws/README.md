# Demo on AWS

The whole pipeline runs on one EC2 instance with Docker Compose. It uses the same `deploy/docker-compose.yml` as a laptop, with the images that GitHub Actions builds. The dashboard is at `http://<public IP>`.

```
GitHub Actions ── builds images ──► ghcr.io ── docker compose pull ──► EC2 (t3.micro)
                                                                        └─ Caddy :80 ─► browser
```

**Nothing is built on the instance.** A t3.micro has 1 GB of RAM and a burstable CPU: an image build would run out of memory, or use up the CPU credits and leave the demo slow. The [Images workflow](../../.github/workflows/images.yml) builds the five images on every merge to `main` and publishes them to the GitHub Container Registry. The instance only downloads them.

## What it costs

The demo uses one t3.micro with 20 GB of disk and a public IPv4 address.

| Item | Free tier | After the free tier (us-east-1) |
| --- | --- | --- |
| t3.micro, all month | 750 h/month included | ~7.60 USD/month |
| 20 GB gp3 disk | 30 GB included | ~1.60 USD/month |
| Public IPv4 address | 750 h/month included | ~3.65 USD/month |
| Traffic out | 100 GB/month included | 0.09 USD/GB |

Accounts created after July 2025 get credits instead of the hours above. Check **Billing → Free tier** in the console. A stopped instance costs only its disk.

Prices change and differ by region: check the [EC2 pricing page](https://aws.amazon.com/ec2/pricing/on-demand/).

## 1. The instance

The demo needs an EC2 instance running **Ubuntu**, with Docker Engine 25 or later and the Compose plugin 2.24 or later. Check on the instance:

```bash
docker version --format '{{.Server.Version}}'
docker compose version
```

If `docker compose` is not found, or the versions are older, install Docker from its own repository: [Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Ubuntu's `docker.io` package is often too old.

To run `docker` without `sudo`, add your user to the `docker` group, then log out and back in:

```bash
sudo usermod -aG docker $USER
```

### Security group

In the console: **EC2 → Instances → the instance → Security → the security group → Edit inbound rules**.

| Type | Port | Source | Why |
| --- | --- | --- | --- |
| SSH | 22 | **My IP** | Only you can log in |
| HTTP | 80 | Anywhere (0.0.0.0/0) | The dashboard |

**Delete every other inbound rule**, such as a 3000 left from an earlier demo. MQTT (1883), PostgreSQL (5432) and Prometheus (9090) must not be open.

They are closed twice:

- The security group drops the traffic.
- Compose binds those ports to `127.0.0.1` only.

The "My IP" rule stops working when your home IP changes. If SSH times out, update the rule with your current IP.

### Swap

Swap is disk space the system uses as extra memory when RAM runs out. It is slow, but it turns a crash into a slowdown. One gigabyte of RAM fits the running demo with little to spare, so add 2 GB of swap once:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab   # keep it after a reboot
free -h                                                      # Swap: 2.0Gi
```

### Leftovers from an earlier demo

Containers from an earlier demo use memory and may hold port 80. List them, then stop and remove what is no longer needed:

```bash
docker ps -a
docker rm -f <container name>
docker image prune -a      # removes the images no container uses
```

## 2. First deploy

1. Clone the repository. It is public, so no credentials are needed:

   ```bash
   cd ~
   git clone https://github.com/Daniel-P-Lima/Telemetry-Hub.git
   cd Telemetry-Hub
   ```

2. Create `deploy/.env` with new passwords, different from your laptop's:

   ```bash
   cp deploy/.env.example deploy/.env
   openssl rand -hex 16      # run it twice: one password for Postgres, one for MQTT
   nano deploy/.env
   ```

   Fill in `POSTGRES_PASSWORD`, `MQTT_USER` and `MQTT_PASSWORD`. Leave the rest as it is.

   - **`DATABASE_URL` and `MQTT_URL`** are only for tools on the host, and the containers ignore them.
   - **`SITE_ADDRESS=":80"`** serves plain HTTP on the instance's IP.

   The file stays on the instance only: `.env` is in `.gitignore`.

3. Deploy:

   ```bash
   ./deploy/aws/deploy.sh
   ```

   The script:

   - pulls the code;
   - downloads the images;
   - starts the stack;
   - deletes the old images;
   - waits until the API answers through Caddy.

   The first run downloads about 1.5 GB.

4. Open `http://<public IP of the instance>`. The 20 rooms come online within about 30 seconds.

### If the pull fails with `denied` or `unauthorized`

GitHub creates packages as **private** the first time a workflow publishes them. Make each of the five public, once:

1. Open the repository on GitHub. Under **Packages** on the right, select `telemetry-hub-api`.
2. **Package settings → Danger Zone → Change visibility → Public**.
3. Repeat for `telemetry-hub-ingestor`, `-simulator`, `-web` and `-migrate`.

The code is public already, so the images hold nothing new. They contain no secrets either: passwords come from `.env` when the containers start.

## 3. Updating

1. Merge the pull request into `main`.
2. Wait for the **Images** workflow to finish: GitHub → **Actions** → Images. It takes 2 to 5 minutes.
3. On the instance:

   ```bash
   cd ~/Telemetry-Hub
   ./deploy/aws/deploy.sh
   ```

If you deploy before the workflow finishes, the instance gets the new compose file with the previous images. Run the script again when the workflow is done.

### Going back to an earlier version

Every image is also tagged with its commit, for example `sha-006a407`. To run that version, pin it in `deploy/.env` and deploy again:

```bash
echo 'IMAGE_TAG=sha-006a407' >> deploy/.env
./deploy/aws/deploy.sh
```

Remove the line to return to `latest`. The compose file and configuration come from `git`. To go back completely, also run `git checkout <commit>` before the script.

## 4. Stopping

| To | Do | The data |
| --- | --- | --- |
| Pause the demo, keep the instance | `docker compose -f deploy/docker-compose.yml stop` | Kept |
| Stop paying for the instance | **EC2 → Instance state → Stop** in the console | Kept on the disk |
| Delete everything | **Instance state → Terminate** | Lost |

`restart: unless-stopped` brings the containers back when the instance starts again. Containers stopped with `compose stop` stay stopped.

**The public IP changes** when the instance is stopped and started again: look up the new one in the console. An [Elastic IP](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/elastic-ip-addresses-eip.html) keeps the address fixed. It is billed like any public IPv4 address, plus a charge while the instance is stopped.

## Troubleshooting

### The instance is slow or a container keeps restarting

Look at memory first:

```bash
free -h                      # "available" near 0 and swap in use: memory is short
docker stats --no-stream     # memory per container
dmesg -T | grep -i "killed process"    # the kernel killed something for lack of memory
```

- If memory is short, check that the swap exists and that no leftover containers are running.
- To free about 50 MB, stop Prometheus: `docker compose -f deploy/docker-compose.yml stop prometheus`. The demo does not need it.

### The disk is full

```bash
df -h /
docker system df
docker image prune -a        # images no container uses
docker builder prune         # build cache, in case something was built here
```

The readings table grows by about 1 GB a month with 20 rooms every 10 seconds.

### The dashboard does not open from the browser

Check each layer, from the inside out:

1. **On the instance:** `curl -s localhost/api/health` should print `{"status":"ok"}`. If not, the problem is in the containers: run `deploy.sh` again and read its output, or run `docker compose -f deploy/docker-compose.yml logs`.
2. **In the security group:** port 80 must be open to `0.0.0.0/0`.
3. **In the browser:** use `http://`, not `https://`. There is no certificate without a domain.
