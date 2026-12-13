import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PhotoBoothView } from '../components/booth/PhotoBoothView';
import '../index.css';
import '../storybook.css';

if (new URLSearchParams(location.search).get('camera') !== 'real') {
const portrait = new Image();
portrait.src = new URL('../../../../context/classic-booth-accessories/astronaut.png', import.meta.url).href;
await portrait.decode();
const camera = document.createElement('canvas'); camera.width = 640; camera.height = 480;
const context = camera.getContext('2d');
window.fixtureState = { visible: true, people: [{ x: 80, y: 40, size: 400, angle: 0 }] };
function frame() {
  context.fillStyle = '#333'; context.fillRect(0,0,640,480);
  if (window.fixtureState.visible) for (const person of window.fixtureState.people) {
    context.save();
    context.translate(person.x + person.size / 2, person.y + person.size / 2);
    context.rotate(person.angle || 0);
    if (person.crop) context.drawImage(portrait, 130, 0, 220, 220, -person.size / 2, -person.size / 2, person.size, person.size);
    else context.drawImage(portrait, -person.size / 2, -person.size / 2, person.size, person.size);
    context.restore();
  }
  requestAnimationFrame(frame);
}
frame();
Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>camera.captureStream(15),enumerateDevices:async()=>[]},configurable:true});
}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}><PhotoBoothView initialStage="capture" /></QueryClientProvider>);
