"""Write sitemaps for the canonical search pages in the GitHub Pages artifact."""

import argparse
import json
import re
from datetime import date, datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote
from xml.etree import ElementTree


class PageMetadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.canonicals = []
        self.excluded = False
        self.in_head = False
        self.dates = []
        self.structured_data = None

    def handle_starttag(self, tag, attributes):
        fields = dict(attributes)
        if tag == "head":
            self.in_head = True
        if tag == "script" and (fields.get("type") or "").lower().strip() == "application/ld+json":
            self.structured_data = []
        if not self.in_head:
            return
        if tag == "link" and "canonical" in (fields.get("rel") or "").lower().split():
            self.canonicals.append((fields.get("href") or "").strip())
        if tag != "meta":
            return
        if (fields.get("property") or "").lower().strip() == "article:modified_time":
            modified = iso_day(fields.get("content"))
            if modified:
                self.dates.append(modified)
        if (fields.get("http-equiv") or "").lower().strip() == "refresh":
            self.excluded = True
        if (fields.get("name") or "").lower().strip() in {"robots", "googlebot"}:
            directives = re.split(r"[\s,]+", (fields.get("content") or "").lower())
            self.excluded |= bool({"noindex", "none"}.intersection(directives))

    def handle_data(self, data):
        if self.structured_data is not None:
            self.structured_data.append(data)

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "script" and self.structured_data is not None:
            try:
                self.dates.extend(article_dates(json.loads("".join(self.structured_data))))
            except ValueError:
                pass
            self.structured_data = None

    def last_modified(self):
        """The newest valid article date the page declares, as YYYY-MM-DD, or None."""
        return max(self.dates, default=None)


ARTICLE_TYPES = {"Article", "BlogPosting", "NewsArticle", "TechArticle", "WebPage"}


def iso_day(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    day, separator, _ = value.partition("T")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
        return None
    try:
        date.fromisoformat(day)
        if separator and datetime.fromisoformat(value.replace("Z", "+00:00")).tzinfo is None:
            return None
    except ValueError:
        return None
    return day


def article_dates(data):
    """Yield dateModified, or else datePublished, from article-like JSON-LD nodes."""
    if isinstance(data, list):
        for item in data:
            yield from article_dates(item)
    elif isinstance(data, dict):
        if "@graph" in data:
            yield from article_dates(data["@graph"])
        types = data.get("@type")
        types = types if isinstance(types, list) else [types]
        if any(isinstance(kind, str) and kind in ARTICLE_TYPES for kind in types):
            day = iso_day(data.get("dateModified")) or iso_day(data.get("datePublished"))
            if day:
                yield day


def canonical_pages(site, origin):
    for file in sorted(site.rglob("*.html")):
        relative = file.relative_to(site)
        if any(part.startswith(".") for part in relative.parts):
            continue
        route = relative.as_posix().removesuffix("index.html") if file.name == "index.html" else relative.as_posix()
        url = f"{origin}/{quote(route)}"
        page = PageMetadata()
        page.feed(file.read_text(encoding="utf-8-sig"))
        page.close()
        if page.canonicals == [url] and not page.excluded:
            yield url, page.last_modified()


def write_sitemap(path, urls):
    root = ElementTree.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for url, last_modified in urls:
        entry = ElementTree.SubElement(root, "url")
        ElementTree.SubElement(entry, "loc").text = url
        if last_modified:
            ElementTree.SubElement(entry, "lastmod").text = last_modified
    tree = ElementTree.ElementTree(root)
    ElementTree.indent(tree, space="  ")
    tree.write(path, encoding="utf-8", xml_declaration=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path)
    args = parser.parse_args()
    site = args.artifact
    host = (site / "CNAME").read_text().strip()
    if not re.fullmatch(r"(?:[a-z0-9-]+\.)+[a-z0-9-]+", host):
        raise SystemExit("CNAME must contain the public host name.")
    origin = f"https://{host}"
    urls = list(canonical_pages(site, origin))
    if f"{origin}/" not in {url for url, _ in urls}:
        raise SystemExit("The artifact homepage must have an absolute self-canonical URL.")
    robots = (site / "robots.txt").read_text().splitlines()
    if f"Sitemap: {origin}/sitemap.xml" not in robots:
        raise SystemExit("robots.txt must reference the root sitemap on the public host.")

    write_sitemap(site / "sitemap.xml", urls)
    # Keep the existing app sitemap URLs current for anyone already using them.
    for app in ("swiftshift", "prayer-matters"):
        legacy = site / app / "sitemap.xml"
        if legacy.is_file():
            prefix = f"{origin}/{app}/"
            write_sitemap(legacy, (entry for entry in urls if entry[0].startswith(prefix)))
    print(f"Wrote the production sitemap with {len(urls)} canonical pages.")


if __name__ == "__main__":
    main()
