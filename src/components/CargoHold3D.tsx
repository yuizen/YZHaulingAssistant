import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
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

// Star Citizen box dimensions in 1-SCU units (L x W x H)
// 8-SCU box = 2x2x2 (2 units high). 3 stacks of 8-SCU boxes = 6 units high.
export const CRATE_SPECS: Record<number, { len: number; wid: number; hei: number; color: string; darkColor: string }> = {
  32: { len: 4, wid: 2, hei: 4, color: '#b37368', darkColor: '#9e5f55' }, // Dusty rose / terracotta
  24: { len: 4, wid: 3, hei: 2, color: '#c6be9b', darkColor: '#a8a07c' }, // Warm beige / sand (height 2)
  16: { len: 4, wid: 2, hei: 2, color: '#7ea89b', darkColor: '#5f8a7e' }, // Muted sage / sea green (height 2)
  8:  { len: 2, wid: 2, hei: 2, color: '#b87d72', darkColor: '#9c645a' }, // Brick terracotta (height 2)
  4:  { len: 2, wid: 2, hei: 1, color: '#9d88b3', darkColor: '#846e99' }, // Soft lavender (height 1)
  2:  { len: 2, wid: 1, hei: 1, color: '#7ca4b8', darkColor: '#5c8499' }, // Muted cyan (height 1)
  1:  { len: 1, wid: 1, hei: 1, color: '#d4aa7d', darkColor: '#b88d5e' }, // Soft amber (height 1)
};

// Texture cache for box face labels
const textureCache = new Map<string, THREE.CanvasTexture>();

