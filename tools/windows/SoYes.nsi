; Compile from the repository root with tools/installer.py.
Target amd64-unicode
; Keep the exact generated uninstaller for the packaging checks. Some
; versions of 7-Zip cannot extract the special NSIS uninstaller record.
!ifdef HOST_WINDOWS
    !uninstfinalize 'copy /B /Y "%1" "out\setup\Uninstall.exe" >NUL' = 0
!else
    !uninstfinalize 'cp "%1" "out/setup/Uninstall.exe"' = 0
!endif
!include MUI2.nsh
!include WinVer.nsh
!include LogicLib.nsh

!ifndef VERSION
    !error "Pass VERSION with tools/installer.py"
!endif
!define LABEL "SoYes ${VERSION} preview"
!define PROGRAM "$LOCALAPPDATA\Programs\SoYes"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\SoYes"
!define WEBVIEW "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define RUNTIME_URL "https://developer.microsoft.com/en-us/microsoft-edge/webview2/"
!define PROJECT_URL "https://github.com/smartdevuk/SoYes"

Name "${LABEL}"
Caption "SoYes Setup"
OutFile "out\setup\SoYes-Setup-${VERSION}-x64.exe"
InstallDir "${PROGRAM}"
RequestExecutionLevel user
ManifestDPIAware true
ManifestSupportedOS all
CRCCheck force
SetCompressor zlib
SetDateSave off
SetOverwrite on
AllowSkipFiles off
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "SoYes   /   Windows x64"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductName" "SoYes"
VIAddVersionKey /LANG=1033 "FileDescription" "SoYes for Windows x64 Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION} preview"
VIAddVersionKey /LANG=1033 "CompanyName" "smartdevuk"
VIAddVersionKey /LANG=1033 "LegalCopyright" "SoYes contributors"

!define MUI_ICON "out\setup\SoYes.ico"
!define MUI_UNICON "out\setup\SoYes.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "out\setup\Side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "out\setup\Side.bmp"
!define MUI_BGCOLOR "0C1119"
!define MUI_TEXTCOLOR "F3F6FA"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "out\setup\Header.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "SoYes for Windows"
!define MUI_WELCOMEPAGE_TEXT "Play your library, group your speakers and move music between rooms.$\r$\n$\r$\nSetup installs SoYes for your Windows account and adds a Start menu shortcut. Your music and settings stay where they are.$\r$\n$\r$\nClose SoYes before continuing."
!insertmacro MUI_PAGE_WELCOME
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_COMPONENTSPAGE_TEXT_TOP "SoYes will be installed in $INSTDIR. Choose whether to add a desktop shortcut."
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Ready to listen"
!define MUI_FINISHPAGE_TEXT "Open Speakers to pick a room or This PC. Add your music and audiobook folders in Settings."
!define MUI_FINISHPAGE_RUN "$INSTDIR\SoYes.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open SoYes"
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Close SoYes before continuing. Uninstall removes the application and its shortcuts. Your settings, library index, playlists and audio files will be kept."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "SoYes has been removed"
!define MUI_FINISHPAGE_TEXT "Your music and library settings have been kept."
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "English"

; Check the 32-bit machine view and the current user's Evergreen registration.
; Never install a separate product or download executable code from Setup.
Function CheckRuntime
    SetRegView 32
    ReadRegStr $0 HKLM "${WEBVIEW}" "pv"
    SetRegView 64
    ReadRegStr $1 HKCU "${WEBVIEW}" "pv"
    StrCmp $0 "" checkUser
    StrCmp $0 "0.0.0.0" checkUser found
checkUser:
    StrCmp $1 "" missing
    StrCmp $1 "0.0.0.0" missing found
missing:
    MessageBox MB_YESNO|MB_ICONINFORMATION "SoYes needs the Microsoft Edge WebView2 Runtime.$\r$\n$\r$\nInstall the Evergreen Runtime and run Setup again. Open Microsoft’s download page now?" /SD IDNO IDNO cancel
    ExecShell "open" "${RUNTIME_URL}"
cancel:
    SetErrorLevel 3
    Quit
found:
    ClearErrors
FunctionEnd

; The fixed per-user destination also prevents /D from targeting a data folder.
Function .onInit
    SetShellVarContext current
    SetRegView 64
    StrCpy $INSTDIR "${PROGRAM}"
    ${IfNot} ${AtLeastWin10}
        MessageBox MB_ICONSTOP|MB_OK "SoYes requires Windows 10 or newer." /SD IDOK
        SetErrorLevel 2
        Quit
    ${EndIf}
    Call CheckRuntime
