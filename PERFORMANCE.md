# Strata Homes walkthrough performance

## Opening scene and continuous scrolling

The preview is visible before the renderer can respond. Live time measures navigation to the first submitted interactive scene, including site preparation. House preparation continues after that point. The 60 FPS deadline is 16.67 ms per distinct pose. A Chrome display event can include a UI repaint, so display rate alone cannot establish a locked 60 FPS.

### Changes

- Start Draco and both reflection requests alongside model loading. Precompute the sky and room reflection mip levels with `node tools/bake-reflections.mjs` after changing either source panorama. These two 8-bit sRGB WebP atlases add about 1.1 MB to a cold download. If decoding fails, Three can filter the original maps at runtime.
- Compile the site and exercise the first construction materials before attaching the house. Prepare the house in construction order, bounding concurrent compilation and texture uploads. After the opening move, continue in small batches even during sustained scroll input.
- During travel, use simpler flower heads and leaf curves beyond 22 metres on desktop. Keep detailed shadow casters. Space shadow updates during planting and restore full detail when motion ends.
- Keep the caption on a consistent compositing layer and let the scroll position control its opacity directly.

### Measurement

Tests use a local production build on a PC with an RTX 3050, Chrome CPU throttling at 4× and no network throttling. This setting does not simulate a slower GPU or guarantee equivalent throttling in workers. Compact uses a 390 × 844 viewport with DPR 2 on the same PC. Each full pass includes all 17 moves in each direction, plus the first wait after wheel input. Startup varies with CPU load and shader caches.

| Run | First content (ms) | Live (ms) | Average FPS | Slowest move (FPS) | p99 (ms) | Worst (ms) | Over budget |
|---|---:|---:|---:|---:|---:|---:|---:|
| Previous desktop pass 2 | 620 | 4599 | 89.5 | 82.4 | 15.1 | 35.1 | 30 / 5424 |
| Intermediate desktop, one pending compile during motion | 844 | 6972 | 89.2 | 76.8 | 16.6 | 62.7 | 54 / 5415 |
| Intermediate compact, same queue | 132 | 4712 | 168.3 | 47.9 | 12.5 | 154.3 | 47 / 10105 |
| Final desktop, progress-based queue | 816 | 6755 | 88.1 | 80.0 | 16.9 | 107.7 | 117 / 5353 |
| Final desktop, isolated repeat | 584 | 2256 | 90.2 | 87.1 | 12.7 | 22.2 | 15 / 5457 |

In the isolated repeat the longest frame gaps for opening, roof and planting were 16.4, 13.1 and 16.1 ms respectively. The final aerial move had the largest gap at 22.2 ms. Both final desktop passes used the same production build.

At normal desktop speed the final build showed content at 528 ms and went live at 2169 ms. During a slower period, consecutive 4× startup checks measured 13252 ms for the previous build and 6284 ms for the intermediate build. These are individual local runs, not a prediction for a cold network download.

In continuous 4× scrolling from live startup through entry, waiting exclusively for idle time caused a 3999 ms stall. Allowing one pending compile during motion still caused a 3293 ms stall. The final queue uses up to six outstanding requests during motion and nine during pauses. It starts work progressively between the approach and the wall reveal. In a run overlapping CPU tests the longest gap was 406 ms, with 83 of 1156 intervals late. A separate isolated run went live in 2176 ms, averaged 90 FPS and missed 4 of 1342 deadlines, with a longest gap of 18.4 ms. These measurements do not establish a locked 60 FPS.

Before the last scheduling change, all 12 stationary image comparisons against commit `0d69c49` had a mean absolute difference below 0.026 on a 0–255 scale. The final desktop tour restored the configured maximum resolution at all 34 stops.

### Reproduce on Windows

```powershell
npm.cmd run build
$env:CPU_RATE = 4
node tests/scroll-profile.mjs check dist 1 both
node tests/yard-report.mjs review/check-pc0.json review/check-phone0.json
node tests/early-interiors.mjs
node tests/early-input.mjs
```

The continuous test sends a wheel event every 260 ms starting as soon as the scene goes live. It covers the approach through the first interior stop without the 235 ms dwell used by the full tour. Run the tests separately to avoid competing for GPU time.

## Previous production build

The target is a new camera pose every 16.67 ms or sooner. Each row covers 17 forward and 17 reverse moves on the same PC in Chrome. The test counts distinct camera poses entering the renderer. Display events can include UI changes, and a submitted pose can miss presentation. A stage averaging above 60 FPS can still stutter. The test includes the first wait after each wheel input. The first three time columns start at page navigation. Timing values are milliseconds.

