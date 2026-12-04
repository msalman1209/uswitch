# NexGen Power Solutions — Flutter App (uswitch)

Flutter version of the NexGen Power Solutions (uswitch) energy-comparison
website. Same branding (navy `#0A1F33` + green `#00B050`), same 6-step
energy journey, same "Your Bill" calculation, same backend API — with demo
tariffs as a fallback when the backend is down.

## What is inside

- **Home** — hero ("Switch household bills. Save hundreds."), postcode
  compare box, service cards (Energy, Broadband, Mobile, Banking,
  Insurance, Card Machines). Energy comparison is fully working; the other
  services show a "coming soon in the app" note for now.
- **Energy journey — 6 steps** (Fuel, Supplier, Billing, Your Bill, Usage,
  Tariffs) with a stepper and "Step X of 6":
  - Fuel: Electricity / Gas / Both + Residential / Business toggle, postcode
    + address lookup, business details for business customers.
  - Supplier: current-supplier grids with coloured dots and full names
    (British Gas Business, Octopus Energy for Business, TotalEnergies Gas &
    Power, E.ON Next Business, EDF Energy Business, ScottishPower Business).
  - Billing: Monthly Direct Debit / Quarterly Bill / Prepayment.
  - Your Bill: average monthly bill per fuel, Exact / Estimated pill, and
    the exact website rates — residential elec 25p/kWh + 55p/day (VAT 5%),
    residential gas 6.5p/kWh + 30p/day (VAT 5%), business elec 30p/kWh +
    45p/day (VAT 20%), business gas 8p/kWh + 35p/day (VAT 20%).
    Annual kWh = (monthly × 12 ÷ (1 + VAT) − standing × 365) ÷ unit rate.
    The matching usage-size card is auto-selected; "I don't know my bill"
    skips to Usage.
  - Usage: estimate size cards / exact kWh, contract length, optional
    MPAN/MPRN, email for the personalised quote.
  - Tariffs: deal cards (supplier, plan, annual/monthly cost, saving,
    fixed/variable, exit fee, green badge, expandable unit rates), filters
    (green only / no exit fees / fixed only) and sort (cheapest first…).
- **Switch Deal flow** — 3 steps (Review deal, Your details, Sign &
  confirm): title, name, email, phone, address, postcode, date of birth,
  business details, Direct Debit bank details, typed signature + LOA / terms
  / Direct Debit consent, then a success screen with contract reference.
- **Saved** — bookmarked deals, stored locally on the phone.
- **Account** — sign in / register against the same backend auth endpoints,
  plus a setting for the API base URL.

## Backend connection

The app talks to the same backend as the website:

- `POST /energy/jellyfish/search` — live tariff comparison
- `GET /postcode/lookup/:postcode` — address lookup
- `POST /energy/jellyfish/contract` — switch submit
- `POST /auth/login`, `POST /auth/register` — account

Default base URL is `http://localhost:5000/api` — change it in the app
(Account tab → Backend settings) or it falls back to demo data:

| Where the app runs | Base URL to use |
| --- | --- |
| Web / desktop (`flutter run -d chrome`) | `http://localhost:5000/api` |
| Android emulator | `http://10.0.2.2:5000/api` |
| Real phone on the same Wi-Fi | `http://<your-PC-LAN-IP>:5000/api` |

When the backend is unreachable the app shows demo tariffs (6 realistic UK
suppliers) with a "Demo tariffs — backend offline" note, and the switch
flow returns a clearly-marked demo confirmation instead of failing. No
secrets or API keys are stored in the app.

## Run it

```bash
cd flutter_app
flutter pub get

# Web (no Android SDK needed)
flutter run -d chrome
flutter build web --release

# Android APK (needs Android SDK + a device/emulator on your PC)
flutter run
flutter build apk --release
```

Backend first (from the repo root, same as the website):

```bash
cd backend && npm install && npm run dev   # http://localhost:5000
```

## Tests

```bash
flutter test        # bill-calculation unit tests (worked examples)
flutter analyze     # static analysis, must be clean
```

## Notes / known simplifications vs the website

- Signature is typed-only in v1 (the website also offers drawing a
  signature on a canvas).
- Saved deals open the switch flow with a default journey summary
  (postcode SW1A 1AA, medium usage) — start a fresh comparison for a
  fully pre-filled switch.
- Broadband / mobile / banking / insurance / card-machines comparison
  screens are placeholders in v1; energy is the complete flow.
