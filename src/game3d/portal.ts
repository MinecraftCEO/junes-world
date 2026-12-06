/**
 * Dungeon Starter 3D - dungeon portals.
 *
 * A portal is the only way to change the floor: the end room holds one that
 * leads one floor down, the start room holds one that leads one floor back up
 * plus the (still unbuilt) town portal.
 *
 * The mesh is deliberately cheap: one glowing ring, one additive disc, one flat
 * floor glow and a point light. `update` only touches rotation and the light
 * intensity, so several portals cost almost nothing.
 */
import {
  AdditiveBlending,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  RingGeometry,
  TorusGeometry,
} from 'three';

export type PortalKind = 'next-floor' | 'previous-floor' | 'town';

interface PortalStyle {
  readonly color: number;
  readonly label: string;
}

const STYLES: Readonly<Record<PortalKind, PortalStyle>> = {
  'next-floor': { color: 0x49e0c4, label: 'Next floor' },
  'previous-floor': { color: 0x9a7bff, label: 'Previous floor' },
  town: { color: 0xffc247, label: 'Town' },
};

/** The hero has to stand this close to a portal to use it (world units). */
export const PORTAL_TRIGGER_RADIUS = 0.85;
/** Height of the middle of the ring above the floor. */
const RING_HEIGHT = 1.05;

export interface Portal {
  readonly group: Group;
  readonly kind: PortalKind;
  readonly label: string;
  /** World position of the portal on the floor plane. */
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  /** Only a powered portal can be used. */
  readonly enabled: boolean;
  setEnabled(enabled: boolean): void;
  update(dt: number): void;
}

/** Builds one portal. A disabled portal is dark and cannot be entered. */
export function createPortal(
  kind: PortalKind,
  x: number,
  z: number,
  enabled: boolean,
): Portal {
  const style = STYLES[kind];
  const group = new Group();
  group.name = `portal-${kind}`;
  group.position.set(x, 0, z);

  const stoneMaterial = new MeshStandardMaterial({
    color: 0x2b3038,
    roughness: 0.6,
    metalness: 0.35,
    emissive: style.color,
    emissiveIntensity: 1,
  });

  const glowMaterial = new MeshBasicMaterial({
    color: style.color,
    transparent: true,
    opacity: 0.42,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  });

  const floorGlow = new Mesh(new RingGeometry(0.5, 0.95, 30), glowMaterial.clone());
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = 0.03;
  group.add(floorGlow);

  const frame = new Mesh(new TorusGeometry(0.64, 0.07, 8, 30), stoneMaterial);
  frame.position.y = RING_HEIGHT;
  frame.castShadow = true;
  group.add(frame);

  const disc = new Mesh(new CircleGeometry(0.58, 28), glowMaterial);
  disc.position.y = RING_HEIGHT;
  group.add(disc);

  const light = new PointLight(style.color, 6, 7, 2);
  light.position.y = RING_HEIGHT;
  group.add(light);

  let powered = enabled;
  let elapsed = 0;

  const applyPower = (): void => {
    stoneMaterial.emissiveIntensity = powered ? 1.1 : 0.06;
    stoneMaterial.color.set(powered ? 0x2b3038 : 0x1d2128);
    (disc.material as MeshBasicMaterial).opacity = powered ? 0.42 : 0.06;
    (floorGlow.material as MeshBasicMaterial).opacity = powered ? 0.3 : 0.05;
    light.intensity = powered ? 6 : 0;
    disc.visible = true;
  };
  applyPower();

  const update = (dt: number): void => {
    if (!powered) {
      return;
    }
    elapsed += dt;
    disc.rotation.z += dt * 0.55;
    disc.material.opacity = 0.3 + Math.sin(elapsed * 2.2) * 0.1;
    light.intensity = 5.2 + Math.sin(elapsed * 2.2) * 1.4;
  };

  return {
    group,
    kind,
    label: style.label,
    x,
    z,
    radius: PORTAL_TRIGGER_RADIUS,
    get enabled() {
      return powered;
    },
    setEnabled(next: boolean) {
      if (next === powered) {
        return;
      }
      powered = next;
      applyPower();
    },
    update,
  };
}
