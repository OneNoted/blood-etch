#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
etch=${1:?usage: tests/golden/update.sh ETCH}
while read -r file command; do
    $etch $command > "tests/golden/$file" || [ $? -eq 1 ]
done < tests/golden/commands
