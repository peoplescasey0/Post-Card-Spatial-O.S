import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const workspaceDir = "G:\\micro-host\\workspace-prototype";

const source = fs.readFileSync(path.join(workspaceDir, "src", "world-model.ts"), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("Vector3 basic operations", () => {
  const v1 = new module.Vector3(1, 2, 3);
  const v2 = new module.Vector3(4, 5, 6);
  assert.equal(v1.add(v2).x, 5);
  assert.equal(v1.sub(v2).x, -3);
  assert.equal(v1.mul(2).x, 2);
  const zero = new module.Vector3(0, 0, 0);
  assert.equal(zero.normalize().x, 0);
  const n = new module.Vector3(1, 2, 3).normalize();
  assert.ok(n.length() > 0 && Math.abs(n.length() - 1) < 0.001);
});

test("Vector3 clone", () => {
  const v = new module.Vector3(1, 2, 3);
  assert.deepStrictEqual(v.clone(), v);
});

test("Vector3 zero", () => {
  assert.equal(new module.Vector3.zero().x, 0);
});

test("Quaternion normalize", () => {
  const q = new module.Quaternion(1, 0, 0, 0);
  assert.equal(q.normalize().x, 1);
});

test("Quaternion applyToVector", () => {
  const b = new module.Quaternion(0, 0, 0, 1);
  const vec = new module.Vector3(1, 0, 0);
  const result = b.applyToVector(vec);
  assert.equal(result.x, 1);
});

test("makeIdentityTransform", () => {
  const t = module.makeIdentityTransform();
  assert.equal(t.position.x, 0);
  assert.equal(t.scale.x, 1);
});

test("makeTranslationTransform", () => {
  const pos = new module.Vector3(10, 20, 30);
  const t = module.makeTranslationTransform(pos);
  assert.equal(t.position.x, 10);
});

test("makeRotationTransform", () => {
  const rot = new module.Quaternion(0, 0, 0, 1);
  const t = module.makeRotationTransform(rot);
  assert.equal(t.rotation.x, 0);
});

test("makeScaleTransform", () => {
  const scale = new module.Vector3(2, 3, 4);
  const t = module.makeScaleTransform(scale);
  assert.equal(t.scale.x, 2);
});

test("lerpVector3", () => {
  const a = new module.Vector3(0, 0, 0);
  const b = new module.Vector3(10, 10, 10);
  const l = module.lerpVector3(a, b, 0.5);
  assert.equal(l.x, 5);
});

test("slerpQuaternion", () => {
  const a = new module.Quaternion(0, 0, 0, 1);
  const b = new module.Quaternion(0, 0, 0, 1);
  const s = module.slerpQuaternion(a, b, 0.5);
  assert.equal(s.w, 1);
});

test("makeCardPose", () => {
  const pose = module.makeCardPose(
    new module.Vector3(1, 2, 3),
    new module.Quaternion(0, 0, 0, 1),
    new module.Vector3(1, 1, 1),
    new module.Quaternion(0, 0, 0, 1)
  );
  assert.equal(pose.position.x, 1);
  assert.equal(pose.scale.x, 1);
});

test("Vector3 dot and cross", () => {
  const v1 = new module.Vector3(1, 2, 3);
  const v2 = new module.Vector3(4, 5, 6);
  assert.equal(v1.dot(v2), 32);
  const c = v1.cross(v2);
  assert.equal(c.x, -10);
  assert.equal(c.y, 6);
  assert.equal(c.z, -3);
});

test("Quaternion fromEuler", () => {
  const q = module.Quaternion.fromEuler(Math.PI / 2, Math.PI / 2, Math.PI / 2);
  assert.ok(Math.abs(q.x) < 0.01 && Math.abs(q.y) < 0.01 && Math.abs(q.z) < 0.01 && Math.abs(q.w - 1) < 0.01);
});