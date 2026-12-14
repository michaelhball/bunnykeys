# Local flashcard reviews

Open **Flashcards** in bunnykeys. This reviewer uses the same original facts, LilyPond notation and keyboard diagrams as the Anki exports. It maintains its own review history; it does not read or synchronize an Anki collection.

## Choose a deck

**Deck settings** follows the category-and-direction approach in Bunny Geo. The default lesson limit follows the highest active/completed published lesson, capped at Lesson 12 while later lessons are being written. It includes earlier lessons as well as the current one. A manual limit and the full library are explicit alternatives.

**Add categories from later lessons automatically** grows a chosen starter set as later lessons introduce material in other categories. The app remembers the lesson where automatic progression began. The original starter set stays selected; categories with newly introduced course facts join as the lesson limit advances. Manual exclusions override this, so unchecking a category keeps it off. Turning automatic progression off freezes the current available selection. Clear categories and Staff notes only disable automatic additions; Select all enables all categories, still subject to the lesson limit. The current learner’s starter set begins at Lesson 6.

Check any combination of categories: treble staff notes, bass staff notes, staff basics, clefs, note values, rests, rhythm, keys, chords, expression, and later theory. Counts show how many cards are available under the chosen lesson limit and how many are prepared overall. Zero available means the category has no material within the current lesson limit. A checked category, or one included by automatic progression, can enter when that limit reaches its material. Unchecking a category excludes both its new and scheduled cards, but preserves all schedules and history. Re-enabling it restores the due cards. A saved empty category list intentionally means no cards; Select all restores the full set.

Question direction is a separate choice. Forward and reverse cards use independent IDs and schedules. Once one direction of a fact is reviewed, its sibling stays out for the rest of that Europe/Berlin study day. New-card selection is shuffled deterministically each day, across both directions, with one direction of each fact admitted at a time. When the last two questions have the same direction, the next draw prefers the other direction if available. The study day ends at 4 a.m. Europe/Berlin, including daylight-saving transitions; historical timestamps are interpreted with that boundary without rewriting history.

The default is 10 new cards per day across all categories, including categories switched during the day. Setting the limit to zero retains existing reviews. The queue follows Bunny Geo’s new-first ordering, then scheduled reviews, then learning steps due within ten minutes. New, Learning and Due are separate counts and sum to the available queue. Due includes review cards scheduled for the current study day. Learning includes ready short steps and up to ten minutes of early repeats at the end of the queue. Early availability does not alter a stored schedule until the card is answered. Counts refresh automatically while idle; a future due date is only shown when no cards are ready.

## Free study

The **Free study** tab is unlimited note-reading practice. Choose treble, bass or both. The default pool follows course progress and includes every covered staff note, including unseen cards, future-due reviews and notes excluded from the scheduled deck. **All prepared staff notes** is an explicit option for practising beyond the current lesson. This selection is independent of Deck settings.

Each question is sampled uniformly from the entire pool with replacement. Previous answers, review schedules and the last note do not affect the draw; the same note can appear consecutively. There are no inverse placement/drawing questions in this mode.

Type the note and octave and press Enter, or play the note using MIDI. Feedback appears immediately after saving, then a fresh random question starts automatically (a longer pause shows corrections). Pause stops the flow; hiding the browser tab pauses an unanswered question. The optional time limit defaults to Off. There are no FSRS ratings in Free study.

Preferences and every completed answer are stored in `data/free-study.json`, with an atomic previous-file backup. Scheduled review state in `data/flashcards.json` is never changed by this mode. The normal export includes a separate `freeStudy` field. The independent settings/answer API is under `/api/free-study`; note images preload before `/start` starts the timer, and `/answer` is idempotent by attempt ID.

Choose **30-second game** under Time limit for one continuous round. Each correct answer earns one point; a wrong answer or Skip loses one point, and the score may go below zero. Every answer immediately draws another random note. The final unfinished note has no penalty. All note images preload before the game starts. There is no pause: the clock continues between notes, in a hidden tab, and across reloads. Ending a round early records it as stopped and does not set a best.

