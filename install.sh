#!/bin/sh
# Installerer wcag-gennemgang og alt, det bruger. Kør: ./install.sh
exec node "$(dirname "$0")/bin/installer.cjs" "$@"
