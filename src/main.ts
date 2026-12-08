import './styles/main.css';
import { IntroSequence } from './animations/IntroSequence';
import { SoundEngine } from './audio/SoundEngine';
import { SiteController } from './ui/SiteController';
import { HeroScene } from './webgl/HeroScene';

function bootstrap(): void {
  const heroCanvas = document.getElementById('hero-canvas') as HTMLCanvasElement | null;
  if (!heroCanvas) return;

  const sound = new SoundEngine();
  const heroScene = new HeroScene(heroCanvas);

  const intro = new IntroSequence({
    onPrepareWarp: () => heroScene.prepareIntroWarp(),
    onWarpFlight: () => heroScene.triggerWarpFlight(),
    onAudioPing: () => sound.playPulse(0.95),
  });

  new SiteController(intro, sound, heroScene);
  intro.play();
}

bootstrap();
