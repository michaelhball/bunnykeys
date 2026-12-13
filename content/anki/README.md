# Music theory cards

Original questions, LilyPond notation and keyboard diagrams for bunnykeys. The library currently contains 423 facts and 660 cards. Some facts have a separate reverse card; others deliberately use one clear question. Lessons 1–6 contain 61 facts / 104 cards.

## Study on the website

The Flashcards page now includes an independent FSRS reviewer, category checkboxes, timed staff reading, and typed/on-screen/MIDI pitch answers. It uses this same library. Website reviews live in ignored `data/flashcards.json`; external Anki scheduling is separate. See [reviewer details](../../docs/flashcards.md).

## Anki exports and updates

Use the cumulative package for the lesson you have reached. The Flashcards page selects it from local course progress. Import into the same Anki profile, with **learning progress** and **deck presets** disabled on updates. Existing notes use stable GUIDs, so later packages add material without resetting reviews. Keep all three sibling-burying options enabled and use random-card gathering and ordering to mix directions. The learner's current desktop preset has 10 new cards/day; do not overwrite it with the package's starter suggestion of 5.

The website does not automatically write into Anki. `scripts/anki-import-in-app.py` is an optional maintenance helper run inside Anki's debug console, through its own API. It preserves review fields and the current preset. Never open a live collection with a separate Anki backend.

Optional song packs are independent of the core lesson release. A full library and an advanced pack are available for inspection, not the default beginner download. Planned lesson numbers beyond 12 remain provisional and must be reconciled with the actual lesson before release.

## Authoring and rebuilding

- `scripts/anki-content.py`: first six lessons and optional song facts.
- `scripts/anki-keyboards.py`: original keyboard images and 36 paired facts across three layouts.
- `scripts/anki-future.py`: larger theory library and the reviewed release map for lessons 7–12.
- `notes.json`: generated questions, answers, stable identities, and references.
- `images.json`, `source/`, `media/`: notation specifications, LilyPond sources, and PNGs.
- `decks/`, `manifest.json`: generated import packages and download metadata.

The dependencies are declared in the root `pyproject.toml` and pinned in `uv.lock`. From the repository root, with uv and LilyPond installed, run:

```sh
uv run --group flashcards python scripts/anki-content.py
uv run --group flashcards python scripts/build-anki.py --images
uv run --group flashcards python scripts/check-theory.py
uv run --group flashcards python scripts/check-anki.py
```

The build only needs `--images` when image specifications change. `check-anki.py` imports packages into temporary collections, renders both card directions, verifies media, checks duplicate-free updates and confirms that scheduled reviews survive. It never opens the learner's collection. `check-theory.py` checks notation source pitches and release boundaries independently of package import.

All diagrams are original engravings; source websites are references, not copied screenshots or lesson text. The packages are small enough for regular Git (the complete package is below 1 MB); Git LFS is unnecessary. Never put unrelated Anki decks or private collection databases in this repository.
