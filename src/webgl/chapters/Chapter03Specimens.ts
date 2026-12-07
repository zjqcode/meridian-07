import * as THREE from 'three';
import type { ArtStyleConfig } from '../../styles/themes';
import {
  applyStyleToCosmicBank,
  buildSolarisRingworld,
  createCosmicMaterialBank,
  type CosmicMaterialBank,
  type CosmicMegastructure,
} from '../CosmicMegastructures';
import {
  applyStyleToSculptedBank,
  buildHeliosDyson,
  buildLeviathanArk,
  buildQuantumStargate,
  createSculptedMaterialBank,
  type SculptedMaterialBank,
  type SculptedModelInstance,
} from '../FuturisticShipBuilder';

export class Chapter03Specimens {
  public readonly group = new THREE.Group();
  private readonly stage = new THREE.Group();
  private readonly sculptedBank: SculptedMaterialBank;
  private readonly cosmicBank: CosmicMaterialBank;
  private readonly sculptedModels: (SculptedModelInstance | CosmicMegastructure)[] = [];

  private activeIndex = 0;
  private isExploded = false;
  private explodeFactor = 0;
  private swapScale = 1;

  private isDragging = false;
  private rotVelX = 0;
  private rotVelY = 0;

  constructor() {
    this.group.position.set(0, 0, 0);
    this.group.add(this.stage);

    this.sculptedBank = createSculptedMaterialBank();
    this.cosmicBank = createCosmicMaterialBank();

    this.sculptedModels.push(
      buildLeviathanArk(this.sculptedBank),
      buildHeliosDyson(this.sculptedBank),
      buildSolarisRingworld(this.cosmicBank),
      buildQuantumStargate(this.sculptedBank),
    );

    this.sculptedModels.forEach((m, idx) => {
      m.group.visible = idx === 0;
      m.group.scale.setScalar(0.82);
      this.stage.add(m.group);
    });
  }

  public setStyle(cfg: ArtStyleConfig): void {
    applyStyleToSculptedBank(this.sculptedBank, cfg);
    applyStyleToCosmicBank(this.cosmicBank, cfg);
  }

  public setSpecimen(idx: number): void {
    const next = THREE.MathUtils.clamp(idx, 0, this.sculptedModels.length - 1);
    if (next === this.activeIndex) return;
    this.sculptedModels[this.activeIndex].group.visible = false;
    this.activeIndex = next;
    this.sculptedModels[this.activeIndex].group.visible = true;
    this.swapScale = 0.72;
    this.rotVelY += 0.14;
  }

  public toggleExplode(): boolean {
    this.isExploded = !this.isExploded;
    return this.isExploded;
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
  }

  public rotateByDrag(dx: number, dy: number): void {
    this.rotVelY += dx * 0.0042;
    this.rotVelX += dy * 0.0042;
  }

  public update(time: number, dt: number): void {
    const targetExplode = this.isExploded ? 1 : 0;
    this.explodeFactor = THREE.MathUtils.lerp(
      this.explodeFactor,
      targetExplode,
      1 - Math.exp(-dt * 6.5),
    );

    this.swapScale = THREE.MathUtils.lerp(this.swapScale, 1, 1 - Math.exp(-dt * 8.0));
    this.stage.scale.setScalar(this.swapScale);

    const active = this.sculptedModels[this.activeIndex];
    active.update(time, dt, 0.25);
    for (let i = 0; i < active.parts.length; i++) {
      const p = active.parts[i];
      p.obj.position.copy(p.restPos).addScaledVector(p.explodeOffset, this.explodeFactor);
    }

    if (!this.isDragging) {
      this.stage.rotation.y += dt * 0.2 + this.rotVelY;
      this.stage.rotation.x += this.rotVelX;
    } else {
      this.stage.rotation.y += this.rotVelY;
      this.stage.rotation.x += this.rotVelX;
    }
    this.stage.rotation.x = THREE.MathUtils.clamp(this.stage.rotation.x, -1.1, 1.1);
    this.rotVelX *= 0.88;
    this.rotVelY *= 0.88;

    this.stage.position.y = Math.sin(time * 0.9) * 0.08;
  }
}
