import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type OfficeSceneProps = {
  onSelect: (departmentId: string) => void;
  expanded?: boolean;
  dark?: boolean;
};

type Department = {
  id: string;
  name: string;
  number: string;
  x: number;
  z: number;
  w: number;
  d: number;
  anchor: [number, number, number];
};

// A single, connected floor plan. The people are static architectural figures,
// not worker statuses, and every monitor is deliberately blank.
const DEPARTMENTS: Department[] = [
  { id: "ceo", name: "الإدارة التنفيذية", number: "01", x: 6.8, z: -3.65, w: 5.35, d: 4.1, anchor: [7.1, 0.2, -2.05] },
  { id: "technical", name: "التحليل الفني", number: "02", x: -2.75, z: 3.45, w: 4.05, d: 3.55, anchor: [-2.55, 0.2, 4.82] },
  { id: "news", name: "الأخبار", number: "03", x: -7.25, z: 3.45, w: 4.2, d: 3.55, anchor: [-7.3, 0.2, 4.85] },
  { id: "gold", name: "الذهب", number: "04", x: -7.25, z: -0.25, w: 4.2, d: 3.3, anchor: [-7.4, 0.2, 0.98] },
  { id: "forex", name: "العملات", number: "05", x: -2.75, z: -0.25, w: 4.05, d: 3.3, anchor: [-2.7, 0.2, 1.04] },
  { id: "risk", name: "إدارة المخاطر", number: "06", x: 1.45, z: -3.65, w: 4.65, d: 4.1, anchor: [1.6, 0.2, -2.08] },
  { id: "strategy", name: "الاستراتيجيات", number: "07", x: 6.8, z: 0.25, w: 5.35, d: 2.8, anchor: [7.45, 0.2, 1.08] },
  { id: "meeting", name: "قاعة الاجتماعات", number: "08", x: 5.35, z: 3.8, w: 7.9, d: 3.1, anchor: [7.9, 0.2, 4.8] },
  { id: "monitor", name: "المراقبة", number: "09", x: -3.4, z: -3.65, w: 4.55, d: 4.1, anchor: [-3.35, 0.2, -2.08] },
  { id: "reports", name: "التقارير", number: "10", x: 1.75, z: 0.25, w: 4.05, d: 2.8, anchor: [1.85, 0.2, 1.08] },
  { id: "library", name: "المكتبة", number: "11", x: -7.7, z: -3.65, w: 3.85, d: 4.1, anchor: [-7.8, 0.2, -2.08] },
];

const OFFICE_CSS = `
.office-scene{--office-ink:#514a46;--office-muted:#8d8580;--office-burgundy:#7d2438;--office-paper:#f7f6f4;--office-line:#e6e1dc;--office-control:rgba(255,255,255,.93);position:relative;isolation:isolate;width:100%;overflow:hidden;border-radius:16px;background:var(--office-paper);color:var(--office-ink);font-family:inherit}
.office-scene.office-dark{--office-ink:#ece5df;--office-muted:#a69d98;--office-paper:#252323;--office-line:#49403e;--office-control:rgba(46,41,41,.95)}
.office-stage{position:relative;height:clamp(340px,48vw,425px);width:100%;overflow:hidden;background:radial-gradient(ellipse at 50% 53%,rgba(255,255,255,.55),transparent 67%)}
.office-expanded .office-stage{height:clamp(460px,66vh,660px)}
.office-canvas{position:absolute;inset:0;touch-action:none;outline:none}
.office-canvas canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}
.office-topline{position:absolute;top:18px;right:20px;left:20px;display:flex;align-items:center;justify-content:space-between;gap:12px;pointer-events:none;z-index:3}
.office-mark{display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.02em;color:var(--office-muted)}
.office-mark svg{color:var(--office-burgundy)}
.office-status{display:flex;gap:6px;align-items:center;font-size:10px;border:1px solid var(--office-line);padding:6px 9px;border-radius:30px;background:var(--office-control);color:var(--office-muted)}
.office-status-dot{width:5px;height:5px;border-radius:50%;background:#a69d91;flex-shrink:0}
.office-labels{position:absolute;inset:0;pointer-events:none;z-index:2}
.office-hotspot{position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;pointer-events:auto;width:26px;height:26px;border:1px solid rgba(125,36,56,.27);border-radius:50%;background:rgba(255,255,255,.96);color:#7d2438;box-shadow:0 2px 8px rgba(70,49,41,.12);font-family:inherit;font-size:9px;font-weight:700;cursor:pointer;transition:background .16s,color .16s,box-shadow .16s;will-change:transform;visibility:hidden;padding:0}
.office-hotspot:hover,.office-hotspot:focus-visible,.office-hotspot.office-hotspot-active{background:#7d2438;border-color:#7d2438;color:white;box-shadow:0 3px 12px rgba(125,36,56,.25);z-index:5}
.office-hotspot:focus-visible,.office-control:focus-visible,.office-dept-button:focus-visible{outline:3px solid #bc8c97;outline-offset:3px}
.office-hotspot-name{position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);padding:6px 10px;border:1px solid var(--office-line);border-radius:7px;background:var(--office-control);box-shadow:0 4px 16px rgba(49,35,29,.1);color:var(--office-ink);white-space:nowrap;font-size:11px;font-weight:500;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .16s}
.office-hotspot:hover .office-hotspot-name,.office-hotspot:focus-visible .office-hotspot-name,.office-hotspot.office-hotspot-active .office-hotspot-name{opacity:1;visibility:visible}
.office-controls{position:absolute;left:18px;bottom:16px;display:flex;gap:5px;z-index:4;direction:ltr;padding:4px;border:1px solid var(--office-line);border-radius:10px;background:var(--office-control);box-shadow:0 4px 15px rgba(56,44,37,.04)}
.office-control{display:grid;place-items:center;width:30px;height:30px;border:0;border-radius:6px;background:transparent;color:var(--office-ink);cursor:pointer;font-family:inherit}
.office-control:hover{background:rgba(125,36,56,.08);color:#7d2438}
.office-control:disabled{opacity:.35;cursor:default}
.office-gesture{position:absolute;right:20px;bottom:23px;display:flex;align-items:center;gap:7px;color:var(--office-muted);font-size:10px;pointer-events:none}
.office-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 20px;background:var(--office-control);border-top:1px solid var(--office-line);font-size:11px;line-height:1.7}
.office-footer-caption{display:flex;align-items:center;gap:7px}
.office-footer-count{font-size:10px;color:var(--office-muted);white-space:nowrap}
.office-departments{border-top:1px solid var(--office-line);background:var(--office-control);font-size:11px}
.office-departments summary{cursor:pointer;padding:9px 20px;color:var(--office-muted)}
.office-department-list{display:flex;flex-wrap:wrap;gap:7px;padding:4px 18px 14px}
.office-dept-button{font-family:inherit;display:flex;align-items:center;gap:7px;border:1px solid var(--office-line);border-radius:7px;padding:7px 10px;background:var(--office-paper);color:var(--office-ink);font-size:11px;cursor:pointer}
.office-dept-button:hover,.office-dept-button[aria-pressed=true]{border-color:#7d2438;color:#7d2438}
.office-dept-number{font-size:9px;color:#9e6f7a}
.office-fallback{position:absolute;inset:56px 20px 62px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:9px;color:var(--office-muted);font-size:12px}
.office-fallback svg{color:#a98e84;margin-bottom:2px}
.office-fallback strong{font-size:15px;font-weight:600;color:var(--office-ink)}
.office-fallback .office-department-list{justify-content:center;padding:9px 0 0;max-width:610px;overflow:auto}
.office-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:540px){.office-stage{height:350px}.office-expanded .office-stage{height:480px}.office-topline{top:13px;right:13px;left:13px}.office-mark{font-size:10px}.office-status{font-size:9px;padding:5px 7px}.office-hotspot{width:23px;height:23px;font-size:8px}.office-gesture{right:13px;font-size:9px}.office-controls{left:12px;bottom:14px}.office-footer{padding:11px 13px;font-size:10px}.office-footer-count{font-size:9px}.office-fallback{inset:54px 13px 60px}.office-fallback .office-dept-button{font-size:10px;padding:5px 7px}}
@media(prefers-reduced-motion:reduce){.office-hotspot,.office-hotspot-name{transition:none}}
`;

function OfficeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <path d="m3 9 9-5 9 5v9l-9 5-9-5V9Z" />
      <path d="m3 9 9 5 9-5M12 14v9M7.5 6.5l9 5v9" />
    </svg>
  );
}

/** Standalone phase-one HQ: schematic architecture, no live/simulated market data. */
export default function OfficeScene({ onSelect, expanded = false, dark = false }: OfficeSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const hotspotRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const selectRef = useRef(onSelect);
  const apiRef = useRef<{ zoom: (amount: number) => void; reset: () => void; highlight: (id: string | null) => void } | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const selectedRef = useRef<string | null>(null);
  selectRef.current = onSelect;
  selectedRef.current = selected;

  const choose = (id: string) => {
    setSelected(id);
    apiRef.current?.highlight(id);
    selectRef.current(id);
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let contextLost = false;
    let frame = 0;
    let renderer: THREE.WebGLRenderer | undefined;
    let resizeObserver: ResizeObserver | undefined;
    let removeListeners = () => {};
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const scene = new THREE.Scene();
    const root = new THREE.Group();
    scene.add(root);
    setFailed(false);
    setReady(false);
    setZoomLevel(1);
    setHovered(null);

    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      removeListeners();
      apiRef.current = null;
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      scene.traverse(object => {
        if (object instanceof THREE.DirectionalLight) object.shadow.dispose();
      });
      renderer?.renderLists.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer?.domElement.remove();
      for (const element of Object.values(hotspotRefs.current)) {
        if (element) element.style.visibility = "hidden";
      }
    };

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      mount.appendChild(canvas);

      const standard = (color: string, roughness = 0.8, metalness = 0) => {
        const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
        materials.add(material);
        return material;
      };
      const palette = {
        floor: standard("#f0eeea"), slab: standard("#d9d6d0"), wall: standard("#d3d1cb"),
        wallTop: standard("#eeece7"), oak: standard("#b99570", 0.7), oakLight: standard("#cfb18b", 0.65),
        oakEdge: standard("#a68461"), darkOak: standard("#8d7158"), white: standard("#f4f2ed"),
        frame: standard("#777875", 0.52, 0.18), charcoal: standard("#414447"), screen: standard("#242c31", 0.4),
        chair: standard("#797c78"), burgundy: standard("#7d2438"), rug: standard("#822d41", 1),
        rugEdge: standard("#a85e6b", 1), fabric: standard("#c5bcb1", 1), cream: standard("#e6ded1", 1),
        green: standard("#63775a"), greenLight: standard("#879574"), greenDark: standard("#4f6350"),
        soil: standard("#665347"), terracotta: standard("#b98d74"), brass: standard("#af9870", 0.42, 0.45),
        skin: standard("#c89a7d"), skinLight: standard("#ddb89b"), hair: standard("#4e403a"),
        shirt: standard("#e2ded7"), trousers: standard("#53545a"), seam: standard("#e2dfd9"),
      };
      const glass = new THREE.MeshPhysicalMaterial({ color: "#afc5c3", transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.06, depthWrite: false, side: THREE.DoubleSide });
      materials.add(glass);
      const bookMaterials = ["#7d2438", "#a89c86", "#737f7c", "#e0d3be", "#615e5b", "#b18d77"].map(color => standard(color));
      const geometryCache = new Map<string, THREE.BufferGeometry>();
      const cached = (key: string, make: () => THREE.BufferGeometry) => {
        let geometry = geometryCache.get(key);
        if (!geometry) { geometry = make(); geometryCache.set(key, geometry); geometries.add(geometry); }
        return geometry;
      };
      const boxGeometry = cached("unit-box", () => new THREE.BoxGeometry(1, 1, 1));
      const box = (parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, shadow = true) => {
        const mesh = new THREE.Mesh(boxGeometry, material);
        mesh.position.set(x, y, z); mesh.scale.set(w, h, d);
        mesh.castShadow = shadow; mesh.receiveShadow = true;
        parent.add(mesh); return mesh;
      };
      const cylinder = (parent: THREE.Object3D, x: number, y: number, z: number, radius: number, height: number, material: THREE.Material, topRadius = radius, sides = 12) => {
        const geometry = cached(`cyl-${radius}-${topRadius}-${height}-${sides}`, () => new THREE.CylinderGeometry(topRadius, radius, height, sides));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
        parent.add(mesh); return mesh;
      };
      const rounded = (parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, radius = 0.08) => {
        const key = `round-${w}-${h}-${d}-${radius}`;
        const geometry = cached(key, () => {
          const r = Math.min(radius, w / 3, d / 3);
          const shape = new THREE.Shape();
          shape.moveTo(-w / 2 + r, -d / 2);
          shape.lineTo(w / 2 - r, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
          shape.lineTo(w / 2, d / 2 - r); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
          shape.lineTo(-w / 2 + r, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
          shape.lineTo(-w / 2, -d / 2 + r); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
          const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 5, steps: 1 });
          geo.rotateX(-Math.PI / 2); geo.translate(0, -h / 2, 0);
          return geo;
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
        parent.add(mesh); return mesh;
      };
      const groupAt = (parent: THREE.Object3D, x: number, z: number, rotation = 0) => {
        const group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = rotation; parent.add(group); return group;
      };
      const sphereGeometry = cached("leaf", () => new THREE.IcosahedronGeometry(1, 0));
      const ellipsoid = (parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number, material: THREE.Material) => {
        const mesh = new THREE.Mesh(sphereGeometry, material);
        mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; parent.add(mesh); return mesh;
      };
      const plant = (parent: THREE.Object3D, x: number, z: number, size = 1) => {
        const group = groupAt(parent, x, z); group.scale.setScalar(size);
        cylinder(group, 0, 0.2, 0, 0.25, 0.4, palette.white, 0.3);
        cylinder(group, 0, 0.405, 0, 0.245, 0.018, palette.soil);
        cylinder(group, 0, 0.72, 0, 0.035, 0.7, palette.darkOak, 0.025, 6);
        for (let i = 0; i < 7; i++) {
          const angle = i * 2.399;
          const leaf = ellipsoid(group, Math.cos(angle) * 0.18, 0.79 + (i % 3) * 0.17, Math.sin(angle) * 0.18, 0.2, 0.32, 0.16, i % 2 ? palette.green : palette.greenLight);
          leaf.rotation.set(Math.sin(angle) * 0.4, angle, Math.cos(angle) * 0.4);
        }
      };
      const chair = (parent: THREE.Object3D, x: number, z: number, rotation = 0, material: THREE.Material = palette.chair, executive = false) => {
        const group = groupAt(parent, x, z, rotation);
        cylinder(group, 0, 0.26, 0, 0.045, 0.38, palette.frame, 0.045, 8);
        for (let i = 0; i < 5; i++) {
          const spoke = box(group, 0, 0.1, 0, 0.62, 0.045, 0.055, palette.frame);
          spoke.rotation.y = (i * Math.PI * 2) / 5;
        }
        rounded(group, 0, 0.49, 0, 0.66, 0.13, 0.63, material, 0.12);
        const back = rounded(group, 0, executive ? 0.97 : 0.88, 0.26, 0.65, executive ? 0.78 : 0.57, 0.12, material, 0.05);
        back.rotation.x = -0.08;
        for (const side of [-1, 1]) {
          box(group, side * 0.34, 0.65, 0.06, 0.035, 0.25, 0.045, palette.frame);
          rounded(group, side * 0.34, 0.78, 0.015, 0.09, 0.045, 0.36, material, 0.03);
        }
        return group;
      };
      const person = (parent: THREE.Object3D, x: number, z: number, rotation = 0, variant = 0) => {
        const group = groupAt(parent, x, z, rotation);
        const clothing = variant % 3 === 0 ? palette.burgundy : variant % 3 === 1 ? palette.shirt : palette.charcoal;
        const skin = variant % 2 ? palette.skinLight : palette.skin;
        rounded(group, 0, 0.9, 0.005, 0.39, 0.5, 0.24, clothing, 0.065);
        ellipsoid(group, 0, 1.29, -0.01, 0.16, 0.2, 0.16, skin);
        ellipsoid(group, 0, 1.4, 0.035, 0.166, 0.12, 0.155, palette.hair);
        for (const side of [-1, 1]) {
          box(group, side * 0.12, 0.56, -0.17, 0.14, 0.15, 0.46, palette.trousers);
          box(group, side * 0.12, 0.32, -0.36, 0.125, 0.43, 0.13, palette.trousers);
          rounded(group, side * 0.12, 0.11, -0.42, 0.16, 0.12, 0.25, palette.charcoal, 0.045);
          const arm = box(group, side * 0.25, 0.88, -0.13, 0.115, 0.13, 0.42, clothing);
          arm.rotation.x = -0.18;
          ellipsoid(group, side * 0.25, 0.89, -0.35, 0.073, 0.055, 0.085, skin);
        }
      };
      const monitor = (parent: THREE.Object3D, x: number, z: number, width = 0.8) => {
        rounded(parent, x, 1.14, z, 0.35, 0.035, 0.22, palette.frame, 0.025);
        box(parent, x, 1.32, z + 0.015, 0.065, 0.34, 0.07, palette.frame);
        rounded(parent, x, 1.56, z, width, 0.51, 0.065, palette.charcoal, 0.03);
        box(parent, x, 1.57, z + 0.037, width - 0.065, 0.445, 0.008, palette.screen, false);
      };
      const desk = (parent: THREE.Object3D, x: number, z: number, rotation = 0, occupied = false, dual = false, variant = 0, width = 1.8) => {
        const group = groupAt(parent, x, z, rotation);
        rounded(group, 0, 1.06, 0, width, 0.12, 0.86, palette.oakLight, 0.09);
        for (const side of [-1, 1]) {
          box(group, side * (width / 2 - 0.16), 0.53, 0, 0.08, 1, 0.64, palette.white);
          box(group, side * (width / 2 - 0.16), 0.075, 0, 0.34, 0.045, 0.68, palette.frame);
        }
        box(group, 0, 0.77, -0.24, width - 0.24, 0.3, 0.045, palette.white);
        if (dual) { monitor(group, -0.43, -0.18, 0.73); monitor(group, 0.4, -0.18, 0.73); }
        else monitor(group, 0.08, -0.17, 0.85);
        rounded(group, 0, 1.131, 0.19, 0.56, 0.025, 0.18, palette.frame, 0.025);
        rounded(group, 0.47, 1.135, 0.19, 0.11, 0.035, 0.15, palette.charcoal, 0.04);
        cylinder(group, -width / 2 + 0.22, 1.2, 0.14, 0.07, 0.16, palette.white);
        chair(group, 0, 0.85);
        if (occupied) person(group, 0, 0.85, 0, variant);
        return group;
      };
      const bookshelf = (parent: THREE.Object3D, x: number, z: number, width = 2.6, rotation = 0) => {
        const group = groupAt(parent, x, z, rotation);
        box(group, 0, 1.03, -0.17, width, 2.06, 0.065, palette.darkOak);
        for (const side of [-1, 1]) box(group, side * (width / 2 - 0.045), 1.03, 0, 0.09, 2.06, 0.42, palette.oak);
        for (let level = 0; level < 4; level++) {
          const y = 0.12 + level * 0.61;
          box(group, 0, y, 0, width, 0.09, 0.44, palette.oakLight);
          if (level < 3) {
            for (let i = 0; i < Math.floor(width / 0.2) - 2; i++) {
              const height = 0.3 + ((i * 3 + level * 2) % 4) * 0.043;
              const book = box(group, -width / 2 + 0.2 + i * 0.195, y + height / 2 + 0.06, 0.025, 0.125, height, 0.25, bookMaterials[(i + level * 2) % bookMaterials.length]);
              if (i === 3 || i === 8) book.rotation.z = -0.1;
              box(group, book.position.x, y + 0.13, 0.154, 0.084, 0.018, 0.005, palette.cream, false);
            }
          }
        }
      };
      const sofa = (parent: THREE.Object3D, x: number, z: number, rotation = 0, width = 1.8) => {
        const group = groupAt(parent, x, z, rotation);
        rounded(group, 0, 0.37, 0, width, 0.5, 0.86, palette.fabric, 0.16);
        rounded(group, 0, 0.73, -0.32, width, 0.53, 0.22, palette.cream, 0.09);
        for (const side of [-1, 1]) rounded(group, side * (width / 2 - 0.1), 0.65, 0.02, 0.2, 0.4, 0.8, palette.cream, 0.07);
        for (const side of [-1, 1]) rounded(group, side * width * 0.19, 0.65, 0.04, width * 0.35, 0.1, 0.6, palette.fabric, 0.06);
        rounded(group, width * 0.24, 0.82, -0.11, 0.31, 0.27, 0.14, palette.burgundy, 0.06);
      };
      const glassWall = (parent: THREE.Object3D, x: number, z: number, length: number, rotation = 0, height = 1.4) => {
        const group = groupAt(parent, x, z, rotation);
        box(group, 0, height / 2 + 0.05, 0, length, height, 0.035, glass, false);
        box(group, 0, 0.08, 0, length, 0.12, 0.09, palette.wall);
        box(group, 0, height + 0.06, 0, length, 0.045, 0.045, palette.frame);
        const sections = Math.ceil(length / 1.55);
        for (let i = 0; i <= sections; i++) box(group, -length / 2 + i * length / sections, height / 2 + 0.06, 0, 0.035, height, 0.055, palette.frame);
        // A fine frosting stripe keeps the glazing readable without opaque room boxes.
        box(group, 0, 0.69, 0.023, length, 0.055, 0.006, glass, false);
      };
      const partition = (parent: THREE.Object3D, x: number, z: number, length: number, rotation = 0, height = 0.94) => {
        const group = groupAt(parent, x, z, rotation);
        box(group, 0, height / 2, 0, length, height, 0.12, palette.wall);
        box(group, 0, height + 0.025, 0, length + 0.025, 0.05, 0.15, palette.wallTop);
      };

      // Raised stone plinth, connected circulation, and a deliberately open front.
      rounded(root, 0, -0.26, 0, 20.4, 0.4, 12.3, palette.slab, 0.27);
      rounded(root, 0, -0.035, 0, 20.35, 0.08, 12.25, palette.floor, 0.25);
      rounded(root, -0.25, -0.38, 6.22, 3.1, 0.16, 0.55, palette.white, 0.1);
      for (let x = -9; x <= 9; x += 1.5) box(root, x, 0.006, 0, 0.009, 0.005, 12, palette.seam, false);
      for (let z = -4.5; z <= 4.5; z += 1.5) box(root, 0, 0.008, z, 20, 0.005, 0.009, palette.seam, false);
      partition(root, 0, -5.94, 20.1, 0, 1.67);
      partition(root, -9.96, -2.57, 6.7, Math.PI / 2, 1.35);
      glassWall(root, 9.97, -2.35, 7.15, Math.PI / 2, 1.55);
      // Architectural mullions on the exterior, not a grid of eleven rooms.
      for (let x = -8.8; x < 10; x += 2.45) {
        box(root, x, 1.93, -5.94, 0.08, 0.55, 0.13, palette.frame);
      }
      box(root, 0, 2.2, -5.94, 20.1, 0.07, 0.13, palette.wallTop);
      box(root, 0, 1.94, -5.955, 20, 0.45, 0.025, glass, false);
      // Shared passage between the back offices and the two open studio rows.
      glassWall(root, -7.72, -1.55, 3.75);
      glassWall(root, -3.38, -1.55, 3.3);
      glassWall(root, 1.4, -1.55, 3.45);
      glassWall(root, 6.95, -1.55, 3.65);
      partition(root, 4.05, -3.74, 4.28, Math.PI / 2, 1.46);
      partition(root, -5.66, -3.86, 3.9, Math.PI / 2, 1.16);
      partition(root, -0.9, -3.87, 3.92, Math.PI / 2, 1.03);
      partition(root, -5.04, 0.02, 2.12, Math.PI / 2, 0.76);
      partition(root, -5.04, 3.5, 2.5, Math.PI / 2, 0.76);
      partition(root, 4.08, 0.03, 2.12, Math.PI / 2, 0.82);
      glassWall(root, 5.32, 2.0, 7.2, 0, 0.94);

      const departmentGroups = new Map<string, THREE.Group>();
      const highlights = new Map<string, THREE.Mesh>();
      for (const department of DEPARTMENTS) {
        const group = new THREE.Group(); group.userData.departmentId = department.id;
        root.add(group); departmentGroups.set(department.id, group);
        const targetMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
        materials.add(targetMaterial);
        const target = box(group, department.x, 0.028, department.z, department.w, 0.018, department.d, targetMaterial, false);
        target.userData.departmentId = department.id;
        const highlightMaterial = new THREE.MeshBasicMaterial({ color: "#7d2438", transparent: true, opacity: 0.055, depthWrite: false });
        materials.add(highlightMaterial);
        const highlight = rounded(group, department.x, 0.043, department.z, department.w - 0.14, 0.007, department.d - 0.12, highlightMaterial, 0.16);
        highlight.castShadow = false; highlight.visible = false;
        highlights.set(department.id, highlight);
      }
      const area = (id: string) => departmentGroups.get(id)!;

      // Back-left library: full shelves, reading nook, a quiet shared lounge.
      const library = area("library");
      rounded(library, -7.72, 0.028, -3.68, 3.7, 0.035, 4.14, palette.cream, 0.08);
      bookshelf(library, -7.65, -5.56, 3.5);
      bookshelf(library, -9.55, -3.7, 2.3, Math.PI / 2);
      sofa(library, -7.65, -3.85, 0, 1.9);
      cylinder(library, -7.6, 0.45, -2.75, 0.47, 0.1, palette.oakLight);
      cylinder(library, -7.6, 0.22, -2.75, 0.09, 0.4, palette.brass);
      rounded(library, -7.66, 0.519, -2.75, 0.36, 0.04, 0.27, bookMaterials[0], 0.02);
      plant(library, -6.17, -2.5, 0.87);

      const monitoring = area("monitor");
      desk(monitoring, -4.18, -4.38, 0, true, true, 2, 1.8);
      desk(monitoring, -2.13, -4.38, 0, false, true, 0, 1.8);
      // Blank wall-mounted screens, with no invented readings or charts.
      for (const x of [-4.33, -3.2, -2.07]) {
        rounded(monitoring, x, 1.5, -5.76, 0.95, 0.6, 0.09, palette.charcoal, 0.025);
        box(monitoring, x, 1.5, -5.704, 0.89, 0.54, 0.009, palette.screen, false);
      }
      plant(monitoring, -1.46, -2.27, 0.74);

      const risk = area("risk");
      desk(risk, 0.34, -4.14, 0, false, false, 0, 1.8);
      desk(risk, 2.46, -4.14, 0, true, false, 1, 1.8);
      rounded(risk, 1.49, 0.58, -5.51, 3.65, 1.09, 0.5, palette.white, 0.05);
      for (const x of [0.65, 1.45, 2.25]) box(risk, x, 0.6, -5.244, 0.012, 0.84, 0.008, palette.seam, false);
      plant(risk, 3.43, -2.21, 0.83);

      const executive = area("ceo");
      rounded(executive, 6.85, 0.025, -3.72, 5.32, 0.035, 4.24, palette.oakLight, 0.08);
      for (let x = 4.35; x <= 9.4; x += 0.27) box(executive, x, 0.048, -3.74, 0.009, 0.004, 4.1, palette.oak, false);
      // Oak feature wall with understated vertical battens.
      box(executive, 6.92, 1.15, -5.82, 5.55, 2.3, 0.12, palette.oak);
      for (let x = 4.3; x < 9.6; x += 0.2) box(executive, x, 1.15, -5.74, 0.047, 2.3, 0.045, palette.oakLight);
      rounded(executive, 6.5, 1.07, -3.92, 2.55, 0.15, 1.03, palette.oakEdge, 0.13);
      box(executive, 5.63, 0.54, -3.92, 0.15, 1.01, 0.83, palette.darkOak);
      rounded(executive, 7.34, 0.53, -3.92, 0.6, 1.04, 0.9, palette.oak, 0.04);
      monitor(executive, 6.48, -3.72, 0.89);
      rounded(executive, 5.8, 1.164, -3.69, 0.42, 0.035, 0.31, palette.burgundy, 0.025);
      chair(executive, 6.49, -4.82, Math.PI, palette.charcoal, true);
      person(executive, 6.49, -4.82, Math.PI, 2);
      chair(executive, 5.75, -2.91, 0, palette.fabric);
      chair(executive, 7.1, -2.91, 0, palette.fabric);
      sofa(executive, 8.98, -3.68, -Math.PI / 2, 1.62);
      plant(executive, 9.27, -5.04, 1.16);
      plant(executive, 4.62, -2.12, 0.88);
      // Minimal artwork: abstract physical plaques, not an information display.
      rounded(executive, 6.35, 1.65, -5.63, 0.7, 0.69, 0.075, palette.cream, 0.025);
      cylinder(executive, 6.35, 1.65, -5.573, 0.21, 0.028, palette.burgundy).rotation.x = Math.PI / 2;

      const gold = area("gold");
      desk(gold, -8.21, -0.66, 0, true, false, 1, 1.73);
      desk(gold, -6.29, -0.66, 0, false, false, 0, 1.73);
      const forex = area("forex");
      desk(forex, -3.73, -0.66, 0, false, true, 0, 1.75);
      desk(forex, -1.72, -0.66, 0, true, false, 2, 1.75);
      const news = area("news");
      desk(news, -8.24, 3.29, 0, false, false, 0, 1.73);
      desk(news, -6.3, 3.29, 0, true, false, 0, 1.73);
      const technical = area("technical");
      desk(technical, -3.74, 3.29, 0, true, true, 1, 1.75);
      desk(technical, -1.71, 3.29, 0, false, true, 0, 1.75);
      // Slim shared planters make an open campus instead of equal room boxes.
      for (const x of [-9.35, -5.04, -0.42]) {
        rounded(root, x, 0.29, 1.59, 0.45, 0.56, 0.9, palette.white, 0.065);
        for (const z of [1.38, 1.78]) {
          ellipsoid(root, x, 0.7, z, 0.22, 0.26, 0.24, palette.green);
          ellipsoid(root, x + 0.05, 0.87, z, 0.14, 0.22, 0.17, palette.greenLight);
        }
      }
      plant(root, -9.36, 5.32, 1.02);
      plant(root, -0.5, 5.32, 0.83);

      const reports = area("reports");
      desk(reports, 1.27, -0.15, 0, false, false, 0, 2.08);
      rounded(reports, 3.06, 0.49, -0.65, 0.78, 0.94, 0.64, palette.white, 0.06);
      for (let y = 0.24; y < 0.9; y += 0.24) {
        box(reports, 3.06, y, -0.319, 0.65, 0.016, 0.012, palette.seam, false);
        box(reports, 3.06, y + 0.08, -0.3, 0.16, 0.025, 0.025, palette.frame);
      }
      rounded(reports, 3.06, 1.02, -0.65, 0.56, 0.12, 0.45, palette.charcoal, 0.045);
      rounded(reports, 3.06, 1.095, -0.63, 0.4, 0.028, 0.3, palette.white, 0.018);

      const strategy = area("strategy");
      sofa(strategy, 8.51, -0.1, -Math.PI / 2, 1.82);
      sofa(strategy, 5.25, -0.18, Math.PI / 2, 1.5);
      rounded(strategy, 6.97, 0.42, -0.08, 1.24, 0.11, 0.77, palette.oakLight, 0.22);
      for (const x of [6.57, 7.37]) box(strategy, x, 0.2, -0.08, 0.06, 0.4, 0.48, palette.frame);
      rounded(strategy, 6.91, 0.491, -0.05, 0.36, 0.035, 0.27, palette.burgundy, 0.02);
      plant(strategy, 9.31, 0.95, 0.9);

      const meeting = area("meeting");
      rounded(meeting, 5.28, 0.032, 3.96, 7.27, 0.04, 3.5, palette.rugEdge, 0.2);
      rounded(meeting, 5.28, 0.057, 3.96, 7.11, 0.018, 3.34, palette.rug, 0.16);
      rounded(meeting, 5.16, 1.05, 3.78, 4.6, 0.16, 1.18, palette.oakLight, 0.36);
      for (const x of [3.58, 6.75]) {
        rounded(meeting, x, 0.55, 3.78, 0.18, 0.98, 0.79, palette.darkOak, 0.06);
        rounded(meeting, x, 0.09, 3.78, 0.63, 0.045, 0.88, palette.frame, 0.08);
      }
      for (let i = 0; i < 4; i++) {
        const x = 3.68 + i * 0.97;
        chair(meeting, x, 2.68, Math.PI, palette.burgundy);
        chair(meeting, x, 4.9, 0, palette.burgundy);
      }
      chair(meeting, 2.34, 3.77, -Math.PI / 2, palette.burgundy);
      chair(meeting, 7.96, 3.77, Math.PI / 2, palette.burgundy);
      // Conference table accessories are only physical objects.
      rounded(meeting, 5.16, 1.151, 3.77, 0.38, 0.035, 0.26, palette.charcoal, 0.05);
      cylinder(meeting, 4.39, 1.2, 3.8, 0.09, 0.16, palette.white);
      cylinder(meeting, 6.1, 1.2, 3.8, 0.09, 0.16, palette.white);
      plant(meeting, 9.37, 5.28, 1.1);
      plant(root, 0.51, 2.17, 0.81);

      // A soft contact-shadow receiver below the entire raised slab.
      const shadowMaterial = new THREE.ShadowMaterial({ opacity: dark ? 0.2 : 0.13 });
      materials.add(shadowMaterial);
      const ground = new THREE.Mesh(cached("ground", () => new THREE.PlaneGeometry(200, 200)), shadowMaterial);
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.475; ground.receiveShadow = true; scene.add(ground);
      scene.add(new THREE.HemisphereLight("#ffffff", "#bdb3a5", 2.3));
      scene.add(new THREE.AmbientLight("#ffffff", 0.45));
      const sun = new THREE.DirectionalLight("#fff4e4", 3.25);
      sun.position.set(-7, 18, 9); sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 0.5, far: 50 });
      sun.shadow.normalBias = 0.025; sun.shadow.bias = -0.0002; sun.shadow.radius = 4;
      scene.add(sun);
      const fill = new THREE.DirectionalLight("#e8eff4", 1.0); fill.position.set(9, 8, -8); scene.add(fill);

      const camera = new THREE.OrthographicCamera(-15, 15, 10, -10, 0.1, 150);
      const target = new THREE.Vector3(0, 0.6, 0);
      const initialAngle = Math.PI * 0.235;
      let angle = initialAngle;
      let zoom = 1;
      let width = Math.max(mount.clientWidth, 1);
      let height = Math.max(mount.clientHeight, 1);
      let dirty = true;
      let chosen: string | null = selectedRef.current;
      let pointerHover: string | null = null;
      let lastHover: string | null = null;
      let dragging: { id: number; startX: number; startY: number; lastX: number; moved: boolean; type: string } | null = null;
      const touchPointers = new Map<number, { x: number; y: number }>();
      let pinchDistance = 0;
      let pinched = false;
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const projected = new THREE.Vector3();
      const viewPoint = new THREE.Vector3();
      const bounds: THREE.Vector3[] = [];
      for (const x of [-10.5, 10.5]) for (const y of [-0.48, 2.5]) for (const z of [-6.3, 6.7]) bounds.push(new THREE.Vector3(x, y, z));
      const updateCamera = () => {
        camera.position.set(Math.sin(angle) * 29, 27, Math.cos(angle) * 29);
        camera.lookAt(target); camera.updateMatrixWorld();
        const aspect = width / height;
        let extentX = 0, extentY = 0;
        for (const corner of bounds) {
          viewPoint.copy(corner).applyMatrix4(camera.matrixWorldInverse);
          extentX = Math.max(extentX, Math.abs(viewPoint.x));
          extentY = Math.max(extentY, Math.abs(viewPoint.y));
        }
        const halfHeight = Math.max(extentY, extentX / aspect) * (width < 540 ? 1.15 : 1.1);
        camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect;
        camera.top = halfHeight; camera.bottom = -halfHeight;
        camera.zoom = zoom; camera.updateProjectionMatrix(); dirty = true;
      };
      const highlight = (id: string | null) => {
        chosen = id;
        for (const [departmentId, mesh] of highlights) mesh.visible = departmentId === (pointerHover || chosen);
        dirty = true;
      };
      const hover = (id: string | null) => {
        pointerHover = id;
        if (id !== lastHover) { lastHover = id; setHovered(id); }
        canvas.style.cursor = dragging?.moved ? "grabbing" : id ? "pointer" : "grab";
        for (const [departmentId, mesh] of highlights) mesh.visible = departmentId === (id || chosen);
        dirty = true;
      };
      const pick = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects([...departmentGroups.values()], true);
        for (const hit of hits) {
          if (highlights.has(hit.object.parent?.userData.departmentId) && !hit.object.visible) continue;
          let object: THREE.Object3D | null = hit.object;
          while (object) {
            if (typeof object.userData.departmentId === "string") return object.userData.departmentId as string;
            object = object.parent;
          }
        }
        return null;
      };
      const changeZoom = (value: number) => {
        zoom = THREE.MathUtils.clamp(value, 0.8, 1.65);
        camera.zoom = zoom; camera.updateProjectionMatrix();
        setZoomLevel(zoom); dirty = true;
      };
      apiRef.current = {
        zoom: amount => changeZoom(zoom + amount),
        reset: () => { angle = initialAngle; changeZoom(1); updateCamera(); hover(null); },
        highlight: id => { highlight(id); hover(id); },
      };
      const resize = () => {
        if (disposed || !renderer) return;
        width = Math.max(mount.clientWidth, 1); height = Math.max(mount.clientHeight, 1);
        renderer.setSize(width, height, false); updateCamera();
      };
      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0) return;
        touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touchPointers.size === 2) {
          const points = [...touchPointers.values()];
          pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
          pinched = true;
          if (dragging) dragging.moved = true;
        } else {
          pinched = false;
          dragging = { id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, moved: false, type: event.pointerType };
        }
        canvas.setPointerCapture(event.pointerId);
      };
      const onPointerMove = (event: PointerEvent) => {
        if (touchPointers.has(event.pointerId)) touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touchPointers.size === 2) {
          const points = [...touchPointers.values()];
          const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
          if (pinchDistance > 0) changeZoom(zoom * distance / pinchDistance);
          pinchDistance = distance;
          return;
        }
        if (dragging && dragging.id === event.pointerId) {
          const dx = event.clientX - dragging.startX;
          const dy = event.clientY - dragging.startY;
          if (Math.hypot(dx, dy) > 6) dragging.moved = true;
          if (dragging.moved) {
            angle -= (event.clientX - dragging.lastX) * 0.006;
            updateCamera(); hover(null);
          }
          dragging.lastX = event.clientX;
        } else if (event.pointerType !== "touch") hover(pick(event.clientX, event.clientY));
      };
      const onPointerUp = (event: PointerEvent) => {
        touchPointers.delete(event.pointerId);
        if (dragging?.id === event.pointerId && !dragging.moved && !pinched) {
          const id = pick(event.clientX, event.clientY);
          if (id) { setSelected(id); highlight(id); selectRef.current(id); }
        }
        if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        if (touchPointers.size === 0) { dragging = null; pinched = false; pinchDistance = 0; }
        else if (pinched) {
          const [id, point] = [...touchPointers.entries()][0];
          dragging = { id, startX: point.x, startY: point.y, lastX: point.x, moved: true, type: "touch" };
        }
        hover(event.pointerType === "touch" ? null : pick(event.clientX, event.clientY));
      };
      const onPointerCancel = () => {
        touchPointers.clear(); dragging = null; pinched = false; pinchDistance = 0; hover(null);
      };
      const onPointerLeave = () => { if (!dragging) hover(null); };
      const onWheel = (event: WheelEvent) => {
        // Ordinary wheel scrolling remains page scrolling; Ctrl/Command + wheel zooms.
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault(); changeZoom(zoom * Math.exp(-event.deltaY * 0.003));
      };
      const onContextLost = (event: Event) => {
        event.preventDefault(); contextLost = true; cancelAnimationFrame(frame); setReady(false); setFailed(true);
        for (const element of Object.values(hotspotRefs.current)) if (element) element.style.visibility = "hidden";
      };
      const onContextRestored = () => { if (!disposed) { contextLost = false; setFailed(false); setReady(true); dirty = true; renderFrame(); } };
      const onVisibility = () => { if (!document.hidden) dirty = true; };
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerCancel);
      canvas.addEventListener("pointerleave", onPointerLeave);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      canvas.addEventListener("webglcontextlost", onContextLost);
      canvas.addEventListener("webglcontextrestored", onContextRestored);
      document.addEventListener("visibilitychange", onVisibility);
      removeListeners = () => {
        canvas.removeEventListener("pointerdown", onPointerDown); canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp); canvas.removeEventListener("pointercancel", onPointerCancel);
        canvas.removeEventListener("pointerleave", onPointerLeave); canvas.removeEventListener("wheel", onWheel);
        canvas.removeEventListener("webglcontextlost", onContextLost); canvas.removeEventListener("webglcontextrestored", onContextRestored);
        document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener("resize", resize);
      };
      if (typeof ResizeObserver !== "undefined") { resizeObserver = new ResizeObserver(resize); resizeObserver.observe(mount); }
      else window.addEventListener("resize", resize);
      const renderFrame = () => {
        if (disposed || contextLost) return;
        if (dirty && !document.hidden && renderer) {
          renderer.render(scene, camera);
          dirty = false;
        }
        // Project HTML labels each frame, including after a context-restoration
        // React commit; the actual GPU render only runs when the view changes.
        if (!document.hidden) {
          for (const department of DEPARTMENTS) {
            const element = hotspotRefs.current[department.id];
            if (!element) continue;
            projected.set(...department.anchor).project(camera);
            const x = (projected.x * 0.5 + 0.5) * width;
            const y = (-projected.y * 0.5 + 0.5) * height;
            element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
            element.style.visibility = projected.z > -1 && projected.z < 1 && x > 15 && x < width - 15 && y > 50 && y < height - 45 ? "visible" : "hidden";
          }
        }
        if (!contextLost) frame = requestAnimationFrame(renderFrame);
      };
      resize();
      highlight(chosen);
      root.updateMatrixWorld(true);
      renderFrame();
      setReady(true);
    } catch (error) {
      // Unsupported, blocked, or lost WebGL never prevents department selection.
      console.warn("OfficeScene: 3D view unavailable; using accessible department list.", error);
      cleanup();
      setReady(false); setFailed(true);
    }
    return cleanup;
  }, [dark]);

  const focusDepartment = (id: string | null) => {
    setHovered(id); apiRef.current?.highlight(id ?? selected);
  };
  const departmentButtons = () => DEPARTMENTS.map(department => (
    <button className="office-dept-button" key={department.id} type="button" aria-pressed={selected === department.id} onClick={() => choose(department.id)}>
      <span className="office-dept-number" aria-hidden="true">{department.number}</span>{department.name}
    </button>
  ));

  return (
    <section className={`office-scene${expanded ? " office-expanded" : ""}${dark ? " office-dark" : ""}`} dir="rtl" aria-label="المقر التفاعلي" aria-busy={!ready && !failed}>
      <style>{OFFICE_CSS}</style>
      <div className="office-stage">
        <div className="office-canvas" ref={mountRef} style={{ visibility: failed ? "hidden" : "visible" }} />
        <div className="office-topline">
          <span className="office-mark"><OfficeIcon />المقر الرئيسي<span aria-hidden="true" style={{ opacity: 0.5 }}> / </span>الطابق 01</span>
          <span className="office-status"><span className="office-status-dot" />بانتظار بيانات السوق</span>
        </div>
        {!failed && (
          <div className="office-labels" aria-label="اختر قسماً">
            {DEPARTMENTS.map(department => (
              <button
                key={department.id}
                ref={element => { hotspotRefs.current[department.id] = element; }}
                type="button"
                className={`office-hotspot${hovered === department.id || selected === department.id ? " office-hotspot-active" : ""}`}
                aria-label={`اختيار ${department.name}`}
                aria-pressed={selected === department.id}
                onClick={() => choose(department.id)}
                onMouseEnter={() => focusDepartment(department.id)}
                onMouseLeave={() => focusDepartment(null)}
                onFocus={() => focusDepartment(department.id)}
                onBlur={() => focusDepartment(null)}
              >
                <span aria-hidden="true">{department.number}</span>
                <span className="office-hotspot-name" aria-hidden="true">{department.name}</span>
              </button>
            ))}
          </div>
        )}
        {failed ? (
          <div className="office-fallback" role="status">
            <OfficeIcon size={36} />
            <strong>اختر قسمك من المقر</strong>
            <span>العرض ثلاثي الأبعاد غير متاح على هذا الجهاز. جميع الأقسام متاحة أدناه.</span>
            <div className="office-department-list">{departmentButtons()}</div>
          </div>
        ) : (
          <>
            {!ready && <div className="office-fallback" role="status"><OfficeIcon size={30} /><span>جارٍ تجهيز المقر…</span></div>}
            <div className="office-controls" role="group" aria-label="التحكم في عرض المقر">
              <button className="office-control" type="button" disabled={!ready || zoomLevel >= 1.65} onClick={() => apiRef.current?.zoom(0.15)} title="تكبير" aria-label="تكبير المقر">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
              </button>
              <button className="office-control" type="button" disabled={!ready || zoomLevel <= 0.8} onClick={() => apiRef.current?.zoom(-0.15)} title="تصغير" aria-label="تصغير المقر">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M4 10h12" /></svg>
              </button>
              <span style={{ width: 1, margin: "5px 2px", background: "var(--office-line)" }} aria-hidden="true" />
              <button className="office-control" type="button" disabled={!ready} onClick={() => apiRef.current?.reset()} title="إعادة ضبط العرض" aria-label="إعادة ضبط زاوية المقر والتكبير">
                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M4 8a6.2 6.2 0 1 1 .4 5M4 3v5h5" /></svg>
              </button>
            </div>
            <span className="office-gesture"><svg width="17" height="12" viewBox="0 0 20 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true"><path d="m4 3-3 4 3 4m12-8 3 4-3 4M1 7h18" /></svg>اسحب للتدوير · اضغط للاختيار</span>
          </>
        )}
      </div>
      <div className="office-footer">
        <span className="office-footer-caption"><OfficeIcon size={14} />مقر تفاعلي · اختر قسماً للتعرّف على فريقه</span>
        <span className="office-footer-count">11 قسماً</span>
      </div>
      {!failed && (
        <details className="office-departments">
          <summary>دليل الأقسام</summary>
          <div className="office-department-list">{departmentButtons()}</div>
        </details>
      )}
      <span className="office-sr-only" role="status" aria-live="polite">
        {selected ? `تم اختيار ${DEPARTMENTS.find(department => department.id === selected)?.name}` : "يمكن اختيار الأقسام بأزرار المقر أو من دليل الأقسام. المشهد توضيحي، وليس عرضاً لنشاط الفريق."}
      </span>
    </section>
  );
}