| Run | First content | Renderer start | Live view | FPS | Slowest move | p95 | p99 | Longest | Late / total | Late |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Earlier desktop 4× | 692 | 742 | 4585 | 87.5 | 64.8 f17 | 14.2 | 19.6 | 33.5 | 128 / 5303 | 2.41% |
| Desktop 4× pass 1 | 600 | 282 | 5223 | 89.4 | 77 f17 | 11.7 | 16.2 | 40.3 | 38 / 5412 | 0.70% |
| Desktop 4× pass 2 | 620 | 304 | 4599 | 89.5 | 82.4 f17 | 12.1 | 15.1 | 35.1 | 30 / 5424 | 0.55% |
| Compact 4× | 120 | 209 | 3862 | 179.1 | 158.1 f10 | 6.1 | 7.6 | 24 | 2 / 10655 | 0.02% |
| Desktop normal (CSS trial) | 540 | 188 | 4773 | 89.2 | 75.3 f17 | 12.4 | 16.7 | 32.3 | 55 / 5396 | 1.02% |

### Startup and repeatability

In three additional 4× desktop launches, the opening image appeared after 592, 576 and 564 ms. The WebGL renderer started at 305, 282 and 269 ms. The live view took 4,971, 4,823 and 4,825 ms. In three subsequent launches of the previous build (review/limit-test), the corresponding live times were 11,965, 12,706 and 4,608 ms. Shader compilation and machine load varied widely. An intermediate build took 16 seconds once. The current build starts the renderer earlier, but the fastest old and new live times are very similar. These are local production builds with no network throttling.

The two current 4× desktop runs and the compact run used the released code. The normal-speed run used the same 3D code with an experimental compositor hint for the caption and progress bar. The hint failed to remove the initial pause. The 4× trial with the hint averaged 87.8 FPS with 127 of 5,323 gaps over budget and a worst gap of 49.9 ms. The hint was removed.

All stops restored the configured maximum resolution. The recorded frame gaps show that the scene still misses individual deadlines.

### Individual moves

Each cell gives average FPS, the 95th percentile frame gap and the longest gap in milliseconds. The f and r prefixes refer to forward and reverse movement respectively.

| Move | Earlier desktop 4× | Desktop 4× pass 1 | Desktop 4× pass 2 | Compact 4× | Desktop normal (CSS trial) |
|---|---:|---:|---:|---:|---:|
| f1 Groundwork | 89.4 / 11.8 / 33.5 | 88.9 / 11.8 / 40.3 | 89 / 11.7 / 35.1 | 179.7 / 6.2 / 9.4 | 88.8 / 12 / 32.3 |
| f6 Walls | 90.5 / 11.5 / 11.8 | 90.4 / 11.6 / 13.7 | 90.5 / 11.6 / 13.4 | 180.3 / 6 / 6.6 | 90.2 / 11.3 / 16.7 |
| f7 Roof | 90.6 / 11.6 / 12.1 | 90.6 / 11.5 / 11.8 | 90.5 / 11.5 / 12.4 | 179.7 / 6 / 7.9 | 90.8 / 11.3 / 12.6 |
| f8 Finishes | 90.5 / 11.6 / 11.9 | 90.6 / 11.6 / 12.2 | 90.5 / 11.5 / 13 | 180 / 6 / 6.2 | 90.7 / 11.4 / 12 |
| f9 Glazing | 90.7 / 11.7 / 12.1 | 90.6 / 11.6 / 12.4 | 90.4 / 11.5 / 12.3 | 172 / 7.3 / 9.2 | 90.7 / 11.3 / 11.4 |
| f10 Garden | 74.9 / 16.9 / 26.8 | 88.5 / 14.2 / 22.1 | 90.4 / 11.5 / 12.3 | 158.1 / 8.7 / 10.5 | 87.3 / 15 / 19.6 |
| f11 Entry | 89.7 / 13.9 / 17.6 | 90.4 / 11.5 / 12.3 | 90.3 / 11.5 / 12.6 | 179.9 / 6.3 / 8 | 90.4 / 11.3 / 12.6 |
| f14 Laundry | 90.2 / 11.6 / 12.2 | 90.2 / 11.6 / 12.7 | 90.3 / 11.5 / 12.9 | 180 / 6.2 / 10.1 | 90.3 / 11.6 / 13.1 |
| f15 Bedroom | 89.9 / 11.6 / 25.4 | 90.3 / 11.5 / 24.4 | 90.4 / 11.7 / 22.8 | 179.9 / 6.1 / 7.4 | 90.5 / 11.4 / 12.6 |
| f16 Deck | 89.5 / 12.1 / 18.2 | 90.1 / 11.5 / 11.9 | 90.2 / 11.5 / 12.6 | 179.1 / 5.9 / 24 | 90.2 / 12 / 13.1 |
| f17 Aerial | 64.8 / 23.2 / 24.2 | 77 / 17.8 / 21.8 | 82.4 / 15.1 / 26.1 | 179.9 / 6 / 8 | 75.3 / 18.2 / 23.2 |
| r16 Deck | 72 / 20.9 / 25.9 | 82.5 / 16.7 / 26.1 | 85.7 / 16 / 22.7 | 179.2 / 6.2 / 12.1 | 81.3 / 19.1 / 27.8 |

