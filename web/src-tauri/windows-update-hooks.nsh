!macro NSIS_HOOK_POSTINSTALL
  ; Cache the exact signed installer bytes for the next differential update.
  ; A failed cache write leaves the full-download path available.
  Push $0
  System::Call 'kernel32::CopyFileW(w "$EXEPATH", w "$INSTDIR\windows-update-base.part", i 0)i.r0'
  ${If} $0 <> 0
    System::Call 'kernel32::MoveFileExW(w "$INSTDIR\windows-update-base.part", w "$INSTDIR\windows-update-base.bin", i 9)'
  ${EndIf}
  Delete "$INSTDIR\windows-update-base.part"
  Pop $0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$INSTDIR\windows-update-base.bin"
  Delete "$INSTDIR\windows-update-base.part"
!macroend
