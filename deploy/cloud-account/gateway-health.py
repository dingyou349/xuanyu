"""Summarize a bounded window of structured public gateway logs."""

import argparse
import json
import math
import re
import sys
from collections import Counter


MAX_RECORDS = 10_000
ROUTES = frozenset({"auth", "archives", "ai", "commerce", "internal", "other"})
OLD_FIELDS = {"status", "seconds", "upstream"}
FIELDS = OLD_FIELDS | {"route"}
UPSTREAM = re.compile(r"[1-5][0-9]{2}(?:(?:, | : )[1-5][0-9]{2})*")


def record(line):
    if len(line) > 512:
        raise ValueError("Oversized gateway log record")
    row = json.loads(line)
    if not isinstance(row, dict) or row.keys() not in (FIELDS, OLD_FIELDS):
        raise ValueError("Unexpected gateway log fields")
    route = row.get("route", "other")
    status, duration, upstream = row["status"], row["seconds"], row["upstream"]
    if (not isinstance(route, str) or route not in ROUTES or type(status) is not int or not 400 <= status <= 599
            or type(duration) not in (int, float) or not 0 <= duration or not math.isfinite(duration)
            or not isinstance(upstream, str) or (upstream not in ("", "-") and not UPSTREAM.fullmatch(upstream))):
        raise ValueError("Invalid gateway log record")
    return (route, status, upstream not in ("", "-")), "route" not in row


def aggregate(lines):
    groups = Counter()
    totals = {"rejected": 0, "rateLimited": 0, "serverErrors": 0}
    invalid = legacy = 0
    truncated = False
    for number, line in enumerate(lines, start=1):
        if number > MAX_RECORDS:
            truncated = True
            break
        try:
            group, old_format = record(line)
        except (ValueError, RecursionError, OverflowError):
            invalid += 1
            continue
        groups[group] += 1
        legacy += old_format
        _, status, _ = group
        kind = "serverErrors" if status >= 500 else "rateLimited" if status == 429 else "rejected"
        totals[kind] += 1
    return {
        "totals": totals,
        "groups": [{"route": route, "status": status, "proxied": proxied, "count": count}
                   for (route, status, proxied), count in sorted(groups.items())],
        "invalidRecords": invalid,
        "legacyRecords": legacy,
        "truncated": truncated,
    }


def positive_integer(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("Threshold must be a positive count")
    return number


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rejected", dest="rejected", type=positive_integer)
    parser.add_argument("--rate-limited", dest="rateLimited", type=positive_integer)
    parser.add_argument("--server-errors", dest="serverErrors", type=positive_integer)
    thresholds = vars(parser.parse_args(argv))
    summary = aggregate(sys.stdin)
    summary["thresholdsReached"] = [kind for kind, limit in thresholds.items()
                                    if limit is not None and summary["totals"][kind] >= limit]
    print(json.dumps(summary, separators=(",", ":")))
    if summary["invalidRecords"] or summary["truncated"]:
        return 2
    return int(bool(summary["thresholdsReached"]))


if __name__ == "__main__":
    raise SystemExit(main())
