import './styles/main.css';
import { IntroSequence } from './animations/IntroSequence';
import { SoundEngine } from './audio/SoundEngine';
import { SiteController } from './ui/SiteController';
import { ArtifactGalleryScene } from './webgl/ArtifactGalleryScene';
import { CyberSpiderEyeScene } from './webgl/CyberSpiderEyeScene';
import { HeroScene } from './webgl/HeroScene';
import { OrbitalArchiveScene } from './webgl/OrbitalArchiveScene';
import { ShaderLabScene } from './webgl/ShaderLabScene';

function bootstrap(): void {
  const heroCanvas = document.getElementById('hero-canvas') as HTMLCanvasElement | null;
  const eyeCanvas = document.getElementById('eyeball-canvas') as HTMLCanvasElement | null;
  const labCanvas = document.getElementById('lab-canvas') as HTMLCanvasElement | null;
  const orbitalCanvas = document.getElementById('orbital-canvas') as HTMLCanvasElement | null;
  const galleryCanvas = document.getElementById('gallery-canvas') as HTMLCanvasElement | null;

  if (!heroCanvas || !eyeCanvas || !labCanvas || !orbitalCanvas || !galleryCanvas) return;

  const sound = new SoundEngine();
  const heroScene = new HeroScene(heroCanvas);
  const eyeScene = new CyberSpiderEyeScene(eyeCanvas, () => sound.playPulse(0.55));
  const labScene = new ShaderLabScene(labCanvas, sound);
  const orbitalScene = new OrbitalArchiveScene(orbitalCanvas);
  const galleryScene = new ArtifactGalleryScene(galleryCanvas);

  const intro = new IntroSequence({
    onPrepareWarp: () => heroScene.prepareIntroWarp(),
    onWarpFlight: () => heroScene.triggerWarpFlight(),
    onAudioPing: () => sound.playPulse(0.95),
  });

  new SiteController(intro, sound, heroScene, eyeScene, labScene, orbitalScene, galleryScene);
  intro.play();
}

bootstrap();
