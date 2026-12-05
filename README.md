# PAR2Monitor

A browser-based monitor/defibrillator **training simulator** for paramedic students.
An instructor (Host) runs the scenario on one device. Learners join with a 4-letter code on
their own tablets or laptops and operate a simulated monitor that only shows what the
instructor allows.

> **Training use only. Never use on patients.**
> The two skins are generic look-alikes of common monitor layouts. They contain no
> manufacturer names, logos or artwork.

## What works in v1

| Area | Functional |
| --- | --- |
| Monitoring | 3-lead ECG + HR, SpO2 + pleth (pulse rate "PR" and pulse tone when ECG is off), NIBP (realistic cycle), RR, EtCO2 + capnography (X-series: switched on with the soft key beside the CO2 icon), Temp |
| Defib | Analyze (AED flow with voice prompts), energy select, Charge (tone, charge time by energy), Shock, Disarm, 60 s auto-disarm, pads check, AED mode only |
| Audio | QRS / pulse beep (pitch follows SpO2), alarms, charge/ready tones, voice prompts, mute |
| Host | 12 rhythms, amplitude, vitals (with a shark-fin capnography checkbox beside EtCO2) with trends, procedure switches (what the learner has attached), shock outcome (stay or convert), next-Analyze result (random by default), presets, live learner list and event feed |
| Log | Timestamped events per room, time to first shock, CSV export |

Every other key on both skins (Pacer, Sync, 12-Lead, Print, Event, Options, speed dial, and so on)
is present and shows "Not available in this simulation" when pressed. Each one is a `Key`
with `functional={false}` in `src/skins/*Skin.tsx`, so wiring one up later means passing an
`onPress` handler.

## Quick start (no setup, one browser)

```bash
npm install
npm run dev
```

Open the printed URL, click **Host a session**, then click **Open learner view** to open a
learner tab. Without Firebase config the app runs in **local demo mode**: rooms sync between
tabs of the same browser only. That is handy for trying it out and for development.

## Firebase setup (separate devices)