FunctionEnd

; A share-denied open fails for a running image. Let the user close it safely.
!macro CheckClosed
retry:
    IfFileExists "$INSTDIR\SoYes.exe" 0 available
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\SoYes.exe", i 0x40000000, i 0, p 0, i 3, i 0, p 0) p.r0'
    StrCmp $0 -1 locked
    System::Call 'kernel32::CloseHandle(p r0)'
    Goto available
locked:
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Windows can’t update SoYes.exe. Close SoYes and try again." /SD IDCANCEL IDRETRY retry
    SetErrorLevel 4
    Quit
available:
    ClearErrors
!macroend

Section "SoYes and Start menu shortcut" Core
    SectionIn RO
    !insertmacro CheckClosed
    SetOutPath "$INSTDIR"
    File "out\setup\SoYes.exe"
    File "out\setup\Getting started.txt"
    File "out\setup\Third-party notices.txt"
    File "out\setup\Installer notices.txt"
    ClearErrors
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    IfErrors failed
    CreateDirectory "$SMPROGRAMS\SoYes"
    CreateShortcut "$SMPROGRAMS\SoYes\SoYes.lnk" "$INSTDIR\SoYes.exe"
    CreateShortcut "$SMPROGRAMS\SoYes\Getting started.lnk" "$INSTDIR\Getting started.txt"
    IfErrors failed
    WriteRegStr HKCU "${ARP}" "DisplayName" "SoYes"
    WriteRegStr HKCU "${ARP}" "DisplayVersion" "${VERSION} preview"
    WriteRegStr HKCU "${ARP}" "Publisher" "smartdevuk"
    WriteRegStr HKCU "${ARP}" "DisplayIcon" '"$INSTDIR\SoYes.exe",0'
    WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegStr HKCU "${ARP}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
    WriteRegStr HKCU "${ARP}" "URLInfoAbout" "${PROJECT_URL}"
    WriteRegStr HKCU "${ARP}" "HelpLink" "${PROJECT_URL}/blob/main/GUIDE.md"
    WriteRegDWORD HKCU "${ARP}" "NoModify" 1
    WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
    WriteRegDWORD HKCU "${ARP}" "EstimatedSize" ${SIZE_KB}
    IfErrors failed
    Goto installed
failed:
    MessageBox MB_OK|MB_ICONSTOP "Windows could not finish setting up the shortcuts or uninstaller. Check access to your profile and run Setup again." /SD IDOK
    SetErrorLevel 5
    Abort
installed:
SectionEnd

Section /o "Desktop shortcut" Desktop
    IfFileExists "$DESKTOP\SoYes.lnk" done
    ClearErrors
    CreateShortcut "$DESKTOP\SoYes.lnk" "$INSTDIR\SoYes.exe"
    IfErrors done
    WriteRegDWORD HKCU "${ARP}" "DesktopShortcut" 1
done:
SectionEnd

Section "Uninstall"
    SetShellVarContext current
    SetRegView 64
    StrCpy $INSTDIR "${PROGRAM}"
    !insertmacro CheckClosed
    Delete "$INSTDIR\SoYes.exe"
    IfFileExists "$INSTDIR\SoYes.exe" failed
    Delete "$INSTDIR\Getting started.txt"
    Delete "$INSTDIR\Third-party notices.txt"
    Delete "$INSTDIR\Installer notices.txt"
    Delete "$SMPROGRAMS\SoYes\SoYes.lnk"
    Delete "$SMPROGRAMS\SoYes\Getting started.lnk"
    RMDir "$SMPROGRAMS\SoYes"
    ReadRegDWORD $0 HKCU "${ARP}" "DesktopShortcut"
    StrCmp $0 1 0 +2
    Delete "$DESKTOP\SoYes.lnk"
    DeleteRegKey HKCU "${ARP}"
    Delete "$INSTDIR\Uninstall.exe"
    ; Nonrecursive removal preserves extra user files in the installation folder.
    RMDir "$INSTDIR"
    Goto removed
failed:
    MessageBox MB_OK|MB_ICONSTOP "SoYes.exe is still in use. Close SoYes and run Uninstall again." /SD IDOK
    SetErrorLevel 4
    Abort
removed:
SectionEnd
