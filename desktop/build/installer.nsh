; Registers the virtual camera for every user and lets phones on the local
; network reach Eyelend through Windows Firewall. Undone on uninstall.
!include x64.nsh
!macro customInstall
  ${DisableX64FSRedirection}
  ExecWait '"$WINDIR\System32\regsvr32.exe" /s "$INSTDIR\resources\camera\eyelend-camera-x86_64.dll"' $0
  ${EnableX64FSRedirection}
  ExecWait '"$WINDIR\SysWOW64\regsvr32.exe" /s "$INSTDIR\resources\camera\eyelend-camera-x86.dll"' $1
  ${If} $0 != 0
  ${OrIf} $1 != 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Eyelend was installed, but Windows did not accept its camera. Open Eyelend and press Settings, then Repair." /SD IDOK
  ${EndIf}
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Eyelend"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Eyelend" dir=in action=allow program="$INSTDIR\Eyelend.exe" enable=yes profile=any remoteip=localsubnet'
!macroend
!macro customUnInstall
  ${DisableX64FSRedirection}
  ExecWait '"$WINDIR\System32\regsvr32.exe" /s /u /n /i:user "$INSTDIR\resources\camera\eyelend-camera-x86_64.dll"'
  ExecWait '"$WINDIR\System32\regsvr32.exe" /s /u "$INSTDIR\resources\camera\eyelend-camera-x86_64.dll"'
  ${EnableX64FSRedirection}
  ExecWait '"$WINDIR\SysWOW64\regsvr32.exe" /s /u "$INSTDIR\resources\camera\eyelend-camera-x86.dll"'
  ExecWait '"$WINDIR\SysWOW64\regsvr32.exe" /s /u /n /i:user "$INSTDIR\resources\camera\eyelend-camera-x86.dll"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Eyelend"'
!macroend
