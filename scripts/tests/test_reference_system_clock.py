import importlib
import json
from datetime import datetime, timezone
from pathlib import Path
import sys
import unittest
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audit"))
clock = importlib.import_module("reference-system-clock")


def observation(path, body, start, end):
    return {"method": "GET", "path": "/common/" + path, "params": {},
            "startMs": start, "endMs": end, "status": 200, "encrypted": False,
            "contentType": ("application/json" if path in {"tm", "tmdetail"} else "text/html") + ";charset=UTF-8",
            "decodedText": body}


class ClockContractTests(unittest.TestCase):
    def test_http_window_uses_the_shared_millisecond_clock(self):
        with patch.object(clock, "observation_millis", side_effect=[1234, 1235]) as observed, \
             patch.object(clock.http.client, "HTTPConnection") as connection:
            reply = connection.return_value.getresponse.return_value
            reply.status = 200
            reply.read.return_value = b"1235"
            row = clock.observe_clock(9999, "GET", "/common/time", {})
        self.assertEqual((row["startMs"], row["endMs"]), (1234, 1235))
        self.assertEqual(observed.call_count, 2)

    def test_january_and_leap_day_windows_in_each_zone(self):
        for epoch in (1704038400000, 1709222400000):
            for zone in (clock.ZoneInfo("Asia/Shanghai"), timezone.utc):
                dt = datetime.fromtimestamp(epoch / 1000, zone)
                fields = clock.date_fields(dt)
                row = observation("tmdetail", json.dumps({"ResultCode": 0, "Result": fields}), epoch, epoch)
                clock.verify_clock(row, zone, encrypted=False)
                self.assertTrue(row["epochInsideRequestWindow"])
                previous = observation("prevmonth", clock.previous_month(dt), epoch - 1, epoch)
                clock.verify_clock(previous, zone, encrypted=False)
                previous["decodedText"] = "2000-01"
                with self.assertRaises(ValueError):
                    clock.verify_clock(previous, zone, encrypted=False)

    def test_repeated_dst_hour_has_two_distinct_valid_instants(self):
        zone = clock.ZoneInfo("America/New_York")
        fields = dict(Year=2024, Month=10, Day=3, Hour=1, Minute=30, Second=0, Milli=0, WeekDay=1)
        for epoch in (1730611800000, 1730615400000):
            row = observation("tmdetail", json.dumps({"ResultCode": 0, "Result": fields}), epoch, epoch)
            clock.verify_clock(row, zone, encrypted=False)

    def test_wrong_shape_types_transport_date_and_time_are_rejected(self):
        zero = dict(Year=1970, Month=0, Day=1, Hour=0, Minute=0, Second=0, Milli=0, WeekDay=5)
        invalid = [
            ("time", '"0"'), ("time", '1'), ("time", 'false'),
            ("tm", '{"ResultCode":false,"Result":{"Time":0}}'),
            ("tm", '{"ResultCode":0,"Result":{"Time":true}}'),
            ("tm", '{"ResultCode":0,"Result":{"Time":0,"extra":true}}'),
            ("tm", '{"ResultCode":0,"Result":{"Time":7,"Time":0}}'),
        ]
        for changes in ({"Month": 1}, {"Day": True}, {"WeekDay": 4}, {"Milli": 1000}, {"Extra": 0}):
            invalid.append(("tmdetail", json.dumps({"ResultCode": 0, "Result": {**zero, **changes}})))
        for path, text in invalid:
            with self.subTest(path=path, text=text), self.assertRaises(ValueError):
                clock.verify_clock(observation(path, text, 0, 0), timezone.utc, encrypted=False)
        for changes in ({"status": 404}, {"contentType": "text/plain"}, {"encrypted": True}, {"endMs": -1}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                clock.verify_clock({**observation("time", "0", 0, 0), **changes}, timezone.utc, encrypted=False)


if __name__ == "__main__":
    unittest.main()