### What changed

- The initial HTML includes the portrait or landscape preview. A small entry script starts the renderer while the UI downloads. On browsers without the worker path the page still loads the local renderer. Room descriptions no longer pull Three.js into the UI bundle.
- The renderer queues the landscape shaders with the actual room lights as the models decode. Texture uploads overlap parallel compilation. A finite light radius test skips calculations for pixels outside each lamp's reach.
- During travel, tree and shrub crowns at least 22 metres away use smaller meshes made from the original leaves. The replacement file adds 272 KB. Distant grass falls back to the textured ground. The original canopies still cast shadows. The nearest plants and all stationary views retain full detail. The switch may be visible in motion.
- During the final pullback, the camera and weather continue while settled house transforms and lighting stay fixed. Unchanged shadows skip the periodic weather refresh during movement.
- Run the canopy bake script in tools/bake-canopies.mjs with Node after regenerating streetscape.glb. The profile script rejects browser or shader errors. The visibility tests exercise both sides of the distance threshold and restoration of the full canopy.
- A comparison against review/start-base at twelve stopped poses showed a maximum mean absolute channel difference of 0.0011 on a 0–255 scale. The last aerial pose had zero difference. The test also passed on early wheel input, resizing, Home, End, rapid input and reversal. The visual test covers stopped poses only.

### Measurement scope

Each run uses 17 forward and 17 reverse moves, including a check of the final enquiry overlay. Tests used local production builds in Chrome 159 on Windows with the RTX 3050. The desktop viewport was 1920 × 945. The compact viewport was 390 × 844 with a device pixel ratio of 2 and rendering capped at 1.35. The 4× setting uses Chrome DevTools CPU throttling on the page. Worker scheduling and GPU performance can differ from a slow device. No physical phone was tested.

FPS counts distinct camera poses submitted to WebGL during movement. Chrome presentation events can include UI changes. Neither count proves that every camera pose reached the screen. A 60 FPS budget allows 16.67 ms per frame. Gap statistics include the wait for the first submission. The worker records wall-clock render time. The old GPU timer column is unavailable on worker runs. Counts exclude idle time, when background animation deliberately runs at a lower rate.

### Reproduction

```powershell
npm.cmd run build
$env:CPU_RATE='4'
node tests/scroll-profile.mjs tourRun dist 1 both
node tests/scroll-profile.mjs startupOnly dist 0 pc
Remove-Item Env:CPU_RATE
node tests/yard-report.mjs review/tourRun-pc0.json review/tourRun-phone0.json
node tests/early-input.mjs
node tests/scroll-interactions.mjs review/start-base dist
node tests/visibility.mjs
node tests/earthwork.mjs
node tests/motion-quality.mjs
```

The comparison command accepts a previous production build as the first directory. Use only `dist` to exercise the current build alone. The previous build and raw traces are local files under the ignored review directory.



---

## Earlier worker build

Time columns are in milliseconds from page navigation for first content and the live scene, or between camera submissions for the gap statistics. Slow gaps exceeded 33.34 ms. The last column counts gaps exceeding the 60 FPS budget. The first row is the intermediate worker build measured immediately before the grass and pacing changes. Each row is one complete round trip.

| Test | First content | Live scene | FPS | Slowest move FPS | p95 | p99 | Max | Slow gaps | Over budget |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop 4× before grass and pacing changes | 728 | 11299 | 88.6 | 61.1 | 25.1 | 32.8 | 102 | 50 | 19.9% |
| Desktop 4× pass 1 | 704 | 4826 | 85.2 | 64.1 | 16.7 | 23.2 | 71.7 | 15 | 5.1% |
| Desktop 4× pass 2 | 692 | 4585 | 87.5 | 64.8 | 14.2 | 19.6 | 33.5 | 1 | 2.4% |
| Compact 4× | 480 | 3915 | 170.3 | 127.8 | 8.2 | 10.6 | 24.5 | 0 | 0.1% |
| Desktop normal | 600 | 4760 | 85.9 | 57.7 | 16.4 | 21.9 | 45.6 | 1 | 4.6% |

