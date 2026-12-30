"""Natijani taqqoslash. Brauzerdagi norm() bilan bir xil: s.replace(/[ \\t]+$/gm, '').replace(/\\n+$/, '')."""
import re

# JavaScript'da m bayrog'i bilan $ shu to'rt belgidan oldin ham mos keladi.
_LINE = re.compile("[^\n\r\u2028\u2029]+")


def normalize(text):
    # Har qator alohida rstrip: "[ \t]+$" uzun bo'shliqda kvadrat vaqt oladi, chiqish esa o'quvchining qo'lida.
    return _LINE.sub(lambda line: line[0].rstrip(" \t"), text).rstrip("\n")


def matches(output, expected):
    """@param output konteynerdan kelgan baytlar"""
    # Buzuq UTF-8 yakka surrogatga aylanadi va hech qaysi kutilgan matnga teng bo'lmaydi.
    return normalize(output.decode("utf-8", "surrogateescape")) == normalize(expected)


# API da ko'rsatiladigan eng uzun natija (docs/api.md, CheckResult.actual).
ACTUAL_CHARS = 2000


def shorten(output):
    """O'qituvchiga ko'rsatiladigan matn. Buzuq UTF-8 o'rnida U+FFFD: JSON da yakka surrogat bo'lmaydi."""
    text = normalize(output.decode("utf-8", "replace"))
    return text if len(text) <= ACTUAL_CHARS else text[:ACTUAL_CHARS - 1] + "…"
