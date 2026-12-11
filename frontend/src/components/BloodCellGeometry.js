import * as THREE from 'three';

/**
 * Creates an authentic biconcave erythrocyte (red blood cell) geometry
 * using LatheGeometry with an anatomical cross-sectional thickness curve.
 */
export function createErythrocyteGeometry(radius = 0.5, segments = 32) {
  const points = [];
  const samples = 16;
  
  for (let i = 0; i <= samples; i++) {
    const t = i / samples; // 0 to 1 (center to outer edge)
    const r = t * radius;
    // Biconcave disc profile: thin at center (t=0), bulges at rim (t~0.7), tapers at edge (t=1)
    const thickness = 0.35 * Math.sin(t * Math.PI) * (0.4 + 0.6 * Math.sin(t * Math.PI * 0.9)) + 0.08 * (1 - t * t);
    points.push(new THREE.Vector2(r, thickness));
  }
  
  const latheGeom = new THREE.LatheGeometry(points, segments);
  latheGeom.computeVertexNormals();
  return latheGeom;
}

/**
 * Creates a high-fidelity procedural anatomical 3D heart model with:
 * - Left & right ventricles (conical apex)
 * - Atria / auricles
 * - Aorta arch with 3 brachiocephalic arterial branches
 * - Pulmonary trunk & branching pulmonary arteries
 * - Superior vena cava
 * - Coronary sulcus and glowing coronary arterial vessels
 */