function getBoxTexture(size: number, bgColor: string, textColor = '#1e293b'): THREE.CanvasTexture {
  const key = `${size}-${bgColor}-${textColor}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Background fill
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 128, 128);

    // Inner subtle border
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 116, 116);

    // Corner rivet / notch marks
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(8, 8, 8, 8);
    ctx.fillRect(112, 8, 8, 8);
    ctx.fillRect(8, 112, 8, 8);
    ctx.fillRect(112, 112, 8, 8);

    // Size number centered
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

  // Expose camera control methods to parent
  useImperativeHandle(ref, () => ({
    resetCamera: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(24, 20, 24);
      controlsRef.current.target.set(0, 3, 0);
      controlsRef.current.update();
    },
    setTopView: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(0, 32, 0.01);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    },
    setIsometricView: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(26, 18, 22);
      controlsRef.current.target.set(0, 3, 0);
      controlsRef.current.update();
    },
    setSideView: () => {
      if (!cameraRef.current || !controlsRef.current) return;
      cameraRef.current.position.set(30, 8, 0);
      controlsRef.current.target.set(0, 3, 0);
      controlsRef.current.update();
    },
  }));

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 550;

    // 1. Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const isDark = theme === 'dark';
    scene.background = new THREE.Color(isDark ? 0x090e17 : 0xe5e7eb);

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    camera.position.set(26, 20, 24);
    cameraRef.current = camera;

    // 3. Renderer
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

    // 4. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(0, 3, 0);
    controls.minDistance = 6;
    controls.maxDistance = 140;
    controls.maxPolarAngle = Math.PI / 2 + 0.05;
    controlsRef.current = controls;

    // 5. Lighting
    const ambientLight = new THREE.AmbientLight(
      isDark ? 0x64748b : 0xffffff,
      isDark ? 0.9 : 1.1
    );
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

    // 6. Floor & Bay Basepads Group
    const floorGroup = new THREE.Group();
    scene.add(floorGroup);
    floorGroupRef.current = floorGroup;

    // 7. Dynamic Boxes Group
    const boxesGroup = new THREE.Group();
    scene.add(boxesGroup);
    boxesGroupRef.current = boxesGroup;

    // Resize handler
    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    // Animation Loop (pauses work when browser tab is backgrounded)
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      if (document.hidden) return;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update Scene Theme (Background, Lights, Grid)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const isDark = theme === 'dark';
    scene.background = new THREE.Color(isDark ? 0x090e17 : 0xe5e7eb);
  }, [theme]);

  // Rebuild Floor & Bay Outlines when bays or theme change
  useEffect(() => {
    const floorGroup = floorGroupRef.current;
    if (!floorGroup) return;

    // Clear existing floor objects
    while (floorGroup.children.length > 0) {
      const obj = floorGroup.children[0];
      floorGroup.remove(obj);
      if ((obj as any).geometry) (obj as any).geometry.dispose();
      if ((obj as any).material) {
        if (Array.isArray((obj as any).material)) {
          (obj as any).material.forEach((m: any) => m.dispose());
        } else {
          (obj as any).material.dispose();
        }
      }
    }

    const isDark = theme === 'dark';

    // 1. Outer Coordinate Grid (sc-cargo.space style)
    const gridHelper = new THREE.GridHelper(
      70,
      70,
      isDark ? 0x334155 : 0x94a3b8,
      isDark ? 0x1e293b : 0xd1d5db
    );
    gridHelper.position.y = 0;
    floorGroup.add(gridHelper);

    // 2. Build Bay Footprints on the deck floor
    // Layout bays side by side (e.g. Ironclad Assault has Left Bay & Right Bay)
    const baySpacingZ = 2; // Central catwalk between parallel bays
    const totalBays = bays.length || 1;

    // Compute bounding footprint
    bays.forEach((bay, index) => {
      const bayLength = bay.rows || 15;
      const bayWidth = bay.cols || 6;

      // Position: center the bays around (0,0)
      const xOffset = -bayLength / 2;
      // Stagger along Z: if 2 bays, place left at -bayWidth/2 - 1, right at +bayWidth/2 + 1
      const zOffset = totalBays > 1
        ? (index - (totalBays - 1) / 2) * (bayWidth + baySpacingZ)
        : 0;

      // Bay Floor Plate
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

      // Bay Border Lines
      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(bayLength, 0.05, bayWidth));
      const borderMat = new THREE.LineBasicMaterial({
        color: isDark ? 0x38d9b9 : 0x64748b,
        linewidth: 2,
      });
      const borderLines = new THREE.LineSegments(borderGeo, borderMat);
      borderLines.position.set(0, 0.03, zOffset);
      floorGroup.add(borderLines);

      // Inner Bay Coordinate Grid Overlay (1x1 SCU cells)
      const innerGrid = new THREE.GridHelper(
        Math.max(bayLength, bayWidth),
        Math.max(bayLength, bayWidth),
        isDark ? 0x22354f : 0xb0b9c6,
        isDark ? 0x1a293e : 0xc2cbd6
      );
      innerGrid.position.set(0, 0.02, zOffset);
      innerGrid.scale.set(bayLength / Math.max(bayLength, bayWidth), 1, bayWidth / Math.max(bayLength, bayWidth));
      floorGroup.add(innerGrid);
    });

    // Add Floor Ship Name Decal (sc-cargo.space style)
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
  }, [bays, theme, shipName, cargoSCU]);

  // Pack & Render 3D Cargo Boxes into Bays (sc-cargo.space Packing Simulation)
  useEffect(() => {
    const boxesGroup = boxesGroupRef.current;
    if (!boxesGroup) return;

    // Clear previous boxes
    while (boxesGroup.children.length > 0) {
      const obj = boxesGroup.children[0];
      boxesGroup.remove(obj);
      if ((obj as any).geometry) (obj as any).geometry.dispose();
      if ((obj as any).material) {
        if (Array.isArray((obj as any).material)) {
          (obj as any).material.forEach((m: any) => m.dispose());
        } else {
          (obj as any).material.dispose();
        }
      }
    }

    const isDark = theme === 'dark';
    const totalBays = bays.length || 1;
    const baySpacingZ = 2;

    // Prepare packing items list sorted by size descending (32 -> 24 -> 16 -> 8 -> 4 -> 2 -> 1)
    const itemsToPack: { size: number; id: string }[] = [];
    const sizes = [32, 24, 16, 8, 4, 2, 1];
    let crateCounter = 0;

    sizes.forEach((sz) => {
      const count = crateCounts[sz] || 0;
      for (let i = 0; i < count; i++) {
        itemsToPack.push({
          size: sz,
          id: `box-${sz}-${crateCounter++}`,
        });
      }
    });

    // Initialize 2D heightmap for each bay
    // Heightmap tracks current stacking height at cell (x, z)
    const bayGrids = bays.map((bay, bayIdx) => {
      const length = bay.rows || 15;
      const width = bay.cols || 6;
      const maxHeight = bay.height || 6;
      const zOffset = totalBays > 1
        ? (bayIdx - (totalBays - 1) / 2) * (width + baySpacingZ)
        : 0;

      // 2D grid of stacked heights
      const heights: number[][] = Array.from({ length }, () => Array(width).fill(0));

      return {
        bay,
        bayIdx,
        length,
        width,
        maxHeight,
        zOffset,
        heights,
      };
    });

    // Pack each crate into the best available bay slot
    itemsToPack.forEach((item) => {
      const spec = CRATE_SPECS[item.size] || CRATE_SPECS[1];
      let placed = false;

      for (const bGrid of bayGrids) {
        if (placed) break;

        // Try orientations: normal (len x wid) or rotated (wid x len) if it fits
        const orientations = [
          { l: spec.len, w: spec.wid },
          ...(spec.len !== spec.wid ? [{ l: spec.wid, w: spec.len }] : []),
        ];

        for (const orient of orientations) {
          if (placed) break;
          const { l, w } = orient;

          // Scan coordinates (x, z) for lowest uniform stacking height
          let bestX = -1;
          let bestZ = -1;
          let minHeight = Infinity;

          for (let x = 0; x <= bGrid.length - l; x++) {
            for (let z = 0; z <= bGrid.width - w; z++) {
              // Find max height in this footprint
              let maxHInFootprint = 0;
              for (let dx = 0; dx < l; dx++) {
                for (let dz = 0; dz < w; dz++) {
                  maxHInFootprint = Math.max(maxHInFootprint, bGrid.heights[x + dx][z + dz]);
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
            // Found placement!
            const placeY = minHeight;
            // Update heights
            for (let dx = 0; dx < l; dx++) {
              for (let dz = 0; dz < w; dz++) {
                bGrid.heights[bestX + dx][bestZ + dz] = placeY + spec.hei;
              }
            }

            // Calculate 3D World Position
            // Bay floor center is at X=0, Z=bGrid.zOffset
            // Local (0,0) in bay is at X = -bGrid.length/2, Z = bGrid.zOffset - bGrid.width/2
            const worldX = -bGrid.length / 2 + bestX + l / 2;
            const worldY = placeY + spec.hei / 2;
            const worldZ = bGrid.zOffset - bGrid.width / 2 + bestZ + w / 2;

            // Create Box Mesh
            const boxGeo = new THREE.BoxGeometry(l, spec.hei, w);
            const boxColor = isDark ? spec.darkColor : spec.color;
            const boxTexture = getBoxTexture(item.size, boxColor, isDark ? '#ffffff' : '#1e293b');

            // Material with labeled texture and subtle roughness
            const boxMat = new THREE.MeshStandardMaterial({
              map: boxTexture,
              color: 0xffffff,
              roughness: 0.65,
              metalness: 0.15,
            });

            const boxMesh = new THREE.Mesh(boxGeo, boxMat);
            boxMesh.position.set(worldX, worldY, worldZ);
            boxMesh.castShadow = true;
            boxMesh.receiveShadow = true;

            // Crisp Dark Edges (sc-cargo.space style)
            const edgesGeo = new THREE.EdgesGeometry(boxGeo);
            const edgesMat = new THREE.LineBasicMaterial({
              color: isDark ? 0x05080f : 0x222222,
              linewidth: 1.5,
            });
            const edgesLines = new THREE.LineSegments(edgesGeo, edgesMat);
            boxMesh.add(edgesLines);

            // Store metadata for hover raycasting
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
    });
  }, [bays, crateCounts, theme]);

  // Raycasting for interactive hover on 3D crates
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const container = mountRef.current;
    const camera = cameraRef.current;
    const boxesGroup = boxesGroupRef.current;
    if (!container || !camera || !boxesGroup) return;

    const rect = container.getBoundingClientRect();
    mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycasterRef.current.setFromCamera(mouseRef.current, camera);
    const intersects = raycasterRef.current.intersectObjects(boxesGroup.children, true);

    if (intersects.length > 0) {
      // Find parent Mesh
      let hitMesh: THREE.Mesh | null = null;
      for (const hit of intersects) {
        if (hit.object instanceof THREE.Mesh && hit.object.userData?.size) {
          hitMesh = hit.object;
          break;
        } else if (hit.object.parent instanceof THREE.Mesh && hit.object.parent.userData?.size) {
          hitMesh = hit.object.parent;
          break;
        }
      }

      if (hitMesh && hitMesh.userData?.size) {
        if (hoveredMeshRef.current !== hitMesh) {
          // Reset previous mesh
          if (hoveredMeshRef.current && (hoveredMeshRef.current.material as any).emissive) {
            ((hoveredMeshRef.current.material as any).emissive as THREE.Color).setHex(0x000000);
          }
          // Highlight current mesh
          hoveredMeshRef.current = hitMesh;
          if ((hitMesh.material as any).emissive) {
            ((hitMesh.material as any).emissive as THREE.Color).setHex(theme === 'dark' ? 0x14b8a6 : 0x3b82f6);
          }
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

    // No intersection
    if (hoveredMeshRef.current) {
      if ((hoveredMeshRef.current.material as any).emissive) {
        ((hoveredMeshRef.current.material as any).emissive as THREE.Color).setHex(0x000000);
      }
      hoveredMeshRef.current = null;
      onHoverBox?.(null);
    }
  };

  const handlePointerLeave = () => {
    if (hoveredMeshRef.current) {
      if ((hoveredMeshRef.current.material as any).emissive) {
        ((hoveredMeshRef.current.material as any).emissive as THREE.Color).setHex(0x000000);
      }
      hoveredMeshRef.current = null;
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
