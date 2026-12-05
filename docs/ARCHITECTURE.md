# PAR2Monitor — Architecture

PAR2Monitor is a browser-based defibrillator/monitor **training simulator** for paramedic
students. It is for training only and must never be used on patients.

An instructor (**Host**) runs a scenario from one device. Learners (**Users**) join with a
short room code on their own devices and operate a simulated monitor whose display the
Host controls in real time.

## 1. High-level design

```
 ┌───────────────┐         Firebase Realtime Database          ┌───────────────┐
 │  Host panel   │ ── writes scenario ──►  rooms/{code}  ◄──── │  User device  │
 │ (React)       │ ◄── reads events ────  scenario, members,   │ (React)       │
 │               │                        events, conversion ──► reads scenario│
 └───────────────┘                                             │ writes events │
                                                               └───────┬───────┘
                                                                       │ local only
                                                  ┌────────────────────▼─────────┐
                                                  │ Device state machine (pure)  │
                                                  │ Waveform synth (pure, 60fps) │
                                                  │ Audio (WebAudio + speech)    │
                                                  │ Skin = presentation only     │
                                                  └──────────────────────────────┘
```

Key decisions

* **Only parameters are synced, never waveform samples.** The Host writes a small
  `Scenario` object (rhythm, vitals, visibility, plans). Each User device synthesises
  ECG / pleth / capnography locally from those parameters. A scenario write is a few
  hundred bytes, so Host → User latency is the Firebase round trip (typically 50–200 ms).
* **Trends are computed on the client.** The Host writes `vitalsFrom`, `vitals` (target),
  `trendStartAt` and `trendDurationMs`. Every client linearly interpolates using the
  Firebase server-time offset, so all devices agree without the Host streaming updates.
* **Each User device runs its own device state machine** (analyze / charge / shock). The
  machine is a pure reducer (`src/engine/deviceMachine.ts`) and is unit-tested. Timers,
  audio and logging are side effects driven by the reducer's output.
* **Skins are presentation only.** `XSeriesSkin` and `LP15Skin` receive the same
  `DeviceView` (from `useDevice`) and call the same actions. Adding a skin never touches the
  engine.
* **A sync abstraction** (`src/sync/backend.ts`) has two implementations:
  `FirebaseBackend` (production) and `LocalBackend` (BroadcastChannel + localStorage, used
  automatically when no Firebase config is present, so the app can be demoed in two browser
  tabs with zero setup).

## 2. Firebase data model (Realtime Database)

```
rooms/
  {code}/                         4-letter join code, e.g. "KQFM"
    meta/
      hostUid: string             anonymous-auth uid of the Host
      createdAt: number           server timestamp
      title: string
    scenario/                     written by Host only
      skin: "xseries" | "lp15"
      rhythm: RhythmId            e.g. "vf_coarse"
      rhythmSetAt: number         server ms; used to resolve shock conversions
      amplitude: number           ECG amplitude multiplier (0.2–2.0)
      artifact: "none" | "cpr" | "motion"
      vitals:     { hr, spo2, sys, dia, rr, etco2, temp }   trend target
      vitalsFrom: { hr, spo2, sys, dia, rr, etco2, temp }   trend start values
      trendStartAt: number
      trendDurationMs: number     0 = jump immediately
      visibility: { ecg, hr, spo2, pleth, nibp, rr, etco2, capno, temp }  booleans
      shockPlan: { mode: "stay" | "convert", toRhythm: RhythmId, toHr: number }
      analysisOverride: "auto" | "shock" | "noShock"
      nibpCycleSec: number
      alarmsEnabled: boolean
      alarmLimits: { hr:{low,high}, spo2:{low,high}, sys:{low,high}, rr:{low,high}, etco2:{low,high} }
      startedAt: number           scenario clock start (time-to-first-shock)
      clockRunning: boolean       clock runs only after the instructor presses Start
      pausedAt: number            when the clock was paused
    conversion/                   written by a User when a shock converts the rhythm
      rhythm: RhythmId            must equal scenario/shockPlan/toRhythm (rule-enforced)
      hr: number
      at: number                  server timestamp
      byUid: string
    members/
      {uid}/ { name, joinedAt, online, lastSeen }   online cleared via onDisconnect(); name = "Learner N"
    learnerSeq: N                                  atomic counter for learner numbers (+1 per new learner)
    events/
      {pushId}/ { at, uid, who, role, type, detail, energy?, rhythm? }   append-only
```

