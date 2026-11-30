"""Run:  python -m uvicorn server:app   then open http://127.0.0.1:8000

The map, the places and the journeys all live in the browser (static/), so they are instant.
This server only answers free-form questions: it finds the best passages in your books and
has a local Ollama model write a short answer from them."""
import http.client, json, os, re, unicodedata, urllib.error, urllib.request
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from rank_bm25 import BM25Okapi

MODEL = os.environ.get("LORE_MODEL", "llama3.2")


def ollama_url() -> str:
    """OLLAMA_HOST is often set the way Ollama itself reads it ("0.0.0.0", "127.0.0.1:11434"); accept that too."""
    host = os.environ.get("OLLAMA_HOST", "").strip().rstrip("/") or "http://127.0.0.1:11434"
    if "://" not in host:
        host = "http://" + (host if ":" in host else host + ":11434")
    return host.replace("//0.0.0.0", "//127.0.0.1")


OLLAMA = ollama_url()
# Ollama is on this machine: talk to it directly, even if the shell has an HTTP proxy configured.
LOCAL = urllib.request.build_opener(urllib.request.ProxyHandler({}))
INDEX_FILE = Path("index.json")

STOP = set("""a about after all also an and any are as at be been but by can could did do does for from had has have he her
him his how i if in into is it its me my no not of on or our out she so some than that the their them then there these they
this to up us was we were what when where which who whom why will with would you your tell show explain describe""".split())


def fold(text: str) -> str:
    """Lower-case, with accents and curly apostrophes removed, so that "Lorien" finds "Lórien"."""
    return unicodedata.normalize("NFKD", text.replace("’", "'")).encode("ascii", "ignore").decode().lower()


def tok(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-z]+", fold(text)) if w not in STOP and len(w) > 1]


class Books:
    """The passages from index.json and their search index, re-read whenever ingest.py has rewritten the file."""
    stamp, passages, bm25 = None, [], None

    @classmethod
    def load(cls):
        stamp = INDEX_FILE.stat().st_mtime if INDEX_FILE.exists() else None
        if stamp != cls.stamp:
            try:
                cls.passages = json.loads(INDEX_FILE.read_text(encoding="utf-8")) if stamp else []
            except (OSError, ValueError):   # half-written while ingest.py is still running: keep what we have
                return cls
            cls.bm25 = BM25Okapi([tok(c["text"]) for c in cls.passages]) if cls.passages else None
            cls.stamp = stamp
        return cls


SYSTEM = """You are a guide to Tolkien's Middle-earth. Answer the question in two to four plain sentences, \
using only the numbered excerpts from the reader's own copy of the books. Do not invent events, and do not \
mention the excerpts or their numbers. If the excerpts do not answer the question, say that these books do not say."""

app = FastAPI()


class Ask(BaseModel):
    question: str = Field(min_length=1, max_length=500)


def retrieve(books, question: str, k: int = 5):
    words = tok(question)
    if not words or not books.bm25:
        return []
    scores = books.bm25.get_scores(words)
    best = sorted(range(len(books.passages)), key=lambda i: scores[i], reverse=True)[:k]
    return [books.passages[i] for i in best if scores[i] > 0]


def ollama_stream(user: str):
    """Yield the answer piece by piece as the local model writes it."""
    body = json.dumps({
        "model": MODEL, "stream": True, "keep_alive": "30m",
        "options": {"temperature": 0.2, "num_ctx": 4096, "num_predict": 260},
        "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}],
    }).encode()
    req = urllib.request.Request(f"{OLLAMA}/api/chat", data=body, headers={"Content-Type": "application/json"})
    started = False
    try:
        with LOCAL.open(req, timeout=300) as response:
            for line in response:
                data = json.loads(line)
                if data.get("error"):
                    yield ("\n\n" if started else "") + f"The local model stopped with an error: {data['error']}"
                    return
                piece = data.get("message", {}).get("content", "")
                if piece:
                    started = True
                    yield piece
    except urllib.error.HTTPError as e:
        yield f"The local model returned an error ({e.code}). If the model is missing, run: ollama pull {MODEL}"
    except (OSError, ValueError, http.client.HTTPException):   # refused, timed out, or cut off part-way through
        if started:
            yield "\n\n(The model stopped before it finished.)"
        else:
            yield "I can't reach Ollama, so I can't read the books for you right now. Start it with: ollama serve"


def looks_like_a_chapter(name: str) -> bool:
    """Skip title-page debris such as "Th E L Ord Of The Ri Ngs" or "Edition" (indexes built by an older ingest.py have it)."""
    short_ok = {"A", "I", "Of", "In", "On", "To", "At", "Is", "An", "By", "Or"}
    return bool(name) and name not in {"Edition", "Indexes", "Appendices", "Contents"} \
        and sum(len(w) <= 2 and w not in short_ok and not w.isdigit() for w in name.split()) < 2


@app.post("/api/ask")
def ask(body: Ask):
    """Streams plain text: the first line is JSON with the chapters used, the rest is the answer."""
    books = Books.load()
    hits = retrieve(books, body.question)
    sources = list(dict.fromkeys(h["chapter"] for h in hits if looks_like_a_chapter(h["chapter"])))[:3]

    def answer():
        yield json.dumps({"sources": sources}) + "\n"
        if not books.passages:
            yield "There is no book index yet. Put your books in ./books and run: python ingest.py"
        elif not hits:
            yield "I could not find anything about that in your books."
        else:
            excerpts = "\n\n".join(f"[{n}] {h['chapter']}\n{h['text']}" for n, h in enumerate(hits, 1))
            yield from ollama_stream(f"{excerpts}\n\nQuestion: {body.question}")

    return StreamingResponse(answer(), media_type="text/plain; charset=utf-8", headers={"X-Accel-Buffering": "no"})


@app.get("/")
def home():
    return FileResponse("static/index.html", headers={"Cache-Control": "no-cache"})


app.mount("/static", StaticFiles(directory="static"), name="static")
