# Presentation guide: World Building with Unreal Engine

The core message: **world building is not decoration. It is the structured design of a space so that it works**, whether it's a game level or an industrial campus. The practical challenge lets the audience *do* world building: they organise space under rules and constraints, and the world responds.

---

## Suggested running order (≈ 35 min)

| Time | Part | What you show |
|---|---|---|
| 0–3 | **Hook** | Presenter screen with the QR code is already up. "Today you are the industrial planners." |
| 3–10 | **World-building concepts in Unreal** | Slides plus Unreal screenshots of the campus: modular kit, blockout → art pass, lighting, World Partition, LODs |
| 10–13 | **From Unreal to the browser** | The pipeline diagram (below). Why the browser, and what is lost (Lumen, Nanite) and how it is compensated |
| 13–15 | **Briefing** | Scenario, the 4 stages, scoring criteria (home screen of the app) |
| 15–19 | **Practice round** | Session type *Practice*: live score visible, everyone learns the controls and what earns points |
| 19–29 | **Challenge round** | New session type *Challenge* (site resets). **▶ Start timer & open** (10 min). Score hidden; players follow the **Guide** tab. Projector shows the countdown and "N designs submitted"; submissions close automatically at 0:00 |
| 29–32 | **🏆 Reveal winners** | Medal ceremony on the projector (Next ▶ / Space): 🥉 forklift + turtle → 🥈 penguin slide → 🥇 grand opening with lion, fireworks and crown. Phones then show each player's own result |
| 32–35 | **Debrief** | Click **Show the winning layout in 3D**, turn on **Routes**, compare with the reference solution, discuss trade-offs |

---

## How the demo maps to Unreal world-building concepts

| Unreal concept | Where it shows up in this project | Talking point |
|---|---|---|
| **Modular kit** (snap-together meshes) | Every building is assembled from the same kit pieces: wall panels, roller doors, dock doors, canopies, roof units (`js/scene/models.js`) | "Seven buildings, one kit. That is how large Unreal worlds stay consistent and cheap to build." |
| **Blockout → art pass** | The 5 m grid and footprints are the blockout; the detailed models are the art pass. Layout logic never depends on the art | Designers iterate on the blockout; artists replace it without breaking gameplay |
| **Data-driven design** (Data Assets, DataTables) | `buildings.js` and `site.js` define sizes, doors, zones and roads. Rules in `scoring.js` read only data | Change a number in a table and the whole world updates |
| **Collision and trigger volumes** | Restricted zones, fire-access roads and overlap tests are volumes the rule engine checks | Equivalent to Unreal trigger boxes and blocking volumes |
| **Level design: flow and readability** | Material flow, truck route and pedestrian route overlays; the entrance is visible from the gate | Good level design guides movement. Good plant design does the same with materials and people |
| **Environmental storytelling** | Substation with pylons, protected wetland with reeds, pipeline marker posts, trucks waiting at the gate | The world explains its own rules without text |
| **Large-world organisation** (World Partition, HLOD) | The campus sits inside an industrial park: fog hides the edge, distant scenery is low-detail | Only what matters at the current scale gets full detail |
| **Optimisation** | InstancedMesh: about 900 trees, cars and fence posts in a handful of draw calls; on-demand rendering; textures generated in code; pixel-ratio and shadow budgets for phones | In Unreal: Instanced Static Meshes / Foliage, LODs, Nanite. Same idea, different tools |
| **Interactive 3D** | Drag, rotate, live score, rule feedback | Blueprint-style gameplay logic, implemented in JavaScript |

---

## The pipeline (show this as a diagram)

```
 Unreal Engine 5 (author)                    Browser (deliver)
 ──────────────────────────                  ──────────────────────────
 Modular kit → buildings      ──.glb──►      Three.js scene
 Lighting, sky, fog, post FX                 Hemisphere + sun light, fog
 Level assembled from data                   Same data drives placement
 Cinematic screenshots                       Real-time interaction for 30+ phones
```

**Why not run Unreal itself in the browser?** A packaged Unreal project is gigabytes and needs a GPU-heavy client. Pixel Streaming needs a cloud GPU server per user. GitHub Pages serves static files only. The industry answer for *distributing* 3D worlds to many devices is the **glTF format** ("the JPEG of 3D"): author in Unreal or Blender, deliver to the web.

**What is lost in the conversion, and what replaces it:**

| Unreal feature | Browser replacement |
|---|---|
| Lumen global illumination | Hemisphere light plus tone mapping |
| Nanite virtualised geometry | Low-poly kit meshes (a few hundred kB per building) |
| Unreal material graphs | Standard PBR (base colour, roughness, metallic) |
| Virtual shadow maps | One sun shadow map with a mobile budget |

---

## Debrief questions for the audience

1. **Why did the winning layout win?** Open it in the viewer and turn on Routes. Look at where trucks and people cross.
2. **Trade-off:** a compact campus (space score) versus safety distances. Can you maximise both?
3. **What would you change in the rules?** That's world design too. The scoring thresholds are data in `RULES`.
4. **Where would Unreal add value here?** Light studies (shadow on the offices), walk-through for stakeholders, simulation of truck movements, VR review.

## Likely questions and answers

- **"Is the scoring fair or random?"** It's deterministic and calculated from positions, door orientation and distances. 14 automated tests and an optimiser verify it. The best layouts found score about 88–90; no layout maximises every criterion at once.
- **"Could people cheat?"** The layout itself is stored, and the presenter console re-scores every submission (✓/✗ column).
- **"Why Three.js and not Unity WebGL or Unreal Pixel Streaming?"** Load time and cost. The full participant app is under 5 MB and needs no server GPU.
- **"How many users?"** Supabase Realtime pushes leaderboard updates. A class of 30–100 is well within the free tier.

## Presenter console cheat sheet

| Button | What it does |
|---|---|
| **Start a new session** | Choose *Practice* (live score) or *Challenge* (score hidden, guide only) and *Teams + solo / Teams only / Solo only*. Creating a session moves every phone to it and clears their site |
| **Lobby / Open / Close submissions** | Manual control of when designs can be submitted |
| **▶ Start timer & open** | Opens submissions and starts the countdown; **+1 min** adds time; **Stop timer** removes the countdown. At 0:00 submissions close by themselves (the database also refuses late entries) |
| **👁 Peek at scores** | In a challenge, the console leaderboard is blurred so the projector never leaks it; peek only on your own screen |
| **🏆 Reveal winners** | Closes submissions, makes results public and starts the ceremony. Click again to replay it |
| **Presenter screen** | Full-screen QR code + timer + live leaderboard (or the locked "N designs submitted" view during a challenge) |

Sound: the ceremony has synthesised sound effects. Connect the laptop to the room speakers, or use the **🔊 Sound on** button to mute.