**Effective rhythm.** `conversion` wins over `scenario.rhythm` only when
`conversion.at > scenario.rhythmSetAt`. So a shock converts the rhythm for everyone in the
room, and the next time the Host picks a rhythm, the Host's choice wins again. No client
ever overwrites the Host's scenario.

Security rules live in `database.rules.json`:

* Only the Host (`meta/hostUid`) can write `scenario`.
* Any signed-in member can write `conversion`, but only to the rhythm the Host pre-set.
* `events` are append-only (`!data.exists()`), and each event must carry the writer's uid.
* `members/{uid}` is writable only by that uid (or the Host), and only while the room exists
  (has `meta`), so a learner who reconnects after the room ended can't leave an orphan behind.
* Rooms are deleted when the Host ends them. Each instructor device also remembers the rooms
  it created (`src/host/myRooms.ts`) and deletes its own rooms older than a day the next time
  the app opens, so rooms whose tab was just closed don't stay in the database for ever.
* Events carry `clock`, the scenario clock when they happened, so the log and CSV match the
  clock across pauses.
* AED mode ignores Charge and energy select: only a "shock advised" analysis charges.

## 3. Device state machine

```
            ANALYZE                  ANALYSIS_DONE(shock)        CHARGE (or auto in AED)
  ┌──────┐ ─────────► ┌───────────┐ ───────────────────► ┌─────────────┐ ──────► ┌──────────┐
  │ idle │            │ analyzing │                      │shockAdvised │         │ charging │
  └──────┘ ◄───────── └───────────┘ ──┐                  └─────────────┘         └────┬─────┘
     ▲  ▲  ANALYSIS_DONE(motion)      │ ANALYSIS_DONE(noShock)                         │ CHARGE_DONE
     │  │                             ▼                                                ▼
     │  │                       ┌──────────────┐  ACK/timeout            ┌──────────────────┐
     │  └────────────────────── │noShockAdvised│                         │     charged      │
     │                          └──────────────┘                         └───┬─────────┬────┘
     │                                                       SHOCK           │         │ DISARM /
     │            RESET (after 3 s)        ┌─────────┐ ◄─────────────────────┘         │ 60 s timeout
     ├──────────────────────────────────── │ shocked │                                 ▼
     │                                     └─────────┘                          ┌──────────┐
     └──────────────────────────────────────────────────────────────────────────│ disarmed │
                                         RESET (after 2 s)                       └──────────┘
```

* `CHARGE` is accepted from `idle`, `shockAdvised`, `noShockAdvised` (manual override) and
  `charged` (re-charge at a new energy).
* AED mode never analyzes on its own. Pads applied (by the instructor) or power-on with pads sends `PROMPT_ANALYZE`: message *PRESS ANALYZE*, `awaitingAnalyze` set (the Analyze key flashes), voice prompt repeated every 15 s until the learner presses Analyze. Shock delivered or no shock advised → phase `cpr` with a 2-minute `CPR_DONE` timer, which prompts *STOP CPR - PRESS ANALYZE* the same way, or asks for electrodes if pads were removed.
* Vitals the instructor applies after choosing a pulseless rhythm or preset (`trendStartAt > rhythmSetAt`) win: with HR ≥ 1 the patient has a pulse, so HR, SpO2, pleth and NIBP read normally.
* The scenario clock is `startedAt` + `clockRunning` + `pausedAt`; elapsed = (running ? now : pausedAt) − startedAt. A new room starts paused at 00:00. Ending a session deletes `rooms/$code` (host only); learner devices see the room vanish and show "session ended".
* `ANALYZE`, `CHARGE` and `SHOCK` are refused with a "CONNECT PADS" prompt when pads are off.
* `SET_ENERGY` while `charged` disarms (as real devices do) and the user must re-charge.
* Mode `aed` auto-charges on shock advised; mode `manual` waits for the user.
* The reducer returns `{ state, effects }`. Effects are `speak`, `tone`, `log`, `shock` and
  `timer`, and the `useDevice` hook performs them. That keeps the reducer pure and testable.

