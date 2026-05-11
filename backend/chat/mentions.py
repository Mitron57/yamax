import re
from typing import List

# @username: letters, digits, underscore, dot; length bounded for safety
MENTION_RE = re.compile(r"@([\w\.-]{2,64})\b")


def parse_mention_handles(text: str) -> List[str]:
    return list(dict.fromkeys(MENTION_RE.findall(text or "")))
