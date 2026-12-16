"""Read Unix epoch milliseconds for the start and end of a local HTTP observation."""
import sys
import time

if sys.platform == "win32" and time.get_clock_info("time").implementation == "GetSystemTimeAsFileTime()":
    import ctypes
    from ctypes.wintypes import FILETIME

    _read_utc = ctypes.WinDLL("kernel32").GetSystemTimePreciseAsFileTime
    _read_utc.argtypes = [ctypes.POINTER(FILETIME)]
    _read_utc.restype = None

    def observation_millis():
        stamp = FILETIME()
        _read_utc(ctypes.byref(stamp))
        ticks = (stamp.dwHighDateTime << 32) | stamp.dwLowDateTime
        # FILETIME counts 100 ns intervals since 1601-01-01 UTC.
        return (ticks - 116_444_736_000_000_000) // 10_000
else:
    def observation_millis():
        return time.time_ns() // 1_000_000
