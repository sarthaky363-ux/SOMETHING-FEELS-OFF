# SOMETHING FEELS OFF — Web Port Spec

First-person 3D detective game. Theme: "Something feels off." A prototype (the AURA drone core) vanishes from a locked display case in a school robotics lab. Four suspects wait in the corridor. One story clashes with the physical evidence. The player explores, finds clues, hears statements, presents evidence, catches the lie, and opens Locker 14.

All story text, clue/statement/contradiction data, world coordinates, hitboxes, lights, palette and constants are in `case-data.js` (exact copy from the original Python game). Import it. Do not rewrite or paraphrase the story.

## Hard rules
1. Runs in the browser, no backend, no API keys, no Gemini calls. Static front-end only. Must be publishable and open for anyone.
2. Three.js (r150+) for 3D. No external asset files: geometry from primitives, textures from canvas (CanvasTexture), sound from Web Audio synthesis.
3. Same look as the original: dark blue-black world (#0B0F1A), cold corridor, warm tungsten pools, violet UV, dusk window. AMBER #FFB000 is reserved ONLY for contradictions, gut check and the final AURA glow.
4. Only three UI text sizes. One font family. Explicit colors from PALETTE.
5. Everything interactive is outlined (thin 12-edge wire box, clue-blue #74B9D8, UV clues violet #9D5CFF) when the crosshair is on it within 3.1 m, with a prompt line like `[E] Inspect Pegboard Outline`.
6. Never crash on any key in any state. If WebGL is unavailable, show a friendly message. Stay near 60 FPS on integrated graphics: auto quality (LOW/MEDIUM/HIGH) from a 2-second frame-time probe.

## Coordinates
Original game is Ursina (Y up, +Z north). In Three.js: `three.z = -z`; yaw: `three.rotation.y = -ursinaYawDegrees * PI/180`. Spawn `[-9.5, 0, 0]` yaw 90 (facing east down the corridor). Player eye 1.55 m, radius 0.34, walk 4.2 m/s, run 7.0 (Shift), FOV 78, interact range 3.1 m. Wall sliding collision: circle vs AABB. Head bob: tiny (0.014 y walk / 0.024 run).

## World (see WORLD in case-data.js)
Corridor 24x4 center; Robotics Lab NW 12x10; Storage Room off the lab (east door); Library SW; Staff Room SE. Ceiling 3.4 m. Four sliding doors (E to open/close, slide sound). 20 numbered lockers along the corridor north wall, Locker 13 ajar (A01), Locker 14 has a keypad and the hidden AURA core. All props listed in WORLD.*Props. Every prop is a clue, a red herring or a mood cue.
Lighting: very dark ambient, fog to #0B0F1A (start 6, end 25), one corridor tube flickers irregularly, spotlit empty display case visible through the lab door's vision window (the reveal), dusk window with shafts and floor pools. Use at most 8 real lights near the player (pick nearest from LIGHTS) plus additive glow sprites and radial light-pool decals for the rest.
Post: soft vignette, subtle film grain (~18 Hz), tiny camera settle (0.28 s) when any overlay closes.

## Characters
Four human figures (about 7.5 heads tall) built from lofted ellipse rings / capsules with canvas face textures (eyes, brows, mouth), hair shapes, clothing detail. Colors come from SUSPECTS (skinHex, hairHex, torsoHex, accentHex, pantsHex, hasGlasses, heightScale). Idle animation: breathing, arm sway, occasional head turn toward the player within 4 m. Nervousness changes body language (Kabir fidgets, Nisha crosses arms, Rao paces slightly, D'Souza keeps cleaning). After Kabir cracks he stands slumped and calm.

## Screens and flow
1. Title: dark scene, slowly rotating slate cube, title "SOMETHING FEELS OFF", subtitle "A Meridian Institute mystery", buttons Start / Controls / Quit(Reload). First click also unlocks audio and requests pointer lock.
2. Controls screen: W A S D Move · Shift Run · Mouse Look · E Interact/Talk/Doors/Terminals · Hold Q Gut check · F UV torch · Tab Notebook (1-3 tabs) · M Mute · Esc Pause.
3. Opening cinematic (4.7 s, skippable with Space): dusk push-in through the lab, then down the corridor. Caption "ROBOTICS WING // FRIDAY DUSK, 4:15 PM".
4. Intro card "INCIDENT BRIEFING": typed text (Space/click skips typing): Friday 4:15 PM, AURA drone core prototype vanished from a locked display case, four suspects wait outside the Robotics Lab, the school is quiet, something feels off.
5. Play. HUD: crosshair, prompt line, room badge, clues counter `Clues: n / 14`, in-game clock (starts 4:20 PM), mute and UV badges.
6. Inspect card: tag `C05 // DOCUMENT`, title, location, description, status SAVED TO NOTEBOOK [TAB].
7. Dialogue panel: speaker name + role, typewriter text with tick sounds (Space completes), buttons: The afternoon / The lab door / The rival team / Present evidence / Accuse Suspect / Leave. Heard topics show `(S10)`, cracked ones show `[FOUND]` in amber. Greeting depends on nervousness tier (calm/tense/defensive). Revisiting a suspect raises nervousness.
8. Present Evidence: grid of discovered clues. Logic in the comments at the bottom of case-data.js (getCalmDeflection, getReactiveStatementText, contradiction rules). A crack only happens if the matching statement has been heard first. Two-clue contradictions need both clues; a single one shows the partial hint and "NEEDS CORROBORATING CLUE".
9. Crack effect: amber flash (alpha .45 fade), stinger, screen shake, confession typed in amber, "CONTRADICTION FOUND", amber borders.
10. Notebook (Tab): tabs [1] Clues [2] Statements [3] Contradictions. Clues: list + detail. Statements: grouped by suspect with ids, verified ones marked. Contradictions: amber titles + summary. Friendly empty states.
11. Gut check: hold Q 0.35 s on an anomaly hitbox (A01-A04) -> amber toast "Something feels off." + note. Elsewhere: "Nothing feels off right here." Real anomalies hint at clues, A03 and A04 are red herrings. Track found count (n / 4).
12. UV torch (F): violet tint, hum loop; UV-only clues (C07, C08) visible and inspectable only when torch is on, aimed (cone cos 0.78) and within 3 m.
13. CCTV monitor (staff room, C13): scrub bar 3:30-4:15, left/right arrows step, Space plays. Rao silhouette 3:30-3:38 walking east, FEED FROZEN 3:41-3:52 (clock keeps ticking, static band), blurred figure with bag at 4:08 "build matches Kabir only vaguely", custodian figure 4:10. Seeing both the freeze and the 4:08 figure logs C13 automatically. It is supporting, not proof.
14. Deadline: in-game clock 4:20 -> 6:00 PM, 1 game minute per 8 real seconds (0.45x while reading overlays). 5:00 PA banner + chime + lights dim step 1; 5:30 PA banner + dim step 2 + suspects more restless; 6:00 "TIME'S UP" screen with Retry. A setting can turn the deadline off.
15. Accusation: "Accuse Suspect" in dialogue. Needs 3/3 contradictions. Opens the Timeline Reconstruction puzzle: reorder 8 cards (T01-T08) into 3:15..4:15 by drag or up/down arrows, Confirm. Wrong slots show OFF without revealing the answer, correct show OK. Cards show source tags like `[C04/C13]` only if the player found that evidence, otherwise `[Unverified]`. Accusing anyone except Kabir gives the wrong-suspect line. Correct: "ACCUSATION VERIFIED — open Locker 14 with the 4-digit code from C05".
16. Locker 14 keypad: on-screen keypad plus keyboard digits, code 4917, three wrong tries reveal a hint. On success records C14, door swings open.
17. Closing cinematic (5.6 s): slow push down the corridor to Locker 14, door opens, AURA core glows amber and pulses. Then typed epilogue cards for Rao, Nisha, D'Souza, Kabir (4 cards, Space advances). Then Rank screen with stats. Retry returns to the title.

## Accessibility and reach
Works on desktop (pointer lock). Also works with touch: left virtual joystick, drag-to-look on the right, on-screen buttons for Interact, UV, Notebook, Gut check, Pause. Show a tap-to-start gate. Mouse sensitivity slider and a "reduce motion" toggle (no head bob, no grain, no shake) in Pause. Keyboard-operable menus. Visible focus. Sound is optional with a mute button.
