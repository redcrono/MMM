"""Compare an Astro build to the editorial CSV. Run after npm run build."""
import csv
import re
import sys
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
triage = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "triage.csv"
with triage.open(encoding="utf-8-sig", newline="") as source:
    rows = list(csv.DictReader(source))

public = {"유지", "개정"}
excluded = {"공개보류", "삭제후보", "통합"}
unknown = {row["분류"] for row in rows} - public - excluded
files = Counter(row["파일명"] for row in rows)
if unknown or files != Counter(p.name for p in (root / "src/content/blog").glob("*.mdx")):
    sys.exit("분류표의 파일명, 중복 또는 분류를 확인하세요.")

published = {Path(row["파일명"]).stem for row in rows if row["분류"] in public}
held = {Path(row["파일명"]).stem for row in rows if row["분류"] in excluded}
for row in rows:
    if row["분류"] == "통합" and Path(row["통합대상"]).stem not in published:
        sys.exit(f"통합 대상이 공개 목록에 없습니다: {row['파일명']} → {row['통합대상']}")
korean = {Path(row["파일명"]).stem for row in rows if row["언어"] == "ko"} & published
print(f"분류표 공개 {len(published)}편, 제외 {len(held)}편", flush=True)
if not (dist / "blog").is_dir():
    sys.exit("dist/blog가 없습니다. 빌드 산출물을 검증할 수 없습니다.")

errors = []


def check(label, actual, expected):
    print(f"{label} {len(actual)}편, 제외 대상 {len(actual & held)}편")
    if actual != expected:
        errors.append(f"{label} 누락 {sorted(expected - actual)}, 초과 {sorted(actual - expected)}")


# Astro's default directory output uses blog/<slug>/index.html.
routes = {p.name for p in (dist / "blog").iterdir() if (p / "index.html").is_file()}
routes.update(p.stem for p in (dist / "blog").glob("*.html"))
check("상세 페이지", routes, published)


def links(path):
    text = path.read_text(encoding="utf-8").replace(r"\/", "/")
    # Match root-relative paths and our own absolute URLs, not external /mall/blog/ links.
    return set(re.findall(r"(?<![\w./-])(?:https?://(?:www\.)?megamomo\.co\.kr)?/blog/([a-zA-Z0-9_-]+)", text))


def combined(pattern):
    return {slug for path in dist.glob(pattern) for slug in links(path)}


check("검색", links(dist / "search/index.html"), published)
check("카테고리", combined("**/category/*/index.html"), published)
check("RSS", links(dist / "rss.xml"), korean)
check("사이트맵", combined("sitemap*.xml"), korean)
for path in dist.rglob("*"):
    if path.suffix in {".html", ".xml", ".js", ".mjs", ".json", ".txt"} and path.is_file():
        unexpected = links(path) - published
        if unexpected:
            errors.append(f"{path.relative_to(dist)} 비공개 또는 없는 글 링크 {sorted(unexpected)}")
if errors:
    sys.exit("\n".join(errors))
print("전체 산출물에서 비공개 또는 없는 글 URL 참조 0건")
