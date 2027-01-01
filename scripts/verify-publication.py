"""Compare the build to plan-v5, tax-patch-v2 and the 2027-01-01 review bundle."""
import csv
import json
import re
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
plan = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "integration/plan-v5.csv"
with plan.open(encoding="utf-8-sig", newline="") as source:
    rows = [row for row in csv.DictReader(source) if row["번호"].isdigit()]

slugs = {int(row["번호"]): row["글 주소"] for row in rows}
if (set(slugs) != set(range(1, 47)) or len(set(slugs.values())) != 46
        or Counter(row["안"] for row in rows) != {"남김": 32, "내림": 12, "합침": 2}):
    sys.exit("정리표 번호, 글 주소 또는 분류를 확인하세요.")

categories = {row["글 주소"]: row["새 카테고리"].split()[0] for row in rows if row["안"] == "남김"}
published = set(categories)
if Counter(categories.values()) != {"tax": 15, "wealth": 7, "credit": 10}:
    sys.exit("정리표의 새 카테고리 분포가 다릅니다.")
files = {p.stem: p for p in (root / "src/content/blog").glob("*.mdx")}
held = set(files) - published
errors = []
if not set(slugs.values()) <= files.keys():
    sys.exit(f"정리표 원본 파일 누락 {set(slugs.values()) - files.keys()}")
for slug, path in files.items():
    header = path.read_text(encoding="utf-8").split("\n---\n", 1)[0]
    is_held = bool(re.search(r'''^status:\s*["']?hold["']?\s*$''', header, re.M))
    if is_held != (slug in held):
        errors.append(f"status 불일치 {slug}")
print(f"정리표 공개 {len(published)}편, 내림 12편, 합침 2편, 전체 보류 {len(held)}편")
if not (dist / "blog").is_dir():
    sys.exit("dist/blog가 없습니다. 빌드 산출물을 검증할 수 없습니다.")


def check(label, actual, expected):
    print(f"{label} {len(actual)}건, 제외 대상 {len(actual & held)}건")
    if actual != expected:
        errors.append(f"{label} 누락 {sorted(expected - actual)}, 초과 {sorted(actual - expected)}")


def links(text):
    # Root-relative and first-party absolute paths, excluding external /mall/blog/ paths.
    return set(re.findall(r"(?<![\w./-])(?:https?://(?:www\.)?megamomo\.co\.kr)?/blog/([a-zA-Z0-9_-]+)",
                          text.replace(r"\/", "/")))


def page_links(route):
    return links((dist / route / "index.html").read_text(encoding="utf-8"))


class Article(HTMLParser):
    """Read rendered blocks separately from the TOC, sources and related posts."""

    def __init__(self, path):
        super().__init__()
        self.blocks = []
        self.sources = set()
        self.body_depth = 0
        self.calculator = self.in_sources = False
        self.block = None
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "div" and (self.body_depth or attrs.get("class") == "article-content"):
            self.body_depth += 1
        if tag == "section" and attrs.get("id") == "housing-tax":
            self.calculator = True
        if tag == "h1" or (self.body_depth and tag in {"p", "h2", "li", "th", "td"}):
            self.block = tag
            self.text = ""
            self.urls = set()
        if tag == "a" and "href" in attrs:
            if self.in_sources:
                self.sources.add(attrs["href"])
            elif self.block:
                self.urls.add(attrs["href"])

    def handle_data(self, data):
        if self.block:
            self.text += data
        elif data.strip() == "출처와 참고 자료":
            self.in_sources = True

    def handle_endtag(self, tag):
        if tag == self.block:
            kind = "calculator" if self.calculator else tag
            self.blocks.append((kind, " ".join(self.text.split()), self.urls))
            self.block = None
        if tag == "div" and self.body_depth:
            self.body_depth -= 1
        if tag == "section":
            self.calculator = False
        if tag == "ul":
            self.in_sources = False


