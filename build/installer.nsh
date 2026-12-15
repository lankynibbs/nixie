; build/installer.nsh — Nixie custom NSIS include (assisted installer).
;
; Loaded via nsis.include in package.json. NsisTarget splices it into the
; generated installer script after StdUtils/flags/langs and before the
; main template chain (assistedInstaller.nsh), so the guarded libraries
; used below are included here directly: nsDialogs.nsh pulls in LogicLib
; and WinMessages, and all three are !ifndef-guarded, so the main
; script's later includes become no-ops.
;
; What this adds:
;
;   1. A "Create a desktop shortcut" checkbox page shown right after the
;      choose-directory page, via the customPageAfterChangeDir hook
;      (assistedInstaller.nsh:42, installer builds only).
;
;   2. customInstall (installSection.nsh:81 — runs inside the install
;      section after addDesktopLink) deletes $newDesktopLink when the
;      box was left unchecked. setLinkVars already ran at the top of the
;      section (installSection.nsh:12), so $newDesktopLink holds the
;      exact path ($DESKTOP\Nixie.lnk with shortcutName "Nixie").
;
;      The stock addDesktopLink macro gates creation on the
;      --no-desktop-shortcut CLI flag (${isNoDesktopShortcut}, generated
;      by NsisTarget's flags() as a StdUtils parameter test), so the
;      checkbox is applied after the fact; the CLI flag keeps working.
;
; Silent / one-click installs never show the page, so
; $NixieDesktopCheckState stays unset ("") — never "0" — and the
; customInstall comparison keeps the shortcut: stock behavior
; preserved.

!include "nsDialogs.nsh"

; Page, functions, and vars exist only in the installer build: the
; customPageAfterChangeDir hook is inserted inside !ifndef
; BUILD_UNINSTALLER (assistedInstaller.nsh), so in the uninstaller pass
; these would be defined but never referenced — NSIS warnings 6010/6001,
; which electron-builder treats as errors. (customInstall below stays
; outside the guard: a macro that is never inserted emits no code and
; references no variable.)
!ifndef BUILD_UNINSTALLER

Var NixieDesktopCheckHwnd
Var NixieDesktopCheckState

!macro customPageAfterChangeDir
  Page custom NixieDesktopPage NixieDesktopPageLeave
!macroend

Function NixieDesktopPage
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateCheckBox} 10u 10u 280u 14u "Create a &desktop shortcut"
  Pop $NixieDesktopCheckHwnd
  ${NSD_SetState} $NixieDesktopCheckHwnd ${BST_CHECKED}

  nsDialogs::Show
FunctionEnd

Function NixieDesktopPageLeave
  ${NSD_GetState} $NixieDesktopCheckHwnd $NixieDesktopCheckState
FunctionEnd

!endif

!macro customInstall
  ${If} $NixieDesktopCheckState == 0
    Delete "$newDesktopLink"
  ${EndIf}
!macroend
