import React, { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CargoBayDefinition } from '../types';

export interface CrateTypeCount {
  size: number; // 32, 24, 16, 8, 4, 2, 1
  count: number;
}

export interface HoveredBoxData {
  id: string;
  size: number;
  commodity: string;
  contractName?: string;
  bayName: string;
  coords: { x: number; y: number; z: number };
}

export interface CargoHold3DRef {
  resetCamera: () => void;
  setTopView: () => void;
  setIsometricView: () => void;
  setSideView: () => void;
}

interface CargoHold3DProps {
  bays: CargoBayDefinition[];
  crateCounts: Record<number, number>;
  theme?: 'light' | 'dark';
  shipName?: string;
  cargoSCU?: number;
  onHoverBox?: (box: HoveredBoxData | null) => void;
}

export const CRATE_SPECS: Record<number, { len: number; wid: number; hei: number; color: string; darkColor: string }> = {
  32: { len: 4, wid: 2, hei: 4, color: '#b37368', darkColor: '#9e5f55' },
  24: { len: 4, wid: 3, hei: 2, color: '#c6be9b', darkColor: '#a8a07c' },
  16: { len: 4, wid: 2, hei: 2, color: '#7ea89b', darkColor: '#5f8a7e' },
  8:  { len: 2, wid: 2, hei: 2, color: '#b87d72', darkColor: '#9c645a' },
  4:  { len: 2, wid: 2, hei: 1, color: '#9d88b3', darkColor: '#846e99' },
  2:  { len: 2, wid: 1, hei: 1, color: '#7ca4b8', darkColor: '#5c8499' },
  1:  { len: 1, wid: 1, hei: 1, color: '#d4aa7d', darkColor: '#b88d5e' },
};

// Shared resource pools to eliminate redundant GPU buffer/material/texture allocations
const textureCache = new Map<string, THREE.CanvasTexture>();
const boxGeometryCache = new Map<string, THREE.BoxGeometry>();
const edgesGeometryCache = new Map<string, THREE.EdgesGeometry>();
const boxMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
const edgeMaterialCache = new Map<string, THREE.LineBasicMaterial>();

