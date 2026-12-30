# Car 3D Animation Views

A real-time 3D car showroom of six Indian cars you can turn, zoom, repaint, fit with new wheels, launch from a standstill, save and book with a demo payment. Every price is shown in lakh (Indian rupees), and every car costs under ₹1 crore.

| Car | Type | Ex-showroom price |
| --- | --- | --- |
| Saathi | City hatchback, 1.2 petrol | ₹6.49 lakh |
| Sahyadri | Compact SUV, 1.2 turbo petrol | ₹10.99 lakh |
| Bijli EV | Electric SUV, 45 kWh | ₹17.49 lakh |
| Agni R | Mid-engine sports car, 2.0 turbo petrol | ₹69.9 lakh |
| Shaurya GT | Grand tourer, 3.0 twin-turbo V6 | ₹84.5 lakh |
| Vidyut E | Electric track car, two motors | ₹94.9 lakh |

All six are fictional designs with made-up Indian names, so there are no real makers' names, badges or shapes to license.

**Live demo: <https://car-3d-animation-views.vercel.app>**

![Hero](docs/hero.jpg)

## Quick start

You need **Node.js 22.12+** and **Python 3.10+**.

```bash
git clone https://github.com/yashdeshpandee/Car-3D-Animation-Views.git
cd Car-3D-Animation-Views
npm run setup     # installs everything and creates .env
npm run dev       # starts all three services
```

Open <http://localhost:5173>. Press Ctrl+C to stop.

| Command | What it does |
| --- | --- |
| `npm run setup` | Installs the frontend, the API and the Python service (in `config-service/.venv`) |
| `npm run dev` | Runs all three with live reload |
| `npm test` | Runs the frontend, Express and FastAPI tests |
| `npm run build` | Builds the site into `frontend/dist` |
| `npm --prefix frontend run models` | Rebuilds the six built-in GLB files after a design change |
| `npm --prefix frontend run build:standalone` | Makes a one-file demo that needs no server |

<details>
<summary>Run each service by hand</summary>

Both backends must have the same `INTERNAL_API_KEY`, or none at all.

```bash
# Terminal 1: FastAPI on :8000
cd config-service
python3 -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2: Express on :4000
cd api-server && npm ci && npm run dev

# Terminal 3: site on :5173
cd frontend && npm ci && npm run dev
```
</details>

### Docker

```bash
cp .env.example .env      # then set INTERNAL_API_KEY to a long random value
docker compose up --build
```

Open <http://localhost:8080>.

### Vercel

`vercel.json` runs the site, Express and FastAPI as one project. Import the repository on Vercel, choose the **Services** preset and deploy. No environment variables are needed: FastAPI has no public address there, and Vercel gives Express a private link to it.

Vercel functions have no permanent disk, so on Vercel the server stores nothing. Each visitor's own browser keeps their saved builds and receipts. (`STORAGE=browser` does the same anywhere else.)

## How the services talk to each other

```
Browser (React)
   |  /api/*            same origin: Vite proxy in development, nginx or Vercel in production
   v
Express, port 4000      the only public API
   |                    cars, saved builds, input checks, rate limits, caching
   |  POST /v1/process  JSON over HTTP, X-Internal-Key header
   v
FastAPI, port 8000      private
                        checks the options, prices the build, simulates the performance
```

When someone picks a paint colour:

1. The browser changes the colour at once, then sends `POST /api/configurations/preview` with the car id and chosen options.
2. Express checks the request and looks the car up in `shared/cars.json`. If it has priced that exact combination before, it answers from memory.
3. Otherwise Express sends FastAPI the car, the option list and the selection, so FastAPI needs no database of its own. It allows 2.5 seconds and retries once.
4. FastAPI rejects unknown options (422), adds up the price and steps a vehicle simulation forward 10 ms at a time.
5. Express returns the result. When a build is saved, it runs the same step first and then stores the build, so stored prices always come from the server and never from the browser.

**If FastAPI is down**, Express answers 503. **If Express is down**, the request fails. In both cases the browser uses its own copy of the calculation (`frontend/src/lib/estimate.js`) and keeps saved builds in local storage. A test compares the two calculations so they can't drift apart.

### API

| Route | Purpose |
| --- | --- |
| `GET /api/health` | State of both services |
| `GET /api/cars` | All cars and options |
| `GET /api/cars/:id` | One car |
| `POST /api/configurations/preview` | Price and performance without saving |
| `GET /api/configurations` | This visitor's builds |
| `POST /api/configurations` | Save `{ name, carId, selection }` |
| `GET /api/configurations/:id` | Open a shared build |
| `DELETE /api/configurations/:id` | Delete one of your own builds |
| `POST /api/payments` | Make a demo payment (also needs an `Idempotency-Key` header with a UUID) |
| `GET /api/payments` | This visitor's payments |
| `GET /api/payments/:id/receipt.pdf` | The receipt as a PDF |

