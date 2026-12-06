#!/usr/bin/env bash
set -euo pipefail

repo="${1:?Specify a temporary Maven repository}"
portal=https://plugins.gradle.org/m2
artifacts=https://plugins-artifacts.gradle.org/org.gradle.toolchains/foojay-resolver/1.0.0
resolver=org/gradle/toolchains/foojay-resolver/1.0.0
marker=org/gradle/toolchains/foojay-resolver-convention/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin/1.0.0/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin-1.0.0.pom

fetch_checked() {
  local remote="$1" sha="$3" target="$repo/$2"
  mkdir -p "$(dirname "$target")"
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 3 --retry-all-errors --connect-timeout 10 --max-time 30 "$remote" --output "$target.part"
  printf '%s  %s\n' "$sha" "$target.part" | shasum -a 256 -c -
  mv "$target.part" "$target"
}

fetch_checked "$portal/$marker" "$marker" \
  f133249a18754ae6a1d2701d00d849b1afba7b0683ddb5fc1b18a70071cec2fa
for item in \
  'pom 9bc48b49e422d9edabc396ac18d8b041dfc22212d7fae8e35667d285d481029a' \
  'module 6190cf0e42e664c11e1ac0a785699ab02b549cea34392c679f36d8a2c550fcb9' \
  'jar 78b86a47dfdf7697c9bd15da78983fd80da7247d6e02fc106bdf07e0388b60a8'; do
  read -r extension digest <<< "$item"
  file="foojay-resolver-1.0.0.$extension"
  fetch_checked "$artifacts/$digest/$file" "$resolver/$file" "$digest"
done