1. In the [Firebase console](https://console.firebase.google.com/) create a project.
2. **Build → Authentication → Sign-in method**: enable **Anonymous** (rooms) and
   **Email/Password** with **Email link (passwordless sign-in)** (school sign-in for the course
   cases). Under **Settings → Authorized domains**, the `web.app` and `firebaseapp.com` domains
   are there by default. Email link sign-in sends only 5 emails a day on the free Spark plan,
   so the project needs the Blaze plan (with a budget alert) for a class.
3. **Build → Realtime Database → Create database** (pick a region and start in *locked mode*;
   the rules in this repo get deployed in step 7).
4. **Project settings → Your apps → Web app (`</>`)**: register an app and copy its config.
5. Copy `.env.example` to `.env.local` and fill in the values. `VITE_FIREBASE_DATABASE_URL` is
   the Realtime Database URL shown at the top of the Data tab.
6. Install the CLI and log in (once):
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
7. Copy `.firebaserc.example` to `.firebaserc` and put your project id in it (or run
   `firebase use --add`).
8. Build and deploy hosting plus database rules:
   ```bash
   npm run deploy        # = npm run build && firebase deploy
   ```
   The CLI prints your Hosting URL, e.g. `https://your-project.web.app`.

### From VS Code

* Open the folder, then **Terminal → Run Task…** or just use the integrated terminal:
  `npm run dev` while developing, `npm test` for unit tests, `npm run deploy` to ship.
* Recommended extensions: ESLint, Prettier, Firebase Explorer (optional).
* `npm run typecheck` runs the TypeScript compiler without building.

### Version label

Every screen shows a small **v2.N** label (main menu, instructor panel, learner bar, and the monitor's power-on self-test). v2.0 is the code as of pull request #34; every pull request merged after it adds 1 to **N** (v2.1, v2.2, …), so nobody bumps it by hand. The build reads it from git, so after `git pull` on main and `npm run deploy` the live site shows the newest number. A trailing **+** (e.g. `v2.1+`) means the build includes commits that aren't a merged PR yet. Always squash-merge through GitHub so the commit subject ends in `(#N)`. The base is set in `src/shared/appVersion.ts` (`VERSION_BASE`).

### Misunderstanding reports

In an Exam mode debrief, **Report misunderstanding** saves the lines the app didn't understand (and what the student meant), with the case number, app version and the student's school email, to `reports/` in the database. Students can send one every 20 seconds and can't read them back.

Only emails on the database's `admins` list can read them, at `/reports` (or the **Reports** button on the main menu once signed in). The list is set from the Firebase CLI and never kept in the repo. The key is the email in lower case with every `.` changed to `,`:

```
firebase database:set "/admins/you@example,com" --data true
```

Then sign in at `/reports` with that email (any email works there, not just a school one).

## Using it in class

1. Instructor opens the site and clicks **Host a session**. A room code and a QR code appear at
   the top. Click the QR code to show it full screen on a projector.
2. Learners scan the QR code (or open the site and type the code). No name is needed: each
   device is numbered in join order (Learner 1, Learner 2, …). Each learner device gets its own simulated monitor, scaled to fill the screen with no scrolling.
   Everyone sees the same patient.
3. The monitor starts **off**. Learners press the power key (green button on top of the
   X-series-style case, **ON** on the LP15-style case). After a short self-test the screen comes on.
   While it is off, every other key does nothing.
4. Pick a preset (e.g. *Status asthmaticus* or *Major bleed - Decompensated shock*) or set the rhythm and vitals by hand. Loading a preset unticks every procedure, so learners attach each sensor again.
5. Under **Procedures completed** (just below Vitals), tick each step as the student does it: Defib pads applied,
   3-lead ECG attached, SpO2 probe on, BP cuff on, EtCO2 line connected, Temp probe on. Each one reveals everything
   that sensor gives (e.g. SpO2 probe → SpO2, pleth wave and pulse rate). Until then those
   readings show dashes or "LEADS OFF", like a monitor with nothing connected.
   **Next Analyze result** is **Random** by default, so learners can't predict the advisory.
   Pick Shock advised or No shock advised to set the next analysis only.
6. **Defib pads applied** is yours to judge, not the learner's. Until you tick it, the device shows
   CHECK PADS / CONNECT ELECTRODES and refuses Analyze, Charge and Shock. With pads on, the ECG
   shows through the pads even if 3-lead is off. Unticking it during a charge disarms the device.
   The device powers up in **AED mode** and runs the real rescue cycle, but never analyzes
   on its own: pads on → *Press analyze* (the Analyze key flashes) → learner presses Analyze →
   *Analyzing, stand clear* → shock advised → auto-charge → *Push shock* → shock →
   *Begin CPR* with a 2:00 countdown → *Stop CPR, press analyze* → learner presses Analyze → …
   A no-shock result also goes straight to CPR with a fresh 2:00. An unanswered prompt is
   repeated every 15 s. Learners can still press Analyze during CPR. There is no manual mode.
7. The **Scenario clock** sits at 00:00 until you press **Start timer**. **Pause timer** holds it,
   Start carries on from there. **Reset** resets the whole scenario: clock back to 00:00
   and stopped, default vitals and rhythm, no procedures ticked, settings back to default (the
   monitor brand stays), instructor notes cleared (it asks first when there are notes), and
   every learner monitor turns off. Time to first shock is
   measured from when it started.
8. **Instructor notes** (under Procedures completed): type feedback as it happens and press
   Enter. Each note is stamped with the scenario clock from when you started typing it (click
   the `@ mm:ss` chip to restamp it to now) and can be tagged *Did well* or *To improve*.
   Notes stay on the instructor's device only: they are not sent to Firebase and learners never
   see them. Copy or Download them at the end; they are also in the CSV export as `note` rows.
9. **Export CSV** at the end for debriefing.

Learners who lose connection can reload the page. They rejoin the same room automatically and
keep their learner number.

## Project layout

```
docs/ARCHITECTURE.md     architecture, Firebase data model, state machine diagram
database.rules.json      Realtime Database security rules
src/shared/              types, rhythm table, scenario helpers (trend interpolation, alarms)
src/engine/              device state machine + analysis logic (pure, unit-tested)
src/sync/                SyncBackend interface, Firebase and local implementations
src/auth/                school email sign-in (separate from the rooms' anonymous sign-in)
src/waveform/            patient synth (ECG/pleth/capno), 250 Hz engine, sweep strip renderer
src/audio/               WebAudio tones + speech prompts
src/device/useDevice.ts  learner device hook: ties state machine, sync, audio and display
src/skins/               X-series-style and LP15-style skins (presentation only)
src/host/                instructor panel + presets
src/log/                 CSV export and time-to-first-shock
```

## Tests

```bash
npm test
```

Covers the device state machine, rhythm → analysis mapping, charge times, trend interpolation,
shock conversion precedence, alarms, the waveform synth (beat rate, no pulse in VF/asystole/PEA),
and CSV export.

```bash
npm run test:rules
```

Checks `database.rules.json` in Firebase's database emulator (needs the Firebase CLI and Java):
only a verified school email can read its own school's cases, and rooms still work for
anonymous devices.

## Adding things later

* **A new skin**: create `src/skins/MySkin.tsx` that takes `{ view: DeviceView }`, add its id to
  `SkinId` in `src/shared/types.ts`, and add a button in the Host panel.
* **Pacing / sync cardioversion**: add phases and events to `src/engine/deviceMachine.ts`
  (it is a pure reducer with tests), then give the skin keys an `onPress`.
* **12-lead**: add a `twelveLead` visibility key and render extra `WaveformStrip`s from a
  per-lead morphology in `src/waveform/synth.ts`.