def review_revisions():
    """Use the review copy for passages that supersede the earlier tax patch."""
    bundle = plan.parent / "review-bundle/megamomo-review-bundle-20270101"
    with (bundle / "megamomo-32-titles-hook-v4.csv").open(encoding="utf-8-sig", newline="") as source:
        entries = list(csv.DictReader(source))
    titles = {int(row["정리표 번호"]): row for row in entries}
    if (len(entries) != len(published) or {r["글 주소"] for r in entries} != published
            or len(titles) != len(entries) or any(row["글 주소"] != slugs.get(n) for n, row in titles.items())):
        sys.exit("검수본 제목 CSV의 정리표 번호와 글 주소를 확인하세요.")

    first = (bundle / "megamomo-first-paragraphs-v3.md").read_text(encoding="utf-8-sig")
    newyear = (bundle / "megamomo-newyear-fix-v3.md").read_text(encoding="utf-8-sig")
    # The v3 documents use reading order, not plan numbers.
    openings = dict(re.findall(r"^## (\d+)\. .+\n(.+)", first, re.M))
    changes = {}
    for number, section in re.findall(r"^## (\d+)번\n(.*?)(?=^## |\Z)", newyear, re.M | re.S):
        changes[number] = re.findall(r"^- 지금: (.+)\n- 수정: (.+)", section, re.M)

    replacements = {"26-1": titles[26]["새 제목안"], "14-1": openings[titles[14]["읽기 순서"]]}
    return replacements, {n: changes[titles[n]["읽기 순서"]] for n in (3, 13, 14)}


def revised(line, changes):
    matches = [(old, new) for old, new in changes if old in line]
    if len(matches) != 1:
        sys.exit(f"세법 패치와 새해 수정안의 대응 문장을 확인하세요. {line[:60]}")
    old, new = matches[0]
    return line.replace(old, new)


def verify_tax_patch():
    patch = plan.with_name("tax-patch-v2.md").read_text(encoding="utf-8-sig")
    counts = {3: 4, 25: 1, 13: 4, 14: 5, 16: 4, 17: 2, 26: 11}
    expected_ids = {f"{n}-{i}" for n, count in counts.items() for i in range(1, count + 1)}
    # Only numbered headings delimit entries. The H2 inside 3-4 is part of its replacement.
    items = re.findall(r"^### (\d+-\d+)\.(.*?)(?=^### |^## \d+번 |\Z)", patch, re.M | re.S)
    if Counter(key for key, _ in items) != Counter(expected_ids):
        sys.exit("tax-patch-v2.md의 본문·제목 30개 항목과 계산기 3-1 번호를 확인하세요.")

    articles = {}
    for n in counts:
        path = dist / "blog" / slugs[n] / "index.html"
        if not path.is_file():
            sys.exit(f"세법 패치 {n}번 산출물 누락 {path}")
        articles[n] = Article(path)
    kinds = {"3-1": "calculator", "26-1": "h1", "26-3": "h2", "14-3": "td", "14-4": "td",
             "26-5": "th", "26-6": "th", "26-7": "th"}
    replacements, changes = review_revisions()
    # A law URL can include a parenthesized amendment number and date.
    link = re.compile(r"\[([^\]]+)\]\(((?:[^()]|\([^()]*\))+)\)")
    before = len(errors)
    for key, body in items:
        n = int(key.split("-")[0])
        article = articles[n]
        original, _, replacement = body.partition("새 문장:")
        lines = [line.strip() for line in replacement.splitlines() if line.strip()]
        tags = [kinds.get(key, "p")]
        if key == "3-4":
            tags = ["h2", "p", "li", "li", "li", "li", "h2"]
            if lines:
                lines[0] = lines[0].replace("종부세는", "종합부동산세는")
            lines.append(revised(original.partition("찾을 문장:")[2].strip(), changes[n]))
        elif key in {"13-3", "13-4", "14-5"}:
            lines = [revised(line, changes[n]) for line in lines]
        elif key in replacements:
            lines = [replacements[key]]
        if len(lines) != len(tags):
            errors.append(f"세법 패치 {key} 원고 형식 확인 필요")
            continue
        expected = []
        for tag, line in zip(tags, lines):
            plain = link.sub(r"\1", line.removeprefix("## ").removeprefix("- ").replace("**", ""))
            urls = {url for _, url in link.findall(line)}
            expected.append((tag, plain, urls))
            for url in urls:
                if urlsplit(url).hostname == "www.law.go.kr" and url not in article.sources:
                    errors.append(f"세법 패치 {key} 출처 링크 누락 {url}")
        if key == "3-4":
            # Match the entire section up to and including the next H2.
            if not any(article.blocks[i:i + len(expected)] == expected for i in range(len(article.blocks))):
                errors.append("세법 패치 3-4 소제목·첫 문단·목록 4개·링크 또는 삽입 위치 불일치")
        elif key == "14-1":
            intro = next((text for tag, text, _ in article.blocks if tag == "p"), "")
            if not intro.endswith(expected[0][1]):
                errors.append("세법 패치 14-1 검수본 첫 문단 불일치")
        elif key == "26-1":
            if [b for b in article.blocks if b[0] == "h1"] != expected:
                errors.append("세법 패치 26-1 검수본 제목 불일치")
        else:
            tag, plain, urls = expected[0]
            if not any(kind == tag and plain in text and urls <= hrefs for kind, text, hrefs in article.blocks):
                errors.append(f"세법 패치 {key} 문구 또는 링크 불일치 {plain[:60]}")
    if len(errors) == before:
        print("검수본 기준 세법 패치 본문·제목 30/30건, 계산기 3-1 및 법령 출처 확인")


