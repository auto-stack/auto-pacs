import { deepEqual, equal, throws } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { assertTransition } from "../scripts/publish-index.mjs";
import {
  assertBaselineRetained,
  assertReviewedReleaseTransition,
  artifactIdentity,
} from "../scripts/release-baseline.mjs";

// Frozen real sequence-1 baseline (AutoScape only). Do not derive it from the
// mutable current candidate: after AutoEdit was added to the live catalog this
// test would append a duplicate instead of exercising the seq1 -> seq2 case.
const baseline = JSON.parse(
  await readFile(new URL("./fixtures/auto-edit-pilot/seq1-auto-scape.candidate.json", import.meta.url), "utf8"),
);
const autoEdit = {
  ...structuredClone(baseline.artifacts[0]),
  id: "auto-edit",
  title: "AutoEdit",
  summary: "AutoEdit portable editor",
  version: "0.5.1",
  repository_url: "https://github.com/auto-stack/auto-edit",
  release_url: "https://github.com/auto-stack/auto-edit/releases/tag/v0.5.1",
  url: "https://github.com/auto-stack/auto-edit/releases/download/v0.5.1/auto-edit-0.5.1-windows-x86_64-ed7b47844e54.zip",
  source_commit: "ed7b47844e54f8111a08115c3eebecad3ae11cf8",
  bytes: 17204564,
  sha256: "464b3f690b969524af352bbdc2d3aba65fcecdbf539a505c6c95e951882a0f8c",
  entrypoint: "payload/auto-edit.exe",
  runtime_requirements: [],
};
const next = {
  ...structuredClone(baseline),
  sequence: baseline.sequence + 1,
  artifacts: [...structuredClone(baseline.artifacts), structuredClone(autoEdit)],
};
const anchors = { previousIndex: baseline, candidate: next, nextIndex: next, reviewedArtifact: autoEdit };

test("baseline transition accepts exact preservation plus the reviewed AutoEdit record", () => {
  assertReviewedReleaseTransition(anchors);
  deepEqual(artifactIdentity(autoEdit), ["auto-edit", "0.5.1", "windows", "x86_64"].join("\u0000"));
  // Existing publish transition path also accepts an additive snapshot.
  assertTransition({ index: baseline, payload: Buffer.from(JSON.stringify(baseline)) }, next, Buffer.from(JSON.stringify(next)));
});

test("removing a baseline record from both candidate and new signed snapshot is rejected", () => {
  const withoutScape = [...structuredClone(next.artifacts)].filter((record) => record.id !== "auto-scape");
  const mutated = { ...anchors, candidate: { ...next, artifacts: structuredClone(withoutScape) }, nextIndex: { ...next, artifacts: withoutScape } };
  throws(() => assertReviewedReleaseTransition(mutated), /previous release artifact is missing: auto-scape@0\.1\.0/u);
  throws(() => assertTransition({ index: baseline, payload: Buffer.from("previous") }, mutated.nextIndex, Buffer.from("next")),
    /previous release artifact is missing: auto-scape@0\.1\.0/u);
});

test("same-version replacement with a new digest or length is rejected in candidate and snapshot checks", () => {
  const changed = structuredClone(next);
  changed.artifacts[0].sha256 = "a".repeat(64);
  throws(() => assertReviewedReleaseTransition({ ...anchors, candidate: changed }), /release artifact changed for an existing version: auto-scape@0\.1\.0/u);
  throws(() => assertReviewedReleaseTransition({ ...anchors, nextIndex: changed }), /release artifact changed for an existing version: auto-scape@0\.1\.0/u);
  const changedBytes = structuredClone(next);
  changedBytes.artifacts[0].bytes += 1;
  throws(() => assertBaselineRetained(baseline.artifacts, changedBytes.artifacts), /release artifact changed for an existing version/u);
});

test("metadata-only mutation of a trusted record is rejected even when candidate and snapshot agree", () => {
  for (const [field, value] of [
    ["title", "Changed Title"],
    ["entrypoint", "payload/other.exe"],
    ["url", "https://github.com/auto-stack/auto-scape/releases/download/v0.1.0/other.zip"],
    ["runtime_requirements", []],
  ]) {
    const changedCandidate = structuredClone(next);
    const changedSnapshot = structuredClone(next);
    changedCandidate.artifacts[0][field] = value;
    changedSnapshot.artifacts[0][field] = value;
    throws(
      () => assertReviewedReleaseTransition({ ...anchors, candidate: changedCandidate, nextIndex: changedSnapshot }),
      /release artifact changed for an existing version: auto-scape@0\.1\.0 \(windows\/x86_64\).*changed fields:.*/u,
    );
    throws(
      () => assertTransition({ index: baseline, payload: Buffer.from(JSON.stringify(baseline)) }, changedSnapshot, Buffer.from(JSON.stringify(changedSnapshot))),
      /release artifact changed for an existing version: auto-scape@0\.1\.0/u,
    );
  }
});

