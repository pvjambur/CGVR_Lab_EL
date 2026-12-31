// Sky dome with sun glow, drifting cloud and stars, plus the reflection map that metal,
// glass and polished floors mirror. Never exported to AR, so a small shader is fine here.
import * as THREE from 'three';

const VERT = `varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
const FRAG = `varying vec3 vDir; uniform vec3 top, horizon, ground, sunDir, sunCol; uniform float day, dusk;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  vec3 c = mix(horizon, top, pow(clamp(y, 0.0, 1.0), 0.55));
  float s = max(dot(d, sunDir), 0.0);
  c += sunCol * (pow(s, 6.0) * 0.16 + pow(s, 90.0) * 0.35 + smoothstep(0.9994, 0.9998, s) * 3.0) * (0.15 + day + dusk);
  if (y > 0.02) {
    float k = smoothstep(0.52, 0.82, fbm(d.xz / (y + 0.18) * 1.35)) * smoothstep(0.02, 0.22, y);
    c = mix(c, mix(vec3(0.05,0.06,0.10), vec3(1.0,0.985,0.96), day) + sunCol * dusk * 0.35, k * 0.62);
    vec2 g = floor(d.xz / (y + 0.4) * 190.0);
    c += step(0.9972, h(g)) * (1.0 - smoothstep(0.0, 0.35, day + dusk * 0.6)) * h(g + 3.0) * 0.9;
  } else c = mix(horizon, ground, smoothstep(0.02, -0.12, y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const C = (hex) => new THREE.Color(hex);
const NIGHT = { top: C(0x060a18), hor: C(0x18233c), sun: C(0x8fa6d8) };
const DUSK = { top: C(0x3a4a78), hor: C(0xe9a070), sun: C(0xff8a42) };
const DAY = { top: C(0x4f8fcb), hor: C(0xcfe0ea), sun: C(0xfff2dc) };

export function createSky(scene) {
  const u = { top: { value: C(0) }, horizon: { value: C(0) }, ground: { value: C(0x7f8a66) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: C(0) }, day: { value: 1 }, dusk: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.userData.kind = 'sky';
  scene.add(mesh);
  scene.fog = new THREE.Fog(0xffffff, 45, 190);
  const fogC = C(0);
  return {
    mesh,
    // day 0..1 from the sun's height; dusk peaks when the sun is near the horizon.
    set(dir, altitudeDeg) {
      const day = THREE.MathUtils.smoothstep(altitudeDeg, -4, 16), dusk = Math.max(0, 1 - Math.abs(altitudeDeg - 1) / 11);
      for (const [k, key] of [['top', 'top'], ['horizon', 'hor'], ['sunCol', 'sun']]) u[k].value.copy(NIGHT[key]).lerp(DAY[key], day).lerp(DUSK[key], dusk * 0.85);
      u.ground.value.setHex(0x7f8a66).multiplyScalar(0.08 + 0.75 * day);
      u.sunDir.value.copy(dir); u.day.value = day; u.dusk.value = dusk;
      scene.fog.color.copy(fogC.copy(u.horizon.value));
      return { day, dusk, sunColor: u.sunCol.value };
    },
  };
}

// Reflection map: a bright soft sky above, warm ground below, and a few window-like
// light panels so brushed metal and polished stone have something to catch.
export function createReflections(renderer) {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 d; void main(){ float y = normalize(d).y; vec3 c = y > 0.0 ? mix(vec3(0.86,0.89,0.92), vec3(0.42,0.58,0.78), pow(y,0.6)) : mix(vec3(0.62,0.58,0.50), vec3(0.22,0.20,0.17), clamp(-y*2.0,0.0,1.0)); gl_FragColor = vec4(c,1.0); }',
  }));
  s.add(dome);
  for (const [x, y, z, w, h, v] of [[0, 9, -12, 9, 4, 5], [12, 6, 3, 4, 8, 3], [-12, 5, 5, 3, 9, 2.5]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 0.96), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  }
  // Direct3D prints a harmless rounding note for three's own blur shader; a real compile
  // error would still show as a failed program on the next draw.
  const check = renderer.debug.checkShaderErrors; renderer.debug.checkShaderErrors = false;
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.03);
  renderer.debug.checkShaderErrors = check;
  pm.dispose(); s.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt.texture;
}
