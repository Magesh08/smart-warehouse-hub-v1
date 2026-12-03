import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Bot, Home, Pause, Play, Plus, Repeat, RotateCcw, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { InventoryItem, Order } from "@/api/types";

type CameraPreset = "iso" | "top" | "follow" | "dock";

type AgvPhase =
  | "idle"
  | "to_aisle_entry"
  | "to_shelf"
  | "align_shelf"
  | "raise_lift"
  | "extend_fork"
  | "retract_cargo"
  | "lower_lift"
  | "to_aisle_exit"
  | "to_dock"
  | "dropoff"
  | "return_home";

interface MissionInfo {
  agvId: string;
  orderId: string;
  sku: string;
  rack: string;
  slot: string;
  phase: AgvPhase;
  label: string;
}

interface Warehouse3DViewerProps {
  items: InventoryItem[];
  orders: Order[];
  onQuickOrder?: (item: InventoryItem) => void;
  creatingOrder?: boolean;
}

const RACK_COORDS: Record<string, { x: number; z: number; aisleZ: number; facing: number }> = {
  A1: { x: -5.5, z: -5.2, aisleZ: -2.8, facing: -Math.PI / 2 },
  A2: { x: -1.8, z: -5.2, aisleZ: -2.8, facing: -Math.PI / 2 },
  B1: { x: 2.2, z: -5.2, aisleZ: -2.8, facing: -Math.PI / 2 },
  B3: { x: 5.8, z: -5.2, aisleZ: -2.8, facing: -Math.PI / 2 },
  C1: { x: -5.5, z: 0.4, aisleZ: 2.8, facing: -Math.PI / 2 },
  C2: { x: -1.8, z: 0.4, aisleZ: 2.8, facing: -Math.PI / 2 },
  D1: { x: 2.2, z: 0.4, aisleZ: 2.8, facing: -Math.PI / 2 },
  D2: { x: 5.8, z: 0.4, aisleZ: 2.8, facing: -Math.PI / 2 },
};

const DOCK_POS = new THREE.Vector3(6.8, 0, 6.4);
const HOME_SPOTS = [
  new THREE.Vector3(-7.6, 0, 5.8),
  new THREE.Vector3(-5.8, 0, 5.8),
  new THREE.Vector3(-4.0, 0, 5.8),
  new THREE.Vector3(-2.2, 0, 5.8),
];

function getRackPos(rack: string) {
  if (RACK_COORDS[rack]) return RACK_COORDS[rack];
  const keys = Object.keys(RACK_COORDS);
  const idx = Math.abs(rack.charCodeAt(0) + (rack.charCodeAt(1) || 0)) % keys.length;
  return RACK_COORDS[keys[idx]];
}

function phaseLabel(phase: AgvPhase, rack: string, slot: string, sku: string): string {
  switch (phase) {
    case "to_aisle_entry":
    case "to_shelf":
      return `Navigating to Rack ${rack} · ${slot}`;
    case "align_shelf":
      return `Aligning at Rack ${rack} · ${slot}`;
    case "raise_lift":
      return `Raising lift to shelf tier (${sku})`;
    case "extend_fork":
      return `Extending fork & gripping ${sku}`;
    case "retract_cargo":
      return `Pulling ${sku} onto cargo deck`;
    case "lower_lift":
      return `Securing ${sku} for transport`;
    case "to_aisle_exit":
    case "to_dock":
      return `Transporting ${sku} → Dispatch Dock`;
    case "dropoff":
      return `Unloading ${sku} at Dispatch Dock`;
    case "return_home":
      return `Returning to Charging Bay`;
    default:
      return "Standby at Charging Bay";
  }
}

