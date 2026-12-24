#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

address=https://onenoted.github.io/blood-etch
out=build/site
work=build/site-work
etch=$PWD/build/etch

rm -rf "$out" "$work"
mkdir -p "$out/editor" "$out/studio" "$out/viewer" "$out/keypad" "$out/examples" "$work"
cp -R site/*.js site/style.css site/icon.svg site/touch.png site/card.png site/sitemap.xml site/fonts site/*.webp "$out/"
cp site/editor/* "$out/editor/"
cp wasm/etch.js build/etch.wasm "$out/"
cp examples/*.etch "$out/examples/"

awk -F '"' '/^pub const KERNEL/ { print $2 }' cli/pages.blood | base64 -d > "$out/kernel.wasm"

(
    cd "$work"
    run() {
        printf '<b>$ etch %s</b>\n' "$*"
        "$etch" "$@" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g' | expand -t 12,21,29,39
    }
    {
        run example dice.etch -o dice.etch
        printf '\n'
        run autoroute dice.etch --width 0.4 --pitch 0.635 -o routed.etch
        printf '\n'
        run check routed.etch
        printf '\n'
        run fab pack routed.etch -o dice.zip
        printf '\n'
        run kicad export routed.etch -o dice.kicad_pcb
    } > session
    "$etch" draw routed.etch | awk '
        BEGIN { printf "<g transform=\"scale(.5)\">" }
        END { printf "</g>" }
        /<g id=.(back|front|plated|drills). ?/ {
            split($0, name, "\047")
            printf "<g class=\"%s laid\">", name[2]
            inside = 1
            next
        }
        /^<\/g>/ && inside { print "</g>"; inside = 0 }
        inside {
            gsub(/<title>[^<]*<\/title>| (fill|stroke)=.#[0-9a-f]*./, "")
            if ($1 == "<path") sub("<path", "<path pathLength=\"1\" style=\"--i:" n++ "\"")
            gsub("\047", "\"")
            printf "%s", $0
        }
    ' > drawing
    "$etch" list lengths routed.etch | awk 'NR > 1 { sum += $4; vias += $5 } END { printf "%.0f %d\n", sum, vias }' > totals
)

read -r length vias < "$work/totals"
awk -v work="$work" -v sum="$length" -v vias="$vias" '
    function paste(file,   line, first) {
        first = 1
        while ((getline line < file) > 0) { printf "%s%s", first ? "" : "\n", line; first = 0 }
        close(file)
    }
    function fill(row, mark, file,   at) {
        at = index(row, mark)
        printf "%s", substr(row, 1, at - 1)
        paste(work "/" file)
        print substr(row, at + length(mark))
    }
    /@@BOARD@@/ { fill($0, "@@BOARD@@", "drawing"); next }
    /@@SESSION@@/ { fill($0, "@@SESSION@@", "session"); next }
    { sub("@@LENGTH@@", sum); sub("@@VIAS@@", vias); print }
' site/index.html > "$out/index.html"

dress() {
    folder=$1 title=$2 about=$3
    awk -v address="$address" -v folder="$folder" -v title="$title" -v about="$about" '
        /^<title>/ {
            printf "<title>%s</title>\n<meta name=\"description\" content=\"%s\">\n", title, about
            printf "<link rel=\"canonical\" href=\"%s/%s/\">\n<meta name=\"theme-color\" content=\"#0d2529\">\n", address, folder
            printf "<meta property=\"og:type\" content=\"website\">\n<meta property=\"og:site_name\" content=\"Etch\">\n"
            printf "<meta property=\"og:title\" content=\"%s\">\n<meta property=\"og:description\" content=\"%s\">\n", title, about
            printf "<meta property=\"og:url\" content=\"%s/%s/\">\n<meta property=\"og:image\" content=\"%s/card.png\">\n", address, folder, address
            printf "<meta property=\"og:image:width\" content=\"1200\">\n<meta property=\"og:image:height\" content=\"630\">\n"
            printf "<meta property=\"og:image:alt\" content=\"A small two-layer circuit board next to the name Etch\">\n"
            printf "<meta name=\"twitter:card\" content=\"summary_large_image\">\n"
            printf "<link rel=\"icon\" href=\"../icon.svg\" type=\"image/svg+xml\">\n<link rel=\"apple-touch-icon\" href=\"../touch.png\">\n"
            printf "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"WebApplication\",\"name\":\"%s\",", title
            printf "\"url\":\"%s/%s/\",\"applicationCategory\":\"DesignApplication\",\"operatingSystem\":\"Any with a browser\",", address, folder
            printf "\"offers\":{\"@type\":\"Offer\",\"price\":0,\"priceCurrency\":\"USD\"}}</script>\n"
            next
        }
        /^ *Etch$|^ *Etch <span>|<small>Etch / { sub("Etch", "<a href=\"../\" style=\"color:inherit\">Etch</a>") }
        { sub("default-src .none.;", "default-src \047none\047; img-src \047self\047;"); print }
    ' > "$out/$folder/index.html"
}

"$etch" studio examples/beacon.etch --wires examples/beacon.wires | dress studio \
    "Etch studio: place circuit board parts by hand" \
    "Move, turn and flip the parts of a real two-layer board in your browser, see spacing conflicts at once and save the changes as a short edit script."
"$etch" view examples/keys.etch --wires examples/keys.wires | dress viewer \
    "Etch viewer: look around a circuit board" \
    "Follow a net across both sides of a circuit board, measure gaps, turn it over and read every finding next to the line of text that caused it."
"$etch" keypad board examples/relay.matrix -o "$work/relay.etch"
"$etch" keypad lab "$work/relay.etch" examples/relay.matrix | dress keypad \
    "Keypad matrix lab: ghost keys and broken diodes" \
    "Press keys on a 4 by 4 switch matrix, reverse a diode or cut a wire, and see which key a controller reads, misses or invents, with the path of the signal."

rm -rf "$work"
find "$out" -type f -exec chmod 644 {} +
du -sh "$out"
