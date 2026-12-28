import assert from "node:assert/strict";

export default function testInstalled(_consumer, run, version) {
  assert.equal(run("workspace-kit", "--version"), version);
}
