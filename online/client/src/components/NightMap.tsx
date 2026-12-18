import { useEffect, useRef, useState } from 'react';
import { BOARDS } from '@sy/shared';

/** Where the hero looks: a busy part of the illustrated map, and the stations the detectives stand on. */
const LAST_SEEN = 115;
const DETECTIVES = [100, 126, 108];
const PLANE_W = 20;
const PLANE_H = (PLANE_W * 1535) / 2048;

function worldOf(id: number): [number, number] {
  const s = BOARDS.illustrated.stations.get(id);
  const nx = s?.nx ?? 0.5;
  const ny = s?.ny ?? 0.5;
  return [(nx - 0.5) * PLANE_W, (ny - 0.5) * PLANE_H];
}

function softSpot(size: number, inner: string, outer: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  r.addColorStop(0, inner);
  r.addColorStop(1, outer);
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  return c;
}

/**
 * The home page's one moving picture: the illustrated London map at night, seen from a slow chase camera
 * the way the trailer opens, with fog drifting over it and Mr. X's last known station pulsing red.
 * People who ask for less motion get the same picture standing still; without WebGL the plain map shows.
 */
export function NightMap({ onRingTap }: { onRingTap?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = host.current as HTMLDivElement;
    if (!el) return;
    let dead = false;
    let raf = 0;
    let cleanup = () => {};
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    void (async () => {
      let THREE: typeof import('three');
      try {
        THREE = await import('three');
      } catch {
        return;
      }
      if (dead) return;
      let renderer: import('three').WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
      } catch {
        return; // no WebGL: the CSS map behind stays
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.setClearColor(0x0c1220, 1);
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x0c1220, 0.075);
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);

      const tex = new THREE.TextureLoader().load('/v2/night-map.webp', () => {
        if (!dead) setReady(true);
        draw(performance.now());
      });
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const map = new THREE.Mesh(new THREE.PlaneGeometry(PLANE_W, PLANE_H), new THREE.MeshBasicMaterial({ map: tex }));
      map.rotation.x = -Math.PI / 2;
      scene.add(map);

      // Mr. X's last known station: a solid red dot and a ring that keeps spreading out from it.
      const [rx, rz] = worldOf(LAST_SEEN);
      const red = new THREE.Color(0xe0483e);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 40), new THREE.MeshBasicMaterial({ color: red }));
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(rx, 0.02, rz);
      scene.add(dot);
      const ringMat = new THREE.MeshBasicMaterial({ color: red, transparent: true, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.31, 64), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(rx, 0.025, rz);
      scene.add(ring);

      // The detectives closing in: paper discs with an ink centre.
      for (const id of DETECTIVES) {
        const [x, z] = worldOf(id);
        const pin = new THREE.Mesh(new THREE.CircleGeometry(0.13, 32), new THREE.MeshBasicMaterial({ color: 0xeee6d4 }));
        pin.rotation.x = -Math.PI / 2;
        pin.position.set(x, 0.02, z);
        scene.add(pin);
        const core = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), new THREE.MeshBasicMaterial({ color: 0x0c1220 }));
        core.rotation.x = -Math.PI / 2;
        core.position.set(x, 0.022, z);
        scene.add(core);
      }

      // Fog banks drifting low over the streets.
      const fogTex = new THREE.CanvasTexture(softSpot(256, 'rgba(170,182,204,0.55)', 'rgba(170,182,204,0)'));
      const banks: Array<{ m: import('three').Mesh; vx: number; vz: number }> = [];
      for (let i = 0; i < 7; i++) {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(7 + Math.random() * 5, 4 + Math.random() * 3),
          new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: 0.16 + Math.random() * 0.12, depthWrite: false }),
        );
        m.rotation.x = -Math.PI / 2;
        m.position.set(rx + (Math.random() - 0.5) * 16, 0.4 + Math.random() * 0.9, rz + (Math.random() - 0.5) * 10);
        scene.add(m);
        banks.push({ m, vx: 0.06 + Math.random() * 0.08, vz: (Math.random() - 0.5) * 0.03 });
      }

      let aspect = 1;
      const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
      const resize = () => {
        const w = el.clientWidth || 1;
        const h = el.clientHeight || 1;
        aspect = w / h;
        renderer.setSize(w, h, false);
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        if (still) draw(performance.now());
      };

      const t0 = performance.now();
      const v = new THREE.Vector3();
      function draw(now: number) {
        const t = (now - t0) / 1000;
        const wide = aspect > 1.15;
        // Look a little past the ring so it sits right of the headline on a laptop and above it on a phone.
        const lookX = rx - (wide ? 2.6 + (aspect - 1.6) * 1.4 : 0);
        const lookZ = rz + (wide ? 0.3 : 2.4);
        pointer.x += (pointer.tx - pointer.x) * 0.04;
        pointer.y += (pointer.ty - pointer.y) * 0.04;
        const drift = still ? 0 : 1;
        const cx = lookX + Math.sin(t * 0.09) * 0.9 * drift + pointer.x * 0.35;
        const cz = lookZ + 6.6 + Math.cos(t * 0.07) * 0.5 * drift + pointer.y * 0.25;
        camera.position.set(cx, wide ? 8.4 : 10.5, cz);
        camera.lookAt(lookX + Math.sin(t * 0.09) * 0.45 * drift, 0, lookZ);

        if (!still) {
          // One pulse every four seconds: the ring spreads and fades, like a sighting going cold.
          const p = (t % 4) / 4;
          const s = 1 + p * 3.2;
          ring.scale.set(s, s, s);
          ringMat.opacity = (1 - p) * 0.9;
          for (const b of banks) {
            b.m.position.x += b.vx / 60;
            b.m.position.z += b.vz / 60;
            if (b.m.position.x > rx + 12) b.m.position.x = rx - 12;
          }
        } else {
          ring.scale.set(1.6, 1.6, 1.6);
          ringMat.opacity = 0.7;
        }
        renderer.render(scene, camera);

        // Keep the "last seen" label glued to the ring.
        if (label.current) {
          v.set(rx, 0, rz).project(camera);
          const x = (v.x * 0.5 + 0.5) * el.clientWidth;
          const y = (-v.y * 0.5 + 0.5) * el.clientHeight;
          label.current.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        }
      }

      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      let visible = true;
      const io = new IntersectionObserver(([e]) => {
        visible = !!e?.isIntersecting;
      });
      io.observe(el);
      const onMove = (e: PointerEvent) => {
        pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
        pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      if (!still) window.addEventListener('pointermove', onMove, { passive: true });
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        if (visible && !document.hidden) draw(now);
      };
      if (!still) raf = requestAnimationFrame(loop);

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        window.removeEventListener('pointermove', onMove);
        scene.traverse((o: import('three').Object3D) => {
          const m = o as import('three').Mesh;
          m.geometry?.dispose?.();
          const mat = m.material as import('three').Material | undefined;
          mat?.dispose?.();
        });
        tex.dispose();
        fogTex.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
      if (dead) cleanup();
    })();

    return () => {
      dead = true;
      cleanup();
    };
  }, []);

  return (
    <div className={`nm ${ready ? "nm-ready" : ""}`} aria-hidden>
      <div ref={host} className="nm-gl" />
      <button ref={label} type="button" tabIndex={-1} className="nm-seen" onClick={onRingTap} aria-label="Mr. X was last seen here">
        <span>Mr. X was last seen here</span>
      </button>
    </div>
  );
}
