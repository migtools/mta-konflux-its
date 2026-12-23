# Scripts

Helper scripts for driving Konflux integration tests.

## `trigger-snapshot-for-fbc.sh`

Triggers an `IntegrationTestScenario` (ITS) run on the Konflux snapshot that
contains a given FBC image, for a specific OCP version.

### Why this exists

Tenant users usually **cannot create `PipelineRun`s directly** in the namespace
(RBAC). Konflux instead lets you (re)run a scenario on an existing snapshot by
setting the label:

```
test.appstudio.openshift.io/run=<scenario-name>
```

The integration service sees that label and runs the named scenario on that
snapshot. This script finds the right snapshot and applies that label for you.

### What it does

1. Verifies you are logged into the Konflux cluster (`oc whoami`).
2. Prompts for (or takes as args) the **FBC image/digest**, the **OCP version**,
   and the **scenario name**.
3. Finds the snapshot whose component image has that FBC's `sha256` digest **and**
   whose `build.appstudio.redhat.com/target_branch` annotation reports that OCP
   version (e.g. `art-mta-8.3-ocp-4.22-...`).
   - The snapshot's image is typically `.../art-images@<digest>`; the FBC you have
     may be the mirrored `.../art-fbc@<digest>`. Both share the digest, so matching
     is done on the digest regardless of repo.
4. Labels **only that** snapshot with `test.appstudio.openshift.io/run=<scenario>`
   to trigger the run.

### Prerequisite

You must be logged into the Konflux cluster with the `oc` CLI first:

```
oc login --token=<token> --server=https://api.kflux-ocp-p01.7ayg.p1.openshiftapps.com:6443
```

### Usage

Interactive (prompts for each value):

```
scripts/trigger-snapshot-for-fbc.sh
```

With arguments:

```
scripts/trigger-snapshot-for-fbc.sh <fbc-image|digest> <ocp-version> <scenario> [namespace]
```

Example:

```
scripts/trigger-snapshot-for-fbc.sh \
  quay.io/redhat-user-workloads/ocp-art-tenant/art-fbc@sha256:cb28c48b... \
  4.22 \
  mta-fbc-8-3-e2e-test
```

(`namespace` defaults to `art-mta-tenant`.)

### Notes / limitations

- The OCP filter reads the `build.appstudio.redhat.com/target_branch` annotation,
  which **dev** snapshots have. **Production** snapshots (`mta-prod-*`) do not carry
  it, so they won't match — prod support would need a fallback that reads the OCP
  version from the FBC image's `com.redhat.art.nvr` label.
- If no snapshot matches both the digest and OCP version, the script lists the
  digest-matching snapshots with their OCP versions to help you pick.
- Re-running is safe: the script clears any existing `run` label first so the
  integration service re-triggers even if the same scenario was requested before.
