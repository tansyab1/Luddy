"""Right-clicks at a place of the screen in DISPLAY and presses the key of a menu item.

Used by tests/e2e/support/context-menu.ts: Chrome's own menu is out of Playwright's reach.
Usage: right-click.py <x> <y> <key>
"""

import ctypes
import sys
import time

RIGHT_BUTTON = 3
MENU_OPENS_S = 1.2
MENU_CLOSES_S = 0.4
ESCAPE = 0xFF1B

x11 = ctypes.CDLL("libX11.so.6")
xtst = ctypes.CDLL("libXtst.so.6")
pointer, integer, unsigned, long = (
    ctypes.c_void_p,
    ctypes.c_int,
    ctypes.c_uint,
    ctypes.c_ulong,
)
x11.XOpenDisplay.restype = pointer
x11.XKeysymToKeycode.argtypes = [pointer, long]
x11.XSync.argtypes = [pointer, integer]
xtst.XTestFakeMotionEvent.argtypes = [pointer, integer, integer, integer, long]
xtst.XTestFakeButtonEvent.argtypes = [pointer, unsigned, integer, long]
xtst.XTestFakeKeyEvent.argtypes = [pointer, unsigned, integer, long]

x, y, key = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
display = x11.XOpenDisplay(None)
if not display:
    sys.exit("No screen in DISPLAY")
xtst.XTestFakeMotionEvent(display, -1, x, y, 0)
for is_down in (1, 0):
    xtst.XTestFakeButtonEvent(display, RIGHT_BUTTON, is_down, 0)
x11.XSync(display, 0)
time.sleep(MENU_OPENS_S)
# Escape closes a menu that does not have the item. Otherwise it would take the next click.
for symbol in (ord(key), ESCAPE):
    code = x11.XKeysymToKeycode(display, symbol)
    for is_down in (1, 0):
        xtst.XTestFakeKeyEvent(display, code, is_down, 0)
    x11.XSync(display, 0)
    time.sleep(MENU_CLOSES_S)
