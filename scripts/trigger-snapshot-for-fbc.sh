#!/bin/bash
#
# Find the Konflux snapshot that contains a given FBC image (matched by digest)
# for a specific OCP version, and label it to trigger an IntegrationTestScenario.
#
# Labeling a Snapshot with test.appstudio.openshift.io/run=<scenario> makes the
# integration service (re)run that scenario on the snapshot -- this avoids needing
# permission to create PipelineRuns directly.
#
# A snapshot's component image is usually quay.io/.../art-images@<digest>, while
# the FBC you have may be the mirrored quay.io/.../art-fbc@<digest>. Both share the
# same digest, so matching is done on the sha256 digest regardless of repo.
#
# PREREQUISITE: you must be logged into the Konflux cluster with the oc CLI
#   (e.g. `oc login --token=... --server=https://api.kflux-ocp-p01...:6443`).
#
# Usage (interactive):   scripts/trigger-snapshot-for-fbc.sh
# Usage (args):          scripts/trigger-snapshot-for-fbc.sh <fbc-image|digest> <ocp-version> <scenario> [namespace]

set -euo pipefail

NAMESPACE="${4:-art-mta-tenant}"

# --- Prerequisite: must be logged into the Konflux cluster ---
echo "NOTE: You must be logged into the Konflux cluster with 'oc' before running this."
if ! oc whoami >/dev/null 2>&1; then
  echo "ERROR: Not logged in to a cluster (oc whoami failed)." >&2
  echo "Log in first, e.g.:  oc login --token=<token> --server=https://api.kflux-ocp-p01.7ayg.p1.openshiftapps.com:6443" >&2
  exit 1
fi
echo "Logged in as: $(oc whoami) @ $(oc whoami --show-server)"
echo ""

# --- Gather inputs (prompt if not passed as args) ---
FBC="${1:-}"
OCP_VERSION="${2:-}"
SCENARIO="${3:-}"

if [ -z "$FBC" ]; then
  read -r -p "Enter the FBC image (or sha256 digest): " FBC
fi
if [ -z "$OCP_VERSION" ]; then
  read -r -p "Enter the OCP version (e.g. 4.22): " OCP_VERSION
fi
if [ -z "$SCENARIO" ]; then
  read -r -p "Enter the IntegrationTestScenario name to trigger: " SCENARIO
fi

if [ -z "$FBC" ] || [ -z "$OCP_VERSION" ] || [ -z "$SCENARIO" ]; then
  echo "ERROR: FBC, OCP version, and scenario are all required." >&2
  exit 2
fi

# Normalize OCP version (accept "ocp-4.22" or "4.22") -> "4.22"
OCP_VERSION=$(echo "$OCP_VERSION" | grep -oE '[0-9]+\.[0-9]+' | head -1 || true)
if [ -z "$OCP_VERSION" ]; then
  echo "ERROR: could not parse an OCP version (expected like 4.22)." >&2
  exit 1
fi

DIGEST=$(echo "$FBC" | grep -oE 'sha256:[a-f0-9]{64}' || true)
if [ -z "$DIGEST" ]; then
  echo "ERROR: could not find a sha256 digest in '$FBC'." >&2
  echo "Pass a digest-pinned image (...@sha256:...) or a bare sha256:... value." >&2
  exit 1
fi

echo ""
echo "Searching namespace '$NAMESPACE' for a snapshot with:"
echo "  FBC digest : $DIGEST"
echo "  OCP version: $OCP_VERSION"

# Find snapshots whose component image has the digest AND whose target_branch
# annotation reports the requested OCP version (e.g. art-mta-8.3-ocp-4.22-...).
MATCH=$(oc get snapshots -n "$NAMESPACE" -o json 2>/dev/null | jq -r --arg d "$DIGEST" --arg v "$OCP_VERSION" '
  .items[]
  | select(any(.spec.components[]?; (.containerImage // "") | contains($d)))
  | select(((.metadata.annotations["build.appstudio.redhat.com/target_branch"] // "") | test("ocp-" + $v + "([^0-9]|$)")))
  | "\(.metadata.creationTimestamp) \(.metadata.name)"' | sort | tail -1 | awk '{print $2}')

if [ -z "$MATCH" ]; then
  echo ""
  echo "No snapshot matched both the digest and OCP $OCP_VERSION." >&2
  echo "Snapshots matching the digest (any OCP version):" >&2
  oc get snapshots -n "$NAMESPACE" -o json 2>/dev/null | jq -r --arg d "$DIGEST" '
    .items[] | select(any(.spec.components[]?; (.containerImage // "") | contains($d)))
    | "  \(.metadata.name)  target_branch=\(.metadata.annotations["build.appstudio.redhat.com/target_branch"] // "<none>")"' >&2
  exit 1
fi

echo ""
echo "Matched snapshot: $MATCH"
echo "Triggering scenario '$SCENARIO'..."

# Clear any existing run label first so the integration service sees a change.
oc label snapshot "$MATCH" -n "$NAMESPACE" "test.appstudio.openshift.io/run-" >/dev/null 2>&1 || true
oc label snapshot "$MATCH" -n "$NAMESPACE" "test.appstudio.openshift.io/run=$SCENARIO" --overwrite

echo "Labeled $MATCH with test.appstudio.openshift.io/run=$SCENARIO"
echo "Watch the run in the Konflux UI under this snapshot."
