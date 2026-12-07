# AWS Resize Guide: Adroit Server t3.large → t3.small

**Account:** GatewayProperty · **Region:** Europe (Stockholm) `eu-north-1` · **Prepared:** 7 December 2026

## Why

The November 2026 AWS bill was **USD 101.45 (~30,400 LKR)**, about double the usual cost. The cause is the Adroit server running as a **t3.large** (USD 62.21/month).
Moving it to a **t3.small** brings the bill to about **USD 52.50 (~15,750 LKR)/month**, a saving of about **USD 590 (~176,000 LKR) a year**.

| | Monthly cost | Saving |
|---|---|---|
| t3.large (now) | USD 101.45 (~30,400 LKR) | – |
| **t3.small (chosen)** | **~USD 52.50 (~15,750 LKR)** | **~USD 49/month, ~USD 590/year** |
| t3.medium (fallback) | ~USD 68.80 (~20,650 LKR) | ~USD 33/month, ~USD 395/year |

**What changes:** only the size of the Adroit server, from t3.large (8 GB memory) to t3.small (2 GB).
**What doesn't change:** the AIGPMS server, the AIGPMS database and all client data.
**Downtime:** about 5–10 minutes for hr.adroit.ae, during Part 5 only. AIGPMS isn't affected. Do this outside office hours.
**Time needed:** about 45 minutes.

Stop at each ✅ checkpoint. If anything looks different from what's described here, don't continue.

---

## Part 0: Pay the past-due bill (do this first)

1. AWS Console → **Billing and Cost Management → Payments**.
2. Pay the past-due amount of **USD 101.45**.

An unpaid bill can get **both** systems suspended.

---

## Part 1: Find the Adroit server

1. AWS Console → search **EC2** → open it.
2. Check that the region at the top right is **Europe (Stockholm)**.
3. Left menu → **Instances**. There are two servers:
   - **t3.large**: Adroit. This is the one to resize.
   - **t3.micro**: AIGPMS. **Don't touch it.**
4. Click the t3.large server and write down:
   - Instance ID: `i-.................`
   - Public IPv4 address: `...................`

✅ **Checkpoint:** you know which server is Adroit.

---

## Part 2: Check the Elastic IP (very important)

Without an Elastic IP, the server's public address **changes** when it is stopped and started, and hr.adroit.ae stops working until the DNS record is updated.

1. EC2 left menu → **Network & Security → Elastic IPs**.
2. Look for an IP whose **Associated instance ID** is the Adroit Instance ID from Part 1.

**If you find one:** go to Part 3.

**If you don't find one:**
1. **Allocate Elastic IP address → Allocate**.
2. Select the new IP → **Actions → Associate Elastic IP address**.
3. Instance: choose the Adroit server → **Associate**.
4. At the domain provider for adroit.ae, update the **A record** of `hr.adroit.ae` to the new IP.
5. Wait 10–30 minutes, then open https://hr.adroit.ae to check it works.

There's no extra charge, because it replaces the existing public IP charge.

✅ **Checkpoint:** the Adroit server has an Elastic IP, and hr.adroit.ae opens.

---

## Part 3: Back up the database and documents (no downtime)

1. EC2 → select the Adroit server → **Connect → EC2 Instance Connect → Connect**. A terminal opens in your browser.
2. Check the containers are running:
   ```bash
   docker ps
   ```
   You should see containers whose names end in `db`, `app`, `backup` and `proxy`.
3. Go to the deploy folder and run a backup:
   ```bash
   cd "$(dirname "$(find / -name docker-compose.yml -path '*deploy*' 2>/dev/null | head -1)")"
   docker compose exec backup /bin/sh /scripts/backup.sh
   docker compose exec backup ls -lh /backups
   ```
   The newest files must have **today's date**:
   - `adroit-YYYYmmdd-HHMM.dump`
   - `adroit-files-YYYYmmdd-HHMM.tar.gz`
   - `adroit-YYYYmmdd-HHMM.manifest`
4. **Extra safety (recommended):** take a full image of the server.
   - EC2 → Instances → select the Adroit server → **Actions → Image and templates → Create image**.
   - Name: `adroit-before-resize-2026-12` → **Create image**.
   - Wait until **AMIs** in the left menu shows the image as **Available**.