Both desktop 4× passes used the same source. The first built into a test directory, the second into the production directory. Earlier trials with longer shader compilation took up to 13.2 seconds to reach the live scene on the worker, so allow for startup variance. In a separate 1280 × 720 comparison, the earlier renderer reached readiness at 9.2 seconds and the worker at 2.8 seconds. The earlier build ran first and may have populated shared caches.

The high-refresh desktop path skips ticks closer than 7.8 ms after the first input frame. This limits queue depth while preserving camera speed. At native pixel density, dynamic resolution waits until a sustained average gap exceeds 22 ms because canvas reallocations caused visible pauses. Higher-density tiers retain the 17.3 ms threshold. Every stop in the tests restored the configured maximum.

### Targeted transitions at 4× CPU slowdown

Each result is average FPS followed by the p95 frame gap in milliseconds. Planting starts during the glazing move.

| Forward move | Before | Desktop 1 | Desktop 2 | Compact |
|---|---:|---:|---:|---:|
| Groundwork | 91.4 / 20.1 | 89.3 / 12.5 | 89.4 / 11.8 | 179.5 / 6.2 |
| Frame | 103.5 / 19.8 | 90.4 / 11.8 | 90.5 / 11.6 | 179.2 / 6.2 |
| Walls | 106.6 / 20 | 83.7 / 17 | 90.5 / 11.5 | 179.9 / 6.1 |
| Roof | 98.6 / 22.6 | 70.7 / 25.6 | 90.6 / 11.6 | 180.3 / 6.1 |
| Finishes | 88 / 23.4 | 87.1 / 15.4 | 90.5 / 11.6 | 180.7 / 6.1 |
| Glazing | 91 / 21.9 | 81.1 / 17 | 90.7 / 11.7 | 180.3 / 6 |
| Garden | 73.5 / 28.9 | 81.1 / 18 | 74.9 / 16.9 | 171.3 / 8.3 |
| Entry | 83.5 / 23.8 | 85.5 / 16.6 | 89.7 / 13.9 | 180 / 6 |
| Deck | 86.6 / 25.7 | 87.4 / 15.7 | 89.5 / 12.1 | 180.1 / 6 |
| Aerial | 61.1 / 34.9 | 64.1 / 30.9 | 64.8 / 23.2 | 180.3 / 6 |

A 12-pose screenshot comparison with reduced motion covered the opening, turf cut, construction, garden growth, interior and aerial view. The maximum mean absolute RGB difference per channel was 0.0011 on a 0–255 scale. The comparison used the same scene code before the last change to animation timing. Still-frame comparisons cannot rule out artifacts while moving.

## Startup and landscaping follow-up

The production walkthrough now opens with a still from the same camera. It selects the landscape or portrait image to match the viewport. Early navigation waits for a live frame, then follows the requested path. Model requests start before procedural terrain generation. The WebGL worker uses an OffscreenCanvas, with a local renderer for browsers that lack support. The page handles input and sends the latest camera pose. At most one pose is being rendered and one is pending.

The renderer waits for environment maps before compiling materials. It exercises the excavation, floor, framing, garden and interior shaders in a one-pixel scissor before showing the first frame. The first view is drawn once at full size. Startup measurements above separate first contentful paint from the first live scene. Compilation timing varies with browser and driver caches.

Grass on the opening lot is sorted by cut time. Each grading step changes only the narrow leading strip, including when reversing. Permanent grass uses three-metre tiles. Each visible tile can be copied as a contiguous range instead of testing every clump. The sun shadow update interval during motion is 30 ms on desktop and 50 ms on compact hardware, with up to 72 ms under sustained load. During fast movement shadows may briefly lag. The final frame uses the configured resolution and reconciles any changed shadow pose.

Furniture shares depth geometry for opaque shadow casters. Movement uses visibility samples along the camera track. Custom views, the wall inspection mode, very wide screens and stationary poses bypass this filter. Regenerate the table with `node tools/bake-room-visibility.mjs` after changing room geometry, ordering or the camera path.

### Measurement scope

Each run uses 17 forward and 17 reverse moves, including a check of the final enquiry overlay. Tests used local production builds in Chrome 159 on Windows with the RTX 3050. The desktop viewport was 1920 × 945. The compact viewport was 390 × 844 with a device pixel ratio of 2 and rendering capped at 1.35. The 4× setting uses Chrome DevTools CPU throttling on the page. Worker scheduling and GPU performance can differ from a slow device. No physical phone was tested.