Analysis (`src/engine/analysis.ts`): shockable rhythms are VF (coarse/fine) and
pulseless VT. VT with a pulse is reported as shockable by an AED algorithm too (it does not
know about the pulse), which is realistic and a useful teaching point. The Host can override
the result to always shock or never shock. If a CPR or motion artifact is on during analysis,
the result is "Motion detected".

## 4. Waveform engine

`src/waveform/synth.ts` holds one `PatientSynth` per device. It keeps a beat schedule shared
by ECG and pleth so the pulse follows each QRS. Morphologies are sums of Gaussians (P, Q, R,
S, T). AFib uses an irregular R-R and a fibrillatory baseline, flutter a 300/min sawtooth,
VF a sum of drifting sines, and capnography a plateau waveform from RR and EtCO2.
`WaveformStrip` renders with a sweep and erase bar at 25 mm/s (the strip width represents
about 115 mm, roughly the trace width of a real device), with one `requestAnimationFrame`
loop per strip.

## 5. Phases

1. State engine + sync (`shared`, `engine`, `sync`) with unit tests
2. Waveform engine (`waveform`)
3. X-series-style skin
4. LP15-style skin
5. Host panel
6. Logging + CSV export

## 6. Solo practice: case files and the results checker

Solo practice runs the course's scenario cases without an instructor. `src/cases` is the data
format and the checker (phase 1); `src/solo` is the engine and the screens (phase 2).

**Privacy.** The course cases are private. Case files are never committed to this repo or
bundled into the app. They live in a folder outside the repo (by default `../paramonitor-cases`
next to it) and in the database at `schools/<school key>/cases`, where the school key is the
school's email domain with "," for "." (`schools/fanshaweonline,ca/cases`). The rules let only a
user signed in with a **verified** email ending in `@` + that domain read it; `schools` itself
can't be read or listed, and nothing can be written from the app. The only
cases in the repo are the fictional fixtures in `src/cases/fixtures` (numbered 9.9.x). The
validator rejects any case file that contains an email address or a field it doesn't know.

**Files** (`src/cases`):

- `catalog.ts`: the fixed vocabulary: actions, exam steps, questions, patient facts, domains and
  categories. Case files can only use these ids.
- `directives.ts`: the four PCP directives (Bronchoconstriction, CPAP, Supraglottic Airway,
  Analgesia) as data: indications, conditions, contraindications, formulations (with
  look-alikes), routes, doses, repeat limits, CPAP titration.
- `types.ts`: the case file format and the run's event log (`RunEvent`, times in seconds).
- `runView.ts`: reads a log against a case: matching events, the state the patient was in at
  each point, and the facts and vitals true then.
- `checkTargets.ts`: time, order, mustDo and never targets → hit, missed or not applicable.
- `checkDirectives.ts`: each Directive check → decision, indication, conditions (measured
  first?), contraindications (asked or assumed?), 5 rights, dose, repeat timing. Giving
  something the directive doesn't allow is flagged critical; it never changes the patient.
- `debrief.ts`: puts it together: targets (missed critical first, then missed, then hit; no
  scores or percentages), directive rows and the critical list.
- `validate.ts`: `checkCase()` = shape and reference checks + the self-test.

**Self-test.** Every case file carries two scripted runs. The model run must hit every target
(each one must apply) and get every Directive check fully right. The mistakes run must miss
exactly the targets it lists and be flagged critical for exactly the items it lists; if the case
uses a directive, at least one critical directive error is required. Run `npm run check-cases`
(or set `CASES_DIR`) to check the real case files before uploading them.

**Uploading cases.** Put the case files in `../paramonitor-cases`, run `npm run check-cases`
(it writes `../paramonitor-cases/upload/cases.json` when every case passes), then
`firebase database:set "/schools/fanshaweonline,ca/cases" ../paramonitor-cases/upload/cases.json`.
The upload replaces the whole case list for that school. Keys are case numbers with dashes
(`1.12.1` → `1-12-1`) because database keys can't contain dots. Self-tests are left out of the
upload. In local demo mode (no Firebase), cases are read from localStorage
`paramonitor:school:<school key>` instead, for testing only.

