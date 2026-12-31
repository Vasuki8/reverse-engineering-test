"""Read the kind of .7z archive Eurostat publishes: one file, compressed with plain LZMA. Anything else is refused.

Python has no reader for .7z, but its lzma module can decompress the contents. The format is described in 7zFormat.txt
of the public-domain LZMA SDK.
"""
import io
import lzma
import struct
import zlib

MAGIC = b"7z\xbc\xaf\x27\x1c"
CHUNK = 1 << 20


class _Header:
    def __init__(self, data):
        self.data, self.at = data, 0

    def take(self, size):
        part = self.data[self.at:self.at + size]
        if len(part) != size:
            raise ValueError("the .7z file is damaged")
        self.at += size
        return part

    def number(self):
        """7z's variable-length integer: leading one-bits in the first byte count the bytes that follow."""
        first, mask, value = self.take(1)[0], 0x80, 0
        for n in range(8):
            if not first & mask:
                return value | (first & (mask - 1)) << (8 * n)
            value |= self.take(1)[0] << (8 * n)
            mask >>= 1
        return value

    def expect(self, *wanted):
        if self.take(len(wanted)) != bytes(wanted):
            raise ValueError("this .7z file is packed in a way that is not supported")


class _Contents(io.RawIOBase):
    """The decompressed file, checked against its size and checksum when the end is reached."""

    def __init__(self, file, packed, size, crc, filters):
        self.file, self.packed, self.left, self.wanted, self.crc = file, packed, size, crc, 0
        self.decoder = lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=filters)

    def readable(self):
        return True

    def readinto(self, buffer):
        while self.left:
            source = b""
            if self.decoder.needs_input:
                source = self.file.read(min(CHUNK, self.packed))
                self.packed -= len(source)
                if not source:
                    raise ValueError("the .7z file is cut short")
            part = self.decoder.decompress(source, min(len(buffer), self.left))
            if part:
                self.left -= len(part)
                self.crc = zlib.crc32(part, self.crc)
                if not self.left and self.crc != self.wanted:
                    raise ValueError("the .7z file is damaged: its checksum does not match")
                buffer[:len(part)] = part
                return len(part)
        return 0


def is_7z(file):
    file.seek(0)
    return file.read(len(MAGIC)) == MAGIC


def open_single(file):
    """Return (name, size, readable stream) for the one file inside the archive."""
    file.seek(0)
    start = file.read(32)
    if len(start) != 32 or start[:6] != MAGIC or zlib.crc32(start[12:]) != struct.unpack("<I", start[8:12])[0]:
        raise ValueError("the .7z file is damaged")
    offset, size, crc = struct.unpack("<QQI", start[12:])
    file.seek(32 + offset)
    data = file.read(min(size, CHUNK))
    if len(data) != size or zlib.crc32(data) != crc:
        raise ValueError("the .7z file is cut short or damaged")
    header = _Header(data)
    header.expect(0x01, 0x04, 0x06, 0x00, 0x01, 0x09)  # header, streams, pack info: one stream at the start, its size
    packed = header.number()
    header.expect(0x00, 0x07, 0x0B, 0x01, 0x00, 0x01, 0x23, 0x03, 0x01, 0x01, 0x05)  # one folder, one LZMA coder
    settings, dictionary = struct.unpack("<BI", header.take(5))
    if settings >= 9 * 5 * 5:
        raise ValueError("the .7z file is damaged")
    header.expect(0x0C)
    unpacked = header.number()
    crc = None
    if data[header.at] == 0x0A:  # checksum stored with the folder...
        header.expect(0x0A, 0x01)
        crc = header.take(4)
    header.expect(0x00)
    if data[header.at] == 0x08:  # ...or with the file
        header.expect(0x08, 0x0A, 0x01)
        crc = header.take(4)
        header.expect(0x00)
    header.expect(0x00, 0x05, 0x01)  # end of streams, then the list of files: one
    name = None
    while (kind := header.number()):
        value = header.take(header.number())
        if kind == 0x11 and value[:1] == b"\0":
            name = value[1:].decode("utf-16-le").rstrip("\0")
    if crc is None or name is None:
        raise ValueError("this .7z file is packed in a way that is not supported")
    file.seek(32)
    filters = [{"id": lzma.FILTER_LZMA1, "dict_size": dictionary, "lc": settings % 9, "lp": settings // 9 % 5,
                "pb": settings // 45}]
    contents = _Contents(file, packed, unpacked, struct.unpack("<I", crc)[0], filters)
    return name, unpacked, io.BufferedReader(contents, CHUNK)