FPS counts distinct camera poses submitted to WebGL during movement. Chrome presentation events can include UI changes. Neither count proves that every camera pose reached the screen. A 60 FPS budget allows 16.67 ms per frame. Gap statistics include the wait for the first submission. The worker records wall-clock render time. The old GPU timer column is unavailable on worker runs. Counts exclude idle time, when background animation deliberately runs at a lower rate.

### Reproduction

```powershell
npm.cmd run build
$env:CPU_RATE='4'
node tests/scroll-profile.mjs verify dist 1 both
Remove-Item Env:CPU_RATE
node tests/yard-report.mjs review/verify-pc0.json review/verify-phone0.json
node tests/early-input.mjs
node tests/scroll-interactions.mjs review/start-base dist
node tests/visibility.mjs
node tests/earthwork.mjs
node tests/motion-quality.mjs
```

The comparison command accepts a previous production build as the first directory. Use only `dist` to exercise the current build alone. The previous build and raw traces are local files under the ignored review directory.


---

## Previous renderer measurements

The following tables are historical. They predate the worker and landscaping updates.

### Results at a glance

Desktop first-trip throughput went from 50.9 to 107.4 FPS and repeat throughput from 67.0 to 116.6 FPS. All 136 desktop moves in the optimized series averaged above 60 FPS. The slowest was the first deck-to-aerial move at 73.9 FPS. Seven desktop gaps across four trips exceeded 33.34 ms. The worst was 59.1 ms. Compact had no gaps over 33.34 ms across four trips. There is still a risk of individual hitches.

All 272 measured stops restored the full configured pixel ratio. Desktop dipped to 90% of native density during the first trip. Warm desktop trips and all compact trips held their full ratio. A separate 1280 × 720 reduced-motion check compared eight stationary screenshots with the earlier build. The largest mean absolute RGB channel difference was 0.00025 out of 255. Wheel bursts, reversing mid-move, Home and End passed on both builds.

Preparation moves work to startup. The optimized profile reached the ready check in 8.9 s on desktop and 17.1 s in the compact viewport. A separate 1280 × 720 comparison took 13.8 s before and 16.1 s after. Readiness includes loading models, network idle and shader preparation. The opening view can appear earlier. Scrolling immediately during loading can still encounter first-use costs.

### What changed

- The loading phase compiles shaders with the final lights. If the visitor is still at the opening view, three tightly scissored draws also prepare the native graphics pipelines, geometry and textures. The camera and full canvas are restored in the same task. Software WebGL skips this preparation.
- Each navigation frame advances the camera and submits the view together. React handles chapter changes. Caption opacity and the progress line update directly between chapters.
- Opaque architecture draws early so the depth buffer can reject hidden scenery. Standard materials evaluate local lights in a loop and skip contributions outside their range. Point lights with shadows retain Three’s original path.
- The fixed dining shadow and the sun shadow update independently. The sun still tracks the construction and evening transitions. Outdoors the stationary weather update refreshes shadows periodically.
- A nonblocking WebGL fence and frame timings drive temporary resolution changes. Repeated late, GPU-busy frames over 270 ms lower pixel density in 10% steps to a floor of 70% per axis. Three fast windows recover a step. The final pose restores the full device tier immediately. The UI, camera path, texture selection, antialiasing and scene content stay intact. The stationary outdoor animation retains its lower power-saving cadence.

### How to read the measurements

Tests used a local production build, headed Chrome 159 on Windows, an RTX 3050 through ANGLE Direct3D 11 and a high-refresh display. Desktop ran at 1920 × 945, DPR 1. Compact ran at 390 × 844, emulated DPR 2 with the scene capped at 1.35. Both used the PC GPU. A phone-sized viewport cannot establish Redmi performance.

Each test page made four complete round trips with wheel events. One trip includes 17 forward and 17 reverse moves, with a check that the enquiry overlay opens at the final pose. The timer starts at input and runs to the final submitted pose. Pauses and the static overlay are excluded. First means the first trip after scene readiness and network idle. Warm pools the next three by elapsed time. Compact followed desktop in each browser session, so caches may be shared.

FPS counts distinct playhead positions submitted to WebGL per second. A browser may present fewer unique 3D frames. Display p95 uses Chrome compositor presentation timestamps, which also include UI updates. All times are milliseconds. The p95, p99 and maximum columns measure gaps between submissions, including input to first submission. At 60 FPS the budget is 16.67 ms. Below 60 counts individual moves averaging under 60 FPS. CPU is median wall time inside render including driver waits. GPU is median valid timer-query duration. These overlap and should not be added. Tracing, GPU clocks and background activity can affect results.

### Reproducing the comparison

