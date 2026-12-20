import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import * as THREE from 'three';
import {
  Activity, Aperture, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, AudioLines, Camera,
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleDot, Cog, DoorOpen,
  Download, Expand, Eye, Gauge, Info, Lightbulb, LoaderCircle,
  Maximize, Minimize, Move3D, Pause, Play, RotateCcw, RotateCw, Settings2, Sparkles,
  Upload, Volume2, X, Zap,
} from 'lucide-react';

type CameraPreset = 'front' | 'rear' | 'side' | 'interior' | 'top' | 'orbit' | 'free';
type Tab = 'design' | 'doors' | 'lights' | 'drive' | 'camera' | 'details';
type ControlsRef = { throttle: number; brake: number; reverse: number; steer: number; handbrake: boolean };
type ModelRef = { current: THREE.Group | null };
type ModelProps = {
  url: string;
  rootRef: ModelRef;
  doors: { left: boolean; right: boolean };
  hood: boolean;
  engineCover: boolean;
  lights: { head: boolean; rear: boolean; indicators: boolean; hazards: boolean; high: boolean };
  paintColor: string;
  wheelColor: string;
  rimFinish: string;
  engineOn: boolean;
  driving: boolean;
  controls: React.MutableRefObject<ControlsRef>;
  resetToken: number;
  onTelemetry: (speed: number, gear: string, rpm: number) => void;
};

declare global {
  interface Window { __AVENTADOR_MODEL__?: THREE.Group; }
}

const INITIAL_INPUT: ControlsRef = { throttle: 0, brake: 0, reverse: 0, steer: 0, handbrake: false };
const VIEW_POSITIONS: Record<CameraPreset, [number, number, number]> = {
  front: [0, 1.55, 7.25], rear: [0, 1.55, -7.1], side: [6.3, 1.42, .3],
  interior: [-.63, 1.13, 1.03], top: [0, 7.3, .12], orbit: [4.5, 2.5, 5.7], free: [4.5, 2.3, 5.2],
};
const cameras: { id: CameraPreset; label: string; icon: typeof Camera }[] = [
  { id: 'front', label: 'Front', icon: Eye }, { id: 'rear', label: 'Rear', icon: RotateCcw },
  { id: 'side', label: 'Side', icon: Move3D }, { id: 'interior', label: 'Cockpit', icon: Gauge },
  { id: 'top', label: 'Top', icon: ArrowUp }, { id: 'orbit', label: 'Orbit', icon: RotateCw },
  { id: 'free', label: 'Free', icon: Aperture },
];

function AssetLoader() {
  const { progress } = useProgress();
  return progress < 100 ? <div className="loading-card"><LoaderCircle size={19} className="spin" /><span>Preparing the studio</span><b>{Math.round(progress)}%</b></div> : null;
}

function showroomRoom() {
  return (
    <Environment resolution={256} background={false}>
      <color attach="background" args={['#090a0c']} />
      <Lightformer form="rect" intensity={3.8} color="#e6e7e9" position={[0, 5.3, 1]} scale={[10, 1.7, 1]} />
      <Lightformer form="rect" intensity={2.2} color="#fff5e9" position={[-5, 2.4, 0]} rotation={[0, Math.PI / 2.7, 0]} scale={[7, 1.1, 1]} />
      <Lightformer form="rect" intensity={3.1} color="#f5f2ec" position={[4.7, 2.8, -1]} rotation={[0, -Math.PI / 2.6, 0]} scale={[7, 1.25, 1]} />
      <Lightformer form="rect" intensity={2.6} color="#dd4d22" position={[-1.5, 3.5, -4.6]} rotation={[0, 0.1, 0]} scale={[6, .28, 1]} />
      <Lightformer form="rect" intensity={1.6} color="#b2c9de" position={[0, 1.1, 5]} rotation={[0, Math.PI, 0]} scale={[5, .35, 1]} />
    </Environment>
  );
}

function Room() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.018, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color="#141619" metalness={.58} roughness={.31} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.008, 0]}>
        <ringGeometry args={[3.3, 3.33, 96]} />
        <meshBasicMaterial color="#71321d" transparent opacity={.5} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.007, 0]}>
        <ringGeometry args={[4.1, 4.11, 96]} />
        <meshBasicMaterial color="#777c80" transparent opacity={.2} />
      </mesh>
      <mesh position={[0, 5.1, -12]}>
        <planeGeometry args={[40, 11]} />
        <meshBasicMaterial color="#17191c" />
      </mesh>
      <mesh position={[-6.5, 2.9, -11.9]}>
        <planeGeometry args={[.065, 7.1]} />
        <meshBasicMaterial color="#7e3823" />
      </mesh>
      <mesh position={[6.5, 2.9, -11.9]}>
        <planeGeometry args={[.065, 7.1]} />
        <meshBasicMaterial color="#4a5056" />
      </mesh>
      <spotLight position={[-4.2, 7.5, 4]} angle={.55} penumbra={.62} intensity={165} color="#fff0df" castShadow shadow-mapSize={[2048, 2048]} />
      <spotLight position={[4.1, 6.8, -2]} angle={.62} penumbra={.7} intensity={125} color="#e5efff" castShadow />
      <spotLight position={[0, 6.5, -7]} angle={.5} penumbra={.64} intensity={95} color="#ff6d39" />
      <ambientLight intensity={.45} color="#b9c1ce" />
    </group>
  );
}

