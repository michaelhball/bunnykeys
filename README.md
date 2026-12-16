# bunnykeys

A piano course and practice journal that runs on this computer. The server uses Node's built-in HTTP and file modules and a pinned FSRS scheduling library. No account, database service, or frontend build is needed.

## Start

Requires Node.js 20 or newer.

```sh
cd bunnykeys
npm ci
npm start
```

Open **http://127.0.0.1:4317**. Keep the server running while using the app. Stop it with Ctrl-C. To choose another port: `PORT=4318 npm start`.

Repository: [michaelhball/bunnykeys](https://github.com/michaelhball/bunnykeys). Set `BUNNYKEYS_DATA_DIR` to use another data folder; the old `MIGS_DATA_DIR` name remains supported. The browser request header also accepts its old name so already-open tabs keep working during the rename.

## Files

| File | Purpose |
| --- | --- |
| `content/course.json` | Course roadmap, lesson metadata, checkpoints, and source links |
| `content/lessons/01-first-notes.md` | First of twelve available lessons, in editable Markdown |
| `content/songs.json` | Requested songs and the files for each study or arrangement |
| `content/songs/` | Scores, MIDI-derived playback, source files, and practice instructions |
| `content/practice-method.md` | Attentive slow practice and overlapping sections |
| `content/course-plan.md` | Course overview and practice schedule |
| `content/learner-guide.md` | Learner preferences and instructions for continuing the course |
| `data/progress.json` | Current lesson, completion, checkpoints, journal entries and drafts, tempo, and timer |
| `data/flashcards.json` | Flashcard settings, schedules and review history |
| `data/flashcards.previous.json` | Previous successfully saved flashcard state |
| `data/progress.previous.json` | Previous successfully saved state, replaced at each write |
| `public/` | Local browser interface, styles, audio tools, and Markdown rendering |
| `server.mjs` | Local server and file persistence |

Notes, progress, settings, and timer state are saved to disk. Journal drafts save after a short pause in typing and when closing the note dialog. Audio playback itself stops on navigation or page close. The timer can be resumed across a page reload because its start time is persisted. Pause it when leaving your practice session.

Click a note or chord on a lesson score or song page to play from that point. Click again to jump while listening. Space starts playback, pauses it, or resumes from the current note. In lessons, direct starts skip the count-in and **Listen** still runs the original example. Clicking outside the selected song passage opens the full song and keeps the selected hands and tempo.

Lesson melodies keep their own tempo setting, from 30 to 180 BPM, initially 60. Each song starts at its reference tempo; changes are saved per song in `settings.songTempos`, independently of lessons and the metronome. **Reset tempo** removes that song's override. Changing tempo during playback adjusts the remaining notes without restarting. Song metadata records the reference's BPM, counted note value, basis and source; playback converts it to the meter's denominator unit. Thus Für Elise's score marking quarter = 72 becomes 144 eighth notes per minute. Hymns without a fixed recording use explicitly labelled arrangement tempos.

**Songs** appears below **Practice journal**. **Piano view** has one keyboard per hand, finger numbers, Previous/Next controls, a position slider, and a bar selector. It can be studied without playing audio. **All steps** unrolls the selected passage into static mini-keyboards grouped by bar, with either hand or both. Click a frame to hear its keys; Listen continues from that position. Repeated attacks remain separate, held notes use dashed outlines, and rests explicitly release the hand. The view and hand selection persist. **Sheet music** shows notation separately. Für Elise includes the full public-domain edition, both hands, repeats, original 3/8 timing, selectable passages, looping, and a PDF/MIDI download. Journey includes a 116-bar tutorial-based piano accompaniment with both hands, walking bass, named sections, overlapping practice passages, synced notation and PDF/MIDI downloads. Repeated voicings are standardized for practice; the vocal/guitar melody is not included.

Use the **Sound** selector beside the tempo control for acoustic piano, electric piano, organ, or synth pad. Acoustic piano uses local Salamander samples; credits are in `content/audio-credits.md`. The chosen sound and song view persist. Für Elise's tempo counts eighth notes; lesson and Journey tempos count quarter notes. All piano-view notes have suggested fingerings; the later Für Elise fingerings are generated suggestions rather than a reviewed fingering edition.

**Recordings** in the practice journal can capture microphone/USB-interface audio or a connected MIDI input. Grant the relevant browser permission when you choose that input. MIDI is supported in Chrome/Brave; microphone recording also works in other browsers with MediaRecorder. Stop and save each take (maximum ten minutes). Audio and MIDI event files are stored under `data/recordings/`; metadata is in `data/progress.json`. Saved takes can be replayed and downloaded, including standard `.mid` export. A failed save leaves the take available to retry/download while the page remains open. No recording is sent to an AI service; automated feedback is not connected. Hardware capture still needs checking with the learner's device.

Writes are serialized and use a temporary file followed by an atomic rename. A failed write leaves the previous progress file in place. Corrupt files produce an error instead of silently resetting progress. The server binds to `127.0.0.1` only; other devices cannot connect.

## Theory flashcards and lesson notation

The **Flashcards** page now supports studying in the app, with FSRS spaced repetition and locally saved reviews. The library contains 660 cards; the default lesson filter includes 104 through Lesson 6. **Deck settings** lets you combine categories, choose directions, change the lesson limit, set a daily new-card limit, and adjust the staff-note timer. Enable **Add categories from later lessons automatically** to grow a starter selection as you progress. Categories you explicitly switch off stay off. Removing a category keeps its review history. Reverse cards have independent schedules and are kept on different days.

Staff-note questions accept a typed note and octave, an on-screen piano key, or a connected MIDI keyboard. Correct answers show all four ratings, selectable with keys 1–4; wrong answers and timeouts save as Again. Reverse staff cards check the note as soon as you place it. Clef drawing cards provide five staff lines and a reference beside your sketch, followed by self-rating. Keyboard-picture cards ask you to name a highlighted key or select a named key, in three layouts. Naming a highlighted key requires typing; MIDI presses are ignored and rejected by the server. Find-a-key cards still accept on-screen or MIDI input. Short factual questions have checked text fields; explanation and mental-picture cards use reveal and self-rating without a text box. Enter submits typed answers. New, Learning and Due counts reflect the available queue, with mixed directions and a 4 a.m. Europe/Berlin study-day reset. Clef identification and alternative names (treble/G, bass/F) are separate cards. MIDI handling has simulated browser coverage; physical hardware still needs checking with the learner's device. See [the reviewer documentation](docs/flashcards.md).

**Free study** provides unlimited random staff-note reading with its own clef and note-range controls. Every draw samples the whole pool, including immediate repeats and notes not yet introduced in reviews. Answers and preferences persist in `data/free-study.json`, separately from spaced repetition.

Its **30-second game** scores +1 for correct answers and −1 for wrong answers or skips, with immediate random questions and saved personal bests. Records are separate for each exact note pool and for typing versus MIDI. The server enforces the deadline; the game leaves scheduled reviews unchanged.

The automatic course filter uses the topics taught in Lessons 13–24. Explicit limits retain the original topic groupings, including extension cards. The standalone cumulative Anki exports still cover Lessons 1–12.

Anki packages remain available through the existing download URLs, including `/anki/current.apkg`. They contain their own images. Import updates into the same Anki profile with learning progress and deck presets disabled. Website reviews and Anki reviews are independent. See `content/anki/README.md` for the export workflow.

From Lesson 7, score finger numbers are hidden by default. **Show fingering** toggles them, with a per-lesson preference saved to disk. Piano view keeps its finger guidance. Lesson clefs and quarter rests use LilyPond vector glyphs anchored to staff coordinates, avoiding font-dependent positioning and missing symbols.

The lesson guide presents one section at a time. Back, Next and the step menu save the current position in `settings.lessonSteps`. The final step contains the completion checklist. **Full player & MIDI** opens a separate view. Returning to the guide keeps your place. Each excerpt is a mini-player with Listen/Stop, a moving score dot and tempo control; it plays only the displayed bars and hands without replacing the main exercise. In the full player, lettered buttons switch the main exercise. Listening practice in Lessons 1–24 provides original phrases to copy, or a written opening with an ending to find by ear. Reference pitches, four-click count-ins, and hidden answer scores support self-comparison; the app does not automatically assess these performances.

The **Hymns** category contains complete 16-bar beginner arrangements of **Amazing Grace** (3/4) and **Simple Gifts**, the tune behind **Lord of the Dance** (4/4). Both include a pickup, a single-note bass part, aligned public-domain lyrics, short practice passages, synchronized score dots, and PDF/MIDI downloads. Printed scores hide finger numbers by default; Show fingering is available where the score contains suggestions, with the preference saved per song. Piano view retains finger guidance. Amazing Grace has six original lyric stanzas in the Words panel and its first stanza engraved in the score. The Simple Gifts study is not the complete Sydney Carter adaptation: the requested Lord of the Dance chorus remains pending a supplied score. Song pages identify sources and arrangement scope.

## Backup and restore

Copy this entire folder, including the normally Git-ignored `data/` directory, to back up the project. To restore it, stop the server, restore the folder, then run `npm start`. The **Export backup** link downloads a JSON snapshot of the course, available lessons, songs (including notation SVGs), and progress metadata, including flashcard schedules/settings/history; it excludes recording media files and there is currently no in-app importer. To recover just progress from that export, with the server stopped, save its `progress` object as `data/progress.json`. Restore its `flashcards` object as `data/flashcards.json` to recover website reviews.

The app works offline after starting the local server. Optional external teaching links need internet access. No analytics, external fonts, cloud sync, or AI API calls are used. Keep the existing ChatGPT Page as an older reference; local files are now the working course.

## Continue the course

Start by reading `content/learner-guide.md`, `content/course.json`, and `data/progress.json`. Use the learner's check-in to revise or add lessons. Add a Markdown file and reference it from a lesson's `file` field, set its status to `ready`, and add its checkpoints. Refresh the browser to load content edits. All 24 lessons have playable walkthroughs. Run `uv run --locked python scripts/build-repertoire.py` to rebuild the exercises for Lessons 13–24. The final project links to the locally installed Roses scores. The repository includes original practice drills.

Place a standalone marker such as `<!-- score: main bars=3-4 hands=both -->` directly after an instruction that needs that music. Use a study ID instead of `main` for B/C/D, `hands=right` or `hands=left` for one staff, and optional `lesson=6` to reference an earlier lesson. Excerpts keep complete bars, original numbering, clefs and key signatures, and use the exact exercise data. Keep listening tasks in `listeningExercises` in `public/lesson-guide.js`, with complete bars and only previously introduced pitches, rhythms and hand movements. Add these local mini-players and listening activities to future lessons too.

The app does not send notes to an assistant automatically. **Copy check-in** prepares a summary to paste into the ongoing conversation. An assistant working in this project can also read the journal file directly when asked to continue.

The **Christmas** category contains five instrumental arrangements. Each plays the complete tune once, including its refrain where applicable. Use Repeat passage to play another verse. The practice notes link to the melody sources.

To rebuild the Christmas songs, install LilyPond 2.26 and run `uv run --locked python scripts/build-christmas.py`. The builder verifies the exported MIDI against the note list and installs the scores, MIDI, player data and practice notes in `content/songs/`. No downloads are required. The player counts eighth notes in Silent Night and quarter notes in the other carols.

To add a requested song, add its metadata to `content/songs.json` and put the referenced files in `content/songs/`. IDs and SVG filenames use lowercase letters, digits, and hyphens. Keep pitches and durations identical across both views. Finger guidance belongs in Piano view. Label simplified rhythm, excerpts, and original preparation exercises explicitly. Record the score source in the practice file. Full copyrighted arrangements should come from learner-provided material; do not commit private supplied scores to the public repository. Playback is shared by the lessons and song viewer.

Local arrangements live in ignored `data/songs/`. Its `index.json` has the same `{ "songs": [...] }` catalogue shape, and each entry's assets live in `data/songs/SONG-ID/`. A local entry replaces the corresponding public entry in full, including its words and exercise. This prevents old lyrics being attached to a different version. The API, score downloads and JSON backup all use the selected local arrangement. Back up the whole `data/` directory as well to retain the source inputs and MIDI/PDF files.

`uv run --locked python scripts/build-local-song.py INPUT.json` engraves a reviewed note list, writes both score variants, MIDI, playback events and moving-dot positions, then installs the catalogue entry. Its input schema is documented in the script. Note times are quarter-note units, down to 32nd notes; major and minor keys are supported. Supplied fingerings and section labels are editorial decisions. The note-list mode verifies every rendered MIDI pitch, onset and duration against the input before publishing.

For complex rhythms and ornaments, supply `notation.right` and `notation.left` arrays of LilyPond bars instead of `notes`, with independent `expectedPitches` and `fingerings` arrays for each hand. Chord attacks are ordered from low to high; tied continuations are omitted. This mode checks the attack pitches, finger collisions, total length and explicit bar boundaries. Use only trusted notation inputs: LilyPond is a programming language. Grace-note playback follows LilyPond's MIDI timing; `score_timing.py` links those attacks to the small printed heads and moves tied-note markers without retriggering audio. Passages that start with a grace note should include the preceding beat as a lead-in. Check the rendered PDF against the source and inspect ambiguous notes against audio.

Optional `expectedNotes` checks explicit notation against reviewed `hand`, `midi`, `start` and `beats` values as well. Passage ranges use `from` and `to` bar numbers. `breakAtMarks: true` starts each named section on a new system. For swung subdivisions, set `swing: {"unit":16,"ratio":[2,1]}` (or unit 8): `performance_timing.py` changes playback and exported MIDI together, while preserving the printed notes and moving-dot links. The ratio is a practice approximation; it does not simulate expressive timing.

`piano_fingering.suggest_fingerings(events, fixed)` provides provisional finger choices for reusable transcription workflows, preserving held fingers and ordering chord fingers. Review difficult passages and label suggestions explicitly. `additionalDownloads` can name original PDFs already copied into the private song folder; `metadata.downloadLabels` gives each download a distinct label.

Keep private inputs and outputs in `data/`; the reusable builder is committed. For isolated Chrome verification with local arrangements, run `BUNNYKEYS_QA_SONGS="$PWD/data/songs" node scripts/check-song-ui.mjs`; it copies only song content into throwaway test data, never your progress or recordings. Run the score-timing regression tests with `uv run --locked python -m unittest discover -s test -p 'test_*.py'`.

## Validation

```sh
npm run check
npm test
```

`node scripts/check-song-ui.mjs` checks all public playable songs and the Roses source page in headless Chrome, including saved fingering, score playback dots, hand-filtered stepping, per-song tempo persistence/reset and isolation from lessons. With `BUNNYKEYS_QA_SONGS`, it also checks both local Roses arrangements when present, including every keyboard step and passage, unrolled hand-filtered frames, click-to-hear, saved view/hand choices, and mobile layout. It uses a temporary server and profile and leaves screenshots in the printed temporary directory. It requires Node 22+ and Chrome; set `BUNNYKEYS_CHROME` if Chrome is installed elsewhere.

`node scripts/check-flashcard-ui.mjs` verifies the native reviewer, category settings, timing, typed/on-screen/MIDI answers and mobile layout in an isolated Chrome session. `node scripts/check-lesson-ui.mjs` checks guide navigation across all 24 lessons, including every selectable study, saved positions, bass playback and the pad controls.

Integration tests use an isolated temporary data directory, exercise real HTTP endpoints, restart the server, and verify saved data survives. They do not alter the learner's progress.

## Python tools

Python tooling uses **uv**, `pyproject.toml`, `.python-version` and the committed `uv.lock`. Run commands from this repository. `uv` creates the local `.venv/`; the environment is ignored by Git and can be recreated from the lockfile. Python 3.13 matches the validated Anki tooling.

```sh
brew install uv ffmpeg lilypond poppler
uv sync --locked --all-groups
uv run python scripts/check-theory.py
uv run --group flashcards python scripts/check-anki.py
```

The base environment provides NumPy for local audio/video analysis and Pillow for image processing. The `flashcards` dependency group adds genanki and Anki's collection/import library. FFmpeg/ffprobe inspect and convert media, LilyPond engraves scores and produces MIDI, and Poppler renders PDFs for visual review. These system programs are not Python packages. The Node server does not need the Python environment to serve already-built content.

Use `uv run python scripts/NAME.py ...` for media and score tools, and `uv run --group flashcards python scripts/NAME.py ...` for Anki tools. The Anki in-app import helper is the exception: it runs inside Anki's own console. Keep reusable scripts and documentation committed; put local media inputs, extracted frames and private transcriptions under ignored `data/` or outside the repository. Never embed a downloaded video's path in committed code.

## Rebuilding music and inspecting source video

Run `uv run python scripts/build-fur-elise.py` from the repository root with LilyPond 2.26 installed. It rebuilds the score, unfolded MIDI, player events, suggested fingerings, and the map from playback notes to engraved noteheads. The green dots are drawn above the staff; the printed SVG remains unchanged beneath them. Generated assets are committed, so LilyPond and Python are not needed to run the app.

`scripts/extract-video-frames.py` extracts sparse, timestamped frames using FFmpeg's input seeking. Start with `--every 60`, then use `--times 30,90,330` for chosen details. Store source videos and extracted frames under ignored `data/video-review/`. The extraction script and inspection decisions belong in Git; personal video files do not. No video-analysis API is called.

`uv run --locked python scripts/inspect-audio-spectrum.py INPUT --times 1.2,3.4 --window 0.12 --output data/video-review/peaks.json` reports spectral peaks as candidate pitches. This helps check a blurry note or octave against the supplied audio. Peaks may be harmonics rather than played notes; pedalled tails are not written note lengths. Review them alongside the score. FFmpeg decodes the audio and NumPy runs the analysis locally; the report contains no source filename.

For a tutorial with coloured falling notes, `uv run --locked python scripts/read-piano-roll.py INPUT --start 8 --end 38 --output data/video-review/roll.json` streams cropped samples at 6 fps. Check its keyboard coordinates, crop and green/right–blue/left colour assumptions against the source; they are configurable layout calibration, not universal video recognition. `scripts/quantize-piano-roll.py OBSERVATIONS --bpm TEMPO --output DRAFT` estimates note attacks and lengths on an eighth-note grid. Set the strike line and scroll-speed range for other layouts. `scripts/compare-piano-roll.py BOTH --right RIGHT --left LEFT --left-offset PICKUP --output CHECKED` compares independently sampled hand demonstrations and reports discrepancies. Inspect mismatches, verify octaves against the audio and review the score before using it. These tools run locally, make no AI API calls, and never store the source filename in their output.

Run `uv run python scripts/build-journey.py` to rebuild the Journey accompaniment from the committed arrangement code. Source review timestamps and adaptation decisions are in `content/songs/journey-source-review.md`; no downloaded-video paths are stored in the repository. Both score builders share the meter-aware MIDI importer and score-linking code.

`scripts/convert-video.py INPUT --output OUTPUT.mp4` creates H.264/AAC MP4 using FFmpeg and reports the output codecs/duration. It refuses to overwrite an existing file or the original. Frame extraction supports `--crop width:height:x:y` after scaling and merges its inspection manifest when adding timestamps.

Run `uv run python scripts/build-hymns.py` to regenerate the two beginner hymn tunes. `scripts/score_output.py` removes only tagged fingering groups from the default SVGs, preserving score coordinates, and builds plain PDF scores. Higher-level Simple Gifts arrangement helpers are retained in the builder but not published or built by default. Run `uv run python scripts/build-lessons.py` to rebuild the original lesson 7–12 exercises (plus Beethoven’s public-domain Ode to Joy opening). `uv run python scripts/build-music-symbols.py` regenerates the lesson renderer’s vector glyphs. After any content or code change, run the relevant checks and commit and push the completed change to `main`; see `content/learner-guide.md`.

Run `uv run --locked python scripts/build-lessons.py` to regenerate the lesson music and supplementary studies from `scripts/lesson-studies.py`. Run `node scripts/check-lesson-ui.mjs` for isolated Chrome checks of every study, saved selection, score/key views and playback. This does not change the learner's progress.

### Live MIDI keyboard

Open `http://127.0.0.1:4317/#midi`, click **Connect MIDI**, and allow browser access. Connect the adapter's MIDI IN to the keyboard's MIDI OUT, then USB to the computer. Choose the input if more than one appears. Green keys are held; green outlines show pedal sustain. MIDI 60 is middle C (C4). MIDI sends playing instructions. Your keyboard produces its own sound locally.

Enable **Hear through computer** to play a bunnykeys sound. Use the computer’s built-in speakers or wired headphones to avoid Bluetooth delay. To hear the keyboard directly, leave this option off and listen through the keyboard’s speakers or headphone jack. Note tracking and MIDI assessment work either way.

View, sound preset and device selection are saved in `data/progress.json`. Audio starts only after enabling it. Flashcard/free-study input and local MIDI recording remain available. No microphone analysis is connected. Run `node scripts/check-midi-ui.mjs` for isolated Chrome tests with simulated MIDI (no hardware required), alongside `npm test`.

### Lesson MIDI practice and assessment

Every available lesson exercise has **Check my notes · MIDI** below its main player. **Wait for correct notes** checks exact pitches/octaves and simultaneous chord notes, then advances the score marker. It skips rests and does not grade timing. Choose one hand or both.

**Timed take** provides a four-beat count-in and optional pulse at the chosen tempo. Rhythm and expression targets start off. Rhythm compares attacks against the score clock; it counts early/late notes and includes missing notes in the score. Device/browser latency can affect the measurements. The matcher pairs equal pitches nearest to their scored onset within two beats (at least 1.5 seconds), so large timing mistakes or repeated-pitch omissions can make the alignment ambiguous.

Expression assessment uses explicit practice targets: even MIDI velocity (within 12 units of the median), a louder melody part (right-hand mean at least 10 velocity units above the left), or physical key durations in connected (85–110%) / detached (25–60%) ranges. These are adjustable software criteria, not judgments of musical expression. They do not measure phrasing, fingering, or actual acoustic loudness. Fixed-velocity keyboards cannot assess touch dynamics. Sustain messages are captured separately from physical key release.

Takes, score snapshots and reports persist in ignored `data/midi-practice.json` and are included in Export backup. The panel shows its latest five takes; earlier ones remain saved. Disconnecting or changing exercise saves a partial take. Failed saves offer retry or a JSON download. Takes do not mark lessons complete or change FSRS. `public/midi-assessment.js` contains the shared checking logic; `midi-practice.mjs` recalculates reports on save. Tests include every authored exercise, deliberate pitch/timing errors, chord order, controller resets, persistence and the full Chrome workflow.

For macOS connection troubleshooting, `swift -module-cache-path /tmp/migs-swift-cache scripts/midi-diagnose.swift` lists the operating system's MIDI ports independently of the browser. Add `--listen 30` to listen to every input for 30 seconds; it sends no MIDI data. Requires Apple's Swift command-line tools, with no additional packages. The Swissonic MidiConnect 2 exposes two input ports; select the one carrying your keyboard (Port 2 in the current setup). Its numbered DIN plugs automatically detect input/output direction. See [Thomann’s specifications](https://www.thomann.de/de/swissonic_midiconnect_2.htm).
