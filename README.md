# Spatial Cue AR

A small WebXR prototype for comparing two visual cues during spatial search. Find five targets using either distance alone or distance plus direction. A target becomes visible within 0.85 m and can be captured within 0.45 m.

## Run it

- **Desktop preview:** Run `python3 -m http.server 8000` from this folder, open `http://localhost:8000`, and start the desktop preview. Use the arrow keys or buttons to move. Capture each target and export the CSV.
- **Mobile AR:** Serve over HTTPS and open on a WebXR device that supports immersive AR, hit testing, floor-level tracking, and DOM overlays. Start AR in a clear, level space with about 4 × 5 m of room. Face the search area, aim at the nearby floor, and place the layout. Walk toward each target, using the camera-relative arrow or reading distance as you move. Use **Capture target** when in range.

The page has no dependencies or backend. CSV records stay in memory until export. The data includes run mode, cue condition, target index, elapsed time, approximate horizontal path length, failed capture attempts, and capture distance. Reloading clears the current records. AR uses session-local coordinates and estimates path length from tracked pose samples, so tracking jitter can affect the estimate.

## Research connection

The [Dynamic Reality Lab’s projects](https://www.yujnkm.com/projects) include AR navigation aids for spatial search and research on visual cues for outdoor object localization. This prototype explores a smaller question: does adding a bearing cue help users find hidden targets faster or with less walking?

A follow-up usability study could counterbalance cue order and use equivalent target layouts to reduce order and route-learning effects. The current prototype uses the same layout in both conditions for easy inspection. Desktop and AR sessions require different movement interfaces, so analyze each mode separately. There are no participant results. Desktop trial logic and CSV export were exercised with a simulated DOM. Immersive tracking, placement, and rendering still require device verification.
