import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/**
 * Shared HDR selective optical bloom pipeline with WebGL2 MSAA.
 * Automatically disables bloom in light-paper Blueprint mode to prevent blowout.
 */
export class BloomPipeline {
  public readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private baseStrength = 0.48;
  private surgeEnergy = 0;
  private isLightMode = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    strength = 0.48,
    threshold = 0.72,
  ) {
    this.baseStrength = strength;
    const dpr = renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        type: THREE.HalfFloatType,
        samples: renderer.capabilities.isWebGL2 ? 4 : 0,
      },
    );

    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);

    this.composer.addPass(new RenderPass(scene, camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      strength,
      0.44,
      threshold,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  public setLightMode(isLight: boolean): void {
    this.isLightMode = isLight;
    if (isLight) {
      this.bloomPass.strength = 0;
    }
  }

  public pulseBloom(amount: number): void {
    this.surgeEnergy = Math.min(1.4, this.surgeEnergy + amount);
  }

  public update(dt: number): void {
    this.surgeEnergy = Math.max(0, this.surgeEnergy - dt * 1.6);
    this.bloomPass.strength = this.isLightMode
      ? 0
      : this.baseStrength + this.surgeEnergy * 0.42;
  }

  public resize(width: number, height: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.bloomPass.resolution.set(width, height);
  }

  public render(): void {
    this.composer.render();
  }

  public dispose(): void {
    this.composer.dispose();
  }
}
