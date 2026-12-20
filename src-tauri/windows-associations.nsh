; Advertise Afterdot in Open with without modifying the extension's default value.
!macro AFTERDOT_REGISTER_EXTENSION EXT DESCRIPTION
  WriteRegStr SHCTX "Software\Classes\Afterdot.Book.${EXT}" "" "${DESCRIPTION}"
  WriteRegStr SHCTX "Software\Classes\Afterdot.Book.${EXT}\DefaultIcon" "" '"$INSTDIR\${MAINBINARYNAME}.exe",0'
  WriteRegStr SHCTX "Software\Classes\Afterdot.Book.${EXT}\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Afterdot.Book.${EXT}" ""
!macroend

!macro AFTERDOT_UNREGISTER_EXTENSION EXT
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Afterdot.Book.${EXT}"
  DeleteRegKey SHCTX "Software\Classes\Afterdot.Book.${EXT}"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro AFTERDOT_REGISTER_EXTENSION "epub" "Afterdot EPUB Book"
  !insertmacro AFTERDOT_REGISTER_EXTENSION "txt" "Afterdot Text Book"
  !insertmacro AFTERDOT_REGISTER_EXTENSION "mobi" "Afterdot MOBI Book"
  !insertmacro AFTERDOT_REGISTER_EXTENSION "azw3" "Afterdot AZW3 Book"
  !insertmacro UPDATEFILEASSOC
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  !insertmacro AFTERDOT_UNREGISTER_EXTENSION "epub"
  !insertmacro AFTERDOT_UNREGISTER_EXTENSION "txt"
  !insertmacro AFTERDOT_UNREGISTER_EXTENSION "mobi"
  !insertmacro AFTERDOT_UNREGISTER_EXTENSION "azw3"
  !insertmacro UPDATEFILEASSOC
!macroend
