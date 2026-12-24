#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
root=$PWD
[ -x build/etch ] || { echo "build/etch is missing, run mise run build first"; exit 2; }
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
export HOME="$scratch" XDG_CONFIG_HOME="$scratch" KICAD_CONFIG_HOME="$scratch" PATH="$root/build:$PATH"
count=0
for guide in README.md docs/*.md; do
    folder=$scratch/$(echo "$guide" | tr / -)
    mkdir "$folder"
    cp -R examples "$folder/examples"
    cp examples/underside.edit "$folder/Beacon.edit"
    tr -s '\t ' '  ' < "$guide" > "$scratch/guide"
    awk '
        /^```/ { is_script = /^```sh/; is_session = /^```console/; next }
        is_session && sub(/^\$ /, "") { print "show", $0 }
        is_script && /^(etch |kicad-cli |mkdir [^-])/ { print "run", $0 }
    ' "$guide" > "$scratch/commands"
    while read -r mode command; do
        case $command in kicad-cli*) command -v kicad-cli > /dev/null || break ;; esac
        status=0
        (cd "$folder" && eval "$command") > "$scratch/output" 2>&1 < /dev/null || status=$?
        [ "$status" -le 1 ] || { echo "$guide: $command"; cat "$scratch/output"; exit 1; }
        if [ "$mode" = show ]; then
            tr -s '\t ' '  ' < "$scratch/output" > "$scratch/lines"
            while read -r line; do
                [ -z "$line" ] || grep -qxF -- "$line" "$scratch/guide" || { echo "$guide does not show this line of $command: $line"; exit 1; }
            done < "$scratch/lines"
        fi
        count=$((count + 1))
    done < "$scratch/commands"
done
echo "$count commands of the README and the guides work"