Use separate production build directories and run each test alone with the browser visible. The local baseline snapshot and raw measurements live under ignored review/. To repeat on another checkout, supply an equivalent earlier build. The instrumentation expects one renderer call in the bundled main module and fails if that changes.

```powershell
npm.cmd run build
node tests/scroll-profile.mjs baseline review/fps-original 4
node tests/scroll-profile.mjs final dist 4
node tests/scroll-compare.mjs baseline final
node tests/scroll-report.mjs review/final-pc0.json
node tests/scroll-interactions.mjs review/fps-original dist
node tests/motion-quality.mjs
```

### Measured results

The detailed tables use f for forward and r for reverse. Each pair gives average submitted FPS and p95 gap in milliseconds.

| Viewport | Build | Trip | FPS | p95 | p99 | Max | >33 ms | Below 60 | Display p95 | CPU | GPU |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop | baseline | First | 50.9 | 22 | 31.6 | 3166.2 | 39 | 13/34 | 16.7 | 5.7 | 12.6 |
| Desktop | baseline | Warm | 67 | 22.5 | 27.9 | 48.9 | 16 | 28/102 | 16.7 | 6.7 | 13.3 |
| Desktop | final | First | 107.4 | 14.2 | 18.9 | 59.1 | 4 | 0/34 | 16.6 | 5.1 | 8.9 |
| Desktop | final | Warm | 116.6 | 12.7 | 17 | 46.7 | 3 | 0/102 | 11.2 | 3.4 | 8.3 |
| Compact | baseline | First | 53.5 | 22.3 | 27.9 | 4777.2 | 32 | 12/34 | 11.1 | 3.6 | 5.2 |
| Compact | baseline | Warm | 70.7 | 22.6 | 27.9 | 39.7 | 11 | 33/102 | 11.2 | 4 | 6.2 |
| Compact | final | First | 147 | 10.6 | 12.2 | 30.3 | 0 | 0/34 | 11.1 | 4.1 | 4.9 |
| Compact | final | Warm | 151.5 | 10.3 | 11.8 | 30.3 | 0 | 0/102 | 11.1 | 4.1 | 4.6 |

#### Desktop

| Move | Destination | First before | p95 | Warm before | p95 | First after | p95 | Warm after | p95 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| f1 | Groundwork | 44.6 | 20 | 69.8 | 21.1 | 107.5 | 10.8 | 111.2 | 11.5 |
| f2 | Footings | 69.7 | 16.7 | 64.1 | 20.7 | 113.3 | 10.2 | 110.1 | 11.3 |
| f3 | Slab | 63.5 | 13.6 | 79.9 | 17.6 | 116.3 | 10 | 112.8 | 12 |
| f4 | Floor | 35.4 | 15.7 | 81.3 | 17.1 | 117.7 | 9.9 | 116 | 10.5 |
| f5 | Frame | 70.2 | 11.8 | 85.6 | 16.5 | 124.1 | 9.5 | 121.3 | 11.2 |
| f6 | Walls | 43.3 | 12 | 84.8 | 16.8 | 125.8 | 9.3 | 123.4 | 10.5 |
| f7 | Roof | 29.3 | 18.1 | 79.1 | 17.4 | 116.4 | 11.3 | 114.3 | 12.2 |
| f8 | Finishes | 5.5 | 833.4 | 69.4 | 20.4 | 93.9 | 13.5 | 109.1 | 12 |
| f9 | Glazing | 3.9 | 1770.2 | 56.8 | 23 | 87.2 | 14.3 | 100.1 | 12.2 |
| f10 | Garden | 51.7 | 26.1 | 52.8 | 27.2 | 76.4 | 15.3 | 87.9 | 13.3 |
| f11 | Entry | 59.8 | 17.5 | 54.3 | 26.8 | 89.2 | 13.9 | 98.7 | 12.6 |
| f12 | Hall | 63.8 | 17.5 | 56.7 | 22.8 | 98.5 | 12.2 | 111.2 | 11.2 |
| f13 | Living | 82.1 | 16.5 | 75.1 | 17.1 | 117.4 | 10.9 | 133 | 9.3 |
| f14 | Laundry | 83.5 | 16.7 | 78.3 | 17.3 | 139.5 | 9.8 | 153.8 | 8.4 |
| f15 | Bedroom | 83 | 16.7 | 79.4 | 17 | 156.9 | 7.7 | 171.4 | 7.2 |
| f16 | Deck | 70.8 | 18.6 | 67 | 21.4 | 112.1 | 12.3 | 124.9 | 10.9 |
| f17 | Aerial | 52.8 | 23.5 | 48.7 | 28.8 | 73.9 | 19.6 | 83.2 | 17.3 |
| r16 | Deck | 54.2 | 22.8 | 50.6 | 27.9 | 80.5 | 19.4 | 90.7 | 16.6 |
| r15 | Bedroom | 74.5 | 17.8 | 70.5 | 18.5 | 116.4 | 12.6 | 128.4 | 10.9 |
| r14 | Laundry | 82.9 | 17.4 | 79.6 | 16.9 | 157.5 | 7.9 | 167.4 | 7.4 |
| r13 | Living | 73.4 | 19.4 | 71 | 20 | 129.1 | 10.8 | 140.2 | 9.6 |
| r12 | Hall | 70.9 | 16.8 | 61.7 | 22.6 | 116.8 | 11.2 | 127.8 | 10.5 |
| r11 | Entry | 54.5 | 23.1 | 50.1 | 27.7 | 93.2 | 13 | 103 | 12 |
| r10 | Garden | 58.7 | 18.8 | 49.2 | 28.4 | 85.3 | 15.2 | 90.5 | 14.1 |
| r9 | Glazing | 51.6 | 23.2 | 52.1 | 28 | 74.6 | 17.1 | 84.9 | 15.5 |
| r8 | Finishes | 63.4 | 16.9 | 60.5 | 22.4 | 94.5 | 15 | 99.6 | 14 |
| r7 | Roof | 75.7 | 16.7 | 72.7 | 17.3 | 99.7 | 12.4 | 108.6 | 12.4 |
| r6 | Walls | 80.1 | 17 | 74.5 | 19.2 | 104.8 | 14.4 | 114.7 | 12.9 |
| r5 | Frame | 87.4 | 16 | 79 | 17.3 | 110.8 | 11.8 | 120 | 11.5 |
| r4 | Floor | 89.7 | 11.8 | 81.5 | 17.4 | 107 | 11.4 | 117.4 | 11.4 |
| r3 | Slab | 88.9 | 14.5 | 82.7 | 17.2 | 104.8 | 12.5 | 113.2 | 12 |
| r2 | Footings | 83.4 | 16.2 | 78.9 | 17.1 | 100.8 | 12.4 | 106.6 | 11.9 |
| r1 | Groundwork | 74.4 | 15.9 | 63.6 | 20.2 | 95.8 | 12.2 | 104.9 | 12.7 |
| r0 | Plot | 81.5 | 15.2 | 73.6 | 20.6 | 100 | 13.2 | 108.1 | 12.4 |