**School sign-in** (`src/auth`). The cases open with Firebase email link (passwordless) sign-in
to a school email. Host and Join never need it.

- `schools.ts`: the accepted schools (email domain + name). Adding a school = add it here and
  upload its cases under its key; the rules need no change.
- `schoolAuth.ts` (interface), `firebaseSchoolAuth.ts`, `localSchoolAuth.ts` (demo: the "email"
  is a button on screen). The school sign-in runs on a **second Firebase app** named "school",
  with its own signed-in user, kept apart from the anonymous user that rooms use. So signing in
  or out never changes the room uid (a host can sign in mid-session), and linking an anonymous
  account to an email that already has one (a second device) never comes up. Its database
  connection is opened only while cases are read, then closed again.
- `signinFlow.ts`: what the browser remembers between sending and opening the link (email,
  where to go back to, when it was sent; `paramonitor:signin:pending`), the 60 s resend wait
  and plain-English errors.
- `src/pages/SignIn.tsx`: `#/signin[/solo|/host]` (send the link, "it will be in your Junk folder", resend, or the
  signed-in view) and the finish page. The email link opens the real path `/signin/finish`
  (Firebase adds its code to the link's query, so it can't be a # address); the page does
  nothing until **Finish signing in** is pressed, so an email scanner can't use the link up.
  Opened in another browser, it asks for the email and suggests copying the link into the
  usual browser. Afterwards the address goes back to `/#/…`.
- `src/cases/loadCourse.ts`: `useSchoolUser()` and `useSchoolCases()`, used by the main menu,
  Solo practice and Lab Scenarios. Sign-in in any tab of the browser updates every tab.
- The main menu has the School sign-in strip and the only **Sign out**. The old course code key
  (`paramonitor:solo:code`) is removed from devices on startup.
- Rules tests: `src/rules/databaseRules.test.ts`, run with `npm run test:rules` (Firebase CLI +
  Java; it starts the database emulator with a demo project). Skipped by plain `npm test`.

**Solo screens** (`src/solo`):

- `SoloPage.tsx`: school sign-in (or the button to it), then the picker: random, random by
  category, or by case number; monitor choice and Hints (off by default). Random and category
  picks keep the case title hidden until the debrief and skip recently played cases.
- `soloRoom.ts`: an in-memory room, so the existing monitor (`useDevice` + skins) runs a case
  unchanged; the monitor's own log events (Analyze, Shock, AED prompts, NIBP) come back to the
  engine as run events (`timeline.ts`).
- `engine.ts`: `SoloEngine` keeps the run log, fires the case's rules (each once) and returns
  state transitions for the page to apply to the monitor (rhythm, trended vitals, capnography,
  and the AED advisory for the rhythm). Answers and exam findings come from the case, the
  current state and the variation.
- `SoloRun.tsx`: monitor plus the patient panel (assess, ask, sensors and CPR, airway, trauma,
  calls). Attaching a sensor reveals it on the monitor and records what it reads.
- `DirectiveCheck.tsx` + `directiveForm.ts`: the Directive check form, opened from
  "Medications and directives" (ketorolac is left out for now). Indication, conditions (with the
  value read), contraindications (present / ruled out, and how), give or withhold, and the 5
  rights. Submitting records a `directive` run event, so rules on `give(...)` move the patient.
  The run never says whether a check was right; `checkDirectives` scores it in the debrief.
  While CPAP is on, the panel has pressure steps (±2.5) and Remove, recorded as `cpap_pressure`
  and `cpap_off` for the titration check.
- `Debrief.tsx`: critical items, missed, hit, Directive checks, timeline and teaching points.
- `report.ts` + `reportPdf.ts`: "Save this debrief" downloads a PDF (jsPDF, loaded only on
  click) and a CSV, both made on the device. They hold the student's optional name (kept in
  localStorage `paramonitor:solo:name`), date, case number and title, critical/missed/hit,
  Directive check parts and the timeline. No dispatch text, no debrief questions, no scores.
  CSV rows repeat student, date and case so a group's files paste into one sheet.
