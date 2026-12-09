!macro preInit
  ; Kill any running FIONA Agent process before install begins
  ; (graceful quit first, then force kill as fallback)
  ExecWait '"$PROGRAMFILES64\FIONA Agent\FIONA Agent.exe" --quit'
  Sleep 2000
  nsExec::ExecToLog 'taskkill /F /IM "FIONA Agent.exe" /T'
  Sleep 1000
!macroend

!macro customUnInstall
  ; Kill process during uninstall too
  ExecWait '"$INSTDIR\FIONA Agent.exe" --quit'
  Sleep 1500
  nsExec::ExecToLog 'taskkill /F /IM "FIONA Agent.exe" /T'
  Sleep 1000
!macroend