#### Compact

| Move | Destination | First before | p95 | Warm before | p95 | First after | p95 | Warm after | p95 |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| f1 | Groundwork | 51.7 | 22.3 | 89.8 | 12.1 | 173.2 | 7 | 173.6 | 6.8 |
| f2 | Footings | 87.5 | 12.2 | 87.5 | 12.2 | 178.6 | 6.3 | 175.3 | 6.5 |
| f3 | Slab | 64.8 | 12.4 | 88.8 | 11.6 | 180.5 | 5.9 | 180.1 | 6 |
| f4 | Floor | 33.6 | 21.9 | 87.9 | 11.6 | 181.3 | 5.9 | 180.7 | 6 |
| f5 | Frame | 45.2 | 23.3 | 89 | 11.5 | 180.9 | 5.8 | 179.4 | 6 |
| f6 | Walls | 35.2 | 22.3 | 88.2 | 11.7 | 180.9 | 5.7 | 178.9 | 5.9 |
| f7 | Roof | 24.1 | 25.8 | 80.1 | 22.3 | 179.4 | 5.9 | 180 | 6 |
| f8 | Finishes | 3.7 | 1283.5 | 68.2 | 22.5 | 163.4 | 7.4 | 158.5 | 7.7 |
| f9 | Glazing | 2.2 | 1505.4 | 53.6 | 26.2 | 101.5 | 11.8 | 103.3 | 11.7 |
| f10 | Garden | 53.5 | 24.3 | 53.9 | 27.7 | 100.6 | 12.3 | 95.8 | 12.6 |
| f11 | Entry | 55.2 | 22.4 | 53.3 | 27.8 | 106.8 | 11 | 101.6 | 11.4 |
| f12 | Hall | 47.6 | 22.5 | 53.8 | 27.3 | 119 | 9.9 | 119.1 | 9.9 |
| f13 | Living | 74.8 | 22.3 | 76.6 | 22.3 | 164.1 | 7.7 | 169 | 7.5 |
| f14 | Laundry | 87 | 12.1 | 77.8 | 22.3 | 174.4 | 6.7 | 174.6 | 6.9 |
| f15 | Bedroom | 58.4 | 22.5 | 72.7 | 22.4 | 173.6 | 6.9 | 171.9 | 7 |
| f16 | Deck | 64.2 | 22.4 | 64.8 | 22.6 | 152.1 | 9.1 | 157.8 | 8.7 |
| f17 | Aerial | 50.9 | 27.6 | 54.1 | 27.6 | 121 | 9.9 | 129.3 | 9.6 |
| r16 | Deck | 74.5 | 22.3 | 52.8 | 27.8 | 130.9 | 10 | 141.4 | 9 |
| r15 | Bedroom | 89.9 | 11.3 | 64.9 | 22.6 | 152.1 | 9.1 | 159.6 | 8.6 |
| r14 | Laundry | 90.3 | 11.2 | 76.9 | 22.3 | 164.4 | 7.2 | 178 | 6 |
| r13 | Living | 90.1 | 11.2 | 75.5 | 22.4 | 164 | 7.6 | 175.5 | 6.6 |
| r12 | Hall | 89.1 | 11.2 | 66.9 | 22.9 | 144.5 | 9.3 | 158.7 | 8.5 |
| r11 | Entry | 78.2 | 22.2 | 48 | 28.2 | 103.5 | 11.1 | 116.4 | 10 |
| r10 | Garden | 86.7 | 11.3 | 52.9 | 28 | 93.9 | 12.1 | 102.7 | 11.2 |
| r9 | Glazing | 79.3 | 22.2 | 56.6 | 27.7 | 88.1 | 12.8 | 94.5 | 12.2 |
| r8 | Finishes | 89.9 | 11.2 | 60.9 | 22.5 | 103.7 | 12 | 116.7 | 11 |
| r7 | Roof | 89.6 | 11.2 | 85.1 | 16.7 | 161.1 | 7.7 | 171.8 | 7.1 |
| r6 | Walls | 89.8 | 11.2 | 89.8 | 11.5 | 172.5 | 6.7 | 179.7 | 5.9 |
| r5 | Frame | 89.9 | 11.2 | 89.2 | 11.5 | 167.8 | 7.3 | 180.4 | 5.9 |
| r4 | Floor | 90.2 | 11.3 | 89.2 | 11.6 | 170.3 | 6.9 | 172.9 | 7.4 |
| r3 | Slab | 91.1 | 11.2 | 89 | 11.5 | 169.8 | 7 | 157.2 | 9.8 |
| r2 | Footings | 71.5 | 22.3 | 89.7 | 11.6 | 161.2 | 7.5 | 157.2 | 10.1 |
| r1 | Groundwork | 76.7 | 17 | 89 | 12 | 149.8 | 7.9 | 153.7 | 11 |
| r0 | Plot | 87.9 | 11.6 | 89.4 | 11.9 | 158.8 | 7.8 | 163.3 | 9.7 |

