/**
 * builder.js — 道具框架：把纯数据道具描述符构建为 THREE 对象
 *
 * 契约：
 *   buildProps(world, descriptors, register)
 *   - world:        THREE.Group（加入目标）
 *   - descriptors:  道具描述符数组（见 js/3d/props/<envId>.js）
 *   - register(res):登记 geometry/material 等可 dispose 资源
 *   单个描述符出错 try/catch 跳过不抛错；返回创建的对象数组。
 *
 * 坐标约定：
 *   - box / cyl：pos 为【底部中心】，几何体做 y + h/2 偏移
 *   - plane / glow / ring / light：pos 为【中心】
 */

import * as THREE from '../three.module.js';

/**
 * 从描述符创建标准材质（除 glow 外的网格均用 MeshStandardMaterial）
 */
function makeStandardMaterial(d, register) {
  const mat = new THREE.MeshStandardMaterial({
    color: d.color ?? 0x1a1526,
    roughness: d.rough ?? 0.85,
    metalness: d.metal ?? 0.1,
    emissive: d.emissive ?? 0x000000,
    emissiveIntensity: d.ei ?? 1,
    transparent: d.opacity != null && d.opacity < 1,
    opacity: d.opacity ?? 1,
  });
  register(mat);
  return mat;
}

/**
 * 构建单个 box 描述符。pos 为底部中心。
 */
function buildBox(d, register) {
  const [w, h, depth] = d.size ?? [1, 1, 1];
  const geo = new THREE.BoxGeometry(w, h, depth);
  register(geo);
  const mesh = new THREE.Mesh(geo, makeStandardMaterial(d, register));
  mesh.position.set(d.pos[0], d.pos[1] + h / 2, d.pos[2]);
  return mesh;
}

/**
 * 构建单个 cyl 描述符。pos 为底部中心。
 */
function buildCylinder(d, register) {
  const rt = d.rt ?? 0.5;
  const rb = d.rb ?? 0.5;
  const h = d.h ?? 1;
  const seg = d.seg ?? 24;
  const geo = new THREE.CylinderGeometry(rt, rb, h, seg);
  register(geo);
  const mesh = new THREE.Mesh(geo, makeStandardMaterial(d, register));
  mesh.position.set(d.pos[0], d.pos[1] + h / 2, d.pos[2]);
  return mesh;
}

/**
 * 构建单个 plane 描述符。pos 为中心。
 */
function buildPlane(d, register) {
  const [w, h] = d.size ?? [1, 1];
  const geo = new THREE.PlaneGeometry(w, h);
  register(geo);
  const mat = makeStandardMaterial(d, register);
  if (d.double) mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(d.pos[0], d.pos[1], d.pos[2]);
  return mesh;
}

/**
 * 构建单个 glow 描述符（additive 发光片）。pos 为中心。
 */
function buildGlow(d, register) {
  const [w, h] = d.size ?? [1, 1];
  const geo = new THREE.PlaneGeometry(w, h);
  register(geo);
  const mat = new THREE.MeshBasicMaterial({
    color: d.color ?? 0x8b7fd4,
    transparent: true,
    opacity: d.opacity ?? 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  register(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(d.pos[0], d.pos[1], d.pos[2]);
  return mesh;
}

/**
 * 构建单个 ring 描述符（torus）。pos 为中心。
 */
function buildRing(d, register) {
  const r = d.r ?? 1;
  const tube = d.tube ?? 0.03;
  const geo = new THREE.TorusGeometry(r, tube, 8, 32);
  register(geo);
  const mesh = new THREE.Mesh(geo, makeStandardMaterial(d, register));
  mesh.position.set(d.pos[0], d.pos[1], d.pos[2]);
  return mesh;
}

/**
 * 构建单个 light 描述符（点光源）。pos 即位置。
 */
function buildLight(d, register) {
  const light = new THREE.PointLight(
    d.color ?? 0x8b7fd4,
    d.intensity ?? 1,
    d.dist ?? 10,
    1.8, // decay
  );
  light.position.set(d.pos[0], d.pos[1], d.pos[2]);
  return light;
}

const BUILDERS = {
  box: buildBox,
  cyl: buildCylinder,
  plane: buildPlane,
  glow: buildGlow,
  ring: buildRing,
  light: buildLight,
};

/**
 * 把描述符数组逐个构建并加入 world。
 * @param {THREE.Object3D} world
 * @param {Array} descriptors
 * @param {(res: {dispose?: Function}) => void} register
 * @returns {THREE.Object3D[]} 成功创建的对象数组
 */
export function buildProps(world, descriptors, register) {
  const created = [];
  if (!Array.isArray(descriptors)) return created;
  for (const d of descriptors) {
    try {
      const fn = BUILDERS[d && d.t];
      if (!fn) continue;
      const obj = fn(d, register);
      if (!obj) continue;
      if (d.rot && obj.rotation) {
        obj.rotation.set(d.rot[0] ?? 0, d.rot[1] ?? 0, d.rot[2] ?? 0);
      }
      world.add(obj);
      created.push(obj);
    } catch (err) {
      // 单个描述符出错：跳过，不中断其余道具
      console.warn('[props/builder] 描述符构建失败，已跳过:', d, err);
    }
  }
  return created;
}
