import { Raycaster, Spherical, Vector2, Vector3, type Object3D, type PerspectiveCamera } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { dragTurn, type Shot } from "@/lib/racketView";

const EASE = 5;
const LYING_ROLL = -Math.PI / 2;
const TAP_PX = 5;
const SPIN_SPEED = 1.2;
const POLAR_LIMIT = 0.05;

type Options = {
  onMove: () => void;
  onGrab: () => void;
  onTap: (hit: Object3D | null) => void;
};

export class CameraRig {
  private readonly controls: OrbitControls;
  private readonly spherical = new Spherical();
  private readonly goal = new Spherical();
  private readonly goalTarget = new Vector3();
  private readonly offset = new Vector3();
  private readonly down = new Vector2();
  private readonly last = new Vector2();
  private dragging: number | null = null;
  private lying = false;
  private roll = 0;
  private flying = false;
  private model: Object3D | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly element: HTMLElement,
    private readonly options: Options,
  ) {
    this.controls = new OrbitControls(camera, element);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.minDistance = 0.06;
    this.controls.maxDistance = 4;
    this.controls.autoRotateSpeed = SPIN_SPEED;
    this.controls.addEventListener("change", options.onMove);
    this.controls.addEventListener("start", this.grab);
    element.style.touchAction = "pan-y";
    element.addEventListener("wheel", this.wheel, { capture: true });
    element.addEventListener("pointerdown", this.press, { capture: true });
    element.addEventListener("pointermove", this.drag);
    element.addEventListener("pointerup", this.release);
    element.addEventListener("pointercancel", this.cancel);
  }

  watch(model: Object3D) {
    this.model = model;
  }

  enable(on: boolean) {
    this.controls.enabled = on;
    this.dragging = null;
  }

  spin(on: boolean) {
    this.controls.autoRotate = on;
    this.options.onMove();
  }

  fly({ target, distance, direction }: Shot, lying: boolean, instant: boolean) {
    this.lying = lying;
    this.controls.enableRotate = !lying;
    this.goalTarget.fromArray(target);
    this.goal.setFromVector3(this.offset.fromArray(direction).multiplyScalar(distance));
    this.goal.phi = Math.min(Math.max(this.goal.phi, POLAR_LIMIT), Math.PI - POLAR_LIMIT);
    this.flying = true;
    if (instant) this.step(Infinity);
    this.options.onMove();
  }

  zoom(factor: number) {
    if (!this.flying) {
      this.goalTarget.copy(this.controls.target);
      this.goal.setFromVector3(this.offset.copy(this.camera.position).sub(this.controls.target));
    }
    const { minDistance, maxDistance } = this.controls;
    this.goal.radius = Math.min(Math.max(this.goal.radius * factor, minDistance), maxDistance);
    this.flying = true;
    this.options.onMove();
  }

  step(dt: number) {
    if (this.flying) {
      const k = 1 - Math.exp(-EASE * dt);
      const { target } = this.controls;
      const now = this.spherical.setFromVector3(this.offset.copy(this.camera.position).sub(target));
      const turn = this.goal.theta - now.theta;
      const theta = Math.atan2(Math.sin(turn), Math.cos(turn));
      const roll = (this.lying ? LYING_ROLL : 0) - this.roll;
      const settled =
        Math.abs(roll) < 0.001 &&
        Math.abs(theta) + Math.abs(this.goal.phi - now.phi) < 0.001 &&
        Math.abs(this.goal.radius / now.radius - 1) < 0.001 &&
        target.distanceTo(this.goalTarget) < 0.0002;
      const t = settled ? 1 : k;
      this.roll += roll * t;
      now.theta += theta * t;
      now.phi += (this.goal.phi - now.phi) * t;
      now.radius *= Math.pow(this.goal.radius / now.radius, t);
      target.lerp(this.goalTarget, t);
      this.camera.position.setFromSpherical(now).add(target);
      this.flying = !settled && t < 1;
      if (this.flying) this.options.onMove();
    }
    this.controls.update(Number.isFinite(dt) ? dt : 0);
    this.aim();
  }

  private aim() {
    this.camera.lookAt(this.controls.target);
    this.camera.rotateZ(this.roll);
    this.camera.updateMatrixWorld();
  }

  dispose() {
    this.element.removeEventListener("wheel", this.wheel, { capture: true });
    this.element.removeEventListener("pointerdown", this.press, { capture: true });
    this.element.removeEventListener("pointermove", this.drag);
    this.element.removeEventListener("pointerup", this.release);
    this.element.removeEventListener("pointercancel", this.cancel);
    this.controls.dispose();
  }

  private readonly grab = () => {
    this.flying = false;
    this.options.onGrab();
  };

  private readonly wheel = (e: WheelEvent) => {
    this.controls.enableZoom = e.ctrlKey;
  };

  private readonly press = (e: PointerEvent) => {
    this.controls.enableZoom = true;
    this.down.set(e.clientX, e.clientY);
    this.last.copy(this.down);
    this.dragging = this.controls.enabled && this.lying && e.isPrimary && e.button === 0 ? e.pointerId : null;
    if (this.dragging !== null) this.grab();
  };

  private readonly drag = (e: PointerEvent) => {
    if (e.pointerId !== this.dragging) return;
    const { left, up } = dragTurn(
      e.clientX - this.last.x,
      e.clientY - this.last.y,
      this.element.clientHeight,
      e.pointerType === "touch",
    );
    this.last.set(e.clientX, e.clientY);
    this.controls.rotateLeft(left);
    this.controls.rotateUp(up);
  };

  private readonly cancel = () => {
    this.dragging = null;
  };

  private readonly release = (e: PointerEvent) => {
    this.dragging = null;
    if (!this.model || Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > TAP_PX) return;
    const { left, top, width, height } = this.element.getBoundingClientRect();
    const point = new Vector2(
      ((e.clientX - left) / width) * 2 - 1,
      1 - ((e.clientY - top) / height) * 2,
    );
    this.aim();
    const ray = new Raycaster();
    ray.setFromCamera(point, this.camera);
    this.options.onTap(ray.intersectObject(this.model, true)[0]?.object ?? null);
  };
}
