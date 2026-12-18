import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Point2D } from '../types/stress';
import { getPublicAssetUrl } from '../utils/assetUrl';
import type { DemoSceneState } from './demoScenario';

export type DemoAvatarId = 'male' | 'female';

const AVATAR_URLS: Record<DemoAvatarId, string> = {
  male: getPublicAssetUrl('models/Business_Male_01.mid.glb'),
  female: getPublicAssetUrl('models/Business_Female_01.mid.glb'),
};

export interface ProjectedDemoLandmarks {
  faceBox: { minX: number; minY: number; maxX: number; maxY: number };
  foreheadAnchor: Point2D;
  poseLandmarks: Point2D[];
  handLandmarks: Point2D[][];
}

const WORLD_X = new THREE.Vector3(1, 0, 0);
const WORLD_Y = new THREE.Vector3(0, 1, 0);
const WORLD_Z = new THREE.Vector3(0, 0, 1);

function rotateBoneWorldAxis(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angleRad: number): void {
  if (!bone || !bone.parent || Math.abs(angleRad) < 1e-4) return;
  bone.parent.updateMatrixWorld(true);
  const parentWorldQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQ);

  const boneWorldQ = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWorldQ);

  const worldRot = new THREE.Quaternion().setFromAxisAngle(axis, angleRad);
  const newWorldQ = worldRot.multiply(boneWorldQ);

  bone.quaternion.copy(parentWorldQ.invert().multiply(newWorldQ));
  bone.updateMatrixWorld(true);
}

function aimBone(
  parentBone: THREE.Object3D | undefined,
  childBone: THREE.Object3D | undefined,
  targetWorldPos: THREE.Vector3
): void {
  if (!parentBone || !childBone || !parentBone.parent) return;
  parentBone.parent.updateMatrixWorld(true);

  const pWorld = new THREE.Vector3();
  const cWorld = new THREE.Vector3();
  parentBone.getWorldPosition(pWorld);
  childBone.getWorldPosition(cWorld);

  const currDir = cWorld.sub(pWorld);
  const desiredDir = targetWorldPos.clone().sub(pWorld);
  if (currDir.lengthSq() < 1e-6 || desiredDir.lengthSq() < 1e-6) return;

  currDir.normalize();
  desiredDir.normalize();

  const deltaWorldQ = new THREE.Quaternion().setFromUnitVectors(currDir, desiredDir);
  const boneWorldQ = new THREE.Quaternion();
  parentBone.getWorldQuaternion(boneWorldQ);

  const parentWorldQ = new THREE.Quaternion();
  parentBone.parent.getWorldQuaternion(parentWorldQ);

  const newWorldQ = deltaWorldQ.multiply(boneWorldQ);
  parentBone.quaternion.copy(parentWorldQ.invert().multiply(newWorldQ));
  parentBone.updateMatrixWorld(true);
}

function solveElbow(
  shoulder: THREE.Vector3,
  wrist: THREE.Vector3,
  upperLen: number,
  lowerLen: number,
  side: -1 | 1, // +1 = avatar's left (+X), -1 = avatar's right (-X)
  raise = 0
): THREE.Vector3 {
  const toWrist = new THREE.Vector3().subVectors(wrist, shoulder);
  const dist = Math.min(upperLen + lowerLen - 0.01, Math.max(0.08, toWrist.length()));
  const dir = toWrist.clone().normalize();

  const cosAngle = Math.max(
    -1,
    Math.min(1, (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist))
  );
  const bendAngle = Math.acos(cosAngle);

  // At rest, elbow hangs slightly down & back; when raising hand to head, elbow swings forward (+Z)
  const restPole = new THREE.Vector3(side * 0.65, -0.58, -0.42).normalize();
  const raisedPole = new THREE.Vector3(side * 0.45, -0.05, 0.9).normalize();
  const outward = restPole.lerp(raisedPole, Math.max(0, Math.min(1, raise))).normalize();

  const ortho = outward.clone().addScaledVector(dir, -outward.dot(dir)).normalize();

  return shoulder
    .clone()
    .addScaledVector(dir, Math.cos(bendAngle) * upperLen)
    .addScaledVector(ortho, Math.sin(bendAngle) * upperLen);
}

