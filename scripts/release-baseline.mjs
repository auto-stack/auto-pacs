// PLAN-006 T-05: a new stable snapshot must retain every artifact of the
// previously trusted snapshot. Intersection-only checks can accept a
// snapshot that silently dropped an already-trusted product.

export function artifactIdentity(record) {
  if (!record || typeof record !== "object") return "";
  return [record.id, record.version, record.os, record.arch].join("\u0000");
}

export function assertBaselineRetained(previousArtifacts, nextArtifacts) {
  if (!Array.isArray(previousArtifacts) || !Array.isArray(nextArtifacts)) {
    throw new Error("invalid release artifact collection");
  }
  for (const previous of previousArtifacts) {
    const identity = artifactIdentity(previous);
    const matches = nextArtifacts.filter((candidate) => artifactIdentity(candidate) === identity);
    if (matches.length === 0) {
      throw new Error(
        `previous release artifact is missing: ${previous.id}@${previous.version} (${previous.os}/${previous.arch})`,
      );
    }
    if (matches.length > 1) {
      throw new Error(`duplicate artifact identity: ${previous.id}@${previous.version} (${previous.os}/${previous.arch})`);
    }
    const candidate = matches[0];
    if (JSON.stringify(canonical(previous)) !== JSON.stringify(canonical(candidate))) {
      const keys = [...new Set([...Object.keys(previous), ...Object.keys(candidate)])].sort();
      const changed = keys.filter((key) =>
        JSON.stringify(canonical(previous[key])) !== JSON.stringify(canonical(candidate[key])),
      );
      throw new Error(
        `release artifact changed for an existing version: ${previous.id}@${previous.version} (${previous.os}/${previous.arch}); changed fields: [${changed.join(", ")}]`,
      );
    }
  }
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

export function assertReviewedReleaseTransition({ previousIndex, candidate, nextIndex, reviewedArtifact }) {
  if (previousIndex.channel !== "stable" || candidate.channel !== "stable" || nextIndex.channel !== "stable") {
    throw new Error("release baseline transition must stay on the stable channel");
  }
  if (!(nextIndex.sequence > previousIndex.sequence)) {
    throw new Error("new stable snapshot must have a higher sequence than the trusted baseline");
  }
  assertBaselineRetained(previousIndex.artifacts, candidate.artifacts);
  assertBaselineRetained(previousIndex.artifacts, nextIndex.artifacts);

  const baselineIds = new Set(previousIndex.artifacts.map(artifactIdentity));
  const reviewedIdentity = artifactIdentity(reviewedArtifact);
  const reviewedMatches = candidate.artifacts.filter((record) => artifactIdentity(record) === reviewedIdentity);
  if (reviewedMatches.length !== 1) {
    throw new Error(
      `reviewed new release artifact must appear exactly once in candidate: ${reviewedArtifact.id}@${reviewedArtifact.version}`,
    );
  }
  const reviewed = reviewedMatches[0];
  if (reviewed.bytes !== reviewedArtifact.bytes || reviewed.sha256 !== reviewedArtifact.sha256) {
    throw new Error(`reviewed new release artifact changed: ${reviewedArtifact.id}@${reviewedArtifact.version}`);
  }
  for (const records of [candidate.artifacts, nextIndex.artifacts]) {
    for (const record of records) {
      if (baselineIds.has(artifactIdentity(record))) continue;
      if (artifactIdentity(record) === reviewedIdentity
          && record.bytes === reviewedArtifact.bytes && record.sha256 === reviewedArtifact.sha256) continue;
      throw new Error(`unreviewed release artifact: ${record.id}@${record.version} (${record.os}/${record.arch})`);
    }
  }
  const candidateSorted = [...candidate.artifacts].sort((a, b) => artifactIdentity(a).localeCompare(artifactIdentity(b)));
  const nextSorted = [...nextIndex.artifacts].sort((a, b) => artifactIdentity(a).localeCompare(artifactIdentity(b)));
  if (JSON.stringify(canonical(candidateSorted)) !== JSON.stringify(canonical(nextSorted))) {
    throw new Error("signed snapshot artifact set differs from the reviewed candidate");
  }
}
