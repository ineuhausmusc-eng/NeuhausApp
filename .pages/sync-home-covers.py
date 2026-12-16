"""Keep cover art in sync by article URL. Homepage selection and text stay curated."""
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin
import sys

ORIGIN = "https://neuhausapps.com/"
SIZES = "(max-width: 492px) calc(100vw - 32px), (max-width: 740px) 460px, (max-width: 1280px) 32vw, 384px"


class Covers(HTMLParser):
    def __init__(self, text, base):
        super().__init__()
        self.base = base
        self.images = {}
        self.in_card = False
        self.link = None
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "article":
            self.in_card = "blog-card" in attrs.get("class", "").split()
        if self.in_card and tag == "a":
            self.link = urljoin(self.base, attrs["href"])
        if self.link and tag == "img":
            if self.link in self.images:
                raise ValueError(f"Ambiguous cover for {self.link}")
            self.images[self.link] = (self.getpos(), self.get_starttag_text(), attrs)

    def handle_endtag(self, tag):
        if tag == "article":
            self.in_card = False
        if tag in ("article", "a"):
            self.link = None


def sync(site):
    home = site / "index.html"
    text = home.read_text(encoding="utf-8")
    cards = Covers(text, ORIGIN).images
    blog = Covers((site / "blog/index.html").read_text(encoding="utf-8"), ORIGIN + "blog/").images
    lines = text.splitlines(keepends=True)
    changes = []
    for link, ((line, col), tag, _) in cards.items():
        if link not in blog:
            print(f"::warning::No corresponding blog cover for {link}")
            continue
        image = blog[link][2]
        src = image["src"]
        if not src.startswith(("/assets/blog/covers/", "/swiftshift/static/editorial/")) or not src.endswith("-768.webp"):
            print(f"::warning::Check new cover format for {link}")
            continue
        large = src.removesuffix("-768.webp") + "-1536.webp"
        if not all((site / file[1:]).is_file() for file in (src, large)):
            raise ValueError(f"Missing cover size for {link}")
        fields = {"class": image["class"]} if image.get("class") else {}
        fields.update(src=src, srcset=f"{src} 768w, {large} 1536w", sizes=SIZES,
                      width="768", height="512", alt="", loading="lazy", decoding="async")
        new = "<img " + " ".join(f'{k}="{escape(v)}"' for k, v in fields.items()) + ">"
        if new != tag:
            offset = sum(map(len, lines[:line-1])) + col
            changes.append((offset, tag, new))
    for offset, tag, new in sorted(changes, reverse=True):
        if not text.startswith(tag, offset):
            raise ValueError("Unexpected homepage markup")
        text = text[:offset] + new + text[offset+len(tag):]
    if changes:
        home.write_text(text, encoding="utf-8")
    print(f"Checked {len(cards)} homepage covers, updated {len(changes)}.")


if __name__ == "__main__":
    sync(Path(sys.argv[1]))
