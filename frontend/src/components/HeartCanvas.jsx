import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { createAnatomicalHeartModel, createErythrocyteGeometry } from './BloodCellGeometry';
import { Activity, RotateCcw } from 'lucide-react';

function checkWebGLSupport() {
  if (typeof window === 'undefined') return true;
  try {
    const testCanvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl')));
  } catch {
    return false;
  }
}

export default function HeartCanvas() {
  const containerRef = useRef(null);
  const [bpm, setBpm] = useState(72);
  const [isRotating, setIsRotating] = useState(true);
  const [webGlSupported] = useState(checkWebGLSupport);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !webGlSupported) return;

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 500;

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, 7.8);

    // Renderer
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      container.appendChild(renderer.domElement);
    } catch (e) {
      console.warn('WebGL init failed:', e);
      return;
    }

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 6, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff1d48, 3.2);
    rimLight.position.set(-6, 3, -4);
    scene.add(rimLight);

    const bottomGlow = new THREE.PointLight(0xe11d48, 2.5, 12);
    bottomGlow.position.set(0, -3, 2);
    scene.add(bottomGlow);

    const internalPulseLight = new THREE.PointLight(0xff3366, 1.8, 6);
    internalPulseLight.position.set(0, 0, 1);
    scene.add(internalPulseLight);

    // Master container for mouse orientation
    const masterGroup = new THREE.Group();
    scene.add(masterGroup);

    // 1. Anatomical 3D Heart
    const { heartGroup, organMaterial, coronaryMaterial } = createAnatomicalHeartModel();
    masterGroup.add(heartGroup);

    // 2. Floating Biconcave Red Blood Cells (Erythrocytes)
    const bloodCellGeom = createErythrocyteGeometry(0.24, 24);
    const bloodCellMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd90429),
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      sheen: 0.8,
      sheenColor: new THREE.Color(0xff4d6d),
      transmission: 0.04,
    });

    const cellsCount = 22;
    const bloodCells = [];

    for (let i = 0; i < cellsCount; i++) {
      const mesh = new THREE.Mesh(bloodCellGeom, bloodCellMat);
      const angle = (i / cellsCount) * Math.PI * 2 + Math.random() * 0.4;
      const radius = 2.4 + Math.random() * 2.2;
      const heightOffset = (Math.random() - 0.5) * 3.8;
      
      mesh.position.set(
        Math.cos(angle) * radius,
        heightOffset,
        Math.sin(angle) * radius
      );

      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );

      const scale = 0.55 + Math.random() * 0.6;
      mesh.scale.set(scale, scale, scale);

      masterGroup.add(mesh);
      bloodCells.push({
        mesh,
        angle,
        radius,
        baseY: heightOffset,
        speed: 0.35 + Math.random() * 0.4,
        rotSpeedX: (Math.random() - 0.5) * 1.5,
        rotSpeedY: (Math.random() - 0.5) * 1.8,
        floatFreq: 1.2 + Math.random() * 1.5,
      });
    }

    // 3. Flowing Bioluminescent Blood Particles
    const particlesCount = 450;
    const particlePositions = new Float32Array(particlesCount * 3);
    const particleAngles = new Float32Array(particlesCount);
    const particleRadii = new Float32Array(particlesCount);
    const particleSpeeds = new Float32Array(particlesCount);
    const particleHeights = new Float32Array(particlesCount);

    for (let i = 0; i < particlesCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 2.6;
      const h = (Math.random() - 0.5) * 5.2;

      particlePositions[i * 3] = Math.cos(angle) * r;
      particlePositions[i * 3 + 1] = h;
      particlePositions[i * 3 + 2] = Math.sin(angle) * r;

      particleAngles[i] = angle;
      particleRadii[i] = r;
      particleHeights[i] = h;
      particleSpeeds[i] = 0.5 + Math.random() * 0.8;
    }

    const particlesGeom = new THREE.BufferGeometry();
    particlesGeom.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));

    // Particle sprite using procedural canvas texture
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 32;
    pCanvas.height = 32;
    const pCtx = pCanvas.getContext('2d');
    const radGrad = pCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
    radGrad.addColorStop(0, 'rgba(255, 230, 235, 1)');
    radGrad.addColorStop(0.3, 'rgba(235, 25, 75, 0.85)');
    radGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
    pCtx.fillStyle = radGrad;
    pCtx.fillRect(0, 0, 32, 32);

    const particleTexture = new THREE.CanvasTexture(pCanvas);
    const particleMaterial = new THREE.PointsMaterial({
      size: 0.12,
      map: particleTexture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const particleSystem = new THREE.Points(particlesGeom, particleMaterial);
    masterGroup.add(particleSystem);

    // Mouse Tracking & Parallax
    let mouseX = 0;
    let mouseY = 0;
    let targetX = 0;
    let targetY = 0;

    const handleMouseMove = (e) => {
      const rect = container.getBoundingClientRect();
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;
      targetX = ((clientX / rect.width) * 2 - 1) * 0.75;
      targetY = (-(clientY / rect.height) * 2 + 1) * 0.5;
    };

    const handleTouchMove = (e) => {
      if (e.touches.length > 0) {
        const rect = container.getBoundingClientRect();
        const clientX = e.touches[0].clientX - rect.left;
        const clientY = e.touches[0].clientY - rect.top;
        targetX = ((clientX / rect.width) * 2 - 1) * 0.6;
        targetY = (-(clientY / rect.height) * 2 + 1) * 0.4;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('touchmove', handleTouchMove, { passive: true });

    // Animation Loop
    let animationFrameId;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const elapsedTime = clock.getElapsedTime();

      // Mouse Parallax Lerping
      mouseX += (targetX - mouseX) * 0.05;
      mouseY += (targetY - mouseY) * 0.05;

      masterGroup.rotation.y = mouseX + (isRotating ? elapsedTime * 0.22 : 0);
      masterGroup.rotation.x = -mouseY * 0.5 + 0.1;

      // Realistic ECG "Lub-Dub" Cardiac Rhythm
      const cardiacFreq = (bpm / 60);
      const cycle = (elapsedTime * cardiacFreq) % 1.0;
      let pulseScale = 1.0;
      let emissiveBoost = 0.0;

      if (cycle < 0.14) {
        // First Beat (Atrial/Ventricular Systole - Lub)
        const s = Math.sin((cycle / 0.14) * Math.PI);
        pulseScale = 1.0 + 0.12 * s;
        emissiveBoost = 0.3 * s;
      } else if (cycle >= 0.18 && cycle < 0.32) {
        // Second Beat (Dub)
        const s = Math.sin(((cycle - 0.18) / 0.14) * Math.PI);
        pulseScale = 1.0 + 0.06 * s;
        emissiveBoost = 0.15 * s;
      }

      heartGroup.scale.set(pulseScale, pulseScale * 1.02, pulseScale);
      organMaterial.emissiveIntensity = 0.4 + emissiveBoost;
      coronaryMaterial.emissiveIntensity = 0.7 + emissiveBoost * 1.5;
      internalPulseLight.intensity = 1.8 + emissiveBoost * 3.0;

      // Animate Erythrocytes
      for (let i = 0; i < bloodCells.length; i++) {
        const item = bloodCells[i];
        item.angle += item.speed * delta * 0.6;
        const currentRadius = item.radius + Math.sin(elapsedTime * 1.2 + i) * 0.2;
        
        item.mesh.position.x = Math.cos(item.angle) * currentRadius;
        item.mesh.position.z = Math.sin(item.angle) * currentRadius;
        item.mesh.position.y = item.baseY + Math.sin(elapsedTime * item.floatFreq + i) * 0.35;

        item.mesh.rotation.x += item.rotSpeedX * delta;
        item.mesh.rotation.y += item.rotSpeedY * delta;
      }

      // Animate Bioluminescent Particles
      const posAttr = particlesGeom.attributes.position;
      for (let i = 0; i < particlesCount; i++) {
        particleAngles[i] += particleSpeeds[i] * delta * 0.4;
        const angle = particleAngles[i];
        const r = particleRadii[i];
        
        particleHeights[i] += delta * 0.45;
        if (particleHeights[i] > 2.8) {
          particleHeights[i] = -2.8;
        }

        posAttr.setXYZ(
          i,
          Math.cos(angle) * r,
          particleHeights[i],
          Math.sin(angle) * r
        );
      }
      posAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };

    animate();

    // Resize Handler
    const handleResize = () => {
      if (!container) return;
      const newWidth = container.clientWidth;
      const newHeight = container.clientHeight;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('touchmove', handleTouchMove);
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
      bloodCellGeom.dispose();
      bloodCellMat.dispose();
      organMaterial.dispose();
      particlesGeom.dispose();
      particleMaterial.dispose();
      particleTexture.dispose();
    };
  }, [bpm, isRotating, webGlSupported]);

  return (
    <div className="relative w-full h-[460px] md:h-[580px] lg:h-[640px] flex items-center justify-center select-none overflow-hidden"
         style={{ minHeight: '440px', position: 'relative' }}>
      
      {/* 3D Canvas Mount Point */}
      {webGlSupported ? (
        <div 
          ref={containerRef} 
          className="w-full h-full cursor-grab active:cursor-grabbing flex items-center justify-center"
          style={{ width: '100%', height: '100%', position: 'absolute', inset: 0 }}
        />
      ) : (
        /* Graceful High-Fidelity 2D/SVG Fallback */
        <div className="flex flex-col items-center justify-center p-8 text-center"
             style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div className="animate-heartbeat" style={{ width: '160px', height: '160px', color: '#c51636' }}>
            <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: '100%', height: '100%', filter: 'drop-shadow(0 10px 20px rgba(197,22,54,0.4))' }}>
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
            </svg>
          </div>
          <p style={{ marginTop: '16px', color: '#64748b', fontSize: '0.9rem' }}>3D rendering accelerated in compatible browser mode</p>
        </div>
      )}

      {/* Floating Medical HUD Telemetry Badges */}
      <div style={{
        position: 'absolute',
        top: '20px',
        left: '20px',
        zIndex: 10,
        pointerEvents: 'auto',
      }}>
        <div className="glass-panel" style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          borderRadius: '30px',
        }}>
          <div className="live-pulse-dot" />
          <div>
            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', fontWeight: 600 }}>
              Live Cardiac Rhythm
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--crimson-primary)', fontFamily: 'var(--font-display)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Activity size={16} className="animate-heartbeat" />
              <span>{bpm} <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-secondary)' }}>BPM</span></span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Controls Overlay */}
      <div style={{
        position: 'absolute',
        bottom: '20px',
        right: '20px',
        zIndex: 10,
        display: 'flex',
        gap: '8px',
        pointerEvents: 'auto',
      }}>
        <button
          onClick={() => setIsRotating(prev => !prev)}
          title="Toggle Auto-Rotation"
          style={{
            background: isRotating ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 241, 242, 0.95)',
            border: '1px solid var(--glass-border)',
            borderRadius: '50%',
            width: '42px',
            height: '42px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: isRotating ? 'var(--crimson-primary)' : 'var(--text-muted)',
            boxShadow: 'var(--shadow-sm)',
            transition: 'all 0.2s',
          }}
        >
          <RotateCcw size={18} />
        </button>

        <button
          onClick={() => setBpm(b => (b === 72 ? 88 : b === 88 ? 64 : 72))}
          title="Adjust Pulse Rhythm"
          style={{
            background: 'rgba(255, 255, 255, 0.9)',
            border: '1px solid var(--glass-border)',
            borderRadius: '24px',
            padding: '0 14px',
            height: '42px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            cursor: 'pointer',
            fontSize: '0.82rem',
            fontWeight: 700,
            color: 'var(--text-secondary)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <Activity size={15} color="var(--crimson-primary)" />
          <span>Pulse: {bpm}</span>
        </button>
      </div>

      {/* Floating Erythrocyte Info Pill */}
      <div style={{
        position: 'absolute',
        bottom: '24px',
        left: '20px',
        zIndex: 10,
        pointerEvents: 'none',
      }}>
        <div className="glass-panel" style={{
          padding: '8px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          borderRadius: '20px',
          fontSize: '0.75rem',
          color: 'var(--text-secondary)',
        }}>
          <span style={{
            display: 'inline-block',
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            background: 'var(--crimson-primary)',
            boxShadow: '0 0 8px rgba(197, 22, 54, 0.8)',
          }} />
          <span>Interactive 3D Erythrocytes & Myocardium</span>
        </div>
      </div>
    </div>
  );
}