- `privateReplay.test.ts`: plays each real case's model run through the solo engine, with every
  Directive check sent through the form, and expects the same patient states, nothing missed
  and every check correct. Skipped when the private cases folder isn't there.

**Exam mode matching** (`src/solo/exam`): turns a student's typed or spoken line
into catalog steps, entirely on the device.

- `normalize.ts`: clean-up (lower case, numbers, filler words), about 70 rules that turn shorthand,
  brand names and multi-word terms into one token (pulse ox → `spo2`, Ventolin → `salbutamol`),
  negation, values with units, and splitting a line into steps (keeping set phrases such as
  "lights and sirens" whole).
- `phrases.ts`: the phrase bank, ways of saying each of the 71 catalog steps and 7 directive items.
- `match.ts`: weighted word overlap with every phrase, spelling correction, and the decision:
  sure (act), close ("Did you mean", one or two steps) or none (not understood). Negated lines
  never act. `TUNING` holds the cut-offs.
- `testset.ts` + `evaluate.ts` + `exam.test.ts`: tuning lines, slips, lines that must not match,
  multi-step lines, and held-out lines written after tuning. The tests hold the accuracy targets.
- `labels.ts`: plain words for a matched step ("Ask: Allergies", "Give Salbutamol"), used by
  "Did you mean" and the debrief timeline.

**Exam mode screen**: the picker asks Practice or Exam before every case (no default; hints are
off in Exam). In Exam, `SoloRun` shows only the monitor attachments and CPR as buttons, plus
`ExamCommand.tsx` (a command bar under the feed). Each typed line becomes a `said` event per step
(`sure`, `close`, `none`, `negated`, then `chosen` or `dismissed` for a "Did you mean" answer), and
sure steps run exactly like their Practice buttons (`perform` in `SoloRun`); a `give:` step opens
the Directive check. A new line clears unanswered "Did you mean" rows. Lines show in the feed as
"You", in the debrief timeline, and in the PDF/CSV (which now has a Mode line and column).

**Exam mode debrief fixes** (`src/solo/exam/fixes.ts`): after the run the student can fix what
the app misread. Fixes change only the event log the debrief scores, never the run itself.

- "Not understood" lists lines that weren't acted on (not understood, Neither, "don't…" lines, an
  unanswered "Did you mean", and removed matches). "I meant…" adds that step at the line's time,
  marked `late`; a medication opens the Directive check in the debrief and adds a late
  `directive` event. Nothing is added without a filled-in check.
- "Not what I meant" on a timeline line drops the event it produced (`linkedEvent`: the next
  matching event before the next typed line; for a Directive check, before the same item is asked
  for again). This can clear a critical miss the wrong match caused.
- `changedTargets` compares the debrief before and after the fixes; changed targets get a "fixed
  after the run" tag on screen and in the PDF/CSV (`ReportInput.tags`), and late Directive check
  rows are tagged too. Fixes live only in the debrief screen and the files it saves.

**Exam mode Directive check** (`src/solo/DirectiveRecall.tsx`, `src/solo/exam/recall.ts`): the
same questions as the Practice form, answered from memory. The indication is typed and matched
against this directive's choices and decoys, every other directive's indication and "not
indicated". Conditions and contraindications are typed (several per line), matched against every
condition concept and every contraindication in the catalog (plus "allergies" for all allergy
facts), and shown as chips the student marks Met / Not met or Present / Ruled out ("no…" lines
start as Ruled out). Anything not mentioned is left out of the attempt, so it scores as not
checked. "Right drug" offers the whole drug box (every solo drug formulation, look-alikes
included). `exam/typedRecall.ts` types each model run's checks into the form for the tests; the
private replay does this for all 19 cases.