Payments, and listing, saving and deleting builds, need an `X-Visitor-Id` header with a UUID. The browser creates it on the first visit. It is an anonymous key, not a login: clearing browser data loses access to the list. Add real accounts before storing anything personal.

FastAPI documents itself at <http://localhost:8000/docs>.

## Payments and receipts

**Payments are a demo. No money moves, and the site never asks for card, UPI or bank details.**

1. Clicking a price opens the payment options, with the default one already chosen (UPI). A visitor can pay the booking amount or the full price, and can make another option their default.
2. Express works out the amount again from its own prices and refuses the payment if it differs from what the visitor saw. Pressing Pay twice records one payment.
3. FastAPI draws the PDF receipt (`config-service/app/receipt.py`). It is marked as a demo receipt and is not a tax invoice.

Payments need both backends. If either is down, the visitor is told so and nothing is recorded.

Change the booking amount, default option and list of options under `payment` in `shared/cars.json`.

**To take real payments**, open a merchant account with a gateway such as Razorpay, PayU or Cashfree and replace `api-server/src/services/paymentProvider.js`. Let the gateway's own checkout collect the payment details, keep your secret key on the server, and mark a payment as paid only after checking the gateway's signature. Hosted checkouts confirm the payment after the visitor returns, so the route and the Pay button need an extra "confirm" step too. Remove the demo wording and the "Test a declined payment" box, and ask an accountant what your invoices must show for GST.

## Adding a licensed car model

See **[docs/ADDING-MODELS.md](docs/ADDING-MODELS.md)**. In short: put the `.glb` in `frontend/public/models/` and describe it in `models.json`.

The six cars included are original designs, generated by code in this repository, so there is nothing to license. If a model file is missing, broken or stalls while downloading, the browser generates the car itself and the site carries on.

## Folders

```
car-3d-animation-views/
├── shared/cars.json            cars, options, prices, simulation data (one source for all services)
├── frontend/
│   ├── public/models/          GLB files and models.json
│   ├── scripts/build-models.mjs
│   ├── src/
│   │   ├── car/                designs, solid modeller, wheels, materials, model loader
│   │   ├── scene/              3D canvas, studio light, camera, sign, airflow
│   │   ├── hooks/              GSAP scroll story, mouse / touch / keyboard control
│   │   ├── components/         header, story, configurator, dashboard, loader
│   │   └── lib/                API client, state, offline estimate
│   ├── test/
│   ├── Dockerfile, nginx.conf, vite.config.js
├── api-server/
│   ├── src/routes/             cars, configurations, payments
│   ├── src/services/           catalogue, FastAPI client, storage, payment provider
│   └── test/
├── config-service/
│   ├── app/                    main, schemas, pricing, simulation, receipt, fonts
│   └── tests/
├── scripts/                    setup, dev, test
└── docker-compose.yml
```

## Controls

| Action | Mouse | Touch | Keyboard (3D view focused) |
| --- | --- | --- | --- |
| Turn | Drag | Drag sideways | Arrow keys |
| Zoom | Ctrl + wheel, or buttons | Pinch, or buttons | `+` `-` |
| Zoom in 360° view | Wheel | Pinch | `+` `-`, Esc to close |

The plain wheel and up/down swipes always scroll the page outside the 360° view.

## Performance

- Built-in cars are about 0.7 MB each (meshopt). The first one loads behind the loading screen, the other two afterwards.
- Phones and machines with few cores start in a lighter mode: no mirror floor, no bloom. If the frame rate drops on other machines, resolution goes down first, then the effects.
- Force a mode with `?quality=high` or `?quality=low`.
- Lighting is generated, so no HDR image is downloaded. Paint changes only update material values.
- Reduced-motion settings are respected.

## Changing things

- **Prices, options, texts, engine data:** `shared/cars.json`, then restart the API.
- **Body shape:** `frontend/src/car/designs.js`, then `npm --prefix frontend run models`.
- **Camera and light per section:** the shot lists in `frontend/src/hooks/useScrollStory.js`.

## Before going live

- Set a long random `INTERNAL_API_KEY`, serve over HTTPS, and don't expose port 8000.
- Set `TRUST_PROXY` to the number of proxies in front of Express, so rate limits see real addresses.
- Saved builds and payments each live in one JSON file. Payment records hold names, emails and phone numbers, so protect that file and delete old records. That suits a single API instance. To run several, replace `api-server/src/services/store.js` with a database version of the same five methods.
