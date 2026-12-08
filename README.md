# Lantern Network Monitor

Lantern is a local dashboard for a network you administer. It uses the same core stack as Pollify: Next.js App Router, React, TypeScript, Tailwind CSS, Prisma, and MySQL.

- **Overview** shows recently observed devices, confirmed activity, destinations, and rule matches.
- **Devices** lists known models and addresses. Open a device to review visits and app opens or inspect DNS lookups separately. Administrators can add devices, edit labels and models, and archive or restore devices.
- **Activity matrix** puts devices on rows and sites or apps in columns. Choose columns, filter destination types, sort by a destination, and select a count to open the underlying history.
- **Site rules** creates, edits, pauses, and deletes reporting rules. An active rule shows devices with confirmed activity for that destination in the selected time range, including matches that occurred before the rule was created. Rules match the exact hostname or app ID and never alter traffic.
- **Settings** provides light and dark modes and mint, indigo, and amber accents. The default is light mode with mint.

## Run the demo

Install Node.js 22.18+ on the 22 line or Node.js 24.11+. From the project folder:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The demo needs no database or router. Its sample activity and your edits stay in the current browser. Settings can restore the sample data.

```sh
npm test
npm run build
```

## Run with local MySQL

Use MySQL 8.4 and create a dedicated empty database and account. Run the following as a MySQL administrator. Replace the example password and URL-encode special characters when putting it into the connection string.

```sql
CREATE DATABASE lantern CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'lantern'@'127.0.0.1' IDENTIFIED BY 'REPLACE_ME';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES
  ON lantern.* TO 'lantern'@'127.0.0.1';
```

1. Copy `.env.example` to `.env`. In PowerShell use `Copy-Item .env.example .env`. Leave `LANTERN_MODE=live`.
2. Set `DATABASE_URL` for that account. Run `npm run password-hash` and paste the output into `.env`. The terminal prompts for a passphrase without echoing it.
3. Follow the comment in `.env.example` to generate a collector token if you want to import devices or events.
4. Run the migration and start the app.

```sh
npm run db:migrate
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and sign in. Keep the dev server and collector endpoint bound to loopback. Match `LANTERN_ORIGIN` to the exact local address you open, including the port. The first version runs with local HTTP and no containers.

## Automatically check your own devices on Windows

Lantern can watch devices you explicitly configure while the app runs in live mode. It checks the local Windows network directly, without router credentials. Start with one device you own.

1. On that device, open the current Wi-Fi connection details and find its local IPv4 address and the Wi-Fi MAC address shown for that network. If it uses a private Wi-Fi address, use that address.
2. Add the following line to your existing `.env`. Replace the example addresses and display label with your own. For more devices, add comma-separated objects inside the same JSON array. You can also set an optional `model`.

```dotenv
LANTERN_WATCH_DEVICES='[{"ip":"192.168.254.123","mac":"02:11:22:33:44:55","hostname":"My phone","kind":"PHONE"}]'
```

3. Restart Lantern with `npm.cmd run dev` and open **Devices**. Keep the device awake during the first check.

Lantern checks the configured addresses immediately after startup and waits 30 seconds between checks. A device is added or updated when it answers a ping and its local MAC matches the configuration. The **Recently seen** status expires five minutes after the last verified response. If the device's IP or private Wi-Fi MAC changes, update `.env` and restart. Some devices ignore ping. A missed check does not establish that the device disconnected.

The built-in watcher sends observations directly to MySQL. It uses the existing database configuration and needs no collector token, additional migration, or separate terminal. These checks record device presence only.

## Import devices from a supported router

For OpenWrt or another dnsmasq router, use its existing authorized shell or export a copy of its dnsmasq IPv4 leases. OpenWrt typically stores them at `/tmp/dhcp.leases`. On the computer running Lantern, set the same collector token in your terminal environment and pipe the lease file into the importer. A file import registers the MAC address, IP address, and available hostname. The lease alone provides no current presence signal. To refresh DHCP inventory, run the importer again with a fresh file.

```powershell
Get-Content .\dhcp.leases | npm run collect:leases
```

```sh
npm run collect:leases < dhcp.leases
```

If you use a different local port, set `LANTERN_COLLECTOR_URL` to its base URL. Lease files generally lack device model information. Enter models in the device editor or supply them through your device inventory source. A device that changes its MAC address appears as a separate record.

## Collect real activity

The authenticated `POST /api/collect` endpoint accepts an authorized data source's device observations and activity events. The app ships with a lease importer. Router-specific activity extraction depends on what the router exposes. Confirmed visits and app opens require a source that can verify them, such as an approved browser or managed-device reporting system. Collect activity only on networks and devices you administer with the appropriate notice.

| Evidence | Source meaning | Used in the matrix and rules |
| --- | --- | --- |
| `VISIT` | Source confirms that a website was visited | Yes |
| `APP_OPEN` | Source confirms that an application was opened | Yes |
| `DNS_LOOKUP` | Source observed a hostname lookup, which may come from background activity | No |

Lantern stores hostnames, app IDs, and observation timestamps. Send exact hostnames without URL paths, queries, or page contents. Send up to 200 devices and 200 events per batch. Generate a unique, stable event ID per source event and reuse that ID on retry. Use a source prefix if multiple feeds send events. A `seenAt` field updates the timestamp used for the five-minute **Recently seen** status. The server accepts only valid timestamps up to one minute ahead of its clock.

This PowerShell example sends one synthetic confirmed visit to exercise a live installation. Set the collector token in your terminal environment first.

```powershell
$now = (Get-Date).ToUniversalTime().ToString('o')
$payload = @{
  devices = @(@{ mac = '02:11:22:33:44:55'; model = 'Test laptop'; kind = 'LAPTOP'; seenAt = $now })
  events = @(@{
    id = "test:$([guid]::NewGuid())"
    mac = '02:11:22:33:44:55'
    kind = 'VISIT'
    occurredAt = $now
    destination = @{ kind = 'WEBSITE'; key = 'example.com'; name = 'Example' }
  })
}
Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/collect' -Method Post `
  -ContentType 'application/json' -Headers @{ Authorization = "Bearer $env:LANTERN_COLLECTOR_TOKEN" } `
  -Body ($payload | ConvertTo-Json -Depth 5)
```

After submitting the sample, open the device history or add a rule for Example to see a match. The dashboard refreshes every 30 seconds in live mode. The default view covers the last 24 hours and can expand to 7 or 30 days. The dashboard loads at most the latest 10,000 events and displays a warning if it hits that limit. MySQL retains stored records.

## Database relationships

```mermaid
erDiagram
  Device ||--o{ Activity : records
  Destination ||--o{ Activity : identifies
  Destination ||--o| Rule : configures
```

`Device` owns the MAC identity and inventory metadata. `Destination` stores one row per unique kind and normalized key. `Activity` references those two tables. `Rule` stores a single reporting rule per destination. Rule matches are computed from activity. `AdminSession` stores expiration timestamps and hashes of random session tokens. The migration is in [prisma/migrations](prisma/migrations).

## Push the initial commit to GitHub

From this repository after signing in to GitHub CLI, run:

```sh
gh repo create lantern-network --private --source . --remote origin --push
```

If you already created an empty remote, add its URL as `origin` and push the existing `main` branch.
