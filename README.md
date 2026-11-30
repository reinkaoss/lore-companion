# Lore Companion

An interactive map of Middle-earth that you can talk to, played like a strategy game, with a free AI model running on your own computer that answers questions from your own copy of the books.

- [What it is](#what-it-is)
- [What it does](#what-it-does)
- [Run it locally](#run-it-locally)
- [Using it](#using-it)
- [How the AI part works](#how-the-ai-part-works)
- [How the map part works](#how-the-map-part-works)
- [Project layout](#project-layout)
- [Settings](#settings)
- [Troubleshooting](#troubleshooting)
- [Putting it online](#putting-it-online)
- [Known limitations](#known-limitations)
- [What's borrowed, what's original](#whats-borrowed-whats-original)

## What it is

Lore Companion combines two things:

1. **A game-like map of Middle-earth.** You type "show me Mordor" or "Frodo's journey" and the map answers straight away. Little characters walk the routes, armies fight the great battles, and the 3D landmarks, creature lairs and the peoples of each age are all on the map.
2. **A book assistant powered by a local large language model (LLM).** Any other question, such as "Why did the Fellowship go through Moria?", is answered in a few sentences from passages found in the books you put in `books/`. The places the answer mentions are pinned on the map.

The two halves are deliberately separate. Everything on the map is hand-written data and runs instantly in the browser with no AI involved, so it is fast and never makes things up. The LLM is used only for open questions, and only to summarise passages from the books.

There is no API key, no account and nothing to pay for. The model runs on your machine through [Ollama](https://ollama.com), and your books never leave it.

## What it does

| Feature | What you see |
|---|---|
| **Places** | About 75 places. "Show me Mordor" flies there and opens a card with facts, what was happening there in the chosen age, who lives there, what happened there and which journeys pass through. |
| **Journeys** | Nine journeys (Frodo and Sam, the Fellowship, Aragorn, Gandalf, Merry and Pippin, Boromir, Bilbo and Thorin's Company, the Ride of the Rohirrim, Legolas and Gimli). The travellers walk, ride, sail or fly along the route while dated story cards follow them. Several journeys can play at once on a shared calendar, so you can see who was where on the same day. |
| **Battles** | Ten battles fought on the map by two hosts of little soldiers, in the style of a real-time strategy game: Dagorlad, the Five Armies, Weathertop, the Bridge of Khazad-dûm, the Hornburg, the fall of Isengard, the Pelennor Fields, the Morannon, the Scouring of the Shire and the death of Smaug. Each has reinforcements, named heroes and the ending the books give it. |
| **Ages** | An age bar moves the whole map between six periods: the Second Age, the Kingdoms, the Long Watch, the Quest of Erebor, the War of the Ring and the Fourth Age. Landmarks only stand while they existed. |
| **Who lives where** | 76 coloured areas show where Elves, Dwarves, Men, Hobbits, Orcs, trolls, dragons, Ents and the rest live in each age. They can be switched on and off in three groups: Free peoples, Shadow and Wild. |
| **Creature compendium** | 28 creatures and peoples, each with an entry and a list of where they are found in the chosen age. |
| **3D landmarks** | 25 great places, including Barad-dûr, Minas Tirith, Isengard, Moria, Erebor and the Argonath, stand on the map as small 3D models. |
| **Characters** | 25 character cards, each with a button to play that character's journey. |
| **Ask the books** | Free-form questions answered by the local model from your own books, naming the chapters it used. |

## Run it locally

You need Python 3.10 or newer, an internet connection (for the map tiles) and, for the AI part, about 4 GB of free RAM.

### 1. Install Ollama and download a model

macOS:

    brew install ollama          # or download the app from https://ollama.com/download

Linux:

    curl -fsSL https://ollama.com/install.sh | sh

Windows: install it from https://ollama.com/download.

Then start Ollama and download the default model (about 2 GB, needed only once):

    ollama serve                 # leave this running in its own terminal (the desktop app does this for you)
    ollama pull llama3.2

You can skip this step if you only want the map: everything except "ask the books" works without Ollama.

### 2. Set up the Python project

In a second terminal, from this folder:

    python3 -m venv .venv
    source .venv/bin/activate    # Windows: .venv\Scripts\activate
    pip install -r requirements.txt

### 3. Add your books and build the index

Put your own `.txt`, `.epub` or `.pdf` copies in `./books`, then run:

    python ingest.py

This writes `index.json`. Run it again whenever you add or change books; the server picks up the new index without a restart.

### 4. Start the app

    python -m uvicorn server:app

Then open http://127.0.0.1:8000. (Add `--reload` if you are editing `server.py` and want it to restart by itself.)

## Using it

Type in the bar at the bottom, or press `/` to jump to it. Suggestions appear as you type; `Enter` opens the first one.

| You type | What happens |
|---|---|
| `show me mordor`, `where is rivendell`, `navigate to bree` | The map flies to the place and opens its card. |
| `route of frodo`, `bilbo's journey`, `the hobbit`, `play gandalf` | The journey plays on the map. |
| `routes of frodo and aragorn` | Both journeys play together, on one calendar. |
| `the war of the ring` | Seven journeys of 3018–3019 at once. |
| `battle of helm's deep`, `death of smaug` | The battle is fought on the map. |
| `where do the elves live`, `dragons`, `nazgul` | The creature's entry, and everywhere it is found in this age. |
| `second age`, `fourth age` | Moves the map to that age. |
| `who is aragorn`, `gollum` | A character card, with a button to play their journey. |
| any other question | A short answer written from your books. |

**The map stays put.** Journeys and battles play across it; it only moves when you drag or zoom it, or press the *follow* button in the player.

**Journeys.** Pause with `Space`, step between stops, drag the slider and change the speed. The **+** beside a journey in the menu adds it to the ones already on the map. Click a party on the map, or its name in the player, to read its story cards.

**Ages and dwellers.** The bar at the top picks the age. *Free*, *Shadow* and *Wild* switch the three kinds of dweller on and off. Click a patch of colour to open the creature that lives there.

**On a phone.** Pinch to zoom. The card opens under the top bar; the **⌃** button shrinks it to its title so you can watch the map behind it, and tapping the title opens it again. Held sideways, the card moves to the right-hand side.

`Esc` closes whatever is open. The menu button at the top left lists every journey, place, character, event and creature. You can link straight to something: `http://127.0.0.1:8000/#q=battle of helm's deep`.

## How the AI part works

The book assistant uses **retrieval-augmented generation**: rather than relying on what the model happens to remember about Tolkien, the app first finds the relevant passages in your books and asks the model to answer only from those.

```
your books ──► ingest.py ──► index.json (≈1,900 passages)
                                   │
question ──► BM25 search ──► 5 best passages ──► prompt ──► Ollama (llama3.2) ──► answer, streamed word by word
```

### Step 1: building the index (`ingest.py`)

`ingest.py` reads every `.txt`, `.epub` and `.pdf` in `books/` and:

- **Extracts the text** with `pypdf` (PDFs), `ebooklib` and BeautifulSoup (EPUBs), or plain decoding (text files, falling back to Windows-1252 if they are not UTF-8).
- **Repairs PDF damage**: accents printed as separate characters, ligatures, letter-spaced running headers and chapter titles split over two lines.
- **Finds the chapters** from their headings, so every passage knows which chapter it came from. On the HarperCollins 2010 edition all 62 chapters are recognised by name.
- **Leaves out the front matter**: title pages, contents, the copyright page and indexes, which would otherwise pollute the search.
- **Splits the text into passages** of 350 words, each overlapping the previous one by 60 words so that no sentence is lost at a boundary.

The result is `index.json`: a list of `{ book, chapter, text }` passages (1,882 for *The Lord of the Rings*).

### Step 2: finding the right passages (`server.py`)

When a question arrives at `POST /api/ask`, the server scores every passage with **BM25** (the `rank-bm25` library), the classic keyword-ranking method used by search engines. Before matching, words are lower-cased, accents are removed (so "Lorien" finds "Lórien") and common words such as "the" or "why" are dropped. The five highest-scoring passages are kept.

BM25 was chosen over embedding-based search because it needs no second model, starts instantly, is easy to explain, and works well on a book full of distinctive names such as "Bombadil" or "Khazad-dûm".

### Step 3: writing the answer (Ollama)

The five passages are numbered and sent to the local model with a short set of rules:

> answer in two to four plain sentences, using only the excerpts; do not invent events; if the excerpts do not answer the question, say so.

The request goes to Ollama's `/api/chat` endpoint with these settings:

| Setting | Value | Why |
|---|---|---|
| Model | `llama3.2` (3B) | Small enough for an ordinary laptop, and free. Any Ollama model can be used instead. |
| `temperature` | 0.2 | Keeps the answer close to the passages rather than creative. |
| `num_ctx` | 4096 | Room for the five passages plus the question. |
| `num_predict` | 260 | Keeps answers short. |
| `keep_alive` | 30 minutes | Keeps the model loaded between questions so later answers start quickly. |

The answer is **streamed**: the first line of the response lists the chapters used, and the rest arrives word by word as the model writes it. The browser shows it as it comes in, adds "Passages from: …" with the chapter names, and pins any places the answer mentions on the map.

### What the LLM is not used for

The model never decides what the map shows. Understanding commands ("show me…", "route of…", "battle of…"), choosing places, playing journeys and fighting battles are all handled by plain code in the browser. An earlier version asked the model to pick map actions, and it was slow and often wrong. Doing it in code makes the map instant and keeps it accurate. Only questions the command parser does not recognise as a map command are sent to the books.

### Its limits

- A 3B model sometimes gets details wrong or answers vaguely. A larger model (see [Settings](#settings)) answers noticeably better on a machine with 8 GB or more of RAM.
- Keyword search can miss a passage that answers the question in different words from the ones you used.
- The model only sees five passages, so questions that need the whole book ("list every time Gollum appears") are beyond it.
- The first question after starting Ollama is slow while the model loads.

## How the map part works

Everything on the map runs in the browser, from the files in `static/`:

- **The base map** is drawn by [Leaflet](https://leafletjs.com) from LotrProject's map tiles, on a flat 3000 × 3000 grid rather than real-world coordinates.
- **The stage** is a canvas laid over the map on which every character, creature, ship and soldier is drawn, sorted by depth so that nearer figures overlap further ones.
- **Sprites** are 63 original pictures drawn as SVG and turned into images once, when the page loads.
- **Journeys** are lists of stops with dates in the Shire calendar. One shared clock moves every party on the map, which is how several journeys can play at once and stay in step.
- **Battles** are short scripts of timed steps (armies arrive, heroes appear, a side breaks). A small engine runs 30 times a second, moving units, resolving fights and dealing damage by unit type: a troll hits harder than a goblin, a dragon flies and breathes fire.
- **3D landmarks** are small [three.js](https://threejs.org) models, each rendered once into a picture and stood on the map, so they cost nothing while you pan and zoom. If three.js cannot load, the map works without them.
- **The command bar** is a small hand-written parser that recognises places, characters, creatures, journeys, battles and ages in ordinary phrasing ("where exactly is Mordor", "Legolas' journey", "the hobbit").

All of the data files are meant to be edited: add a stop to a journey, a hotspot to an age or a step to a battle, and reload the page.

## Project layout

| Path | What it holds |
|---|---|
| `server.py` | The web server (FastAPI): serves the page and answers `POST /api/ask`. |
| `ingest.py` | Turns the books in `books/` into `index.json`. |
| `requirements.txt` | The Python packages. |
| `books/` | Your own copies of the books (not included). |
| `index.json` | The passage index built by `ingest.py`. |
| `static/index.html` | The page and its styles. |
| `static/app.js` | The map, cards, command bar, journeys, ages and the browse menu. |
| `static/stage.js` | The canvas on which every sprite is drawn. |
| `static/battles.js` | The battle engine and the ten battle scripts. |
| `static/world.js` | 74 places, 25 characters, 14 events and 9 journeys. Positions are `[x, y]` on the 3000 × 3000 map. |
| `static/atlas.js` | The six ages, the 28 creatures, who lives where in each age, and place facts. |
| `static/art.js` | Which Wikimedia Commons picture goes with which place, character or event, with credits. |
| `static/sprites/` | The sprite pictures. Open `/static/sprites/preview.html` to see them all. |
| `static/landmarks/` | The 3D landmark models. Open `/static/landmarks/preview.html` to see them all. |

## Settings

| Variable | Default | What it does |
|---|---|---|
| `LORE_MODEL` | `llama3.2` | Any model you've pulled with `ollama pull`. |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` | Where Ollama is listening. |

To try a larger model on a machine with 8 GB or more of RAM:

    ollama pull qwen2.5:7b
    LORE_MODEL=qwen2.5:7b python -m uvicorn server:app

## Troubleshooting

- **"I can't reach Ollama":** run `ollama list`. If that fails, Ollama isn't running.
- **"The local model returned an error (404)":** run `ollama pull <model>` for the model set in `LORE_MODEL`.
- **"There is no book index yet":** put your books in `books/` and run `python ingest.py`.
- **`ModuleNotFoundError` when starting the server:** you're running a different Python from the one the packages were installed into. Start it with `python -m uvicorn …` inside the activated `.venv`.
- **"Address already in use":** an old copy of the server is still running. Stop it with `lsof -ti tcp:8000 -sTCP:LISTEN | xargs kill`.
- **The map area is blank parchment:** the map tiles couldn't be loaded. Check the internet connection.
- **The page says the map library could not be loaded:** Leaflet comes from unpkg.com; check the internet connection and reload.

## Putting it online

The app is built to run on your own computer. Parts of it can be hosted, with some changes:

- **The map works on Netlify as it is.** Connect the repository and leave the build settings empty: `netlify.toml` publishes the `static/` folder, serves its files under `/static/` as the page expects, and passes LotrProject's map tiles through the site at `/tiles/`, because LotrProject only serves them over plain http, which browsers block on an https site. Ask LotrProject's permission before making the site public.
- **"Ask the books" does not work on a static host**; on Netlify the app says so instead of answering. It needs the Python server and Ollama, which runs on your own machine. To put it online you would need a host that runs Python (such as Render, Railway or Fly.io) and either a server with enough memory to run Ollama or a hosted model with its own API key.
- **Never publish `books/` or `index.json`.** They contain the text of copyrighted books.

## Known limitations

- The map needs an internet connection: the tiles, Leaflet and three.js are loaded from the web.
- Some journey stops have no illustration; their cards show the travellers or the 3D model instead.
- PDF text still contains some leftovers inside passages, such as words split across lines.
- The card text, dates and battle scripts were written for this project from the books and have not been independently fact-checked.
- On phones the layout has been checked in Chrome's phone emulation, not on a real iPhone or Android device.

## What's borrowed, what's original

- **The map** is [LotrProject's map of Middle-earth](http://lotrproject.com/map/). The app does not contain it: your browser loads the tiles from lotrproject.com as you look around. That is fine for a private or classroom demo; ask LotrProject before putting the app online for others.
- **Illustrations** on the cards are loaded from Wikimedia Commons, all under free licences. The artist and licence are credited on each picture, and the full list is in `static/art.js`.
- **The characters, creatures, ships and 3D landmarks** were drawn for this project from the descriptions in the books. Nothing is taken from a game or a film.
- **Place positions, routes, ages, battle scripts and all the card text** were written for this project.
- **The books** are not included. Use your own copies.
- **Libraries:** Leaflet, three.js, FastAPI, rank-bm25, pypdf, ebooklib, BeautifulSoup and Ollama, each under its own open-source licence.

*The Lord of the Rings* and *The Hobbit* are by J.R.R. Tolkien. This is an unofficial student project, not affiliated with the Tolkien Estate or any publisher.