function setMorph(
  meshes: THREE.Mesh[],
  targetName: string,
  value: number
): void {
  const clamped = Math.max(0, Math.min(1, value));
  for (const mesh of meshes) {
    const idx = mesh.morphTargetDictionary?.[targetName];
    if (idx !== undefined && mesh.morphTargetInfluences) {
      mesh.morphTargetInfluences[idx] = clamped;
    }
  }
}

/**
 * Loads a real MIT-licensed sculpted 3D office human GLB avatar (Microsoft Rocketbox)
 * with 52 ARKit facial morph targets and full humanoid + finger skeleton.
 */
export class Demo3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private canvas: HTMLCanvasElement;

  private avatarRoot: THREE.Object3D | null = null;
  private bones: Record<string, THREE.Object3D> = {};
  private restPose: Map<string, THREE.Quaternion> = new Map();
  private morphMeshes: THREE.Mesh[] = [];
  private skinnedMeshes: THREE.SkinnedMesh[] = [];
  private loading = false;
  private disposed = false;
  private loadGeneration = 0;

  constructor(width = 960, height = 540) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090b10);
    this.scene.fog = new THREE.Fog(0x090b10, 2.4, 5.5);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 15);
    this.camera.position.set(0, 1.40, 1.76);
    this.camera.lookAt(0, 1.18, 0.10);

    // Three-point studio + monitor lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.75);
    keyLight.position.set(-1.1, 2.3, 1.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
    rimLight.position.set(1.4, 1.9, -1.2);
    this.scene.add(rimLight);

    const screenLight = new THREE.PointLight(0xbae6fd, 1.35, 2.2);
    screenLight.position.set(0.24, 1.14, 0.62);
    this.scene.add(screenLight);

    this.buildWorkstationEnvironment();
  }

  private buildWorkstationEnvironment(): void {
    // Sleek matte dark-frost office desk (y = 0.92 surface)
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0x11151d,
      roughness: 0.68,
      metalness: 0.2,
    });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.045, 0.95), deskMat);
    desk.position.set(0, 0.895, 0.42);
    desk.receiveShadow = true;
    this.scene.add(desk);

    const deskTrim = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.008, 0.01),
      new THREE.MeshBasicMaterial({ color: 0x334155 })
    );
    deskTrim.position.set(0, 0.918, 0.895);
    this.scene.add(deskTrim);

    // Slim ergonomic keyboard & trackpad on desk
    const kb = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.01, 0.13),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 })
    );
    kb.position.set(0, 0.923, 0.36);
    this.scene.add(kb);

    // Angled translucent widescreen display at front-right (doesn't occlude hands/face)
    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(0.42, 0.92, 0.56);
    monitorGroup.rotation.y = -0.45;

    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 })
    );
    stand.position.set(0, 0.06, 0.06);
    monitorGroup.add(stand);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.24, 0.012),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.6,
        roughness: 0.3,
        transparent: true,
        opacity: 0.72,
      })
    );
    frame.position.set(0, 0.16, 0.05);
    monitorGroup.add(frame);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.39, 0.21),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );
    screen.position.set(0, 0.16, 0.043);
    monitorGroup.add(screen);
    this.scene.add(monitorGroup);

    // Minimalist ergonomic office chair backrest behind avatar
    const chairMat = new THREE.MeshStandardMaterial({
      color: 0x161b26,
      roughness: 0.75,
      metalness: 0.18,
    });
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.045), chairMat);
    backrest.position.set(0, 1.06, -0.2);
    backrest.rotation.x = -0.08;
    this.scene.add(backrest);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.045), chairMat);
    headrest.position.set(0, 1.38, -0.19);
    this.scene.add(headrest);
  }

  public async loadAvatar(avatarId: DemoAvatarId = 'male'): Promise<void> {
    const gen = ++this.loadGeneration;
    this.loading = true;

    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    const gltf = await loader.loadAsync(AVATAR_URLS[avatarId]);
    if (this.disposed || gen !== this.loadGeneration) return;

    if (this.avatarRoot) {
      this.scene.remove(this.avatarRoot);
    }

    const root = gltf.scene;
    // Lower slightly so seated pelvis sits comfortably behind the y = 0.92 desk
    root.position.set(0, -0.18, 0);

    this.bones = {};
    this.restPose.clear();
    this.morphMeshes = [];
    this.skinnedMeshes = [];

    const registerBone = (obj: THREE.Object3D) => {
      if (!obj.name) return;
      this.bones[obj.name] = obj;
      // GLTFLoader sanitizes spaces to underscores; keep space-separated aliases working too
      this.bones[obj.name.replace(/_/g, ' ')] = obj;
      if (!this.restPose.has(obj.name)) {
        this.restPose.set(obj.name, obj.quaternion.clone());
      }
    };

    root.traverse((obj) => {
      registerBone(obj);
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = obj as THREE.SkinnedMesh;
        this.skinnedMeshes.push(sm);
        for (const b of sm.skeleton.bones) {
          registerBone(b);
        }
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          this.morphMeshes.push(mesh);
        }
      }
    });

    this.avatarRoot = root;
    this.scene.add(root);
    this.loading = false;
  }

  public isLoading(): boolean {
    return this.loading || !this.avatarRoot;
  }

  private resetToRestPose(): void {
    for (const [name, q] of this.restPose.entries()) {
      const bone = this.bones[name];
      if (bone) bone.quaternion.copy(q);
    }
    this.avatarRoot?.updateMatrixWorld(true);
  }

  private projectWorld(worldPos: THREE.Vector3): Point2D {
    const v = worldPos.clone().project(this.camera);
    return {
      x: (v.x + 1) * 0.5,
      y: (1 - v.y) * 0.5,
      visibility: 1,
    };
  }

  private projectBone(name: string, offset?: THREE.Vector3): Point2D {
    const b = this.bones[name];
    if (!b) return { x: 0.5, y: 0.5, visibility: 0 };
    const v = new THREE.Vector3();
    b.getWorldPosition(v);
    if (offset) v.add(offset);
    return this.projectWorld(v);
  }

  private getBoneWorld(name: string): THREE.Vector3 {
    const v = new THREE.Vector3();
    this.bones[name]?.getWorldPosition(v);
    return v;
  }

  public render(
    sceneState: DemoSceneState,
    width: number,
    height: number
  ): { canvas: HTMLCanvasElement; projected: ProjectedDemoLandmarks | null } | null {
    if (this.disposed) return null;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    // Gentle 3D camera parallax
    this.camera.position.x = Math.sin(sceneState.cycleSec * 0.32) * 0.06;
    this.camera.position.y = 1.40 + Math.cos(sceneState.cycleSec * 0.25) * 0.015;
    this.camera.lookAt(0, 1.18, 0.10);

    if (!this.avatarRoot) {
      this.renderer.render(this.scene, this.camera);
      return { canvas: this.canvas, projected: null };
    }

    // 1. Reset skeleton & lean root slightly forward onto desk during deep slump
    this.avatarRoot.position.set(
      0,
      -0.18 - sceneState.slumpAmount * 0.05,
      sceneState.slumpAmount * 0.11
    );
    this.resetToRestPose();

    // Seat legs cleanly in chair
    rotateBoneWorldAxis(this.bones['Bip01 L Thigh'], WORLD_X, -1.42);
    rotateBoneWorldAxis(this.bones['Bip01 R Thigh'], WORLD_X, -1.42);
    rotateBoneWorldAxis(this.bones['Bip01 L Calf'], WORLD_X, 1.42);
    rotateBoneWorldAxis(this.bones['Bip01 R Calf'], WORLD_X, 1.42);

    // 2. Spine, Shoulder Shrug, Recline, Neck & Head Articulation
    const hunchRad = sceneState.hunchAmount * 0.22;
    const slumpRad = sceneState.slumpAmount * 0.92;
    const reclineRad = -sceneState.reclineAmount * 0.09;
    const totalTorsoPitch = hunchRad + slumpRad + reclineRad;
    const yawRad = (sceneState.yawDeg * Math.PI) / 180;
    const headPitchRad = (sceneState.pitchDeg * Math.PI) / 180;
    const headRollRad = (sceneState.rollDeg * Math.PI) / 180;

    rotateBoneWorldAxis(this.bones['Bip01 Spine1'], WORLD_X, totalTorsoPitch * 0.52);
    rotateBoneWorldAxis(this.bones['Bip01 Spine2'], WORLD_X, totalTorsoPitch * 0.48);
    rotateBoneWorldAxis(this.bones['Bip01 Spine2'], WORLD_Y, yawRad * 0.24);

    // Shoulder tension shrug + natural clavicle lift when arms reach toward neck/temple/head
    const rightLiftAmount = Math.min(
      1,
      sceneState.rightHandRaise + sceneState.neckRubAmount * 0.8 + sceneState.templeRubAmount
    );
    const leftShrug = sceneState.shoulderTension * 0.18 + sceneState.leftHandRaise * 0.14;
    const rightShrug = sceneState.shoulderTension * 0.18 + rightLiftAmount * 0.14;
    rotateBoneWorldAxis(this.bones['Bip01 L Clavicle'], WORLD_Z, leftShrug);
    rotateBoneWorldAxis(this.bones['Bip01 R Clavicle'], WORLD_Z, -rightShrug);

    // Neck & Head orientation
    rotateBoneWorldAxis(this.bones['Bip01 Neck'], WORLD_X, headPitchRad * 0.45);
    rotateBoneWorldAxis(this.bones['Bip01 Neck'], WORLD_Y, yawRad * 0.45);
    rotateBoneWorldAxis(this.bones['Bip01 Neck'], WORLD_Z, -headRollRad * 0.45);

    rotateBoneWorldAxis(this.bones['Bip01 Head'], WORLD_X, headPitchRad * 0.55);
    rotateBoneWorldAxis(this.bones['Bip01 Head'], WORLD_Y, yawRad * 0.55);
    rotateBoneWorldAxis(this.bones['Bip01 Head'], WORLD_Z, -headRollRad * 0.55);

    // 3. Apply 52 ARKit Facial Morph Targets (real facial expressions!)
    const brow = sceneState.browTension;
    const mouth = sceneState.mouthTension;
    const blink = sceneState.eyeClosure;
    const yawn = sceneState.yawnAmount;

    setMorph(this.morphMeshes, 'AK_01_BrowDownLeft', brow * 0.85);
    setMorph(this.morphMeshes, 'AK_02_BrowDownRight', brow * 0.85);
    setMorph(this.morphMeshes, 'AK_03_BrowInnerUp', brow * 0.35);
    setMorph(this.morphMeshes, 'AK_09_EyeBlinkLeft', blink);
    setMorph(this.morphMeshes, 'AK_10_EyeBlinkRight', blink);
    setMorph(this.morphMeshes, 'AK_19_EyeSquintLeft', Math.max(blink * 0.35, brow * 0.25, sceneState.eyeSquint));
    setMorph(this.morphMeshes, 'AK_20_EyeSquintRight', Math.max(blink * 0.35, brow * 0.25, sceneState.eyeSquint));
    setMorph(this.morphMeshes, 'AK_25_JawOpen', yawn * 0.85);
    setMorph(this.morphMeshes, 'AK_30_MouthFrownLeft', mouth * 0.78);
    setMorph(this.morphMeshes, 'AK_31_MouthFrownRight', mouth * 0.78);
    setMorph(this.morphMeshes, 'AK_36_MouthPressLeft', mouth * 0.65);
    setMorph(this.morphMeshes, 'AK_37_MouthPressRight', mouth * 0.65);

    // 4. Solve 2-Bone Arm IK & Hand/Finger Poses
    const headPos = this.getBoneWorld('Bip01 Head');
    const neckPos = this.getBoneWorld('Bip01 Neck');
    const nosePos = this.getBoneWorld('Bip01 MNose');
    const browCenterPos = this.getBoneWorld('Bip01 MMiddleEyebrow');
    const foreheadWorld = browCenterPos
      .clone()
      .add(new THREE.Vector3(0, 0.048, 0.015));

    // Anchored desk wrists (completely stationary on desk during calm & finger-drumming)
    const lRestWrist = new THREE.Vector3(0.16, 0.945, 0.34);
    const rRestWrist = new THREE.Vector3(-0.16, 0.945, 0.34);

    const headRightDir = new THREE.Vector3()
      .subVectors(this.getBoneWorld('Bip01 RCheek'), this.getBoneWorld('Bip01 LCheek'))
      .normalize();
    const headUpDir = new THREE.Vector3()
      .subVectors(foreheadWorld, nosePos)
      .normalize();

    // Neck-rub target (side/back of neck with subtle massage wave)
    const neckWaveY = Math.sin(sceneState.cycleSec * 4.4) * 0.014 * sceneState.neckRubAmount;
    const neckWaveZ = Math.cos(sceneState.cycleSec * 4.4) * 0.01 * sceneState.neckRubAmount;
    const neckTargetWrist = neckPos
      .clone()
      .addScaledVector(headRightDir, 0.095)
      .add(new THREE.Vector3(0, -0.025 + neckWaveY, -0.015 + neckWaveZ));

    // Temple massage target (right temple with slow circular rub)
    const templeCircleX = Math.cos(sceneState.cycleSec * 3.6) * 0.01 * sceneState.templeRubAmount;
    const templeCircleY = Math.sin(sceneState.cycleSec * 3.6) * 0.01 * sceneState.templeRubAmount;
    const templeTargetWrist = foreheadWorld
      .clone()
      .addScaledVector(headRightDir, 0.092 + templeCircleX)
      .addScaledVector(headUpDir, -0.068 + templeCircleY)
      .add(new THREE.Vector3(0, 0, 0.026));

    // Forehead / head-in-hands targets
    const rTargetWrist = foreheadWorld
      .clone()
      .addScaledVector(headRightDir, 0.068)
      .addScaledVector(headUpDir, -0.072)
      .add(new THREE.Vector3(0, 0, 0.048));

    const lTargetWrist = foreheadWorld
      .clone()
      .addScaledVector(headRightDir, -0.068)
      .addScaledVector(headUpDir, -0.072)
      .add(new THREE.Vector3(0, 0, 0.048));

    const lWristTarget = lRestWrist.clone().lerp(lTargetWrist, sceneState.leftHandRaise);

    // Blend right wrist cleanly across desk -> neck rub -> temple rub -> forehead
    const rWristTarget = rRestWrist.clone();
    const rubSum = sceneState.neckRubAmount + sceneState.templeRubAmount;
    if (rubSum > 0.01) {
      const rubBlend = Math.min(1, rubSum);
      const combinedRub = neckTargetWrist
        .clone()
        .multiplyScalar(sceneState.neckRubAmount / rubSum)
        .addScaledVector(templeTargetWrist, sceneState.templeRubAmount / rubSum);
      rWristTarget.lerp(combinedRub, rubBlend);
    }
    rWristTarget.lerp(rTargetWrist, sceneState.rightHandRaise);

    const solveSideArm = (
      sideLabel: 'L' | 'R',
      sideSign: 1 | -1,
      wristTarget: THREE.Vector3,
      raise: number,
      aimTarget: THREE.Vector3 | null
    ) => {
      const upper = this.bones[`Bip01 ${sideLabel} UpperArm`];
      const fore = this.bones[`Bip01 ${sideLabel} Forearm`];
      const hand = this.bones[`Bip01 ${sideLabel} Hand`];
      const midBase = this.bones[`Bip01 ${sideLabel} Finger2`];
      if (!upper || !fore || !hand) return;

      const shPos = new THREE.Vector3();
      const elPos = new THREE.Vector3();
      const wrPos = new THREE.Vector3();
      upper.getWorldPosition(shPos);
      fore.getWorldPosition(elPos);
      hand.getWorldPosition(wrPos);

      const upperLen = Math.max(0.2, shPos.distanceTo(elPos));
      const lowerLen = Math.max(0.2, elPos.distanceTo(wrPos));
      const maxReach = (upperLen + lowerLen) * 0.96;
      const toTarget = wristTarget.clone().sub(shPos);
      if (toTarget.length() > maxReach) {
        wristTarget.copy(shPos).addScaledVector(toTarget.normalize(), maxReach);
      }

      const elbowTarget = solveElbow(shPos, wristTarget, upperLen, lowerLen, sideSign, raise);

      aimBone(upper, fore, elbowTarget);
      aimBone(fore, hand, wristTarget);

      if (midBase) {
        const restAim = wristTarget.clone().add(new THREE.Vector3(-sideSign * 0.02, -0.012, 0.1));
        const targetAim = aimTarget ?? foreheadWorld.clone().addScaledVector(headRightDir, -sideSign * 0.035);
        const finalAim = restAim.lerp(targetAim, raise);
        aimBone(hand, midBase, finalAim);
      }

      // Natural finger curl + anchored sequential desk finger-drumming wave
      for (let fIdx = 0; fIdx <= 4; fIdx++) {
        const drumWave =
          sceneState.fingerDrumAmount > 0.05 && raise < 0.15
            ? Math.max(0, Math.sin(sceneState.cycleSec * 9.5 - fIdx * 0.9)) *
              0.45 *
              sceneState.fingerDrumAmount
            : 0;
        const curl = 0.28 + raise * 0.36 + drumWave;
        for (const suffix of ['', '1', '2']) {
          const fb = this.bones[`Bip01 ${sideLabel} Finger${fIdx}${suffix}`];
          if (fb) fb.rotation.z += curl * 0.42;
        }
      }
    };

    const rightAimPoint =
      sceneState.neckRubAmount > sceneState.templeRubAmount && sceneState.rightHandRaise < 0.3
        ? neckPos.clone().add(new THREE.Vector3(0, 0.05, -0.04))
        : sceneState.templeRubAmount > 0.2 && sceneState.rightHandRaise < 0.3
          ? foreheadWorld.clone().addScaledVector(headRightDir, 0.068).add(new THREE.Vector3(0, 0, -0.01))
          : null;

    solveSideArm('L', 1, lWristTarget, sceneState.leftHandRaise, null);
    solveSideArm('R', -1, rWristTarget, rightLiftAmount, rightAimPoint);

    this.avatarRoot.updateMatrixWorld(true);
    for (const sm of this.skinnedMeshes) {
      sm.skeleton.update();
    }

    this.renderer.render(this.scene, this.camera);

    // 5. Project 3D skeleton landmarks to 2D overlay space
    const headPts = [
      this.projectBone('Bip01 Head', new THREE.Vector3(0, 0.14, 0.02)),
      this.projectBone('Bip01 MJaw', new THREE.Vector3(0, -0.04, 0.04)),
      this.projectBone('Bip01 LCheek', new THREE.Vector3(0.05, 0, 0)),
      this.projectBone('Bip01 RCheek', new THREE.Vector3(-0.05, 0, 0)),
      this.projectBone('Bip01 MNose'),
    ];
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (const p of headPts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }

    const poseLandmarks: Point2D[] = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.9,
      visibility: 1,
    }));
    poseLandmarks[0] = this.projectBone('Bip01 MNose');
    poseLandmarks[7] = this.projectBone('Bip01 RCheek');
    poseLandmarks[8] = this.projectBone('Bip01 LCheek');
    poseLandmarks[11] = this.projectBone('Bip01 L UpperArm');
    poseLandmarks[12] = this.projectBone('Bip01 R UpperArm');
    poseLandmarks[13] = this.projectBone('Bip01 L Forearm');
    poseLandmarks[14] = this.projectBone('Bip01 R Forearm');
    poseLandmarks[15] = this.projectBone('Bip01 L Hand');
    poseLandmarks[16] = this.projectBone('Bip01 R Hand');

    const projectBipHand = (side: 'L' | 'R'): Point2D[] => {
      const pts: Point2D[] = [this.projectBone(`Bip01 ${side} Hand`)];
      for (let f = 0; f <= 4; f++) {
        const b0 = this.projectBone(`Bip01 ${side} Finger${f}`);
        const b1 = this.projectBone(`Bip01 ${side} Finger${f}1`);
        const b2 = this.projectBone(`Bip01 ${side} Finger${f}2`);
        // Approximate fingertip slightly beyond distal phalanx
        const tip: Point2D = {
          x: b2.x + (b2.x - b1.x) * 0.75,
          y: b2.y + (b2.y - b1.y) * 0.75,
          visibility: 1,
        };
        pts.push(b0, b1, b2, tip);
      }
      return pts;
    };

    const handLandmarks: Point2D[][] = [];
    if (rightLiftAmount > 0.05 || sceneState.fingerDrumAmount > 0.1) {
      handLandmarks.push(projectBipHand('R'));
    }
    if (sceneState.leftHandRaise > 0.05 || sceneState.fingerDrumAmount > 0.1) {
      handLandmarks.push(projectBipHand('L'));
    }

    // Keep unused headPos warning quiet if needed
    void headPos;

    return {
      canvas: this.canvas,
      projected: {
        faceBox: { minX, minY, maxX, maxY },
        foreheadAnchor: this.projectWorld(foreheadWorld),
        poseLandmarks,
        handLandmarks,
      },
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.renderer.dispose();
  }
}
