# Industrial Facility Design Challenge

An interactive, browser-based 3D world-building challenge. Participants scan a QR code, enter a team name (or play solo) and design an industrial campus by placing seven facilities on a site with roads, gates and restricted zones. Every layout is scored automatically (100 points, five criteria and penalties) and ranked on a live leaderboard.

Participants install nothing. It runs in any modern browser on phones, tablets and laptops.

---

## What's in this folder

| Path | What it is |
|---|---|
| `index.html` | Participant app: home, 3D challenge, leaderboard |
| `admin.html` | Presenter console: sessions, QR code, live leaderboard, layout viewer |
| `css/` | Styles (`style.css` app, `admin.css` presenter console) |
| `js/config.js` | **The only file you edit**: Supabase URL and anon key |
| `js/data/` | Level data: site, roads and zones (`site.js`), building catalogue (`buildings.js`), reference solution |
| `js/game/` | Rule engine (`scoring.js`), geometry, placement and interaction |
| `js/scene/` | Three.js world: renderer/camera with photo sky lighting, campus environment, modular building kit, vehicles, traffic and other animation (`life.js`), textures |
| `assets/tex/` | Photo-scanned CC0 textures and sky from Poly Haven (about 2 MB, see `assets/tex/CREDITS.md`) |
| `js/net/api.js` | Supabase (online) or localStorage (offline) data layer |
| `supabase/schema.sql` | Database tables and security policies |
| `tests/` | Automated scoring tests (`node --test`) |
| `scripts/optimise.js` | Finds high-scoring layouts (proves the scoring is fair) |
| `tools/export-glb.html` | Exports the building kit and environment as `.glb` for Unreal |
| `unreal/` | Unreal Engine project automation (Python) and exported GLBs |
| `docs/` | Presentation guide and Unreal pipeline notes |

---

## 1. Set up Supabase (shared leaderboard), about 10 minutes

Without this the app still works, but in **offline demo mode**: each device only sees its own results. For the lecture you need Supabase.

1. Go to <https://supabase.com>, sign in, and click **New project** (Free plan; pick a region in Europe).
2. When it is ready, open **SQL Editor → New query**, paste the whole of `supabase/schema.sql`, and click **Run**. You should see "Success".
3. **Create your presenter login:** **Authentication → Users → Add user → Create new user**. Enter your email and a password, and tick **Auto Confirm User**.
4. **Stop strangers creating accounts:** **Authentication → Sign In / Providers** (called "Providers" or "Settings" in older dashboards). Turn **off** "Allow new users to sign up".
5. **Copy the keys:** **Project Settings → API** (or **Data API**). Copy the **Project URL** and the **anon public** key into `js/config.js`:

   ```js
   export const SUPABASE_URL = 'https://xxxxxxxx.supabase.co';
   export const SUPABASE_ANON_KEY = 'eyJhbGciOi...';
   ```

   The anon key is meant to be public. The security policies in `schema.sql` are what protect the data: participants can only *add* a result while a session is open, and only the logged-in presenter can change or delete anything.

> Free Supabase projects pause after about a week without activity. **Open the site the day before the lecture** to wake it up.

**Already set up Supabase before 10 Dec 2026?** Also run `supabase/upgrade-1-timer-modes-reveal.sql` once in the SQL Editor (adds practice/challenge sessions, the timer and hidden results). It is safe to run twice.

## 2. Publish on GitHub Pages, about 5 minutes

1. Create a new **public** repository on GitHub, e.g. `industrial-facility-design`.
2. Upload this folder: either drag the files into the repository page (**Add file → Upload files**) or use git:

   ```bash
   git init
   git add .
   git commit -m "Industrial Facility Design Challenge"
   git branch -M main
   git remote add origin https://github.com/<your-username>/industrial-facility-design.git
   git push -u origin main
   ```

3. In the repository go to **Settings → Pages**, set **Source: Deploy from a branch**, **Branch: `main` / `(root)`**, and click **Save**.
4. After about a minute the site is live at `https://<your-username>.github.io/industrial-facility-design/`.
   - Presenter console: `…/admin.html`

The `unreal/` folder holds only small scripts and GLBs. Do **not** upload an Unreal project's `Saved/`, `Intermediate/` or `DerivedDataCache/` folders (`.gitignore` already excludes them).

## 3. Running the session in the lecture

1. Open `admin.html` on the presenter laptop and sign in.
2. **Start a new session** with **🧹 Clear & new session**, e.g. "World Building – Group 3". Every session has its own join link and QR code (`index.html?s=CODE`). Creating a new one ends the previous round: its link shows "This round has ended", and anyone still connected goes back to the join screen to enter a team name again.
   - Choose the type: **Challenge** (the default: players see their live score, and the big screen shows a live race) or **Secret round** (scores hidden until you press **Reveal winners**).
   - Every session starts in the **waiting room**: after scanning the QR code and typing a team name, people see "You're in! Waiting for the presenter to start" and the list of teams that have joined. They can read the project brief but cannot build yet.