### CPU stress test and last adjustment

The four-trip series above preceded the last overload fallback. Replaying its frame timestamps through the updated controller never requested delayed shadows. On consecutive misses above 20 ms, a pressure counter rises. After six net misses the renderer can reuse shadow maps for up to 70 ms between refreshes. Pressure falls as frames recover. Stopping clears pressure and reconciles the final pose with the last shadow pose. This can make moving shadows less fluid under overload.

One compact PC round trip per configuration used Chrome 4× CPU throttling, still on the RTX 3050. These are individual stress runs with variable startup behavior. They cannot isolate the effect of the change or predict physical phone performance.

| Configuration | Average FPS | p95 gap | Gaps over 33.34 ms | Moves below 60 | Worst gap |
|---|---:|---:|---:|---:|---:|
| Before delayed shadows | 59.5 | 39.0 ms | 280 | 17/34 | 164.9 ms |
| With delayed shadows | 60.8 | 30.4 ms | 148 | 16/34 | 935.7 ms |

The stressed return trip improved from 66.6 to 74.7 FPS. The first approach to finishes and glazing still stalled, averaging 10.6 and 16.2 FPS respectively in the last stress run. This missed the 60 FPS target. All 34 stops restored full compact quality even when motion reached 70% density.

```powershell
$env:CPU_RATE='4'
node tests/scroll-profile.mjs relief dist 1 phone
Remove-Item Env:CPU_RATE
node tests/scroll-report.mjs review/relief-phone0.json
node tests/scroll-profile.mjs confirm dist 1 pc
```

The final unthrottled desktop verification after the fallback averaged 112.1 FPS across 34 moves. The slowest averaged 73.3 FPS. The p95 gap was 13.9 ms and p99 was 16.5 ms. Two gaps exceeded 33.34 ms with a maximum of 61 ms. This run stayed at native resolution throughout and reached readiness after 21.4 s.
