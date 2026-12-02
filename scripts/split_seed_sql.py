from pathlib import Path
import json

sql = Path("api/migrations/005_seed_demo.sql").read_text(encoding="utf-8")
lines = []
for line in sql.splitlines():
    if line.strip().startswith("--"):
        continue
    lines.append(line)
body = "\n".join(lines)

parts: list[str] = []
buf: list[str] = []
in_s = False
for c in body:
    if c == "'":
        in_s = not in_s
        buf.append(c)
    elif c == ";" and not in_s:
        stmt = "".join(buf).strip()
        if stmt:
            parts.append(stmt)
        buf = []
    else:
        buf.append(c)
stmt = "".join(buf).strip()
if stmt:
    parts.append(stmt)

Path("_seed_parts.json").write_text(
    json.dumps(parts, ensure_ascii=False), encoding="utf-8"
)
print(len(parts), "statements")
for i, p in enumerate(parts):
    print(i, p[:70].replace("\n", " "), "...")