3. Click **Live round page** to show a full-screen QR code. Before the start it shows the waiting room: the number of teams joined and their names. The console's **In the room** card shows the same list live, and during the round how many buildings each team has placed and who has submitted.
4. Set the minutes and press **▶ Start challenge** (console or presenter screen). The **live round page** opens (timer, live leaderboard, Reveal); **← Main menu** goes back to the console, and the red **Current round: LIVE** card at the top of the console brings you back to it. The console leaderboard also shows every team's live score while they build. Every phone and laptop switches to the site at the same moment, with the timer running and Submit unlocked. Teams that join late go straight in with the time left.
   - In a **Challenge** the presenter screen becomes a **Live race**: every team ranked by its current score, rows sliding up as teams overtake each other (tagged *BUILDING 5/7* or *✓ SUBMITTED*). Players see only their own score, not their position (their phone leaderboard stays hidden until the reveal). The final ranking comes from the submitted designs.
   - **Score blackout** (console: *Blackout*, default *Last 2 min*): near the end the big screen switches to "Scores frozen: final 2 minutes!" and lists only who has submitted (alphabetically). It stays frozen after 0:00 until you reveal, so the winner is a real surprise. The console leaderboard is blurred too; use **👁 Peek** to check it privately.
5. At 0:00, any team that has placed buildings but not pressed Submit has its layout **submitted automatically**. Submissions close a few seconds later. You can still use **+1 min**, **Stop timer** or **Close submissions** by hand.
6. Click **View** on any team to inspect its layout in 3D (with **Routes** turned on), or **Show reference solution** (95.6/100) to discuss trade-offs.
   - ✓ in the table means the score was re-calculated from the stored layout and matches.
7. Press **🏆 Reveal winners** and step through with **Next ▶** (or Space). First come the **special awards** for teams outside the top 3, one per team, so they never give away the podium: 🏭 Best production flow, 🚚 Best logistics, 🛡️ Safest site, 📈 Biggest climber (half-time race position → final rank; needs this console open during the round), ⚡ Fastest finisher (first complete layout). Then 3rd, 2nd and 1st place, and every phone shows its own result. Afterwards the live page and every phone show the **podium (top 3) with the full ranking underneath**.
9. **Free play** (no admin needed): the **🎯 Practise on my own** button on the home page opens the site with no waiting room and no timer, live score on, and the best score kept on that device only. It never appears on a leaderboard. Direct link: `index.html#practice`.
8. After submitting, each team sees **their own design** (view only, with their score) instead of a waiting message; **View results** opens the podium and full list once you reveal.

## 4. Run it locally (for development)

ES modules need a web server (opening the file directly will not work):

```bash
python scripts/serve.py 8000
# then open http://localhost:8000  (this server turns caching off, so a reload always shows your latest changes)
```

Tests (Node 18+, nothing to install):

```bash
node --test                 # 14 scoring and geometry tests
node scripts/optimise.js    # search for the best layout; prints its breakdown
```

Add `?debug` to the URL to expose internals as `window.__ifd` in the console.
Add `?quality=low` or `?quality=high` to override the automatic graphics level
(low = phone mode: no ambient occlusion, fewer trees and cars, 30 fps cap).

### What participants see

- **Left panel:** the seven facilities (tap or drag to place) and the Site tab.
- **Right panel: Live layout score.** A score ring, the five criteria (tap one to
  see every sub-check, its points and what to do), and a *Layout issues* list
  (unplaced buildings, rule breaks with their penalty). Tap an unplaced building
  in the list to start placing it. The ▾ arrow folds the panel away while
  building, and the choice is remembered. On phones the score button in the top
  bar opens and closes it as a drop-down.
- **Challenge rounds:** the ring shows a lock and the panel lists the guidelines
  and rule breaks only, with no numbers, until the presenter reveals the winners.
- **Traffic** button: switches the moving trucks, cars, forklift, people and
  chimney smoke on or off (off saves battery on phones).

## 5. How the scoring works

See `js/game/scoring.js`. All thresholds live in one `RULES` object.

| Criterion | Pts | Measured from the building positions |
|---|---:|---|
| Production flow | 25 | Door-to-door distance raw-material feed → production intake + production output → finished-goods intake (20); straight-through flow, no backtracking (5) |
| Logistics | 25 | Loading yard ↔ each warehouse truck dock (8 + 8); truck gate → yard (6); straight truck route does not cross parking, admin or the pedestrian walkway (3) |
| Safety | 20 | Smallest gap between industrial areas (production, maintenance, yard) and people areas (admin, parking) ≥ 25 m (8); buffer to restricted zones ≥ 15 m (6); every roofed building has a 6 m clear strip on one side for fire engines (6) |
| Space utilisation | 15 | Building footprint ÷ bounding box of the campus ≥ 45 % (10); a free 40 × 30 m expansion plot next to production (5) |
| Accessibility | 15 | Main gate → admin entrance (4); main gate → parking (2); parking ↔ admin walk (5); maintenance ↔ production (4) |
| **Penalties** | | Building in a restricted zone −10 each · building on a fire-access road −15 · loading yard > 5 m from any road −5 · overlapping pair −10 each |

Between "good" and "bad" thresholds, points scale linearly, so every metre counts. The total is clamped to 0–100. The best layout found automatically scores 95.6 (the reference solution); 100 is not reachable, because a loading yard right next to both warehouse docks ends up far from the truck gate. No layout maximises everything at once.
