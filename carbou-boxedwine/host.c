#include <windows.h>
#include <stdio.h>

static HWND car;
static LRESULT CALLBACK receive(HWND w, UINT msg, WPARAM a, LPARAM b) {
    if (msg == 0x69c) {
        car = (HWND)b;
        puts("CarBou ready");
        return PostMessage(car, 0x69a, 0, 0);
    }
    if (msg == 0x69b && car) {
        CopyFile("..\\..\\TEMP\\CARBOU.PHO", "..\\..\\RESULT.PHO", TRUE);
        PostMessage(car, 0x69d, 0, 0);
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProc(w, msg, a, b);
}

int main(int argc, char **argv) {
    const char *keys[] = {"Firsttime","Lieu","Essence","Klaxon","CouleurVoiture",
                          "EtatVoiture","Maquette","Niveau"};
    if (argc != 9) return 4;
    for (int i=0; i<8; i++)
        if (!WritePrivateProfileString("DEV", keys[i], argv[i+1], "..\\..\\TEMP\\CARBOU.PHO"))
            return 5;
    WNDCLASS wc = {.lpfnWndProc=receive, .lpszClassName="MDOwindowClass",
                   .hInstance=GetModuleHandle(NULL)};
    if (!RegisterClass(&wc) || !CreateWindow(wc.lpszClassName, "Adibou 2",
        0, 0, 0, 0, 0, NULL, NULL, wc.hInstance, NULL)) return 1;
    STARTUPINFO si = {.cb=sizeof(si)};
    PROCESS_INFORMATION pi;
    if (!CreateProcessA("C:\\files\\APPLI_05\\CONDUITE\\CARBOU.EXE", NULL,
                        NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) return 2;
    MSG msg;
    while (MsgWaitForMultipleObjects(1, &pi.hProcess, FALSE, INFINITE, QS_ALLINPUT) == WAIT_OBJECT_0+1) {
        while (PeekMessage(&msg, NULL, 0, 0, PM_REMOVE)) {
            if (msg.message == WM_QUIT) return 0;
            DispatchMessage(&msg);
        }
    }
    puts("CarBou stopped without return");
    return 3;
}
