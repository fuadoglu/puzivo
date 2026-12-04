#!/usr/bin/env bash

# Registry alternatives must contain the same pinned manifest.
puzivo_test_image() {
  local component="$1" digest upstream candidate attempt
  case "$component" in
    postgres)
      digest=7c31363a3f7434ff14945f1b8a4880e6eca8b362e197e88b87c476c77aa3cf8c
      upstream=docker.io/supabase/postgres
      ;;
    postgrest)
      digest=1347d7552b88f17832912c06afbf7c43209af6eeeb60834b04aae12c9bd9d5cc
      upstream=docker.io/postgrest/postgrest
      ;;
    gotrue)
      digest=1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b
      upstream=docker.io/supabase/gotrue
      ;;
    *)
      printf 'Unknown test image: %s\n' "$component" >&2
      return 2
      ;;
  esac

  local -a variants=("$upstream@sha256:$digest" "public.ecr.aws/supabase/$component@sha256:$digest")
  for candidate in "${variants[@]}"; do
    if docker image inspect "$candidate" >/dev/null 2>&1; then
      printf '%s\n' "$candidate"
      return
    fi
  done

  for attempt in 1 2 3; do
    for candidate in "${variants[@]}"; do
      if docker pull "$candidate" >&2; then
        printf '%s\n' "$candidate"
        return
      fi
    done
    if [[ "$attempt" -lt 3 ]]; then sleep "$((attempt * 3))"; fi
  done
  printf 'Could not fetch pinned Supabase image: %s\n' "$component" >&2
  return 1
}
