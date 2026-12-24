#!/bin/sh
set -eu
cd "$(dirname "$0")"
kernel=${1:?usage: pages/embed.sh KERNEL.wasm}
case $kernel in /*) ;; *) kernel=../$kernel ;; esac

page() {
    name=$1 folder=$2
    shift 2
    printf '\npub const %s: str = r###"' "$name"
    awk -v folder="$folder" -v scripts="$*" '
        function paste(file,   line) { while ((getline line < file) > 0) print line; close(file) }
        /@@STYLE@@/ { print "<style>"; paste(folder "/style.css"); print "</style>"; next }
        /@@SCRIPT@@/ {
            print "<script>"
            count = split(scripts, list, " ")
            for (i = 1; i <= count; i++) paste(folder "/" list[i] ".js")
            print "</script>"
            next
        }
        { print }
    ' "$folder/index.html"
    printf '"###\n'
}

{
    printf 'namespace etch.cli\n'
    page VIEWER viewer board inspect controls
    page STUDIO studio kernel model canvas studio
    page LAB lab model layout controls
    page SHEET sheet sheet
    printf '\npub const DECODER: str = r###"'
    cat decoder/decoder.js
    printf '"###\n\npub const KERNEL: str = "%s"\n' "$(base64 < "$kernel" | tr -d '\n')"
} > ../cli/pages.blood

example() {
    printf '    Example { name: "%s", about: "%s", text: r###"' "$1" "$2"
    cat "../examples/$1"
    printf '"### }\n'
}

{
    printf 'namespace etch.cli\n\npub struct Example { pub name: str, pub about: str, pub text: str }\n\npub const EXAMPLES: Vec<Example> = [\n'
    example dice.etch "An electronic die with seven LEDs, not routed yet"
    example dice.wires "The wiring schedule of dice.etch"
    example bridge.etch "Two headers, four nets, no parts: the smallest board"
    example lantern.etch "Three LEDs with resistors on both sides"
    example lantern.wires "The wiring schedule of lantern.etch"
    example lantern.jig "Probes for the bare Lantern board"
    example beacon.etch "Eight LEDs with a legend and mounting holes"
    example beacon.wires "The wiring schedule of beacon.etch"
    example underside.edit "Moves a resistor of beacon.etch to the back"
    example keys.etch "Nine buttons, routed by hand with named points"
    example loom.etch "Sixteen lands without a route, to try autoroute"
    example relay.matrix "Recipe for a keypad with fifteen keys and diodes"
    printf ']\n'
} > ../cli/examples.blood