routes = {p.name for p in (dist / "blog").iterdir() if (p / "index.html").is_file()}
routes.update(p.stem for p in (dist / "blog").glob("*.html"))
check("상세 페이지", routes, published)
verify_tax_patch()
check("검색", page_links("search"), published)
check("RSS", links((dist / "rss.xml").read_text()), published)
check("카테고리", {p.parent.name for p in dist.glob("category/*/index.html")}, set(categories.values()))
for category in sorted(set(categories.values())):
    check(category, page_links("category/" + category), {s for s, c in categories.items() if c == category})

locations = [urlsplit(loc.text).path or "/" for path in dist.glob("sitemap-*.xml")
             for loc in ElementTree.parse(path).findall("{*}url/{*}loc")]
expected = {"/blog/" + s for s in published} | {"/category/" + c for c in categories.values()} | {"/", "/about", "/editorial-guidelines"}
check("사이트맵", set(locations), expected)
if len(locations) != len(expected):
    errors.append("사이트맵 항목 수 또는 중복 확인 필요")

expected_redirects = {
    "/blog/2026-us-stock-250m-capital-gains-tax-loss-harvesting": "/blog/overseas-stock-capital-gains-tax",
    "/blog/2026-tax-refund-checklist": "/blog/" + slugs[27],
    "/blog/2026-year-end-tax-credit-card-threshold-strategy": "/blog/" + slugs[31],
    "/blog/treasury-bond-investment-guide": "/blog/" + slugs[11],
    "/category/stocks": "/category/tax",
    "/category/subsidy": "/category/credit",
    "/category/economy": "/category/credit",
    "/ladder": "/tools",
}
for row in rows:
    if row["안"] == "합침":
        target = row["새 분류 또는 합칠 곳"].removeprefix("→ ").strip()
        if target not in published:
            errors.append(f"통합 대상이 공개 목록에 없습니다 {target}")
        expected_redirects["/blog/" + row["글 주소"]] = "/blog/" + target

redirects = json.loads((root / "vercel.json").read_text())["redirects"]
actual = {r["source"]: r["destination"] for r in redirects if r.get("statusCode") == 301}
if len(redirects) != len(actual) or actual != expected_redirects:
    errors.append(f"301 리디렉션 누락·중복 또는 대상 불일치 {actual} / {expected_redirects}")
print(f"301 리디렉션 {len(actual)}건")

footers = Counter()
for path in dist.rglob("*"):
    if path.suffix not in {".html", ".xml", ".js", ".mjs", ".json", ".txt"} or not path.is_file():
        continue
    text = path.read_text(encoding="utf-8")
    unexpected = links(text) - published
    if unexpected:
        errors.append(f"{path.relative_to(dist)} 비공개 또는 없는 글 링크 {sorted(unexpected)}")
    for term in ("YMYL", "함께 읽으면 돈이 되는"):
        if term in text:
            errors.append(f"{path.relative_to(dist)} 금지 표현 {term}")
    if path.suffix == ".html" and path.relative_to(dist).parts[0] not in {"field-quote", "field-quote-en"}:
        lang = "en" if path.relative_to(dist).parts[0] == "en" else "ko"
        url, label = (("https://www.nts.go.kr/english/main.do", "NTS English Portal") if lang == "en"
                      else ("https://www.hometax.go.kr/", "국세청 홈택스"))
        footer = text.partition("<footer")[2].partition("</footer>")[0]
        if not re.search(f'href="{re.escape(url)}"[^>]*>{label}', footer):
            errors.append(f"{path.relative_to(dist)} 푸터 링크 불일치")
        footers[lang] += 1
print(f"공통 푸터 한국어 {footers['ko']}개, 영어 {footers['en']}개")
if errors:
    sys.exit("\n".join(errors))
print("전체 산출물에서 비공개 또는 없는 글 URL 참조 0건, 금지 표현 0건")