test("an unreviewed extra artifact or a reviewed AutoEdit digest change is rejected", () => {
  const rogue = structuredClone(autoEdit);
  rogue.id = "unreviewed-app";
  rogue.version = "9.9.9";
  rogue.sha256 = "c".repeat(64);
  const extra = { ...next, artifacts: [...structuredClone(next.artifacts), rogue] };
  throws(() => assertReviewedReleaseTransition({ ...anchors, candidate: extra, nextIndex: extra }), /unreviewed release artifact: unreviewed-app@9\.9\.9/u);
  const changedReviewed = structuredClone(next);
  changedReviewed.artifacts[1].sha256 = "d".repeat(64);
  throws(() => assertReviewedReleaseTransition({ ...anchors, candidate: changedReviewed, nextIndex: changedReviewed }), /reviewed new release artifact changed: auto-edit@0\.5\.1/u);
});

test("candidate and signed snapshot must agree and sequence must advance", () => {
  const mismatch = structuredClone(next);
  mismatch.artifacts[1].summary = "different but same digest";
  throws(() => assertReviewedReleaseTransition({ ...anchors, nextIndex: mismatch }), /signed snapshot artifact set differs from the reviewed candidate/u);
  throws(() => assertReviewedReleaseTransition({ ...anchors, nextIndex: baseline }), /higher sequence/u);
});