function getBoxTexture(size: number, bgColor: string, textColor = '#1e293b'): THREE.CanvasTexture {
  const key = `${size}-${bgColor}-${textColor}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 116, 116);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(8, 8, 8, 8);
    ctx.fillRect(112, 8, 8, 8);
    ctx.fillRect(8, 112, 8, 8);
    ctx.fillRect(112, 112, 8, 8);

    ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace';
    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(size.toString(), 64, 64);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, texture);
  return texture;
}

function getPooledBoxGeometry(l: number, h: number, w: number): THREE.BoxGeometry {
  const key = `${l}x${h}x${w}`;
  let geo = boxGeometryCache.get(key);
  if (!geo) {
    geo = new THREE.BoxGeometry(l, h, w);
    geo.userData.sharedPool = true;
    boxGeometryCache.set(key, geo);
  }
  return geo;
}

function getPooledEdgesGeometry(l: number, h: number, w: number): THREE.EdgesGeometry {
  const key = `${l}x${h}x${w}`;
  let edges = edgesGeometryCache.get(key);
  if (!edges) {
    edges = new THREE.EdgesGeometry(getPooledBoxGeometry(l, h, w));
    edges.userData.sharedPool = true;
    edgesGeometryCache.set(key, edges);
  }
  return edges;
}

function getPooledBoxMaterial(size: number, color: string, isDark: boolean): THREE.MeshStandardMaterial {
  const key = `${size}-${color}-${isDark}`;
  let mat = boxMaterialCache.get(key);
  if (!mat) {
    const tex = getBoxTexture(size, color, isDark ? '#ffffff' : '#1e293b');
    mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.15,
    });
    mat.userData.sharedPool = true;
    boxMaterialCache.set(key, mat);
  }
  return mat;
}

function getPooledEdgeMaterial(isDark: boolean): THREE.LineBasicMaterial {
  const key = isDark ? 'dark' : 'light';
  let mat = edgeMaterialCache.get(key);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({
      color: isDark ? 0x05080f : 0x222222,
      linewidth: 1.5,
    });
    mat.userData.sharedPool = true;
    edgeMaterialCache.set(key, mat);
  }
  return mat;
}

function disposeGroupNonShared(group: THREE.Group) {
  while (group.children.length > 0) {
    const root = group.children[0];
    group.remove(root);
    root.traverse((obj) => {
      const geo = (obj as any).geometry as THREE.BufferGeometry | undefined;
      if (geo && !geo.userData?.sharedPool) {
        geo.dispose();
      }
      const mat = (obj as any).material;
      if (mat) {
        const mats = Array.isArray(mat) ? mat : [mat];
        for (const m of mats) {
          if (!m.userData?.sharedPool) {
            if (m.map && !m.userData?.sharedTexture) {
              m.map.dispose();
            }
            m.dispose();
          }
        }
      }
    });
  }
}

export const CargoHold3D = forwardRef<CargoHold3DRef, CargoHold3DProps>(({
  bays,
  crateCounts,
  theme = 'light',
  shipName,
  cargoSCU,
  onHoverBox,
}, ref) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const boxesGroupRef = useRef<THREE.Group | null>(null);
  const floorGroupRef = useRef<THREE.Group | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2());
  const hoveredMeshRef = useRef<THREE.Mesh | null>(null);
  const hoveredOriginalMatRef = useRef<THREE.Material | THREE.Material[] | null>(null);
  const hoverMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const lastRaycastTimeRef = useRef<number>(0);

  useImperativeHandle(ref, () => ({
    resetCamera: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(24, 20, 24);
      controlsRef.current.target.set(0, 3, 0);
      controlsRef.current.update();
      requestRenderRef.current();
    },
    setTopView: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(0, 32, 0.01);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
      requestRenderRef.current();
    },
    setIsometricView: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(26, 18, 22);
      controlsRef.current.target.set(0, 3, 0);
      controlsRef.current.update();
      requestRenderRef.current();
    },
    setSideView: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(30, 8, 0);
      controlsRef.current.target.set(0, 3, 0);
      controlsRef.current.update();
      requestRenderRef.current();
    },
  }));

  // Initialize Three.js scene once with on-demand idle-stop rendering
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 550;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const isDark = theme === 'dark';
    scene.background = new THREE.Color(isDark ? 0x090e17 : 0xe5e7eb);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    camera.position.set(26, 20, 24);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(0, 3, 0);
    controls.minDistance = 6;
    controls.maxDistance = 140;
    controls.maxPolarAngle = Math.PI / 2 + 0.05;
    controlsRef.current = controls;

    // Lighting
    const ambientLight = new THREE.AmbientLight(isDark ? 0x64748b : 0xffffff, isDark ? 0.9 : 1.1);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(
      isDark ? 0x38bdf8 : 0xffffff,
      isDark ? 0x0f172a : 0x94a3b8,
      isDark ? 0.6 : 0.7
    );
    hemiLight.position.set(0, 50, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, isDark ? 1.4 : 1.6);
    keyLight.position.set(20, 35, 18);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 100;
    const d = 25;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(isDark ? 0x38d9b9 : 0xe2e8f0, 0.4);
    fillLight.position.set(-20, 20, -20);
    scene.add(fillLight);

    const floorGroup = new THREE.Group();
    scene.add(floorGroup);
    floorGroupRef.current = floorGroup;

    const boxesGroup = new THREE.Group();
    scene.add(boxesGroup);
    boxesGroupRef.current = boxesGroup;

    // On-demand render scheduler: runs damping frames and stops at 0% GPU when idle
    let rafId: number | null = null;
    let isDirty = true;

    const renderLoop = () => {
      rafId = null;
      if (document.hidden) return;
      const moved = controls.update();
      if (moved || isDirty) {
        isDirty = false;
        renderer.render(scene, camera);
        if (moved) {
          rafId = requestAnimationFrame(renderLoop);
        }
      }
    };

    const scheduleRender = () => {
      isDirty = true;
      if (rafId === null && !document.hidden) {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    requestRenderRef.current = scheduleRender;
    controls.addEventListener('change', scheduleRender);

    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
      scheduleRender();
    };

    window.addEventListener('resize', handleResize);
    scheduleRender();

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      controls.removeEventListener('change', scheduleRender);
      window.removeEventListener('resize', handleResize);
      if (hoverMatRef.current) {
        hoverMatRef.current.dispose();
        hoverMatRef.current = null;
      }
      disposeGroupNonShared(floorGroup);
      disposeGroupNonShared(boxesGroup);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update Scene Theme
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const isDark = theme === 'dark';
    scene.background = new THREE.Color(isDark ? 0x090e17 : 0xe5e7eb);
    requestRenderRef.current();
  }, [theme]);

  // Rebuild Floor & Bay Outlines when bays or theme change
  useEffect(() => {
    const floorGroup = floorGroupRef.current;
    if (!floorGroup) return;

    disposeGroupNonShared(floorGroup);

    const isDark = theme === 'dark';

    const gridHelper = new THREE.GridHelper(
      70,
      70,
      isDark ? 0x334155 : 0x94a3b8,
      isDark ? 0x1e293b : 0xd1d5db
    );
    gridHelper.position.y = 0;
    floorGroup.add(gridHelper);

    const baySpacingZ = 2;
    const totalBays = bays.length || 1;

    bays.forEach((bay, index) => {
      const bayLength = bay.rows || 15;
      const bayWidth = bay.cols || 6;
      const zOffset = totalBays > 1
        ? (index - (totalBays - 1) / 2) * (bayWidth + baySpacingZ)
        : 0;

      const floorGeo = new THREE.PlaneGeometry(bayLength, bayWidth);
      const floorMat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x111b2b : 0xd5dbe3,
        roughness: 0.8,
        metalness: 0.1,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, 0.01, zOffset);
      floorMesh.receiveShadow = true;
      floorGroup.add(floorMesh);

      const tempBoxGeo = new THREE.BoxGeometry(bayLength, 0.05, bayWidth);
      const borderGeo = new THREE.EdgesGeometry(tempBoxGeo);
      tempBoxGeo.dispose();
      const borderMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x38d9b9 : 0x64748b,
        linewidth: 2,
      });
      const borderLines = new THREE.LineSegments(borderGeo, borderMat);
      borderLines.position.set(0, 0.03, zOffset);
      floorGroup.add(borderLines);

      const maxDim = Math.max(bayLength, bayWidth);
      const innerGrid = new THREE.GridHelper(
        maxDim,
        maxDim,
        isDark ? 0x22354f : 0xb0b9c6,
        isDark ? 0x1a293e : 0xc2cbd6
      );
      innerGrid.position.set(0, 0.02, zOffset);
      innerGrid.scale.set(bayLength / maxDim, 1, bayWidth / maxDim);
      floorGroup.add(innerGrid);
    });

    if (shipName) {
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 512;
      labelCanvas.height = 128;
      const lctx = labelCanvas.getContext('2d');
      if (lctx) {
        lctx.font = 'bold 36px monospace';
        lctx.fillStyle = isDark ? 'rgba(56, 217, 185, 0.5)' : 'rgba(71, 85, 105, 0.7)';
        lctx.textAlign = 'center';
        lctx.textBaseline = 'middle';
        lctx.fillText(`${shipName} (${cargoSCU || bays.reduce((s, b) => s + b.capacitySCU, 0)})`, 256, 64);
      }
      const labelTexture = new THREE.CanvasTexture(labelCanvas);
      labelTexture.colorSpace = THREE.SRGBColorSpace;
      const labelGeo = new THREE.PlaneGeometry(14, 3.5);
      const labelMat = new THREE.MeshBasicMaterial({
        map: labelTexture,
        transparent: true,
        opacity: isDark ? 0.75 : 0.85,
        depthWrite: false,
      });
      const labelMesh = new THREE.Mesh(labelGeo, labelMat);
      labelMesh.rotation.x = -Math.PI / 2;
      labelMesh.rotation.z = Math.PI / 2;
      labelMesh.position.set(0, 0.035, 0);
      floorGroup.add(labelMesh);
    }

    requestRenderRef.current();
  }, [bays, theme, shipName, cargoSCU]);

  // Pack & Render 3D Cargo Boxes using pooled geometries & materials
  useEffect(() => {
    const boxesGroup = boxesGroupRef.current;
    if (!boxesGroup) return;

    hoveredMeshRef.current = null;
    hoveredOriginalMatRef.current = null;
    disposeGroupNonShared(boxesGroup);

    const isDark = theme === 'dark';
    const totalBays = bays.length || 1;
    const baySpacingZ = 2;

    const itemsToPack: { size: number; id: string }[] = [];
    const sizes = [32, 24, 16, 8, 4, 2, 1];
    let crateCounter = 0;

    for (const sz of sizes) {
      const count = crateCounts[sz] || 0;
      for (let i = 0; i < count; i++) {
        itemsToPack.push({ size: sz, id: `box-${sz}-${crateCounter++}` });
      }
    }

    const bayGrids = bays.map((bay, bayIdx) => {
      const length = bay.rows || 15;
      const width = bay.cols || 6;
      const maxHeight = bay.height || 6;
      const zOffset = totalBays > 1
        ? (bayIdx - (totalBays - 1) / 2) * (width + baySpacingZ)
        : 0;
      const heights: number[][] = Array.from({ length }, () => Array(width).fill(0));
      return { bay, bayIdx, length, width, maxHeight, zOffset, heights };
    });

    const sharedEdgeMat = getPooledEdgeMaterial(isDark);

    for (const item of itemsToPack) {
      const spec = CRATE_SPECS[item.size] || CRATE_SPECS[1];
      let placed = false;

      for (const bGrid of bayGrids) {
        if (placed) break;

        const orientations =
          spec.len !== spec.wid
            ? [{ l: spec.len, w: spec.wid }, { l: spec.wid, w: spec.len }]
            : [{ l: spec.len, w: spec.wid }];

        for (const { l, w } of orientations) {
          if (placed) break;

          let bestX = -1;
          let bestZ = -1;
          let minHeight = Infinity;

          for (let x = 0; x <= bGrid.length - l; x++) {
            for (let z = 0; z <= bGrid.width - w; z++) {
              let maxHInFootprint = 0;
              for (let dx = 0; dx < l; dx++) {
                for (let dz = 0; dz < w; dz++) {
                  const h = bGrid.heights[x + dx][z + dz];
                  if (h > maxHInFootprint) maxHInFootprint = h;
                }
              }

              if (maxHInFootprint + spec.hei <= bGrid.maxHeight && maxHInFootprint < minHeight) {
                minHeight = maxHInFootprint;
                bestX = x;
                bestZ = z;
              }
            }
          }

          if (bestX !== -1 && bestZ !== -1) {
            const placeY = minHeight;
            for (let dx = 0; dx < l; dx++) {
              for (let dz = 0; dz < w; dz++) {
                bGrid.heights[bestX + dx][bestZ + dz] = placeY + spec.hei;
              }
            }

            const worldX = -bGrid.length / 2 + bestX + l / 2;
            const worldY = placeY + spec.hei / 2;
            const worldZ = bGrid.zOffset - bGrid.width / 2 + bestZ + w / 2;

            const boxGeo = getPooledBoxGeometry(l, spec.hei, w);
            const boxColor = isDark ? spec.darkColor : spec.color;
            const boxMat = getPooledBoxMaterial(item.size, boxColor, isDark);

            const boxMesh = new THREE.Mesh(boxGeo, boxMat);
            boxMesh.position.set(worldX, worldY, worldZ);
            boxMesh.castShadow = true;
            boxMesh.receiveShadow = true;

            const edgesGeo = getPooledEdgesGeometry(l, spec.hei, w);
            const edgesLines = new THREE.LineSegments(edgesGeo, sharedEdgeMat);
            boxMesh.add(edgesLines);

            boxMesh.userData = {
              id: item.id,
              size: item.size,
              commodity: 'General Cargo',
              bayName: bGrid.bay.name || `Bay ${bGrid.bayIdx + 1}`,
              coords: { x: bestX, y: placeY, z: bestZ },
            };

            boxesGroup.add(boxMesh);
            placed = true;
          }
        }
      }
    }

    requestRenderRef.current();
  }, [bays, crateCounts, theme]);

  const clearHoverHighlight = () => {
    if (hoveredMeshRef.current && hoveredOriginalMatRef.current) {
      hoveredMeshRef.current.material = hoveredOriginalMatRef.current;
    }
    hoveredMeshRef.current = null;
    hoveredOriginalMatRef.current = null;
  };

  // Throttled raycasting for interactive hover on 3D crates
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = performance.now();
    if (now - lastRaycastTimeRef.current < 32) return;
    lastRaycastTimeRef.current = now;

    const container = mountRef.current;
    const camera = cameraRef.current;
    const boxesGroup = boxesGroupRef.current;
    if (!container || !camera || !boxesGroup || boxesGroup.children.length === 0) return;

    const rect = container.getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, camera);
    const intersects = raycasterRef.current.intersectObjects(boxesGroup.children, false);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object instanceof THREE.Mesh ? intersects[0].object : null;
      if (hitMesh && hitMesh.userData?.size) {
        if (hoveredMeshRef.current !== hitMesh) {
          clearHoverHighlight();
          hoveredMeshRef.current = hitMesh;
          hoveredOriginalMatRef.current = hitMesh.material;

          const baseMat = hitMesh.material as THREE.MeshStandardMaterial;
          if (!hoverMatRef.current) {
            hoverMatRef.current = baseMat.clone();
          } else {
            hoverMatRef.current.map = baseMat.map;
            hoverMatRef.current.needsUpdate = true;
          }
          hoverMatRef.current.emissive.setHex(theme === 'dark' ? 0x14b8a6 : 0x3b82f6);
          hitMesh.material = hoverMatRef.current;
          requestRenderRef.current();

          onHoverBox?.({
            id: hitMesh.userData.id,
            size: hitMesh.userData.size,
            commodity: hitMesh.userData.commodity || 'General Cargo',
            bayName: hitMesh.userData.bayName || 'Cargo Bay',
            coords: hitMesh.userData.coords,
          });
        }
        return;
      }
    }

    if (hoveredMeshRef.current) {
      clearHoverHighlight();
      requestRenderRef.current();
      onHoverBox?.(null);
    }
  };

  const handlePointerLeave = () => {
    if (hoveredMeshRef.current) {
      clearHoverHighlight();
      requestRenderRef.current();
      onHoverBox?.(null);
    }
  };

  return (
    <div
      ref={mountRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="w-full h-full relative cursor-grab active:cursor-grabbing select-none"
    />
  );
});

CargoHold3D.displayName = 'CargoHold3D';