export function createAnatomicalHeartModel() {
  const heartGroup = new THREE.Group();

  // Premium Organ Material (Ruby Crimson Tissue with glistening clearcoat & sheen)
  const organMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xaf132e),
    emissive: new THREE.Color(0x3b030d),
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.95,
    clearcoatRoughness: 0.12,
    transmission: 0.05,
    ior: 1.4,
    sheen: 0.9,
    sheenColor: new THREE.Color(0xff4365),
    sheenRoughness: 0.3,
  });

  // Ventricle Apex & Main Muscular Body (Sculpted organic mass)
  const ventricleGeom = new THREE.SphereGeometry(1.4, 48, 48);
  const pos = ventricleGeom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Sculpt into anatomical asymmetrical heart shape:
    // Narrow down towards apex at the bottom, tilt slightly left and forward
    if (y < 0) {
      const taper = 1.0 + y * 0.45;
      x *= taper;
      z *= taper;
      x -= y * 0.15; // apex points left
      z += y * 0.1;  // apex slightly forward
    } else {
      // widen the base/atrial plateau
      x *= 1.08;
      z *= 0.95;
    }
    // Groove for anterior interventricular sulcus
    if (Math.abs(x) < 0.25 && z > 0.5) {
      z -= 0.12 * Math.cos((x / 0.25) * (Math.PI / 2));
    }
    pos.setXYZ(i, x, y, z);
  }
  ventricleGeom.computeVertexNormals();

  const mainVentricles = new THREE.Mesh(ventricleGeom, organMaterial);
  mainVentricles.position.set(0, -0.2, 0);
  heartGroup.add(mainVentricles);

  // Left Atrium bulge
  const leftAtriumGeom = new THREE.SphereGeometry(0.75, 32, 32);
  const leftAtrium = new THREE.Mesh(leftAtriumGeom, organMaterial);
  leftAtrium.position.set(-0.65, 0.9, -0.25);
  leftAtrium.scale.set(1.1, 0.85, 0.95);
  heartGroup.add(leftAtrium);

  // Right Atrium / Auricle
  const rightAtriumGeom = new THREE.SphereGeometry(0.72, 32, 32);
  const rightAtrium = new THREE.Mesh(rightAtriumGeom, organMaterial);
  rightAtrium.position.set(0.7, 0.85, 0.05);
  rightAtrium.scale.set(1.05, 0.9, 0.9);
  heartGroup.add(rightAtrium);

  // Aorta Material (Brighter arterial crimson with glossy highlight)
  const arteryMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xd11a3d),
    emissive: new THREE.Color(0x40020d),
    roughness: 0.22,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  // Aorta Arch (Curving upward and back over the heart)
  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.6, 0.1),
    new THREE.Vector3(0.0, 1.4, 0.2),
    new THREE.Vector3(-0.35, 1.95, 0.0),
    new THREE.Vector3(-0.75, 1.7, -0.4),
    new THREE.Vector3(-0.85, 0.7, -0.55),
  ]);
  const aortaGeom = new THREE.TubeGeometry(aortaCurve, 40, 0.32, 24, false);
  const aorta = new THREE.Mesh(aortaGeom, arteryMaterial);
  heartGroup.add(aorta);

  // 3 Aortic Arch Branches (Brachiocephalic trunk, Left common carotid, Left subclavian)
  const branchConfigs = [
    { start: new THREE.Vector3(-0.15, 1.8, 0.1), dir: new THREE.Vector3(-0.1, 2.4, 0.15), radius: 0.09 },
    { start: new THREE.Vector3(-0.35, 1.9, 0.0), dir: new THREE.Vector3(-0.35, 2.5, 0.05), radius: 0.075 },
    { start: new THREE.Vector3(-0.55, 1.85, -0.15), dir: new THREE.Vector3(-0.6, 2.45, -0.15), radius: 0.075 },
  ];

  branchConfigs.forEach(({ start, dir, radius }) => {
    const branchCurve = new THREE.CatmullRomCurve3([start, dir]);
    const branchGeom = new THREE.TubeGeometry(branchCurve, 16, radius, 16, false);
    const branchMesh = new THREE.Mesh(branchGeom, arteryMaterial);
    heartGroup.add(branchMesh);
  });

  // Pulmonary Trunk & Branching Arteries (Cyan-tinted deoxygenated blue/crimson)
  const pulmonaryMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x942042),
    roughness: 0.3,
    metalness: 0.1,
    clearcoat: 0.8,
  });
  const pulmonaryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.25, 0.5, 0.45),
    new THREE.Vector3(0.2, 1.25, 0.3),
    new THREE.Vector3(0.05, 1.45, -0.1),
  ]);
  const pulmonaryGeom = new THREE.TubeGeometry(pulmonaryCurve, 32, 0.28, 20, false);
  const pulmonaryTrunk = new THREE.Mesh(pulmonaryGeom, pulmonaryMaterial);
  heartGroup.add(pulmonaryTrunk);

  // Superior Vena Cava (Right upper entrance)
  const svcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.8, 0.8, -0.1),
    new THREE.Vector3(0.85, 1.8, -0.15),
  ]);
  const svcGeom = new THREE.TubeGeometry(svcCurve, 20, 0.22, 18, false);
  const svc = new THREE.Mesh(svcGeom, pulmonaryMaterial);
  heartGroup.add(svc);

  // Glowing Coronary Arteries (Vascular network pulsing across myocardium)
  const coronaryMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xff2a55),
    emissive: new THREE.Color(0xe11d48),
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });

  const coronaryLeftCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.8, 0.5),
    new THREE.Vector3(-0.25, 0.3, 0.85),
    new THREE.Vector3(-0.45, -0.3, 0.9),
    new THREE.Vector3(-0.35, -1.0, 0.55),
    new THREE.Vector3(-0.2, -1.4, 0.2),
  ]);
  const coronaryLeftGeom = new THREE.TubeGeometry(coronaryLeftCurve, 36, 0.04, 12, false);
  const coronaryLeft = new THREE.Mesh(coronaryLeftGeom, coronaryMaterial);
  heartGroup.add(coronaryLeft);

  const coronaryRightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.4, 0.7, 0.4),
    new THREE.Vector3(0.7, 0.2, 0.6),
    new THREE.Vector3(0.65, -0.4, 0.65),
    new THREE.Vector3(0.3, -0.9, 0.5),
  ]);
  const coronaryRightGeom = new THREE.TubeGeometry(coronaryRightCurve, 28, 0.035, 12, false);
  const coronaryRight = new THREE.Mesh(coronaryRightGeom, coronaryMaterial);
  heartGroup.add(coronaryRight);

  return { heartGroup, organMaterial, arteryMaterial, coronaryMaterial };
}