test("current official seq14 candidate preserves the immutable seq1 baseline plus reviewed dual-platform AutoScape v0.1.1, dual-platform AutoEdit, dual-version AutoExplorer (v0.1.0 + v0.1.1 dual-platform), dual-platform ash, dual-platform AutoTodo, AutoReader, 3-platform Auto Store, dual-platform AutoJade, dual-platform AutoCalendar and dual-platform AutoCalc", async () => {
  const current = JSON.parse(await readFile(new URL("../catalog/stable-candidate.json", import.meta.url), "utf8"));
  equal(current.sequence, 14);
  assertBaselineRetained(baseline.artifacts, current.artifacts);
  const scapeLinux = current.artifacts.find((record) => record.id === "auto-scape" && record.version === "0.1.1" && record.os === "linux" && record.arch === "aarch64");
  equal(scapeLinux?.version, "0.1.1");
  equal(scapeLinux?.bytes, 35208215);
  equal(scapeLinux?.sha256, "913dafc0bba6bea18a64fb2743c63be348d5ecea16bb699c2dc6039c0c94acfd");
  const scapeWin = current.artifacts.find((record) => record.id === "auto-scape" && record.version === "0.1.1" && record.os === "windows" && record.arch === "x86_64");
  equal(scapeWin?.version, "0.1.1");
  equal(scapeWin?.bytes, 39996352);
  equal(scapeWin?.sha256, "84cbbaf7da686adeb25f986c6766266ec3988b27100de337c826807d1d463d5a");
  const reviewed = current.artifacts.find((record) => record.id === "auto-edit" && record.os === "windows" && record.arch === "x86_64");
  deepEqual(reviewed, autoEdit);
  const editLinux = current.artifacts.find((record) => record.id === "auto-edit" && record.os === "linux" && record.arch === "aarch64");
  equal(editLinux?.version, "0.5.1");
  equal(editLinux?.bytes, 15946663);
  equal(editLinux?.sha256, "45eda6ccc83edebd0d32136444d5a35114dbf973187e16e1832538bfbb4a24ad");
  const explorer = current.artifacts.find((record) => record.id === "auto-explorer" && record.version === "0.1.0");
  equal(explorer?.version, "0.1.0");
  equal(explorer?.os, "windows");
  equal(explorer?.arch, "x86_64");
  equal(explorer?.bytes, 22081493);
  equal(explorer?.sha256, "17f48e5b1cc19914de35900cd4350da4a5dbdc256b49b09e763b30ddcd44293e");
  const explorerLinux = current.artifacts.find((record) => record.id === "auto-explorer" && record.version === "0.1.1" && record.os === "linux" && record.arch === "aarch64");
  equal(explorerLinux?.version, "0.1.1");
  equal(explorerLinux?.bytes, 24271465);
  equal(explorerLinux?.sha256, "c74af3f26c787c09ae811b2bf5ca1935eed0a8f8cc894e5ff9c43ad278b51d96");
  const explorerWin = current.artifacts.find((record) => record.id === "auto-explorer" && record.version === "0.1.1" && record.os === "windows" && record.arch === "x86_64");
  equal(explorerWin?.version, "0.1.1");
  equal(explorerWin?.bytes, 22116850);
  equal(explorerWin?.sha256, "cedfb6b31a0b53be486f95f2aaf43ca8ad7b909038b96689b1e624097958cb6c");
  const ash = current.artifacts.find((record) => record.id === "ash" && record.os === "windows" && record.arch === "x86_64");
  equal(ash?.version, "0.5.2");
  equal(ash?.os, "windows");
  equal(ash?.arch, "x86_64");
  equal(ash?.bytes, 11569077);
  equal(ash?.sha256, "fb77c0dda1e17e1d6f7797b61c75f5d0fed7a753d8544ce7e64e09efc35e6eaa");
  const ashLinux = current.artifacts.find((record) => record.id === "ash" && record.os === "linux" && record.arch === "aarch64");
  equal(ashLinux?.version, "0.5.2");
  equal(ashLinux?.bytes, 12519305);
  equal(ashLinux?.sha256, "6a65be2e35a4896a5971fac1281c737437d8155d49c62fd6016d489418fdb645");
  const todoLinux = current.artifacts.find((record) => record.id === "auto-todo" && record.os === "linux" && record.arch === "aarch64");
  equal(todoLinux?.version, "2.1.1");
  equal(todoLinux?.bytes, 8723047);
  equal(todoLinux?.sha256, "64f937c05e7c94405119d0dcac1f6b2a6ab626a754226985ddcf57be3ba55e21");
  const todoWin = current.artifacts.find((record) => record.id === "auto-todo" && record.os === "windows" && record.arch === "x86_64");
  equal(todoWin?.version, "2.1.1");
  equal(todoWin?.bytes, 8444824);
  equal(todoWin?.sha256, "7fab8c1434dfe2ca486ed3a8154df6d995bbe72a0856b8a108b16a52139d40b2");
  const reader = current.artifacts.find((record) => record.id === "auto-reader");
  equal(reader?.version, "0.1.0");
  equal(reader?.os, "windows");
  equal(reader?.arch, "x86_64");
  equal(reader?.bytes, 33317641);
  equal(reader?.sha256, "abace4d08680e088eae6edc1410d452ac93c8ac84053168616ee56847b21bce9");
  const storeArm = current.artifacts.find((record) => record.id === "auto-store" && record.os === "linux" && record.arch === "aarch64");
  equal(storeArm?.version, "0.1.1");
  equal(storeArm?.bytes, 7447224);
  equal(storeArm?.sha256, "d44d24fe1c3254fa489a9cfb781e33856fc6d77ff4545cb3ed81ae65821d7996");
  const storeLinuxX64 = current.artifacts.find((record) => record.id === "auto-store" && record.os === "linux" && record.arch === "x86_64");
  equal(storeLinuxX64?.version, "0.1.1");
  equal(storeLinuxX64?.bytes, 7449748);
  equal(storeLinuxX64?.sha256, "d1328ca792d1e81b24f9ed7d4afc165ebe5f5e602cd5e14b6d610ac2b8355146");
  const storeWin = current.artifacts.find((record) => record.id === "auto-store" && record.os === "windows" && record.arch === "x86_64");
  equal(storeWin?.version, "0.1.1");
  equal(storeWin?.bytes, 7288462);
  equal(storeWin?.sha256, "492500fc577f3eb1470c1db4eaef2c9516461b8384f158a792aeafb4032d6a52");
  const jadeArm = current.artifacts.find((record) => record.id === "auto-jade" && record.os === "linux" && record.arch === "aarch64");
  equal(jadeArm?.version, "0.6.1");
  equal(jadeArm?.bytes, 10581005);
  equal(jadeArm?.sha256, "ce51c82cc6e4edd580b713dfdd27c2a31dded2ed7489069978ffeb9d5d4784d3");
  const jadeWin = current.artifacts.find((record) => record.id === "auto-jade" && record.os === "windows" && record.arch === "x86_64");
  equal(jadeWin?.version, "0.6.1");
  equal(jadeWin?.bytes, 10860496);
  equal(jadeWin?.sha256, "c1fc4f4c8036f86c0df178f42add2d932f5128aab085ff2492f5fe8fda68238c");
  const calArm = current.artifacts.find((record) => record.id === "auto-calendar" && record.os === "linux" && record.arch === "aarch64");
  equal(calArm?.version, "0.5.1");
  equal(calArm?.bytes, 7543928);
  equal(calArm?.sha256, "95a7b7a5e7fb62b713c160d0c824cc3d8dd741363251e48bacdc6bf9e431248d");
  const calWin = current.artifacts.find((record) => record.id === "auto-calendar" && record.os === "windows" && record.arch === "x86_64");
  equal(calWin?.version, "0.5.1");
  equal(calWin?.bytes, 7694027);
  equal(calWin?.sha256, "d295ef4f495ceae4a2529d4e1b3e4a0e7cc034505faf944c4d18e888b692f30a");
  const calcArm = current.artifacts.find((record) => record.id === "auto-calc" && record.os === "linux" && record.arch === "aarch64");
  equal(calcArm?.version, "2.1.0");
  equal(calcArm?.bytes, 894326);
  equal(calcArm?.sha256, "fbb150c5e5ee4a9b06ee4d01c5be44b82e80492efc2575575acf731dcfb59aba");
  const calcWin = current.artifacts.find((record) => record.id === "auto-calc" && record.os === "windows" && record.arch === "x86_64");
  equal(calcWin?.version, "2.1.0");
  equal(calcWin?.bytes, 825465);
  equal(calcWin?.sha256, "ed58f71a87885cf69355d69376e176dd1531b044cc3504cc472597f4a775ade2");
  equal(current.artifacts.length, 22);
});
