"""Generate the extension's teal music-note icons using the standard library."""
import math
import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / "icons"
ROOT.mkdir(exist_ok=True)


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)


def pixel(x, y):
    # Rounded background and a musical note in normalized coordinates.
    dx, dy = max(abs(x - .5) - .30, 0), max(abs(y - .5) - .30, 0)
    if dx * dx + dy * dy > .19 ** 2:
        return (0, 0, 0, 0)
    head = ((x - .40) / .13) ** 2 + ((y - .69) / .095) ** 2 < 1
    stem = .49 < x < .56 and .25 < y < .68
    flag = .54 < x < .72 and .25 + (x - .54) * .20 < y < .36 + (x - .54) * .20
    return (45, 212, 191, 255) if head or stem or flag else (27, 35, 43, 255)


for size in (16, 32, 48, 128):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            samples = [pixel((x + (sx + .5) / 3) / size, (y + (sy + .5) / 3) / size)
                       for sy in range(3) for sx in range(3)]
            raw.extend(round(sum(p[c] for p in samples) / 9) for c in range(4))
    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    (ROOT / f"{size}.png").write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) +
                                      chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