function TrackEnvironment() {
  const bollards = useMemo(() => Array.from({ length: 36 }, (_, i) => {
    const angle = i / 36 * Math.PI * 2;
    const r = i % 2 ? 19.5 : 20.4;
    return [Math.cos(angle) * r, 0, Math.sin(angle) * r, angle] as const;
  }), []);
  const blocks = useMemo(() => Array.from({ length: 24 }, (_, i) => {
    const angle = i / 24 * Math.PI * 2 + .12;
    const radius = 31 + (i % 4) * 3.4;
    return { position: [Math.cos(angle) * radius, 0, Math.sin(angle) * radius] as [number, number, number], size: [3.1 + (i % 3) * .55, 2.5 + (i * 7 % 5) * 1.15, 3.2 + (i % 4) * .4] as [number, number, number], tone: i % 3 };
  }), []);
  return (
    <group>
      <color attach="background" args={['#0b1013']} />
      <fog attach="fog" args={['#0b1013', 32, 100]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -.035, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} /><meshStandardMaterial color="#1c2022" roughness={.92} />
      </mesh>
      <gridHelper args={[200, 100, '#52575a', '#303538']} position={[0, -.023, 0]} />
      {[14, 19, 26].map((r, i) => <mesh key={r} rotation={[Math.PI / 2, 0, 0]} position={[0, .005 + i * .003, 0]}>
        <torusGeometry args={[r, i === 1 ? .026 : .014, 5, 160]} />
        <meshBasicMaterial color={i === 1 ? '#d16031' : '#868d91'} transparent opacity={i === 1 ? .84 : .44} />
      </mesh>)}
      {Array.from({ length: 28 }, (_, i) => <mesh key={`dash-${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[(i - 14) * 3, -.015, 8.9]}>
        <planeGeometry args={[1.6, .075]} /><meshBasicMaterial color="#b8b4a7" transparent opacity={.68} />
      </mesh>)}
      {bollards.map(([x, y, z, a], i) => <group key={i} position={[x, y, z]} rotation={[0, a, 0]}>
        <mesh position={[0, .34, 0]} castShadow><cylinderGeometry args={[.105, .14, .68, 8]} /><meshStandardMaterial color="#292e31" metalness={.58} roughness={.38} /></mesh>
        <mesh position={[0, .65, 0]}><cylinderGeometry args={[.106, .106, .075, 8]} /><meshBasicMaterial color={i % 2 ? '#ff692f' : '#f2e0be'} /></mesh>
      </group>)}
      {blocks.map((block, i) => <mesh key={`block-${i}`} position={[...block.position.slice(0, 1), block.size[1] / 2, ...block.position.slice(2)] as [number, number, number]}>
        <boxGeometry args={block.size} /><meshStandardMaterial color={['#20272b', '#292e32', '#1a2227'][block.tone]} roughness={.92} metalness={.12} />
      </mesh>)}
      <ambientLight intensity={.55} color="#b9c7d2" />
      <directionalLight position={[-8, 13, 7]} intensity={2.4} color="#f1e8de" castShadow shadow-mapSize={[2048, 2048]} />
      <pointLight position={[0, 5, 0]} intensity={24} color="#df5831" distance={34} />
      <pointLight position={[-17, 3.4, -5]} intensity={40} color="#75a5c4" distance={18} />
      <pointLight position={[18, 3.4, 7]} intensity={44} color="#e86b3d" distance={21} />
    </group>
  );
}

function setMaterialEmission(model: THREE.Group, materialName: string, intensity: number, color?: string) {
  model.traverse(object => {
    if (!(object as THREE.Mesh).isMesh) return;
    const materials = Array.isArray((object as THREE.Mesh).material) ? (object as THREE.Mesh).material as THREE.Material[] : [(object as THREE.Mesh).material as THREE.Material];
    for (const mat of materials) if (mat.name === materialName && 'emissiveIntensity' in mat) {
      const lit = mat as THREE.MeshStandardMaterial;
      lit.emissiveIntensity = intensity;
      if (color) lit.emissive.set(color);
    }
  });
}

function VehicleModel({ url, rootRef, doors, hood, engineCover, lights, paintColor, wheelColor, rimFinish, engineOn, driving, controls, resetToken, onTelemetry }: ModelProps) {
  const gltf = useGLTF(url);
  const source = useMemo(() => cloneSkeleton(gltf.scene) as THREE.Group, [gltf.scene]);
  const model = useMemo(() => {
    const instance = source;
    instance.traverse(object => {
      const item = object as THREE.Mesh;
      if (!item.isMesh) return;
      item.castShadow = true;
      item.receiveShadow = true;
      if (Array.isArray(item.material)) item.material = item.material.map(mat => mat.clone());
      else item.material = item.material.clone();
    });
    return instance;
  }, [source]);
  const outer = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const speed = useRef(0);
  const rpm = useRef(850);
  const clock = useRef(0);
  const lastTelemetry = useRef(0);
  const wasDriving = useRef(false);
  const lastPosition = useRef(new THREE.Vector3());
  const materialNodes = useRef<THREE.Group | null>(null);
  const signalMaterials = useRef<{ left: THREE.MeshStandardMaterial[]; right: THREE.MeshStandardMaterial[]; rear: THREE.MeshStandardMaterial[] }>({ left: [], right: [], rear: [] });

  useEffect(() => {
    if (outer.current) rootRef.current = outer.current;
    materialNodes.current = model;
    if (import.meta.env.DEV) window.__AVENTADOR_MODEL__ = model;
    signalMaterials.current = { left: [], right: [], rear: [] };
    model.traverse(object => {
      const item = object as THREE.Mesh;
      if (!item.isMesh) return;
      const allMaterials = Array.isArray(item.material) ? item.material : [item.material];
      for (const mat of allMaterials) {
        if (mat.name === 'Indicator_Left_Emission') signalMaterials.current.left.push(mat as THREE.MeshStandardMaterial);
        if (mat.name === 'Indicator_Right_Emission') signalMaterials.current.right.push(mat as THREE.MeshStandardMaterial);
        if (mat.name === 'Taillight_Emission') signalMaterials.current.rear.push(mat as THREE.MeshStandardMaterial);
      }
      const mats = Array.isArray(item.material) ? item.material : [item.material];
      for (const mat of mats) {
        if (mat.name === 'Body_Paint' && 'color' in mat) (mat as THREE.MeshStandardMaterial).color.set(paintColor);
        if ((mat.name === 'Rim_Alloy' || mat.name === 'Rim_Machined_Edge') && 'color' in mat) (mat as THREE.MeshStandardMaterial).color.set(wheelColor);
      }
    });
    return () => { if (rootRef.current === outer.current) rootRef.current = null; };
  }, [model, rootRef]);

  useEffect(() => {
    const m = materialNodes.current;
    if (!m) return;
    m.traverse(object => {
      const item = object as THREE.Mesh;
      if (!item.isMesh) return;
      const mats = Array.isArray(item.material) ? item.material : [item.material];
      for (const mat of mats) {
        if (mat.name === 'Body_Paint') (mat as THREE.MeshStandardMaterial).color.set(paintColor);
        if (mat.name === 'Rim_Alloy' || mat.name === 'Rim_Machined_Edge') {
          const material = mat as THREE.MeshStandardMaterial;
          material.color.set(wheelColor);
          material.roughness = rimFinish === 'gloss' ? .14 : rimFinish === 'brushed' ? .39 : .25;
          material.metalness = rimFinish === 'brushed' ? .84 : .95;
        }
      }
    });
  }, [paintColor, wheelColor, rimFinish]);

  useEffect(() => {
    const m = materialNodes.current;
    if (!m) return;
    setMaterialEmission(m, 'Headlight_Emission', lights.head ? (lights.high ? 4.8 : 2.15) : .08);
    setMaterialEmission(m, 'Taillight_Emission', lights.rear ? 2.3 : .08);
    setMaterialEmission(m, 'Dashboard_Display', engineOn ? 1.4 : .16);
  }, [lights.head, lights.high, lights.rear, engineOn]);

  useEffect(() => {
    speed.current = 0; rpm.current = engineOn ? 850 : 0;
    if (outer.current) { outer.current.position.set(0, 0, 0); outer.current.rotation.set(0, 0, 0); }
    if (model) {
      for (const id of ['FL', 'FR', 'RL', 'RR']) model.getObjectByName(`Wheel_${id}_Spin`)?.rotation.set(0, 0, 0);
      model.getObjectByName('Steering_Wheel_Pivot')?.rotation.set(0, 0, 0);
    }
  }, [resetToken]);

  useFrame((state, delta) => {
    const root = outer.current;
    if (!root || !model) return;
    const dt = Math.min(delta, .25);
    const input = controls.current;
    let steering = driving ? input.steer : 0;
    const braking = driving && (input.brake > .05 || input.handbrake);
    if (driving && engineOn) {
      if (input.throttle > 0) speed.current += 9.1 * input.throttle * dt;
      if (input.reverse > 0) {
        if (speed.current > .28) speed.current = Math.max(0, speed.current - 17 * dt);
        else speed.current = Math.max(-11.2, speed.current - 4.8 * input.reverse * dt);
      }
      if (input.brake > 0) speed.current = speed.current > .12 ? Math.max(0, speed.current - 19 * input.brake * dt) : Math.max(-7, speed.current - 2 * input.brake * dt);
      if (input.handbrake) speed.current *= Math.exp(-4.6 * dt);
      if (input.throttle <= 0 && input.reverse <= 0 && input.brake <= 0 && !input.handbrake) speed.current *= Math.exp(-.26 * dt);
      speed.current = THREE.MathUtils.clamp(speed.current, -11.2, 96.5);
      const yawRate = (speed.current / 2.7) * Math.tan(steering * .49);
      root.rotation.y += yawRate * dt;
      root.position.x += Math.sin(root.rotation.y) * speed.current * dt;
      root.position.z += Math.cos(root.rotation.y) * speed.current * dt;
    } else {
      speed.current *= Math.exp(-2.4 * dt);
      steering = 0;
    }
    rpm.current = engineOn ? 850 + Math.min(6900, Math.abs(speed.current) * 45 + input.throttle * 3900) : 0;
    const rollingDistance = speed.current * dt;
    for (const id of ['FL', 'FR', 'RL', 'RR']) {
      const wheel = model.getObjectByName(`Wheel_${id}_Spin`);
      if (wheel) wheel.rotation.x -= rollingDistance / (id.startsWith('F') ? .345 : .36);
      const pivot = model.getObjectByName(`Steer_${id}`);
      if (pivot) pivot.rotation.y = id.startsWith('F') ? steering * .49 : 0;
    }
    const wheel = model.getObjectByName('Steering_Wheel_Pivot');
    if (wheel) wheel.rotation.z = -steering * 2.8;
    const leftDoor = model.getObjectByName('Door_L_Pivot');
    const rightDoor = model.getObjectByName('Door_R_Pivot');
    if (leftDoor) leftDoor.rotation.z = THREE.MathUtils.damp(leftDoor.rotation.z, doors.left ? -1.12 : 0, 3.4, dt);
    if (rightDoor) rightDoor.rotation.z = THREE.MathUtils.damp(rightDoor.rotation.z, doors.right ? 1.12 : 0, 3.4, dt);
    const hoodNode = model.getObjectByName('Hood_Pivot');
    if (hoodNode) hoodNode.rotation.x = THREE.MathUtils.damp(hoodNode.rotation.x, hood ? -.65 : 0, 3.2, dt);
    const cover = model.getObjectByName('Engine_Cover_Pivot');
    if (cover) cover.rotation.x = THREE.MathUtils.damp(cover.rotation.x, engineCover ? .85 : 0, 3.2, dt);

    clock.current += dt;
    const blink = Math.sin(clock.current * Math.PI * 2.15) > 0;
    const automaticLeft = driving && steering < -.42;
    const automaticRight = driving && steering > .42;
    const leftSignal = lights.hazards || (lights.indicators && (automaticLeft || !automaticRight)) || automaticLeft;
    const rightSignal = lights.hazards || (lights.indicators && (automaticRight || !automaticLeft)) || automaticRight;
    for (const material of signalMaterials.current.left) material.emissiveIntensity = leftSignal && blink ? 3.5 : .06;
    for (const material of signalMaterials.current.right) material.emissiveIntensity = rightSignal && blink ? 3.5 : .06;
    for (const material of signalMaterials.current.rear) material.emissiveIntensity = braking ? 4.2 : lights.rear ? 2.3 : .08;
    const orbitTarget = (state.controls as unknown as { target?: THREE.Vector3 } | undefined)?.target;
    if (driving && !wasDriving.current) {
      const direction = new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
      camera.position.copy(root.position).addScaledVector(direction, -7.8).add(new THREE.Vector3(0, 3.15, 0));
      orbitTarget?.copy(root.position).add(new THREE.Vector3(0, .78, 0));
    }
    if (driving) {
      const move = root.position.clone().sub(lastPosition.current);
      camera.position.add(move);
      orbitTarget?.add(move);
    }
    lastPosition.current.copy(root.position);
    wasDriving.current = driving;
    if (state.clock.elapsedTime - lastTelemetry.current > .11) {
      lastTelemetry.current = state.clock.elapsedTime;
      const kmh = Math.round(Math.abs(speed.current) * 3.6);
      const gear = speed.current < -.25 ? 'R' : speed.current > .25 || input.throttle ? 'D' : 'N';
      onTelemetry(kmh, gear, Math.round(rpm.current));
    }
  });

  return <group ref={outer} name="Driving_Root">
    <primitive object={model} dispose={null} />
    <pointLight position={[-.55, .55, 2.15]} color="#dcefff" intensity={lights.head ? (lights.high ? 21 : 8) : 0} distance={lights.high ? 27 : 13} decay={2} />
    <pointLight position={[.55, .55, 2.15]} color="#dcefff" intensity={lights.head ? (lights.high ? 21 : 8) : 0} distance={lights.high ? 27 : 13} decay={2} />
    <pointLight position={[0, .62, -2.2]} color="#ff160a" intensity={lights.rear ? (driving && (controls.current.brake > 0 || controls.current.handbrake) ? 9 : 3.5) : 0} distance={8} decay={2} />
  </group>;
}

function CameraDirector({ preset, driving }: { preset: CameraPreset; driving: boolean }) {
  const controls = useRef<any>(null);
  const { camera } = useThree();
  useEffect(() => {
    if (preset === 'free' || driving) return;
    const p = VIEW_POSITIONS[preset];
    camera.position.set(...p);
    controls.current?.target.set(0, preset === 'interior' ? .77 : .58, 0);
    controls.current?.update();
  }, [preset, camera, driving]);
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={.075} minDistance={1.25} maxDistance={18} maxPolarAngle={Math.PI * .49} autoRotate={preset === 'orbit' && !driving} autoRotateSpeed={.55} target={[0, .58, 0]} />;
}

function EngineSound({ on, rpm }: { on: boolean; rpm: number }) {
  const audioRef = useRef<{ context: AudioContext; gain: GainNode; osc: OscillatorNode; filter: BiquadFilterNode } | null>(null);
  const audioStarted = useRef(false);
  useEffect(() => () => { if (audioRef.current) void audioRef.current.context.close(); }, []);
  const startSound = useCallback(() => {
    if (!audioRef.current) {
      const context = new AudioContext();
      const oscillator = context.createOscillator(); const filter = context.createBiquadFilter(); const gain = context.createGain();
      oscillator.type = 'sawtooth'; oscillator.frequency.value = 58; filter.type = 'lowpass'; filter.frequency.value = 125; gain.gain.value = 0;
      oscillator.connect(filter); filter.connect(gain); gain.connect(context.destination); oscillator.start();
      audioRef.current = { context, gain, osc: oscillator, filter };
    }
    const sound = audioRef.current;
    void sound.context.resume(); sound.gain.gain.cancelScheduledValues(sound.context.currentTime);
    sound.gain.gain.setTargetAtTime(on ? .022 : 0, sound.context.currentTime, .12); audioStarted.current = true;
  }, []);
  useEffect(() => {
    if (!audioRef.current || !audioStarted.current) return;
    const { context, gain, osc, filter } = audioRef.current;
    gain.gain.setTargetAtTime(on ? .022 : 0, context.currentTime, on ? .08 : .16);
    osc.frequency.setTargetAtTime(46 + rpm / 100, context.currentTime, .09);
    filter.frequency.setTargetAtTime(125 + rpm / 8, context.currentTime, .12);
  }, [on, rpm]);
  return <button className="icon-button sound-button" aria-label="Start engine sound" onClick={startSound} title="Enable engine audio"><Volume2 size={15} /></button>;
}

function IconButton({ icon: Icon, label, active, onClick, danger = false, disabled = false, title }: {
  icon: typeof Activity; label: string; active?: boolean; onClick?: () => void; danger?: boolean; disabled?: boolean; title?: string;
}) {
  return <button className={`action-button ${active ? 'selected' : ''} ${danger ? 'danger' : ''}`} onClick={onClick} disabled={disabled} title={title} type="button">
    <span className="action-icon"><Icon size={16} strokeWidth={1.65} /></span><span>{label}</span>
  </button>;
}

function App() {
  const [tab, setTab] = useState<Tab>('design');
  const [preset, setPreset] = useState<CameraPreset>('orbit');
  const [driving, setDriving] = useState(false);
  const [engineOn, setEngineOn] = useState(false);
  const [doors, setDoors] = useState({ left: false, right: false });
  const [hood, setHood] = useState(false);
  const [engineCover, setEngineCover] = useState(false);
  const [lights, setLights] = useState({ head: true, rear: true, indicators: false, hazards: false, high: false });
  const [paintColor, setPaintColor] = useState('#e95816');
  const [wheelColor, setWheelColor] = useState('#3f454b');
  const [rimFinish, setRimFinish] = useState('satin');
  const [resetToken, setResetToken] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [gear, setGear] = useState('N');
  const [rpm, setRpm] = useState(0);
  const [modelUrl, setModelUrl] = useState('/models/Lamborghini_Aventador.glb');
  const [uploadName, setUploadName] = useState('AVENTADOR_LP700-4.glb');
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [quality, setQuality] = useState(true);
  const controls = useRef<ControlsRef>({ ...INITIAL_INPUT });
  const pointerControls = useRef<ControlsRef>({ ...INITIAL_INPUT });
  const keySet = useRef(new Set<string>());
  const rootRef = useRef<THREE.Group | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const telemetry = useCallback((kmh: number, nextGear: string, nextRpm: number) => {
    setSpeed(kmh); setGear(nextGear); setRpm(nextRpm);
  }, []);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      keySet.current.add(key);
      if (key === 'r') setResetToken(t => t + 1);
    };
    const up = (event: KeyboardEvent) => { keySet.current.delete(event.key.toLowerCase()); };
    const blur = () => keySet.current.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);
  useEffect(() => {
    const read = () => {
      const k = keySet.current;
      controls.current.throttle = Math.max(pointerControls.current.throttle, Number(k.has('w') || k.has('arrowup')));
      controls.current.reverse = Math.max(pointerControls.current.reverse, Number(k.has('s') || k.has('arrowdown')));
      controls.current.brake = Math.max(pointerControls.current.brake, Number(k.has('x')));
      controls.current.steer = THREE.MathUtils.clamp(pointerControls.current.steer + Number(k.has('d') || k.has('arrowright')) - Number(k.has('a') || k.has('arrowleft')), -1, 1);
      controls.current.handbrake = pointerControls.current.handbrake || k.has(' ');
      frame = requestAnimationFrame(read);
    };
    let frame = requestAnimationFrame(read);
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const onFullScreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullScreen);
    return () => document.removeEventListener('fullscreenchange', onFullScreen);
  }, []);
  useEffect(() => {
    const pressed = new Map<number, keyof ControlsRef>();
    const pointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-control]') : null;
      const axis = target?.dataset.control as keyof ControlsRef | undefined;
      if (!axis) return;
      const value = axis === 'handbrake' ? true : Number(target?.dataset.controlValue ?? 0);
      pointerControls.current[axis] = value as never;
      pressed.set(event.pointerId, axis);
      event.preventDefault();
    };
    const pointerUp = (event: PointerEvent) => {
      const axis = pressed.get(event.pointerId);
      if (axis) pointerControls.current[axis] = (axis === 'steer' || axis === 'throttle' || axis === 'brake' || axis === 'reverse' ? 0 : false) as never;
      pressed.delete(event.pointerId);
    };
    window.addEventListener('pointerdown', pointerDown, { capture: true, passive: false });
    window.addEventListener('pointerup', pointerUp, true);
    window.addEventListener('pointercancel', pointerUp, true);
    return () => {
      window.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointerup', pointerUp, true);
      window.removeEventListener('pointercancel', pointerUp, true);
    };
  }, []);
  useEffect(() => () => { if (uploadedUrl) URL.revokeObjectURL(uploadedUrl); }, [uploadedUrl]);

  const startEngine = () => { setEngineOn(true); };
  const stopEngine = () => { setEngineOn(false); controls.current.throttle = 0; controls.current.reverse = 0; };
  const enterDrive = () => { setDriving(value => !value); setTab('drive'); setPreset('free'); if (!engineOn) setEngineOn(true); };
  const reset = () => { setResetToken(value => value + 1); setSpeed(0); setGear('N'); keySet.current.clear(); controls.current = { ...INITIAL_INPUT }; pointerControls.current = { ...INITIAL_INPUT }; };
  const chooseModel = (file?: File) => {
    if (!file || !file.name.toLowerCase().endsWith('.glb')) return;
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    if (import.meta.env.DEV) window.__AVENTADOR_MODEL__ = undefined;
    const next = URL.createObjectURL(file); setUploadedUrl(next); setModelUrl(next); setUploadName(file.name); setShowImport(false);
  };
  const fullscreenToggle = () => {
    if (!document.fullscreenElement) void document.documentElement.requestFullscreen(); else void document.exitFullscreen();
  };

  const tabs: { id: Tab; label: string; icon: typeof Activity }[] = [
    { id: 'design', label: 'Design', icon: Sparkles }, { id: 'doors', label: 'Doors', icon: DoorOpen },
    { id: 'lights', label: 'Lights', icon: Lightbulb }, { id: 'drive', label: 'Drive', icon: Gauge },
    { id: 'camera', label: 'Camera', icon: Camera }, { id: 'details', label: 'Details', icon: Info },
  ];

  return <main className="app-shell" data-driving={driving}>
    <div className="scene-layer" aria-label="Interactive three-dimensional Aventador showroom">
      <Canvas shadows={quality ? 'percentage' : false} dpr={quality ? [1, 1.65] : 1} camera={{ position: [4.5, 2.5, 5.7], fov: 35, near: .08, far: 280 }} gl={{ antialias: quality, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }}>
        <Suspense fallback={null}>
          {driving ? <TrackEnvironment /> : <><Room />{showroomRoom()}</>}
          <VehicleModel url={modelUrl} rootRef={rootRef} doors={doors} hood={hood} engineCover={engineCover} lights={lights} paintColor={paintColor} wheelColor={wheelColor} rimFinish={rimFinish} engineOn={engineOn} driving={driving} controls={controls} resetToken={resetToken} onTelemetry={telemetry} />
          {!driving && <ContactShadows position={[0, -.015, 0]} opacity={.48} scale={9} blur={2.6} far={3.5} resolution={512} color="#050607" />}
          <CameraDirector preset={preset} driving={driving} />
        </Suspense>
      </Canvas>
      <Suspense fallback={null}><AssetLoader /></Suspense>
      <div className="scene-vignette" />
      <div className="crosshair-soft" />
    </div>

    <header className="topbar">
      <a className="brand-lockup" href="#home" aria-label="Aventador LP 700-4 home">
        <span className="brand-mark"><span>A</span></span>
        <span className="brand-text"><b>LAMBORGHINI</b><small>AVENTADOR LP 700-4</small></span>
      </a>
      <div className="top-center"><span className="eyebrow">AUTOMOTIVE STUDIO</span><span className="top-divider" /><span className="top-meta">2011 — 2016&nbsp; / &nbsp;V12 · 6.5 L</span></div>
      <div className="top-actions">
        <span className={`live-status ${engineOn ? 'engine-running' : ''}`}><i />{engineOn ? 'ENGINE ON' : 'STUDIO READY'}</span>
        <button className="icon-button import-trigger" onClick={() => setShowImport(true)} title="Import a GLB model" aria-label="Import a GLB model"><Upload size={16} /></button>
        <button className="icon-button" onClick={fullscreenToggle} title="Toggle fullscreen" aria-label="Toggle fullscreen">{fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}</button>
      </div>
    </header>

    <nav className="mode-switch" aria-label="Experience mode">
      <button onClick={() => { setDriving(false); setPreset('orbit'); }} className={!driving ? 'active' : ''}><span>01</span> STUDIO</button>
      <button onClick={() => { if (!driving) enterDrive(); else { setDriving(false); setPreset('orbit'); } }} className={driving ? 'active' : ''}><span>02</span> TEST DRIVE</button>
    </nav>

    <section className="vehicle-caption" aria-live="polite">
      <div className="caption-rule" />
      <div className="caption-topline">{driving ? 'CIRCUIT · ACTIVE SESSION' : 'LAMBORGHINI · SANT’AGATA BOLOGNESE'}</div>
      <h1>AVENTADOR <em>LP 700-4</em></h1>
      <div className="caption-specs"><span>6.5 L V12</span><i /><span>700 CV</span><i /><span>350 KM/H</span></div>
      {driving && <div className="drive-readout"><b>{String(speed).padStart(3, '0')}</b><span>KM/H</span><strong>{gear}</strong><small>{engineOn ? `${rpm.toLocaleString()} RPM` : 'ENGINE OFF'}</small></div>}
    </section>

    <aside className="control-panel">
      <div className="panel-heading">
        <div><span className="eyebrow">CONFIGURATION</span><h2>{driving ? 'Driving controls' : 'Vehicle controls'}</h2></div>
        <button className={`drive-toggle ${driving ? 'is-driving' : ''}`} onClick={enterDrive} aria-label={driving ? 'Return to showroom' : 'Enter test drive'} title={driving ? 'Return to showroom' : 'Enter test drive'}>
          {driving ? <Pause size={15} /> : <Play size={15} />}<span>{driving ? 'EXIT DRIVE' : 'DRIVE'}</span>
        </button>
      </div>
      <div className="tab-strip" role="tablist" aria-label="Vehicle settings">
        {tabs.map(({ id, label, icon: Icon }) => <button role="tab" aria-selected={tab === id} key={id} onClick={() => setTab(id)} className={tab === id ? 'active' : ''} title={label}><Icon size={15} /><span>{label}</span></button>)}
      </div>
      <div className="panel-content" key={tab}>
        {tab === 'design' && <>
          <div className="section-kicker"><span>01</span><b>BODY CONFIGURATION</b></div>
          <label className="color-row"><span><i className="swatch-icon paint-swatch" />Body paint</span><div className="color-pick"><span>{paintColor.toUpperCase()}</span><input aria-label="Body paint color" type="color" value={paintColor} onChange={event => setPaintColor(event.target.value)} /></div></label>
          <div className="preset-colors" aria-label="Paint presets">
            {[['#e95816', 'Arancio Atlas'], ['#b51313', 'Rosso Mars'], ['#d4d2ca', 'Bianco Isis'], ['#202326', 'Nero Aldebaran'], ['#dba52b', 'Giallo Orion']].map(([color, label]) => <button key={color} className={paintColor.toLowerCase() === color ? 'selected' : ''} aria-label={label} title={label} style={{ '--swatch': color } as React.CSSProperties} onClick={() => setPaintColor(color)} />)}
          </div>
          <label className="color-row"><span><i className="swatch-icon wheel-swatch" />Wheel finish</span><div className="color-pick"><span>{wheelColor.toUpperCase()}</span><input aria-label="Wheel color" type="color" value={wheelColor} onChange={event => setWheelColor(event.target.value)} /></div></label>
          <div className="select-wrap"><select aria-label="Rim finish" value={rimFinish} onChange={event => setRimFinish(event.target.value)}><option value="satin">Satin graphite</option><option value="gloss">Gloss black</option><option value="brushed">Brushed titanium</option></select><ChevronDown size={14} /></div>
          <div className="rule" />
          <div className="section-kicker"><span>02</span><b>VIEW MODE</b></div>
          <div className="segmented"><button onClick={() => setPreset('orbit')} className={preset === 'orbit' ? 'active' : ''}><Aperture size={14} />Exterior</button><button onClick={() => setPreset('interior')} className={preset === 'interior' ? 'active' : ''}><Eye size={14} />Cockpit</button></div>
          <div className="panel-note"><Sparkles size={13} /><span>Live material preview · {uploadName}</span></div>
        </>}
        {tab === 'doors' && <>
          <div className="section-kicker"><span>01</span><b>SCISSOR DOORS</b></div>
          <div className="button-grid two-col"><IconButton icon={DoorOpen} label="Open both" active={doors.left && doors.right} onClick={() => setDoors({ left: true, right: true })} /><IconButton icon={X} label="Close both" onClick={() => setDoors({ left: false, right: false })} /></div>
          <div className="button-grid two-col"><IconButton icon={ChevronLeft} label="Left door" active={doors.left} onClick={() => setDoors(d => ({ ...d, left: !d.left }))} /><IconButton icon={ChevronRight} label="Right door" active={doors.right} onClick={() => setDoors(d => ({ ...d, right: !d.right }))} /></div>
          <div className="rule" />
          <div className="section-kicker"><span>02</span><b>FRONT LUGGAGE BAY</b></div>
          <div className="button-grid"><IconButton icon={hood ? ArrowDown : ArrowUp} label={hood ? 'Close hood' : 'Open hood'} active={hood} onClick={() => setHood(!hood)} /></div>
          <div className="rule" />
          <div className="section-kicker"><span>03</span><b>V12 ENGINE BAY</b></div>
          <IconButton icon={Cog} label={engineCover ? 'Close engine cover' : 'Show engine details'} active={engineCover} onClick={() => setEngineCover(!engineCover)} />
          <p className="panel-note plain-note">Scissor doors and hinged panels animate on the vehicle rig.</p>
        </>}
        {tab === 'lights' && <>
          <div className="section-kicker"><span>01</span><b>EXTERIOR LIGHTING</b></div>
          <IconButton icon={Lightbulb} label="Front headlights" active={lights.head} onClick={() => setLights(l => ({ ...l, head: !l.head }))} />
          <IconButton icon={Zap} label="High beam" active={lights.high} disabled={!lights.head} onClick={() => setLights(l => ({ ...l, high: !l.high }))} />
          <IconButton icon={Lightbulb} label="Rear lights" active={lights.rear} onClick={() => setLights(l => ({ ...l, rear: !l.rear }))} />
          <div className="rule" />
          <div className="section-kicker"><span>02</span><b>SIGNALS</b></div>
          <IconButton icon={Activity} label="Auto indicators" active={lights.indicators} onClick={() => setLights(l => ({ ...l, indicators: !l.indicators }))} />
          <IconButton icon={Zap} label="Hazard lights" active={lights.hazards} danger onClick={() => setLights(l => ({ ...l, hazards: !l.hazards }))} />
          <div className="light-status"><span className={lights.head ? 'on' : ''}><i />LOW</span><span className={lights.high ? 'on' : ''}><i />HIGH</span><span className={lights.hazards ? 'on amber' : ''}><i />HAZARD</span></div>
          <p className="panel-note plain-note">Indicators blink with steering input during a drive.</p>
        </>}
        {tab === 'drive' && <>
          <div className="section-kicker"><span>01</span><b>POWERTRAIN</b><span className={`engine-pill ${engineOn ? 'on' : ''}`}><i />{engineOn ? 'RUNNING' : 'OFF'}</span></div>
          <div className="button-grid two-col"><IconButton icon={Play} label="Start engine" active={engineOn} onClick={startEngine} /><IconButton icon={Pause} label="Stop engine" onClick={stopEngine} /></div>
          <div className="engine-card"><AudioLines size={16} /><span><b>6.5 L V12</b><small>{engineOn ? `${rpm.toLocaleString()} RPM · READY` : '700 CV · 690 NM'}</small></span><EngineSound on={engineOn} rpm={rpm} /></div>
          <div className="rule" />
          <div className="section-kicker"><span>02</span><b>DRIVING INPUT</b><span className="micro-hint">HOLD</span></div>
          <div className="pedal-grid">
            <button data-control="throttle" data-control-value="1" className="pedal-button accelerator" aria-label="Accelerate" title="Hold to accelerate"><ArrowUp size={19} /><b>THROTTLE</b><small>W / ↑</small></button>
            <button data-control="brake" data-control-value="1" className="pedal-button brake" aria-label="Brake" title="Hold to brake"><ArrowDown size={19} /><b>BRAKE</b><small>X</small></button>
            <button data-control="reverse" data-control-value="1" className="pedal-button reverse" aria-label="Reverse" title="Hold to reverse"><RotateCcw size={17} /><b>REVERSE</b><small>S / ↓</small></button>
          </div>
          <div className="steer-control"><span>STEERING</span><button data-control="steer" data-control-value="-1" aria-label="Steer left"><ArrowLeft size={17} /></button><button data-control="steer" data-control-value="1" aria-label="Steer right"><ArrowRight size={17} /></button><button data-control="handbrake" className="handbrake" aria-label="Handbrake"><span>HB</span></button></div>
          <div className="button-grid two-col"><IconButton icon={driving ? Pause : Play} label={driving ? 'Exit test drive' : 'Enter test drive'} active={driving} onClick={enterDrive} /><IconButton icon={RotateCcw} label="Reset position" onClick={reset} /></div>
          {!driving && <p className="panel-note plain-note">Enter test drive to move. Mouse drag orbits the follow camera.</p>}
        </>}
        {tab === 'camera' && <>
          <div className="section-kicker"><span>01</span><b>CAMERA PRESETS</b></div>
          <div className="camera-list">{cameras.map(({ id, label, icon: Icon }) => <button key={id} className={preset === id ? 'active' : ''} onClick={() => setPreset(id)}><Icon size={16} /><span>{label}</span>{preset === id && <Check size={14} />}</button>)}</div>
          <div className="rule" />
          <div className="section-kicker"><span>02</span><b>INSPECTION</b></div>
          <div className="camera-hint"><Move3D size={16} /><span><b>Orbit</b><small>Drag to rotate around the car</small></span></div>
          <div className="camera-hint"><Expand size={16} /><span><b>Zoom & pan</b><small>Scroll to zoom · right drag to pan</small></span></div>
          <button className="wide-outline" onClick={fullscreenToggle}><Maximize size={14} />{fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}</button>
        </>}
        {tab === 'details' && <>
          <div className="section-kicker"><span>01</span><b>LP 700-4 SPECIFICATION</b></div>
          <div className="spec-list"><span>ENGINE<em>6,498 cc · V12</em></span><span>POWER<em>700 CV @ 8,250 RPM</em></span><span>TORQUE<em>690 Nm @ 5,500 RPM</em></span><span>0–100 KM/H<em>2.9 seconds</em></span><span>TOP SPEED<em>350 km/h</em></span><span>DRIVE<em>Permanent AWD · ISR</em></span><span>DIMENSIONS<em>4,780 × 2,030 × 1,136 mm</em></span></div>
          <div className="rule" />
          <div className="section-kicker"><span>02</span><b>MODEL ASSET</b></div>
          <div className="asset-card"><CircleDot size={15} /><span><b>Interactive GLB</b><small>{uploadName}</small></span><button aria-label="Download current vehicle GLB" onClick={() => { const a = document.createElement('a'); a.href = modelUrl; a.download = 'Lamborghini_Aventador.glb'; a.click(); }}><Download size={14} /></button></div>
          <button className="wide-outline" onClick={() => setShowImport(true)}><Upload size={14} />Import another GLB</button>
          <p className="panel-note plain-note">Editable scene components are named for door, hood, light, wheel and steering control.</p>
        </>}
      </div>
      <div className="panel-footer"><span><i />{driving ? 'TEST TRACK' : 'INTERACTIVE 3D VIEW'}</span><button onClick={() => setQuality(v => !v)} title="Toggle render quality"><Settings2 size={13} /><span>{quality ? 'STUDIO' : 'PERFORMANCE'}</span></button></div>
    </aside>

    <nav className="camera-dock" aria-label="Camera presets">
      <span className="dock-label"><Camera size={13} /> CAMERA</span>
      {cameras.map(({ id, label, icon: Icon }) => <button key={id} className={preset === id ? 'active' : ''} onClick={() => setPreset(id)}><Icon size={14} /><span>{label}</span></button>)}
    </nav>

    <div className="bottom-status"><span><i className="status-dot" />{driving ? 'PHYSICS SIMULATION' : 'REAL-TIME CONFIGURATOR'}</span><span>MODEL 01 / 01</span><button onClick={() => setShowImport(true)}><Upload size={13} />LOAD ASSET</button></div>

    {showImport && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowImport(false); }}>
      <div className="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <button className="modal-close" onClick={() => setShowImport(false)} aria-label="Close import"><X size={18} /></button>
        <div className="modal-icon"><Upload size={20} /></div><span className="eyebrow">ASSET LIBRARY</span><h2 id="import-title">Import a vehicle</h2>
        <p>Load a glTF binary model to preview it in this studio. Named Aventador components keep the interactive controls available.</p>
        <button className="dropzone" onClick={() => fileRef.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); chooseModel(event.dataTransfer.files[0]); }}>
          <span className="dropzone-icon"><Upload size={20} /></span><b>Choose a .glb file</b><small>or drop it here · GLB up to your browser limit</small><em>{uploadName}</em>
        </button>
        <input ref={fileRef} className="hidden-input" type="file" accept=".glb,model/gltf-binary" onChange={event => chooseModel(event.target.files?.[0])} />
        <div className="modal-footer"><span><Info size={13} />GLB materials and hierarchy are loaded from the file.</span><button onClick={() => setShowImport(false)}>Done <ChevronRight size={14} /></button></div>
      </div>
    </div>}
    <span className="render-quality" aria-live="polite">{quality ? 'STUDIO QUALITY' : 'PERFORMANCE MODE'}</span>
  </main>;
}

export default App;
