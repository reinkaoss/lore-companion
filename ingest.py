"""Build index.json from every .txt, .epub and .pdf in ./books.
Run:  python ingest.py"""
import json, logging, re, string, sys, unicodedata
from pathlib import Path

logging.getLogger("pypdf").setLevel(logging.ERROR)  # hide the per-page font warnings

BOOKS, OUT = Path("books"), Path("index.json")
CHUNK_WORDS, OVERLAP = 350, 60
NUMBERED = re.compile(r"^(?:chapter|book)\s+(?:\d+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten)$", re.I)
OF_TITLE = re.compile(r"^Of\s+\S.{3,60}$")
CAPITALS = re.compile(r"^[A-Z][A-Z '’\-,:]{5,60}$")
ACCENTS = re.compile("[\u00b4\u02c6\u00a8\u00af\u0300-\u036f]")
SHORT_OK = {"A", "I", "OF", "IN", "ON", "TO", "AT", "IS", "AN", "BY", "OR"}
BLOCKS = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "div", "li", "blockquote", "tr", "section"]


def decode(data: bytes, name: str) -> str:
    """Text files are usually UTF-8, but older e-texts are often Windows-1252; do not silently lose their accents."""
    if data[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return data.decode("utf-16")
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        print(f"{name}: not UTF-8, reading it as Windows-1252")
        return data.decode("cp1252", errors="replace")


def html_text(html) -> str:
    """One line per paragraph or heading, with chapter headings in capitals so that they are recognised below."""
    from bs4 import BeautifulSoup
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.find_all(["h1", "h2", "h3"]):
        title = " ".join(tag.get_text(" ").split())
        tag.clear()
        tag.append(title if NUMBERED.match(title) else title.upper())
    for tag in soup.find_all("br"):
        tag.replace_with("\n")
    for tag in soup.find_all(BLOCKS):
        tag.insert_before("\n")
        tag.insert_after("\n")
    return "\n".join(" ".join(line.split()) for line in soup.get_text("").splitlines())


def read(path: Path) -> str:
    ext = path.suffix.lower()
    if ext == ".txt":
        return decode(path.read_bytes(), path.name)
    if ext == ".pdf":
        from pypdf import PdfReader
        return "\n".join(p.extract_text() or "" for p in PdfReader(str(path)).pages)
    if ext == ".epub":
        import ebooklib
        from ebooklib import epub
        book = epub.read_epub(str(path))
        return "\n".join(html_text(i.get_content()) for i in book.get_items_of_type(ebooklib.ITEM_DOCUMENT))
    return ""


SMALL = {"of", "the", "and", "in", "to", "a", "an", "on", "at", "for", "with", "from", "by", "or"}
COMBINING = {"\u00b4": "\u0301", "\u02c6": "\u0302", "\u00a8": "\u0308", "\u00af": "\u0304"}


def clean(text: str) -> str:
    """Repair PDF text: join detached accents (Lo´ rien -> Lórien) and expand ligatures (ﬁrst -> first)."""
    text = text.replace("\u0131", "i")
    text = re.sub(r"(\w)([\u00b4\u02c6\u00a8\u00af])", lambda m: m[1] + COMBINING[m[2]], text)
    text = re.sub(r"([\u0301\u0302]) (?=[a-z])", r"\1", text)  # acute and circumflex sit mid-word, so drop the stray space
    return unicodedata.normalize("NFKC", text)


def heading(line: str) -> str:
    """The line as a chapter label if it is a heading; "-" for a page header to throw away; "" for ordinary text."""
    s = " ".join(ACCENTS.sub("", unicodedata.normalize("NFD", line)).split())
    if not s or len(s) > 70:
        return ""
    if NUMBERED.match(s):
        return s.title()
    if s.startswith("Of "):  # "Of Beren and Luthien" is a heading; "Of mighty kings in Nargothrond" is a line of verse
        return s if OF_TITLE.match(s) and all(w[0].isupper() or w.lower() in SMALL for w in s.split()) else ""
    if not (CAPITALS.match(s) and s.isupper()):
        return ""
    words = s.split()
    if sum(len(w) <= 2 and w not in SHORT_OK for w in words) >= 2:
        return "-"   # a letter-spaced running header: "TH E L ORD OF THE RI NGS"
    if words[0][1:] == "THE":   # PDF debris: "MTHE BRIDGE OF KHAZAD-DU" is "... KHAZAD-DUM"
        s = s[1:] + s[0]
    return string.capwords(s)


def chunks(text: str, book: str):
    lines = text.splitlines()
    # skip the title page, contents and publisher's notes when the book clearly marks where it begins
    first = next((i for i, l in enumerate(lines[:len(lines) // 10]) if re.match(r"^\s*(prologue|foreword|chapter\s+(1|i|one))\s*$", l, re.I)), 0)
    chapter, words, title_open = "", [], False

    def flush(final=False):
        nonlocal words
        while len(words) >= CHUNK_WORDS or (final and len(words) > 30):
            piece, words = words[:CHUNK_WORDS], (words[CHUNK_WORDS - OVERLAP:] if len(words) >= CHUNK_WORDS else [])
            # tables of contents and indexes are mostly page numbers; they match every question and answer none
            if sum(any(c.isdigit() for c in w) for w in piece) <= 0.15 * len(piece) and "©" not in piece:
                yield {"book": book, "chapter": chapter, "text": " ".join(piece)}
            if final and len(words) <= OVERLAP:
                break
        if final:
            words = []

    for line in lines[first:]:
        label = heading(line)
        if label == "-":
            continue
        if label:
            yield from flush(final=True)
            # a title printed over two lines ("IN THE HOUSE OF" / "TOM BOMBADIL") is one title
            chapter = f"{chapter} {label}" if title_open and not NUMBERED.match(label) else label
            title_open = not NUMBERED.match(label)
            continue
        if line.strip():
            title_open = False
        words += line.split()
        yield from flush()
    yield from flush(final=True)


def main():
    files = [p for p in sorted(BOOKS.rglob("*")) if p.suffix.lower() in (".txt", ".epub", ".pdf")]
    if not files:
        sys.exit("Put your .txt, .epub or .pdf files in ./books first.")
    index = []
    for p in files:
        before = len(index)
        index += chunks(clean(read(p)), p.stem.replace("_", " ").replace("-", " ").title())
        print(f"{p.name}: {len(index) - before} passages")
    OUT.write_text(json.dumps(index, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUT} with {len(index)} passages.")


if __name__ == "__main__":
    main()
