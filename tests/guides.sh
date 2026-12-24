#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
root=$PWD
[ -x build/etch ] || { echo "build/etch is missing, run mise run build first"; exit 2; }
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
export HOME="$scratch" XDG_CONFIG_HOME="$scratch" KICAD_CONFIG_HOME="$scratch"
count=0
for guide in README.md docs/*.md; do
    folder=$scratch/$(basename "$guide" .md)
    mkdir "$folder"
    cp -r examples "$folder/examples"
    cp examples/underside.edit "$folder/Beacon.edit"
    ln -s "$root/build" "$folder/build"
    awk '/^```/ { shown = /^```sh/; next } shown && /^(build\/etch|kicad-cli|mkdir [^-]) ?/' "$guide" > "$folder/commands"
    while read -r command; do
        case $command in kicad-cli*) command -v kicad-cli > /dev/null || break ;; esac
        status=0
        (cd "$folder" && eval "$command") > "$scratch/output" 2>&1 < /dev/null || status=$?
        [ "$status" -le 1 ] || { echo "$guide: $command"; cat "$scratch/output"; exit 1; }
        count=$((count + 1))
    done < "$folder/commands"
done
echo "$count commands of the README and the guides work"
