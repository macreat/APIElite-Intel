import { useEffect, useRef } from "react";
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

/**
 * The Elite Intel mark as a 3D line object: the same three hexagons as the SVG
 * logo (TopBar EliteLogo paths), extruded into prisms and drawn only with lines.
 * It turns slowly, follows the pointer, and turns further as the hero scrolls away.
 */

// Hexagon centers and radius in the logo's SVG units (viewBox "22 22 56 60").
const R = 13.2;
const HEXES = [
  { cx: 50, cy: 43.2, color: 0x00d4aa, depth: 9, glow: true },
  { cx: 38, cy: 61.2, color: 0x2b6cb0, depth: 6, glow: false },
  { cx: 62, cy: 61.2, color: 0x2b6cb0, depth: 6, glow: false },
];
const NODES = [
  { x: 38, y: 48, color: 0x5eead4, r: 1.6 },
  { x: 62, y: 48, color: 0x5eead4, r: 1.6 },
  { x: 50, y: 56.4, color: 0x7eead4, r: 2.1 },
];
// Logo center, so the group rotates around the middle of the mark.
const CENTER = { x: 50, y: 52 };
// Orbit ring tilt: open enough to read as a hexagon around the mark, never as a flat line.
const RING_TILT = 1.12;

function hexShape(cx: number, cy: number): THREE.Shape {
  // Pointy-top hexagon, like the logo paths (first vertex straight up).
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 3;
    const x = cx - CENTER.x + R * Math.cos(angle);
    const y = -(cy - CENTER.y) + R * Math.sin(angle); // SVG y grows downward
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export interface HexSceneHandle {
  /** 0 at the top of the hero, 1 when it has scrolled away. */
  setProgress: (progress: number) => void;
  /** 0 hides the mark (small, spun away), 1 is the settled mark. Drive it with a tween for the hero entrance. */
  setEntrance: (value: number) => void;
}

interface HexSceneProps {
  onReady?: (handle: HexSceneHandle) => void;
  onUnsupported?: () => void;
  reducedMotion: boolean;
}

export function HexScene({ onReady, onUnsupported, reducedMotion }: HexSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      onUnsupported?.();
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 1000);
    camera.position.set(0, 0, 120);

    const mark = new THREE.Group();
    scene.add(mark);

    const materials: LineMaterial[] = [];
    // Every material that fades in with the entrance, with its resting opacity.
    const fades: Array<{ material: THREE.Material; base: number }> = [];
    const disposables: Array<{ dispose: () => void }> = [];

    for (const hex of HEXES) {
      const solid = new THREE.ExtrudeGeometry(hexShape(hex.cx, hex.cy), { depth: hex.depth, bevelEnabled: false });
      solid.translate(0, 0, -hex.depth / 2);
      const edges = new THREE.EdgesGeometry(solid);
      const lines = new LineSegmentsGeometry().fromEdgesGeometry(edges);
      const material = new LineMaterial({
        color: hex.color,
        linewidth: hex.glow ? 2.6 : 2,
        transparent: true,
        opacity: hex.glow ? 1 : 0.9,
      });
      materials.push(material);
      fades.push({ material, base: material.opacity });
      mark.add(new LineSegments2(lines, material));
      disposables.push(solid, edges, lines, material);

      if (hex.glow) {
        // A wider, faint copy reads as the mint glow of the logo.
        const halo = new LineMaterial({ color: hex.color, linewidth: 9, transparent: true, opacity: 0.12, depthWrite: false });
        materials.push(halo);
        fades.push({ material: halo, base: halo.opacity });
        mark.add(new LineSegments2(lines, halo));
        disposables.push(halo);
      }
    }

    for (const node of NODES) {
      const geometry = new THREE.SphereGeometry(node.r, 24, 16);
      const material = new THREE.MeshBasicMaterial({ color: node.color, transparent: true });
      fades.push({ material, base: 1 });
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.set(node.x - CENTER.x, -(node.y - CENTER.y), 0);
      mark.add(sphere);
      disposables.push(geometry, material);
    }

    // Orbit ring: a large flat hexagon outline that tilts opposite to the mark.
    // Coplanar triangle edges fall under EdgesGeometry's angle threshold, so only the outline remains.
    const ringFace = new THREE.ShapeGeometry(ringShape());
    const ringEdges = new THREE.EdgesGeometry(ringFace);
    const ringGeometry = new LineSegmentsGeometry().fromEdgesGeometry(ringEdges);
    const ringMaterial = new LineMaterial({ color: 0x2dd4bf, linewidth: 1.2, transparent: true, opacity: 0.35 });
    materials.push(ringMaterial);
    fades.push({ material: ringMaterial, base: ringMaterial.opacity });
    const ring = new LineSegments2(ringGeometry, ringMaterial);
    ring.rotation.x = RING_TILT;
    scene.add(ring);
    disposables.push(ringFace, ringEdges, ringGeometry, ringMaterial);

    let width = 1;
    let height = 1;
    function resize() {
      if (!host) return;
      width = host.clientWidth || 1;
      height = host.clientHeight || 1;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Keep the mark the same visual size on narrow screens.
      camera.position.z = width < 600 ? 150 : 120;
      camera.updateProjectionMatrix();
      for (const material of materials) material.resolution.set(width, height);
    }
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    function onPointer(event: PointerEvent) {
      pointer.tx = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (event.clientY / window.innerHeight - 0.5) * 2;
    }
    window.addEventListener("pointermove", onPointer, { passive: true });

    let progress = 0;
    let entrance = 1;
    let appliedEntrance = -1;
    onReady?.({
      setProgress: (value) => {
        progress = value;
      },
      setEntrance: (value) => {
        entrance = Math.min(1, Math.max(0, value));
      },
    });

    let visible = true;
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    visibility.observe(host);

    const timer = new THREE.Timer();
    let frame = 0;
    function render(timestamp?: number) {
      frame = requestAnimationFrame(render);
      if (!visible) return;
      timer.update(timestamp);
      const t = timer.getElapsed();
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      // At rest the mark faces the visitor and only sways, so it reads as the logo;
      // the full turn belongs to the scroll.
      const idle = reducedMotion ? 0 : Math.sin(t * 0.6) * 0.45;
      // Entrance: the mark grows from half size with a spin that settles into the idle pose.
      const settle = 1 - entrance;
      if (entrance !== appliedEntrance) {
        appliedEntrance = entrance;
        const alpha = Math.min(1, entrance * 2.2);
        for (const fade of fades) fade.material.opacity = fade.base * alpha;
        ring.visible = entrance > 0;
        mark.visible = entrance > 0;
      }
      mark.rotation.y = idle + progress * Math.PI * 1.2 + pointer.x * 0.35 + settle * settle * Math.PI * 1.6;
      mark.rotation.x = -0.18 + pointer.y * 0.25 + progress * 0.4;
      mark.position.y = reducedMotion ? 0 : Math.sin(t * 0.9) * 1.4;
      const scale = (0.5 + 0.5 * entrance) * (1 + progress * 0.35);
      mark.scale.setScalar(scale);
      ring.scale.setScalar(0.5 + 0.5 * entrance);
      ring.rotation.z = reducedMotion ? 0 : -t * 0.15;
      ring.rotation.x = RING_TILT - pointer.y * 0.1;
      renderer.render(scene, camera);
    }
    render();

    return () => {
      cancelAnimationFrame(frame);
      timer.dispose();
      window.removeEventListener("pointermove", onPointer);
      resizeObserver.disconnect();
      visibility.disconnect();
      for (const item of disposables) item.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onReady, onUnsupported, reducedMotion]);

  return <div ref={hostRef} className="hexscene" aria-hidden="true" />;
}

/** A large flat hexagon centered on the mark, for the orbit ring. */
function ringShape(): THREE.Shape {
  const shape = new THREE.Shape();
  const r = 36;
  for (let i = 0; i < 6; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 3;
    const x = r * Math.cos(angle);
    const y = r * Math.sin(angle);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}