**Exam mode mic** (`src/solo/exam/speech.ts`, `src/solo/useMic.ts`): an on/off mic using the
browser's Web Speech API. While on it keeps listening (restarting after the browser's silence
timeout); each finished phrase (`splitHeard`) shows in the box and waits 1.2 s before it's sent
through the same matcher as a typed line. Tapping or typing in the box pauses the mic and holds
the line for editing; sending resumes it. On-device speech: the picker asks
`SpeechRecognition.available({processLocally: true})` once per page load when Exam is chosen,
behind a localStorage marker (`paramonitor:solo:speechCheck`), because Chromium builds without
Chrome's speech service (Electron, Playwright's browser) crash the page on that call and Brave
reports "downloading" forever; a marker left "pending" means the last check crashed, so on-device
is never tried there again. If English is downloadable, turning the mic on installs it once.
Otherwise a one-time notice (`paramonitor:solo:micNotice`) says the browser's maker transcribes the
words; "Type instead" hides the mic. Browsers without the API get no mic. Word hints
(`SPEECH_WORDS`, catalog terms only) are passed as `SpeechRecognitionPhrase`s where supported.

**Copy for instructor** (Exam debrief, `instructorCopy` in `exam/fixes.ts`): copies the Not
understood lines (time, the student's words, why, and what they said they meant), plus the case
number and app version, as tab-separated text. No other case content. Falls back to a selectable
text box when the clipboard is blocked.

### v2.1 additions

* **CEMCAP and two clocks.** The run screen has *Start CEMCAP* (starts the total clock, before
  arrival) and *Arrive at the patient* (t = 0 for everything in the case: rules, timed updates,
  time targets and hints). Arrival is logged as `{ kind: 'arrive', cemcapSec }` (`null` when the
  CEMCAP wasn't started). `cemcapResult()` in `src/cases/debrief.ts` turns it into a built-in
  "CEMCAP started before arrival" target (missed when null); `runTimes()` gives total and
  on-scene times for the debrief, PDF and CSV. Case self-tests have no arrival event, so they
  never get this target.
* **New catalog steps.** `do:introduce` (a noted step), `assess:shock` (shock assessment: shows
  the skin finding plus the case's `findings.shock`, which holds only the cap refill; it also
  counts as `assess:skin` through `ASSESS_ALSO`, never as CSM or the AED Shock) and
  `assess:life_threats` (rapid body survey: shows only `findings.life_threats`, else "No life
  threats found"; not a head-to-toe). Case states can override both.
* **Mic clean-up.** `src/solo/exam/heard.ts` fixes misheard paramedic words before they show in
  the box (`fixHeard`): a mishearing list, spelled-out letters, and near misses of drug and kit
  names. Shared vocabulary only, never the current case's.
* **Tips and What's new.** `src/solo/SoloTips.tsx` (before the first case, then from a Tips
  button; its phrase list is tested to match). `src/shared/whatsNew.ts` + `WhatsNew.tsx`: a chip
  on the main menu and host header, once per release per device, never for brand-new devices.

## 7. Lab scenarios on the instructor panel

- The **Lab Scenarios** card opens with school sign-in, like solo practice (`useSchoolCases` in `src/cases/loadCourse.ts`). Locked, it links to `#/signin/host` in a new tab so the room stays open; the card opens by itself once sign-in finishes in any tab.
- Without the code the panel keeps its original layout. With it, Scenario presets are hidden and the columns are: Vitals, Procedures, Monitor Brand, Shock settings, Rhythm | Lab Scenarios, Case sheet | Learners, Instructor notes, Event log. Shock settings always starts collapsed.
- **Load** works like a preset: baseline vitals and rhythm, no procedures, and the shock setting `follow` (the AED advises a shock for VF and pulseless VT only, from the rhythm on screen; see `analyzeDecision`). A one-off Shock / No shock pick returns to Follow rhythm after it is used.
- **Patient state** buttons on the Case sheet only fill the vitals sliders. Apply now / Trend over sends them, and the state's rhythm and capnography with them. Nothing changes the patient on its own: the "What changes the patient" list is a guide for the instructor.
- The loaded case is remembered per room on the instructor's device (`paramonitor:host:case:<room>`), never in the room data, so learners never receive case content. Reset and ending the session clear it.
- Phones (under 700 px) show one section at a time with a bottom tab bar: Patient (vitals, procedures, monitor brand), Case (lab scenarios, case sheet; the default tab), Notes (notes, event log), Setup (learners, shock, rhythm). Apply buttons also appear under the state buttons there.
- Helpers and tests: `src/host/labCase.ts`, `labCase.test.ts`.