export function Warehouse3DViewer({
  items,
  orders,
  onQuickOrder,
  creatingOrder = false,
}: Warehouse3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>("iso");
  const presetRef = useRef<CameraPreset>("iso");
  const [missions, setMissions] = useState<MissionInfo[]>([]);
  const [selectedSku, setSelectedSku] = useState<string>("");
  const [loopActive, setLoopActive] = useState(false);
  const loopActiveRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const parkAllTriggerRef = useRef(0);
  const resetAllTriggerRef = useRef(0);
  const loopCursorRef = useRef(0);

  const availableItems = useMemo(
    () => items.filter((i) => i.quantity > 0),
    [items]
  );

  useEffect(() => {
    if (!selectedSku && availableItems.length > 0) {
      setSelectedSku(availableItems[0].sku);
    }
  }, [availableItems, selectedSku]);

  // Keep latest items & orders in refs so animation loop can react cleanly
  const itemsRef = useRef<InventoryItem[]>(items);
  itemsRef.current = items;
  const ordersRef = useRef<Order[]>(orders);
  ordersRef.current = orders;

  // Manual trigger queue for instant demo picks
  const manualPickQueueRef = useRef<Array<{ orderId: string; sku: string; rack: string; slot: string }>>([]);
  const dispatchedOrderIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    loopActiveRef.current = loopActive;
  }, [loopActive]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Watch incoming pending/picking orders and queue AGV picks automatically
  useEffect(() => {
    const activeOrders = orders.filter(
      (o) => (o.status === "pending" || o.status === "picking") && !dispatchedOrderIdsRef.current.has(o.orderId)
    );
    for (const order of activeOrders) {
      dispatchedOrderIdsRef.current.add(order.orderId);
      const firstItem = order.items?.[0];
      const inv = items.find((i) => i.sku === firstItem?.sku) || availableItems[0];
      if (inv) {
        manualPickQueueRef.current.push({
          orderId: order.orderId,
          sku: inv.sku,
          rack: inv.rack,
          slot: inv.slot,
        });
      }
    }
  }, [orders, items, availableItems]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 420;

    // ── Scene, Camera, Renderer ───────────────────────────────────
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#070b14");
    scene.fog = new THREE.FogExp2("#070b14", 0.022);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // ── Orbit State (Mouse Drag + Wheel Zoom) ─────────────────────
    let spherical = { theta: Math.PI / 4, phi: Math.PI / 3.2, radius: 19 };
    const lookTarget = new THREE.Vector3(0, 0.8, 0.5);
    let isDragging = false;
    let prevMouse = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevMouse = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevMouse.x;
      const dy = e.clientY - prevMouse.y;
      prevMouse = { x: e.clientX, y: e.clientY };
      spherical.theta -= dx * 0.007;
      spherical.phi = Math.max(0.25, Math.min(Math.PI / 2.15, spherical.phi - dy * 0.007));
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      spherical.radius = Math.max(8, Math.min(32, spherical.radius + e.deltaY * 0.015));
    };

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    domEl.addEventListener("wheel", onWheel, { passive: false });

    // ── Lighting ──────────────────────────────────────────────────
    const ambient = new THREE.AmbientLight("#b8c7e0", 0.7);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight("#60a5fa", "#0f172a", 0.55);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight("#ffffff", 1.35);
    dirLight.position.set(12, 18, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 50;
    dirLight.shadow.camera.left = -14;
    dirLight.shadow.camera.right = 14;
    dirLight.shadow.camera.top = 14;
    dirLight.shadow.camera.bottom = -14;
    scene.add(dirLight);

    const dockLight = new THREE.PointLight("#22d3ee", 2.2, 12);
    dockLight.position.set(DOCK_POS.x, 3.2, DOCK_POS.z);
    scene.add(dockLight);

    // ── Warehouse Floor & Markings ────────────────────────────────
    const floorGeo = new THREE.PlaneGeometry(24, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#0d1424",
      roughness: 0.85,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(24, 24, "#1e293b", "#131d31");
    grid.position.y = 0.005;
    scene.add(grid);

    // Glowing AGV guide lanes
    const laneMat = new THREE.MeshBasicMaterial({ color: "#06b6d4", transparent: true, opacity: 0.35 });
    const createLane = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), laneMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.012, z);
      scene.add(m);
    };
    createLane(0, -2.8, 15.5, 0.12); // Aisle 1 (A/B racks)
    createLane(0, 2.8, 15.5, 0.12);  // Aisle 2 (C/D racks)
    createLane(8.2, 1.8, 0.12, 9.4); // East express corridor -> Dock
    createLane(-8.2, 1.8, 0.12, 9.4); // West express corridor -> Charging

    // ── Dispatch Dock Zone ────────────────────────────────────────
    const dockPad = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 2.8),
      new THREE.MeshStandardMaterial({ color: "#0f293a", roughness: 0.6 })
    );
    dockPad.rotation.x = -Math.PI / 2;
    dockPad.position.set(DOCK_POS.x, 0.015, DOCK_POS.z);
    dockPad.receiveShadow = true;
    scene.add(dockPad);

    const dockBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(3.8, 0.06, 2.8)),
      new THREE.LineBasicMaterial({ color: "#22d3ee" })
    );
    dockBorder.position.set(DOCK_POS.x, 0.03, DOCK_POS.z);
    scene.add(dockBorder);

    // Dispatch Conveyor / Pallet Platform
    const palletBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.18, 1.4),
      new THREE.MeshStandardMaterial({ color: "#334155", metalness: 0.4, roughness: 0.5 })
    );
    palletBase.position.set(DOCK_POS.x + 0.6, 0.09, DOCK_POS.z + 0.4);
    palletBase.castShadow = true;
    palletBase.receiveShadow = true;
    scene.add(palletBase);

    // Charging Bay Pads
    HOME_SPOTS.forEach((spot) => {
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.52, 24),
        new THREE.MeshBasicMaterial({ color: "#10b981", side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(spot.x, 0.018, spot.z);
      scene.add(pad);
    });

    // ── 3D Racks & Shelf Crates ───────────────────────────────────
    const uprightMat = new THREE.MeshStandardMaterial({ color: "#334155", metalness: 0.6, roughness: 0.4 });
    const beamMat = new THREE.MeshStandardMaterial({ color: "#f97316", metalness: 0.35, roughness: 0.45 });
    const shelfMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.7 });

    const shelfCrates = new Map<string, { mesh: THREE.Mesh; homePos: THREE.Vector3 }>();

    Object.entries(RACK_COORDS).forEach(([rackName, pos], rackIdx) => {
      const rackGroup = new THREE.Group();
      rackGroup.position.set(pos.x, 0, pos.z);

      // 4 corner uprights
      const postGeo = new THREE.BoxGeometry(0.1, 3.0, 0.1);
      [
        [-1.25, -0.55],
        [1.25, -0.55],
        [-1.25, 0.55],
        [1.25, 0.55],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(postGeo, uprightMat);
        post.position.set(px, 1.5, pz);
        post.castShadow = true;
        rackGroup.add(post);
      });

      // 3 shelf levels
      const tiers = [0.55, 1.45, 2.35];
      tiers.forEach((ty) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 1.15), shelfMat);
        shelf.position.set(0, ty, 0);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        rackGroup.add(shelf);

        const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.08, 0.06), beamMat);
        frontBeam.position.set(0, ty, 0.58);
        rackGroup.add(frontBeam);
      });

      scene.add(rackGroup);

      // Populate crates on tiers for this rack
      const rackItems = itemsRef.current.filter((it) => it.rack === rackName);
      const slotsToRender = rackItems.length > 0 ? rackItems : [{ sku: `BOX-${rackName}`, status: "in-stock" } as any];

      slotsToRender.slice(0, 3).forEach((it, idx) => {
        if (it.status === "out-of-stock") return;
        const tierY = tiers[idx % tiers.length] + 0.28;
        const offsetX = idx === 0 ? -0.6 : idx === 1 ? 0.6 : 0;
        const crateColor = it.status === "low-stock" ? "#f59e0b" : rackIdx % 2 === 0 ? "#38bdf8" : "#10b981";

        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.44, 0.56),
          new THREE.MeshStandardMaterial({
            color: crateColor,
            roughness: 0.4,
            metalness: 0.2,
          })
        );
        const worldPos = new THREE.Vector3(pos.x + offsetX, tierY, pos.z + 0.12);
        crate.position.copy(worldPos);
        crate.castShadow = true;
        crate.receiveShadow = true;
        scene.add(crate);

        shelfCrates.set(`${rackName}:${it.sku}`, { mesh: crate, homePos: worldPos.clone() });
      });
    });

    // ── Build Realistic Articulated 3D AGVs ───────────────────────
    interface AgvRig {
      id: string;
      root: THREE.Group;
      wheels: THREE.Mesh[];
      lidar: THREE.Mesh;
      liftGroup: THREE.Group;
      forkGroup: THREE.Group;
      beaconMat: THREE.MeshBasicMaterial;
      home: THREE.Vector3;
      phase: AgvPhase;
      phaseTimer: number;
      targetRack: string;
      targetSlot: string;
      targetSku: string;
      orderId: string;
      targetShelfY: number;
      carriedCrate: THREE.Mesh | null;
      waypoints: THREE.Vector3[];
      wpIdx: number;
    }

    const createAgv = (id: string, home: THREE.Vector3): AgvRig => {
      const root = new THREE.Group();
      root.position.copy(home);

      // Chassis
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.28, 1.25),
        new THREE.MeshStandardMaterial({ color: "#1e293b", metalness: 0.65, roughness: 0.35 })
      );
      body.position.y = 0.22;
      body.castShadow = true;
      root.add(body);

      // Cyan accent trim
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 0.06, 1.28),
        new THREE.MeshStandardMaterial({ color: "#06b6d4", emissive: "#0891b2", emissiveIntensity: 0.5 })
      );
      trim.position.y = 0.28;
      root.add(trim);

      // 4 Wheels
      const wheelGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16);
      const wheelMat = new THREE.MeshStandardMaterial({ color: "#090d16", roughness: 0.9 });
      const wheels: THREE.Mesh[] = [];
      [
        [-0.48, 0.12, 0.4],
        [0.48, 0.12, 0.4],
        [-0.48, 0.12, -0.4],
        [0.48, 0.12, -0.4],
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, wy, wz);
        root.add(w);
        wheels.push(w);
      });

      // Spinning LiDAR dome on front
      const lidar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 0.14, 16),
        new THREE.MeshStandardMaterial({ color: "#0ea5e9", emissive: "#0284c7", emissiveIntensity: 0.8 })
      );
      lidar.position.set(0, 0.44, 0.46);
      root.add(lidar);

      // Status LED beacon
      const beaconMat = new THREE.MeshBasicMaterial({ color: "#10b981" });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), beaconMat);
      beacon.position.set(0, 0.56, -0.46);
      root.add(beacon);

      // Vertical Scissor Lift Mast + Platform
      const liftGroup = new THREE.Group();
      liftGroup.position.set(0, 0.38, -0.05);
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 0.06, 0.74),
        new THREE.MeshStandardMaterial({ color: "#475569", metalness: 0.5, roughness: 0.4 })
      );
      liftGroup.add(deck);

      // Telescopic Fork Carriage
      const forkGroup = new THREE.Group();
      const forkMat = new THREE.MeshStandardMaterial({ color: "#94a3b8", metalness: 0.7, roughness: 0.3 });
      [-0.2, 0.2].forEach((fx) => {
        const tine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.72), forkMat);
        tine.position.set(fx, 0.04, 0.1);
        forkGroup.add(tine);
      });
      liftGroup.add(forkGroup);
      root.add(liftGroup);

      scene.add(root);

      return {
        id,
        root,
        wheels,
        lidar,
        liftGroup,
        forkGroup,
        beaconMat,
        home: home.clone(),
        phase: "idle",
        phaseTimer: 0,
        targetRack: "A1",
        targetSlot: "S01",
        targetSku: "SKU-1001",
        orderId: "",
        targetShelfY: 0.55,
        carriedCrate: null,
        waypoints: [],
        wpIdx: 0,
      };
    };

    const agvs: AgvRig[] = [
      createAgv("AMR-01", HOME_SPOTS[0]),
      createAgv("AMR-02", HOME_SPOTS[1]),
      createAgv("AMR-03", HOME_SPOTS[2]),
      createAgv("AMR-04", HOME_SPOTS[3]),
    ];

    const isInsideRack = (x: number, z: number): boolean => {
      for (const pos of Object.values(RACK_COORDS)) {
        if (Math.abs(x - pos.x) < 1.65 && Math.abs(z - pos.z) < 0.95) {
          return true;
        }
      }
      return false;
    };

    const pickClearCorridorX = (agv: AgvRig, candidates: number[]): number => {
      let bestX = candidates[0];
      let bestScore = Infinity;
      for (const cx of candidates) {
        let congestion = 0;
        for (const other of agvs) {
          if (other === agv || other.phase === "idle") continue;
          if (Math.abs(other.root.position.x - cx) < 1.7) {
            congestion += 10;
          }
          // Also check if another AGV's next waypoint uses this corridor
          const nextWp = other.waypoints[other.wpIdx];
          if (nextWp && Math.abs(nextWp.x - cx) < 1.2) {
            congestion += 4;
          }
        }
        const distPenalty = Math.abs(agv.root.position.x - cx) * 0.15;
        const score = congestion + distPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestX = cx;
        }
      }
      return bestX;
    };

    const startMission = (
      agv: AgvRig,
      task: { orderId: string; sku: string; rack: string; slot: string }
    ) => {
      const rackInfo = getRackPos(task.rack);
      const crateInfo = shelfCrates.get(`${task.rack}:${task.sku}`);
      const shelfY = crateInfo ? crateInfo.homePos.y - 0.15 : 0.7;
      const corridorX = pickClearCorridorX(agv, [-8.2, 0.2, 8.2]);

      agv.orderId = task.orderId;
      agv.targetSku = task.sku;
      agv.targetRack = task.rack;
      agv.targetSlot = task.slot;
      agv.targetShelfY = Math.max(0.38, Math.min(2.3, shelfY));
      agv.phase = "to_aisle_entry";
      agv.phaseTimer = 0;
      agv.waypoints = [
        new THREE.Vector3(corridorX, 0, agv.root.position.z),
        new THREE.Vector3(corridorX, 0, rackInfo.aisleZ),
        new THREE.Vector3(rackInfo.x, 0, rackInfo.aisleZ),
        new THREE.Vector3(rackInfo.x, 0, rackInfo.z + 1.35),
      ];
      agv.wpIdx = 0;
      agv.beaconMat.color.set("#f59e0b");
    };

    // Trigger 1 initial ambient pick so the scene feels alive on first load
    if (itemsRef.current.length > 0) {
      const first = itemsRef.current.find((i) => i.quantity > 0) || itemsRef.current[0];
      startMission(agvs[0], {
        orderId: "ORD-LIVE",
        sku: first.sku,
        rack: first.rack,
        slot: first.slot,
      });
    }

    // ── Animation Loop ────────────────────────────────────────────
    const clock = new THREE.Clock();
    let frameId = 0;
    let lastHudSync = 0;
    let handledPark = 0;
    let handledReset = 0;

    const returnCrateToShelf = (agv: AgvRig) => {
      if (agv.carriedCrate) {
        agv.forkGroup.remove(agv.carriedCrate);
        const crateEntry = shelfCrates.get(`${agv.targetRack}:${agv.targetSku}`);
        if (crateEntry) {
          crateEntry.mesh.position.copy(crateEntry.homePos);
          scene.add(crateEntry.mesh);
        }
        agv.carriedCrate = null;
      }
      agv.forkGroup.position.z = 0;
      agv.liftGroup.position.y = 0.38;
    };

    const moveTowards = (agv: AgvRig, target: THREE.Vector3, speed: number, dt: number): boolean => {
      const toTarget = new THREE.Vector3().subVectors(target, agv.root.position);
      toTarget.y = 0;
      const dist = toTarget.length();
      if (dist < 0.12) {
        agv.root.position.x = target.x;
        agv.root.position.z = target.z;
        return true;
      }

      const desiredDir = toTarget.clone().normalize();
      const steer = desiredDir.clone();
      let speedFactor = 1.0;

      // Dynamic collision avoidance & lateral rerouting around other AGVs
      const agvIdx = agvs.indexOf(agv);
      for (let i = 0; i < agvs.length; i++) {
        const other = agvs[i];
        if (other === agv) continue;

        const diff = new THREE.Vector3().subVectors(agv.root.position, other.root.position);
        diff.y = 0;
        const d = diff.length();

        // 1. Hard minimum separation so AGVs never overlap
        if (d < 1.45 && d > 0.001) {
          const push = diff.clone().normalize().multiplyScalar((1.45 - d) * 2.5);
          steer.add(push);
        }

        // 2. Forward obstacle check: steer around into clear lane
        if (d < 2.6 && d > 0.001) {
          const toOther = diff.clone().negate().normalize();
          const aheadDot = desiredDir.dot(toOther);
          if (aheadDot > 0.25) {
            // Perpendicular left/right options
            const right = new THREE.Vector3(-desiredDir.z, 0, desiredDir.x);
            const left = right.clone().negate();
            const probeDist = 1.25;
            const rightClear = !isInsideRack(
              agv.root.position.x + right.x * probeDist,
              agv.root.position.z + right.z * probeDist
            );
            const sideDir = rightClear ? right : left;
            const avoidWeight = (2.6 - d) * 1.4;
            steer.addScaledVector(sideDir, avoidWeight);

            // Lower-priority AGV yields slightly in tight spots
            if (d < 1.65 && agvIdx > i && other.phase !== "idle") {
              speedFactor = Math.min(speedFactor, 0.35);
            }
          }
        }
      }

      if (steer.lengthSq() > 0.0001) {
        steer.normalize();
      } else {
        steer.copy(desiredDir);
      }

      const step = Math.min(dist, speed * speedFactor * dt);
      const nextX = THREE.MathUtils.clamp(agv.root.position.x + steer.x * step, -10.5, 10.5);
      const nextZ = THREE.MathUtils.clamp(agv.root.position.z + steer.z * step, -7.8, 7.8);

      // Keep clear of rack footprints when sidestepping
      if (!isInsideRack(nextX, nextZ)) {
        agv.root.position.x = nextX;
        agv.root.position.z = nextZ;
      } else {
        agv.root.position.x += desiredDir.x * step * 0.5;
        agv.root.position.z += desiredDir.z * step * 0.5;
      }

      // Smoothly rotate AGV toward movement direction
      const targetAngle = Math.atan2(steer.x, steer.z);
      let angleDiff = targetAngle - agv.root.rotation.y;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      agv.root.rotation.y += angleDiff * Math.min(1, dt * 8);

      // Spin wheels
      agv.wheels.forEach((w) => {
        w.rotation.x += step * 5;
      });
      return false;
    };

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const rawDt = Math.min(clock.getDelta(), 0.05);
      const dt = pausedRef.current ? 0 : rawDt;
      const elapsed = clock.getElapsedTime();

      // Handle Reset command
      if (resetAllTriggerRef.current !== handledReset) {
        handledReset = resetAllTriggerRef.current;
        manualPickQueueRef.current = [];
        agvs.forEach((agv) => {
          returnCrateToShelf(agv);
          agv.root.position.copy(agv.home);
          agv.root.rotation.y = 0;
          agv.phase = "idle";
          agv.phaseTimer = 0;
          agv.orderId = "";
          agv.waypoints = [];
          agv.wpIdx = 0;
          agv.beaconMat.color.set("#10b981");
        });
        spherical = { theta: Math.PI / 4, phi: Math.PI / 3.2, radius: 19 };
        lookTarget.set(0, 0.8, 0.5);
      }

      // Handle Park to Station command
      if (parkAllTriggerRef.current !== handledPark) {
        handledPark = parkAllTriggerRef.current;
        manualPickQueueRef.current = [];
        agvs.forEach((agv) => {
          if (agv.phase === "idle") return;
          returnCrateToShelf(agv);
          const rackInfo = getRackPos(agv.targetRack);
          agv.orderId = "";
          agv.waypoints = [
            new THREE.Vector3(agv.root.position.x, 0, rackInfo.aisleZ),
            new THREE.Vector3(-8.2, 0, rackInfo.aisleZ),
            new THREE.Vector3(-8.2, 0, agv.home.z),
            agv.home.clone(),
          ];
          agv.wpIdx = 0;
          agv.phase = "return_home";
          agv.phaseTimer = 0;
          agv.beaconMat.color.set("#10b981");
        });
      }

      // Assign queued orders to idle AGVs
      if (!pausedRef.current && manualPickQueueRef.current.length > 0) {
        const idleAgv = agvs.find((a) => a.phase === "idle");
        if (idleAgv) {
          const nextTask = manualPickQueueRef.current.shift()!;
          startMission(idleAgv, nextTask);
        }
      }

      // Continuous loop mode: keep dispatching idle AGVs across non-busy inventory shelves
      if (!pausedRef.current && loopActiveRef.current) {
        const pool = itemsRef.current.filter((i) => i.quantity > 0);
        if (pool.length > 0) {
          const idleAgv = agvs.find((a) => a.phase === "idle");
          if (idleAgv) {
            const busyRacks = new Set(
              agvs.filter((a) => a.phase !== "idle").map((a) => a.targetRack)
            );
            const freePool = pool.filter((i) => !busyRacks.has(i.rack));
            const sourcePool = freePool.length > 0 ? freePool : pool;
            const pickItem = sourcePool[loopCursorRef.current % sourcePool.length];
            loopCursorRef.current++;
            startMission(idleAgv, {
              orderId: `LOOP-${100 + (loopCursorRef.current % 900)}`,
              sku: pickItem.sku,
              rack: pickItem.rack,
              slot: pickItem.slot,
            });
          }
        }
      }

      // Update each AGV
      agvs.forEach((agv) => {
        agv.lidar.rotation.y += dt * 7;
        agv.phaseTimer += dt;

        switch (agv.phase) {
          case "idle": {
            agv.beaconMat.color.set("#10b981");
            agv.liftGroup.position.y = THREE.MathUtils.lerp(agv.liftGroup.position.y, 0.38, dt * 5);
            agv.forkGroup.position.z = THREE.MathUtils.lerp(agv.forkGroup.position.z, 0, dt * 5);
            break;
          }

          case "to_aisle_entry":
          case "to_shelf": {
            const wp = agv.waypoints[agv.wpIdx];
            if (wp && moveTowards(agv, wp, 3.6, dt)) {
              agv.wpIdx++;
              if (agv.wpIdx >= agv.waypoints.length) {
                agv.phase = "align_shelf";
                agv.phaseTimer = 0;
              } else if (agv.wpIdx === agv.waypoints.length - 1) {
                agv.phase = "to_shelf";
              }
            }
            break;
          }

          case "align_shelf": {
            // Face the rack (-Z direction => rotation.y = Math.PI)
            const targetRot = Math.PI;
            let diff = targetRot - agv.root.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            agv.root.rotation.y += diff * Math.min(1, dt * 8);
            agv.beaconMat.color.set("#8b5cf6");
            if (agv.phaseTimer > 0.55) {
              agv.phase = "raise_lift";
              agv.phaseTimer = 0;
            }
            break;
          }

          case "raise_lift": {
            agv.liftGroup.position.y = THREE.MathUtils.lerp(
              agv.liftGroup.position.y,
              agv.targetShelfY,
              dt * 4.5
            );
            if (Math.abs(agv.liftGroup.position.y - agv.targetShelfY) < 0.04 || agv.phaseTimer > 1.4) {
              agv.phase = "extend_fork";
              agv.phaseTimer = 0;
            }
            break;
          }

          case "extend_fork": {
            agv.forkGroup.position.z = THREE.MathUtils.lerp(agv.forkGroup.position.z, 0.95, dt * 5);
            if (agv.phaseTimer > 0.85) {
              // Pick the crate off the shelf (or spawn a temporary crate)
              const crateEntry = shelfCrates.get(`${agv.targetRack}:${agv.targetSku}`);
              let crateMesh: THREE.Mesh;
              if (crateEntry) {
                crateMesh = crateEntry.mesh;
                scene.remove(crateMesh);
              } else {
                crateMesh = new THREE.Mesh(
                  new THREE.BoxGeometry(0.56, 0.44, 0.56),
                  new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.4, metalness: 0.2 })
                );
              }
              crateMesh.position.set(0, 0.28, 0.85);
              agv.forkGroup.add(crateMesh);
              agv.carriedCrate = crateMesh;
              agv.phase = "retract_cargo";
              agv.phaseTimer = 0;
            }
            break;
          }

          case "retract_cargo": {
            agv.forkGroup.position.z = THREE.MathUtils.lerp(agv.forkGroup.position.z, 0, dt * 5);
            if (agv.carriedCrate) {
              agv.carriedCrate.position.z = THREE.MathUtils.lerp(agv.carriedCrate.position.z, 0.05, dt * 6);
            }
            if (agv.phaseTimer > 0.8) {
              agv.phase = "lower_lift";
              agv.phaseTimer = 0;
            }
            break;
          }

          case "lower_lift": {
            agv.liftGroup.position.y = THREE.MathUtils.lerp(agv.liftGroup.position.y, 0.42, dt * 4.5);
            if (Math.abs(agv.liftGroup.position.y - 0.42) < 0.04 || agv.phaseTimer > 1.2) {
              const rackInfo = getRackPos(agv.targetRack);
              const dockCorridorX = pickClearCorridorX(agv, [8.2, 0.2]);
              agv.waypoints = [
                new THREE.Vector3(rackInfo.x, 0, rackInfo.aisleZ),
                new THREE.Vector3(dockCorridorX, 0, rackInfo.aisleZ),
                new THREE.Vector3(dockCorridorX, 0, DOCK_POS.z),
                DOCK_POS.clone(),
              ];
              agv.wpIdx = 0;
              agv.phase = "to_aisle_exit";
              agv.phaseTimer = 0;
              agv.beaconMat.color.set("#22d3ee");
            }
            break;
          }

          case "to_aisle_exit":
          case "to_dock": {
            const wp = agv.waypoints[agv.wpIdx];
            if (wp && moveTowards(agv, wp, 3.8, dt)) {
              agv.wpIdx++;
              if (agv.wpIdx >= agv.waypoints.length) {
                agv.phase = "dropoff";
                agv.phaseTimer = 0;
              } else if (agv.wpIdx >= 2) {
                agv.phase = "to_dock";
              }
            }
            break;
          }

          case "dropoff": {
            agv.forkGroup.position.z = THREE.MathUtils.lerp(agv.forkGroup.position.z, 0.65, dt * 5);
            if (agv.phaseTimer > 1.0) {
              if (agv.carriedCrate) {
                agv.forkGroup.remove(agv.carriedCrate);
                // Return crate back to shelf after brief dispatch animation so shelf stays populated
                const crateEntry = shelfCrates.get(`${agv.targetRack}:${agv.targetSku}`);
                if (crateEntry) {
                  crateEntry.mesh.position.copy(crateEntry.homePos);
                  scene.add(crateEntry.mesh);
                }
                agv.carriedCrate = null;
              }
              agv.forkGroup.position.z = 0;
              agv.waypoints = [
                new THREE.Vector3(DOCK_POS.x, 0, 5.8),
                agv.home.clone(),
              ];
              agv.wpIdx = 0;
              agv.phase = "return_home";
              agv.phaseTimer = 0;
              agv.beaconMat.color.set("#10b981");
            }
            break;
          }

          case "return_home": {
            const wp = agv.waypoints[agv.wpIdx];
            if (wp && moveTowards(agv, wp, 3.6, dt)) {
              agv.wpIdx++;
              if (agv.wpIdx >= agv.waypoints.length) {
                agv.phase = "idle";
                agv.orderId = "";
              }
            }
            break;
          }
        }
      });

      // Camera Preset Positioning
      const activeAgv = agvs.find((a) => a.phase !== "idle") || agvs[0];
      if (presetRef.current === "follow" && activeAgv) {
        const targetCam = new THREE.Vector3(
          activeAgv.root.position.x + 4.5,
          3.8,
          activeAgv.root.position.z + 5.2
        );
        camera.position.lerp(targetCam, dt * 3.5);
        lookTarget.lerp(
          new THREE.Vector3(activeAgv.root.position.x, 0.8, activeAgv.root.position.z),
          dt * 4
        );
        camera.lookAt(lookTarget);
      } else if (presetRef.current === "top") {
        camera.position.lerp(new THREE.Vector3(0, 22, 0.1), dt * 4);
        lookTarget.lerp(new THREE.Vector3(0, 0, 0.5), dt * 4);
        camera.lookAt(lookTarget);
      } else if (presetRef.current === "dock") {
        camera.position.lerp(new THREE.Vector3(10.5, 4.5, 11.2), dt * 4);
        lookTarget.lerp(new THREE.Vector3(DOCK_POS.x - 1.2, 0.6, DOCK_POS.z - 0.8), dt * 4);
        camera.lookAt(lookTarget);
      } else {
        // Orbit / Isometric
        const cx = lookTarget.x + spherical.radius * Math.sin(spherical.phi) * Math.sin(spherical.theta);
        const cy = lookTarget.y + spherical.radius * Math.cos(spherical.phi);
        const cz = lookTarget.z + spherical.radius * Math.sin(spherical.phi) * Math.cos(spherical.theta);
        camera.position.lerp(new THREE.Vector3(cx, cy, cz), isDragging ? 0.5 : dt * 5);
        camera.lookAt(lookTarget);
      }

      renderer.render(scene, camera);

      // Throttle React HUD updates (~5Hz)
      if (elapsed - lastHudSync > 0.2) {
        lastHudSync = elapsed;
        setMissions(
          agvs.map((a) => ({
            agvId: a.id,
            orderId: a.orderId,
            sku: a.targetSku,
            rack: a.targetRack,
            slot: a.targetSlot,
            phase: a.phase,
            label: phaseLabel(a.phase, a.targetRack, a.targetSlot, a.targetSku),
          }))
        );
      }
    };

    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      domEl.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      domEl.removeEventListener("wheel", onWheel);
      renderer.dispose();
    };
  }, []);

  const handleSimulatePick = () => {
    const item = availableItems.find((i) => i.sku === selectedSku) || availableItems[0];
    if (!item) return;

    if (onQuickOrder) {
      onQuickOrder(item);
    } else {
      manualPickQueueRef.current.push({
        orderId: `ORD-${Math.floor(3000 + Math.random() * 900)}`,
        sku: item.sku,
        rack: item.rack,
        slot: item.slot,
      });
    }
  };

  const handleToggleLoop = () => {
    setPaused(false);
    setLoopActive((prev) => !prev);
  };

  const handleParkToStation = () => {
    setLoopActive(false);
    setPaused(false);
    parkAllTriggerRef.current += 1;
  };

  const handleReset = () => {
    setLoopActive(false);
    setPaused(false);
    setPreset("iso");
    resetAllTriggerRef.current += 1;
  };

  const activeMissions = missions.filter((m) => m.phase !== "idle");

  return (
    <div className="surface rounded-2xl border border-[hsl(var(--card-border))] overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-5 py-3.5 border-b border-[hsl(var(--card-border))] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
            <Bot className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[hsl(var(--fg))] flex items-center gap-2">
              Live 3D Warehouse & AGV Twin
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {activeMissions.length > 0 ? `${activeMissions.length} Active Pick` : "Fleet Ready"}
              </span>
            </h2>
            <p className="text-[11px] text-[hsl(var(--fg-muted))]">
              Drag to orbit · Scroll to zoom · Place an order to watch AGV lift & pick from shelf
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Order & Dispatch */}
          {availableItems.length > 0 && (
            <div className="flex items-center gap-1.5">
              <select
                value={selectedSku}
                onChange={(e) => setSelectedSku(e.target.value)}
                className="h-8 rounded-lg bg-[hsl(var(--surface))] border border-[hsl(var(--card-border))] px-2 text-xs text-[hsl(var(--fg))]"
              >
                {availableItems.map((it) => (
                  <option key={it.sku} value={it.sku}>
                    {it.sku} · Rack {it.rack} ({it.name})
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                onClick={handleSimulatePick}
                disabled={creatingOrder}
                className="h-8 text-xs gap-1.5 bg-gradient-to-r from-cyan-500 to-indigo-500 text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingOrder ? "Dispatching..." : "Place Order & Pick"}
              </Button>
            </div>
          )}

          {/* Fleet Simulation Controls */}
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant={loopActive ? "default" : "outline"}
              onClick={handleToggleLoop}
              className={`h-8 text-xs gap-1.5 ${loopActive
                ? "bg-emerald-500 hover:bg-emerald-600 text-white"
                : "border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/15"
                }`}
            >
              {loopActive ? <Square className="w-3 h-3" /> : <Repeat className="w-3.5 h-3.5" />}
              {loopActive ? "Stop Loop" : "Start Loop"}
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setPaused((p) => !p)}
              className="h-8 text-xs gap-1"
              title={paused ? "Resume 3D Simulation" : "Pause 3D Simulation"}
            >
              {paused ? <Play className="w-3.5 h-3.5 text-cyan-400" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? "Resume" : "Pause"}
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleParkToStation}
              className="h-8 text-xs gap-1 border-amber-500/30 text-amber-400 hover:bg-amber-500/15"
              title="Send all AGVs back to Charging Bay"
            >
              <Home className="w-3.5 h-3.5" />
              Park to Station
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleReset}
              className="h-8 text-xs gap-1"
              title="Reset fleet, crates, and camera"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </Button>
          </div>

          {/* Camera Presets */}
          <div className="flex items-center gap-1 bg-[hsl(var(--surface))] p-1 rounded-lg border border-[hsl(var(--card-border))]">
            {(
              [
                { id: "iso", label: "3D Iso" },
                { id: "follow", label: "Follow AGV" },
                { id: "top", label: "Top" },
                { id: "dock", label: "Dock" },
              ] as { id: CameraPreset; label: string }[]
            ).map((cam) => (
              <button
                key={cam.id}
                onClick={() => setPreset(cam.id)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${preset === cam.id
                  ? "bg-cyan-500/20 text-cyan-400"
                  : "text-[hsl(var(--fg-muted))] hover:text-[hsl(var(--fg))]"
                  }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3D WebGL Canvas */}
      <div className="relative w-full h-[380px] sm:h-[430px] bg-[#070b14]">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Live Telemetry Overlay */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap gap-2 pointer-events-none">
          {missions.map((m) => (
            <div
              key={m.agvId}
              className="pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/70 backdrop-blur-md border border-white/10 text-xs"
            >
              <span
                className={`w-2 h-2 rounded-full ${m.phase === "idle"
                  ? "bg-emerald-400"
                  : m.phase === "dropoff" || m.phase === "to_dock"
                    ? "bg-cyan-400 animate-pulse"
                    : "bg-amber-400 animate-pulse"
                  }`}
              />
              <span className="font-mono font-semibold text-white">{m.agvId}</span>
              <span className="text-slate-300 truncate max-w-[230px]">
                {m.orderId ? `${m.orderId}: ` : ""}
                {m.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
