#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>

uint64_t ocb_change(void) { return GetClipboardSequenceNumber(); }

// Return the required UTF-8 buffer length without exposing an OS-owned pointer.
int64_t ocb_read(char *out, size_t capacity) {
    if (!OpenClipboard(NULL)) return -1;
    int n = 0;
    if (IsClipboardFormatAvailable(CF_UNICODETEXT) &&
        !IsClipboardFormatAvailable(RegisterClipboardFormatW(L"ExcludeClipboardContentFromMonitorProcessing")) &&
        !IsClipboardFormatAvailable(RegisterClipboardFormatW(L"CanIncludeInClipboardHistory")) &&
        !IsClipboardFormatAvailable(RegisterClipboardFormatW(L"Clipboard Viewer Ignore"))) {
        HANDLE h = GetClipboardData(CF_UNICODETEXT);
        size_t count = h ? GlobalSize(h) / sizeof(WCHAR) : 0;
        const WCHAR *s = count && count <= 1048577 ? GlobalLock(h) : NULL;
        if (s) {
            size_t len = 0;
            while (len < count && s[len]) len++;
            if (len && len < count) {
                n = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, s, (int)len, NULL, 0, NULL, NULL);
                if (n > 0 && (size_t)n <= capacity)
                    n = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, s, (int)len, out, n, NULL, NULL);
            }
            GlobalUnlock(h);
        }
    }
    CloseClipboard();
    return n;
}

int ocb_write(const char *text, size_t length) {
    if (!length || length > 1048576) return 0;
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text, (int)length, NULL, 0);
    if (!n) return 0;
    HGLOBAL mem = GlobalAlloc(GMEM_MOVEABLE, (n + 1) * sizeof(WCHAR));
    if (!mem) return 0;
    WCHAR *s = GlobalLock(mem);
    if (!s) { GlobalFree(mem); return 0; }
    int converted = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text, (int)length, s, n);
    s[n] = 0;
    GlobalUnlock(mem);
    HWND owner = CreateWindowExW(0, L"STATIC", L"OpenClipboard", 0, 0, 0, 0, 0, HWND_MESSAGE, NULL, NULL, NULL);
    int ok = 0;
    if (converted == n && owner && OpenClipboard(owner)) {
        ok = EmptyClipboard() && SetClipboardData(CF_UNICODETEXT, mem) != NULL;
        CloseClipboard();
    }
    if (owner) DestroyWindow(owner);
    if (!ok) GlobalFree(mem);
    return ok;
}