✅ **Checkpoint:** today's backup files exist and the image shows as Available.

---

## Part 4: Add a 2 GB swap file (no downtime)

A t3.small has only 2 GB of memory. A swap file gives the database and deploy builds room to spare.

In the same browser terminal:
```bash
free -h
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

If the first `free -h` already shows some swap, skip the rest of the commands.

✅ **Checkpoint:** the last `free -h` shows **Swap: 2.0Gi**.

---

## Part 5: Resize the server (downtime starts here)

1. EC2 → Instances → select the **Adroit (t3.large)** server.
2. **Instance state → Stop instance → Stop**. Wait until the state is **Stopped**, about 1–2 minutes.
3. **Actions → Instance settings → Change instance type** → choose **t3.small** → **Apply**.
4. **Instance state → Start instance**. Wait for **Running** and **2/2 checks passed**.
5. Check that the **Public IPv4 address** is the same Elastic IP as before.

✅ **Checkpoint:** the server is running as t3.small with the same IP.

---

## Part 6: Check the system works

1. Open **https://hr.adroit.ae**. The login page must load.
2. Log in and open **Employees**, **Fleet/Assets**, **Leave** and **Documents**.
3. Open one uploaded document to check the files are there.
4. Reconnect with EC2 Instance Connect and run:
   ```bash
   docker ps
   free -h
   docker stats --no-stream
   ```
   Every container should show **Up**.

### If anything is wrong
Stop the server → **Change instance type** to **t3.medium** (4 GB) → Start.
That costs ~USD 68.80/month, which still saves ~USD 33/month.
Resizing doesn't change the database. The Part 3 backup is only for emergencies.

✅ **Checkpoint:** hr.adroit.ae works and all containers are Up.

---

## Part 7: Set a budget alert

1. **Billing and Cost Management → Budgets → Create budget**.
2. **Use a template → Monthly cost budget**.
3. Budget amount: **USD 60**.
4. Email recipients: the account owner's email.
5. **Create budget**.

AWS will send an email when the monthly cost passes USD 60.

---

## Part 8: Follow-up

- **After about a week of everything working:** delete the `adroit-before-resize-2026-12` image (**AMIs → Deregister**) and its snapshot (**Snapshots → Delete**). Otherwise it costs ~USD 1.50/month.
- **December 2026 bill:** a mix of t3.large and t3.small time.
- **January 2027 bill:** should be about **USD 52.50**. Check under **Billing → Bills → Elastic Compute Cloud**, which should show t3.small.

---

## Expected monthly cost after the change

| Item | USD | LKR |
|---|---|---|
| Adroit server (t3.small) | 15.55 | 4,670 |
| AIGPMS server (t3.micro) | 7.78 | 2,330 |
| AIGPMS database (RDS) | 16.08 | 4,820 |
| 2 public IP addresses | 7.20 | 2,160 |
| Disks (30 GB + 8 GB) | 3.35 | 1,010 |
| Tax (VAT 5%) | 2.50 | 750 |
| **Total** | **~52.50** | **~15,750** |

LKR values use 1 USD = 300 LKR. Months with 31 days cost about 3% more.

---

## Future note

When the AWS free tier ends (around **July–August 2027**), the AIGPMS database can be moved off RDS onto its own server, the same way Adroit already runs its database. That saves about another **USD 16/month (~4,800 LKR)**.

---

## Checklist

- [ ] 0. Past-due bill paid (USD 101.45)
- [ ] 1. Adroit server identified (t3.large)
- [ ] 2. Elastic IP confirmed or attached (DNS updated if needed)
- [ ] 3. Backup done and checked, and image `adroit-before-resize-2026-12` created
- [ ] 4. 2 GB swap file added
- [ ] 5. Server resized to t3.small
- [ ] 6. hr.adroit.ae tested and working
- [ ] 7. USD 60 budget alert created
- [ ] 8. Old image and snapshot deleted after 1 week
- [ ] 9. January 2027 bill checked (~USD 52.50)