The result shows points, correct/wrong counts, accuracy, and the personal best. Bests and recent scores are grouped by the exact note pool and input method (Typing or MIDI), so advancing to more notes does not overwrite the record for an easier pool. They are saved in the `games` array of `data/free-study.json` and included in the normal backup. The server owns the 30-second deadline and derives scores from checked answers; clients cannot submit a score or count an answer received after time runs out. Game start retries reuse the existing active round. `/api/free-study/game/start` begins a round; `/start` and `/answer` handle its notes; `/game/finish` returns the result or stops a round early.

## Answers and timing

- **Staff note → name:** enter the English letter and scientific octave, e.g. F4. Naming checks spelling and octave; typing an enharmonic equivalent does not count as naming the printed note.
- **Staff note → keyboard:** select a key on the on-screen piano or play it on the connected MIDI keyboard. The actual MIDI pitch, including octave, must match. Middle C is MIDI 60 = C4.
- **Name → staff:** click or tap a line or space on an SVG staff to submit immediately. Tab and arrow keys navigate positions; Enter or Space submits the focused position. Correct and incorrect positions are shown immediately after checking. Both clefs check the exact octave and staff position.
- **Highlighted keyboard key → name:** type a note without an octave, e.g. A or F#. Sharp and flat spellings of a black key both count. There are three different keyboard layouts for each of the twelve pitch classes.
- **Name → keyboard:** select a key on the keyboard or play it through MIDI. Any octave is accepted. White C/D/E keys enter at Lesson 1, F/G at Lesson 6, A/B at Lesson 7, and black keys at Lesson 12. All variants of the same key share a sibling group in the website reviewer.
- **Short facts:** type your answer and press Enter or Check answer. Authored answer variants ignore case and punctuation, and produce explicit Correct/Incorrect feedback. Rate your recall with Again, Hard, Good or Easy; the response and match result are saved.
- **Clef drawing:** draw on five staff lines with a mouse, pen or finger. Undo and Clear are available. Compare drawing shows your sketch beside the reference; grade it yourself. Treble and bass are available with their lessons; prepared alto and tenor cards use the same drawing flow when enabled. Saved reviews include the drawing strokes.
- **Explanations and mental pictures:** no text field, since there is no reliable automatic check. Reveal the answer, then rate your recall.
- **Rhythm prompts:** explicitly ask for a note’s or rest’s rhythmic value, to distinguish duration from pitch.

Correct answers show Again, Hard, Good and Easy, mapped to keys 1–4. Choosing a rating saves the review and immediately opens the next card. Incorrect answers, timeouts and reveals automatically save as Again and show the correction with Next card. Drawing and explanation cards always use self-rating. When the queue is empty, the session summary appears instead. Save failures stay on the current card with Retry; a successful retry also advances a self-rated card, without saving it twice.

Forward staff-note and keyboard-name identification have an adjustable timer (default 5 seconds; Off is available). The first submitted answer and its elapsed time are frozen while the learner chooses a rating. Checking does not save a review; choosing a rating does. Wrong notes, timeouts and giving up are recorded as Again. Other cards are untimed. Notation images preload before the attempt starts. Hiding the tab pauses an unanswered question; resuming starts a new attempt without a penalty for the interrupted attempt. Leaving the page abandons an unanswered attempt. Completed reviews are saved immediately, before the next card.

The server checks answers and the elapsed deadline, separately from scheduling. Retries reuse the first check result, so rating time cannot cause a timeout and an answer cannot be changed after feedback. It does not depend on the visual countdown alone. An attempt can be saved only once, including retries after a server restart. Concurrent stale attempts cannot overwrite a newer review. If a save fails, the answer remains available for an explicit retry. The interface does not silently advance after a failed save.

Clef identification and alternative names are separate facts: “Name this clef” accepts treble clef or G clef, while “The treble clef is also named after a letter” asks specifically for G clef. Equivalent cards cover bass/F clef. The native reviewer keeps identification and alias cards in the same sibling group, so they do not reveal each other during one day. Their card IDs and schedules remain separate. Existing card IDs are preserved.

## MIDI

On first use, open **Keyboard input (MIDI)** and click **Enable MIDI input** to grant browser access. When the browser reports that permission is already granted, Flashcards connects automatically. Study and Free study share the input saved with the MIDI keyboard page. If a preferred input is missing, another connected port works until the preferred one returns. In the 30-second game, choose **MIDI keyboard** under **Answer with** to play a MIDI round. Only note-on messages with nonzero velocity answer a staff-note or find-a-key question. Note-off, pedal and controller messages do not answer. Repeated note-on messages for a held key are ignored until release. Listeners are removed when leaving Flashcards.

MIDI answers do not require microphone access, an audio recording, an Anki add-on or an external service. No SysEx access is requested. This version checks individual pitches, not chord voicings, rhythm or expressive performance. Those can be additional question types later. Automated checks simulate the Web MIDI input event path; physical keyboard and cable setup still need checking with the learner's device.

[Web MIDI reference](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)

## Scheduling and files

The server uses the pinned **ts-fsrs 5.4.2** dependency with its default FSRS-6 parameters, target retention 90%, fuzz disabled, learning steps 1 minute / 10 minutes, and relearning at 10 minutes. Button previews come from the same scheduler used for the saved result. Longer intervals use FSRS rather than a fixed multiplier. No per-user parameter optimization is performed yet.

[FSRS implementation](https://github.com/open-spaced-repetition/ts-fsrs)

- `content/anki/notes.json`: authored facts; each produces a forward card and, where provided, a separate reverse card.
- `content/anki/answers.json`: curated accepted variants for short factual answers; not a keyword-based semantic grader.
- `content/anki/media/`: original notation images, served through the existing media allowlist.
- `flashcards.mjs`: filtering, queues, timing/answer validation, FSRS and persistence.
- `public/flashcards.js`: study and category settings.
- `public/flashcard-input.js`: MIDI input and the on-screen answer keyboard.
- `data/flashcards.json`: settings, full scheduler state per card, and review history.
- `data/flashcards.previous.json`: the previous successful snapshot.

Writes are serialized, backed up, and atomically renamed. Runtime state is excluded from Git. The normal Export backup JSON includes a `flashcards` object. With the server stopped, it can be restored as `data/flashcards.json`; copy the complete `data/` directory to retain everything else too.

Run `npm ci` after cloning before starting the server. No frontend build is required.

## API

The server accepts only its loopback host and checks the local origin for writes. Mutations use JSON and the header `X-Migs-Local: 1`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/flashcards` | Catalogue, saved settings, selected queue IDs, counts, recent history |
| PUT | `/api/flashcards/settings` | Partial update of lesson limit, category IDs, automatic category progression, directions, daily limit, timer, input mode, optional song packs |
| POST | `/api/flashcards/start` | Start an eligible `cardId`; returns attempt ID, deadline seconds and rating interval previews |
| POST | `/api/flashcards/check` | Check and freeze an answer without scheduling a review |
| POST | `/api/flashcards/review` | Submit an attempt exactly once; returns result and next due time |
| GET | `/api/export` | Backup including flashcards and the rest of the course progress |

Staff placement uses `answer: {kind: "staff", value: 28}` (diatonic position: C4 = 28). Keyboard naming uses `answer: {kind: "name", value: "F#"}`; keyboard selection uses a MIDI note number, with octave ignored. A staff-reading answer has `answer: {kind: "name", value: "F4"}` or `answer: {kind: "midi", value: 65}`. Giving up uses `outcome: "reveal"`; a timer expiry uses `outcome: "timeout"`. Recall cards can include `answer: {kind: "text", value: "Treble clef"}` and use `grade: "again" | "hard" | "good" | "easy"`. Use `/check` with the answer first, then `/review` with the selected grade for a correct answer or no grade for an incorrect one (forced Again). Self-rated drawing reviews can include `drawing: [[[x,y],...],...]` in the 540×260 drawing coordinates, limited to 64 strokes and 4096 points. All submissions include `attemptId` from start. A retry sends the same attempt ID.

## Checks

`npm test` covers lesson/category boundaries, all card identities and staff pitch mappings, FSRS learning and lapse transitions, exact octave checks, timers, sibling separation, daily limits, retry safety, concurrent reviews, saved settings, restart persistence and MIDI lifecycle.

`node scripts/check-flashcard-ui.mjs` runs headless Chrome against a temporary server and isolated review files. It checks typed answers, the on-screen piano, real countdown expiry, simulated MIDI events, self-rating, saved categories, export, route cleanup and small-screen layout. It prints a temporary screenshot folder. They also check that advancing lessons selects new categories while preserving manual exclusions. These tests never write the learner's review data.
