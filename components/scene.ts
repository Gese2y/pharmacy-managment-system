import * as THREE from "three";

// Curved studio reflections in view space keep the highlights anchored while the
// capsule moves. The inside and outside of each shell use the same profile.
const vertexShader = `
 varying vec3 normalV;
 varying vec3 localP;
 void main(){
  localP=position;
  normalV=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const fragmentShader = `
 varying vec3 normalV;
 varying vec3 localP;
 uniform vec3 tint;
 uniform float shell;
 uniform sampler2D lettering;
 float soft(float v, float size){return exp(-v*v/size);}
 void main(){
  vec3 n=normalize(normalV);
  if(!gl_FrontFacing)n=-n;
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float edge=pow(1.-abs(n.z),2.5);
  float f=dot(n,normalize(vec3(-.6,.65,.55)));
  float y=dot(n,vec3(.72,-.694,0.));
  float top=dot(r,normalize(vec3(-.4,.7,.7)));
  float back=step(0.,-normalV.z);
  vec3 c=tint*(.38+.50*f+.24*n.z);
  c+=vec3(.12,.08,.27)*pow(1.-abs(n.z),.65);
  c+=vec3(.48,.79,.98)*soft(y+.72,.009)*.65;
  c+=vec3(.32,.5,.94)*soft(y+.54,.052);
  c+=vec3(.93,.94,1.)*smoothstep(.93,1.,top)*.78;
  c+=vec3(.74,.85,.97)*smoothstep(.69,.71,-y)*soft(y+.75,.0028)*.85;
  c+=vec3(.58,.65,1.)*soft(y-.78,.00095)*.6;
  c+=tint*soft(y-.7,.025)*.74;
  c+=vec3(.71,.86,1.)*(edge*.88+soft(abs(n.z)-.25,.001)*.34);
  float rim=1.-smoothstep(.015,.047,localP.y);
  c+=tint*rim*.45;
  c*=1.-back*.6;
  if(shell>.5){
    float u=atan(localP.x,localP.z);
    vec2 uv=vec2(.5+u*.55,.5+(localP.y-.54)*2.);
    if(abs(uv.x-.5)<.49&&abs(uv.y-.5)<.43&&back<.5){
     float logo=texture2D(lettering,uv).a;
     c=mix(c,vec3(.95,.96,1.),logo*.92);
    }
    gl_FragColor=vec4(c,1.);
  }else{
    float reflection=soft(y+.65,.007)*.28+soft(y-.66,.002)*.52;
    c+=vec3(.36,.7,.82)*reflection;
    float a=.19+.66*edge+.25*rim+reflection+back*.48;
    gl_FragColor=vec4(c,min(1.,a));
  }
 }`;
const pearlsVertex = `
 varying vec3 normalV;
 varying float pattern;
 varying float depth;
 attribute float variety;
 void main(){
   vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
   depth=clamp((p.z+8.)*.55+.45,.07,1.);
   gl_Position=projectionMatrix*p;
   normalV=normalize(normalMatrix*mat3(instanceMatrix)*normal);
   pattern=variety;
 }`;
const pearlsFragment = `
 varying vec3 normalV;
 varying float pattern;
 varying float depth;
 uniform vec3 tint;
 void main(){
   vec3 n=normalize(normalV),key=normalize(vec3(-.5,.67,.65));
   float f=max(.0,dot(n,key));
   float spec=max(0.,dot(n,normalize(vec3(-.32,.50,.87))));
   float edge=pow(1.-abs(n.z),2.);
   vec3 milk=mix(vec3(.36,1.,.89),vec3(.89,.98,1.),smoothstep(.4,.73,pattern));
   vec3 c=mix(tint,milk,smoothstep(.22,.28,pattern))*(.22+.84*f+.16*n.z);
   c+=vec3(.13,.07,.32)*(1.-f)+vec3(.73,.82,1.)*pow(spec,23.);
   c+=vec3(.42,.66,.93)*edge;
   c*=.53+.47*depth;
   gl_FragColor=vec4(c,1.);
 }`;

function profile() {
  const curve = [
    new THREE.Vector2(0.775, 0.001),
    new THREE.Vector2(0.79, -0.014),
    new THREE.Vector2(0.82, -0.018),
    new THREE.Vector2(0.849, 0.005),
    new THREE.Vector2(0.85, 0.035),
    new THREE.Vector2(0.85, 0.97),
  ];
  for (let i = 1; i <= 56; i++) {
    const a = (i * Math.PI) / 112;
    curve.push(
      new THREE.Vector2(0.85 * Math.cos(a), 0.97 + 0.85 * Math.sin(a)),
    );
  }
  return new THREE.LatheGeometry(curve, 144);
}

const shades = [
  [0.37, 0.25, 0.99],
  [0.15, 0.42, 1],
  [0.06, 0.8, 0.71],
  [1, 0.36, 0.65],
  [0.85, 0.55, 0.17],
];
export function mount(
  parent: HTMLDivElement,
  view: { current: { mode: number; paused: boolean } },
  ready: () => void,
  brand = "Gelead",
  ink?: string,
) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 30);
  camera.position.z = 8;
  const assembly = new THREE.Group();
  scene.add(assembly);
  const lettering = document.createElement("canvas");
  lettering.width = 768;
  lettering.height = 256;
  const ctx = lettering.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.font = "bold 164px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(brand + " +", 384, 126, 744);
  const label = new THREE.CanvasTexture(lettering);
  label.generateMipmaps = false;
  label.minFilter = THREE.LinearFilter;
  const shape = profile();
  const base = ink
    ? new THREE.Color(ink).convertLinearToSRGB().toArray()
    : shades[0];
  const dye = new THREE.Vector3(...base);
  const top = new THREE.Mesh(
    shape,
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      uniforms: {
        lettering: { value: label },
        shell: { value: 1 },
        tint: { value: dye },
      },
    }),
  );
  const bottom = new THREE.Mesh(
    shape,
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        lettering: { value: label },
        shell: { value: 0 },
        tint: { value: new THREE.Vector3(0.13, 0.86, 0.79) },
      },
    }),
  );
  bottom.rotation.x = Math.PI;
  assembly.add(top, bottom);
  let seed = 43201;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  // Pack solid spheres inside the clear shell, then gradually thin them out
  // between the two halves. All dimensions use the same local coordinate space.
  const beads: {
    x: number;
    y: number;
    z: number;
    r: number;
    phase: number;
    loose: boolean;
  }[] = [];
  for (let tries = 0; tries < 5500 && beads.length < 310; tries++) {
    const r = 0.047 + Math.pow(rand(), 1.8) * 0.127;
    const y = rand() * 2.8 - 2.38,
      spread = y > -0.47 ? 0.79 + 0.45 * (y + 0.47) : 0.79;
    const x = (rand() * 2 - 1) * spread,
      z = (rand() * 2 - 1) * spread;
    if (Math.hypot(x, z, Math.min(0, y + 1.57)) + r > spread) continue;
    if (y > -0.55 && rand() < 0.93) continue;
    if (
      beads.some(
        (b) =>
          (x - b.x) ** 2 + (y - b.y) ** 2 + (z - b.z) ** 2 <
          (r + b.r + 0.008) ** 2,
      )
    )
      continue;
    beads.push({ x, y, z, r, phase: rand() * 6.28, loose: y > -0.55 });
  }
  for (let i = 0; i < 37; i++) {
    let x = (1.06 + rand() * 1.44) * (rand() > 0.5 ? 1 : -1),
      y = rand() * 3.2 - 1.6;
    if (Math.hypot(x, y) > 2.61) {
      x *= 0.8;
      y *= 0.7;
    }
    beads.push({
      x,
      y,
      z: rand() * 1.65 - 0.9,
      r: 0.016 + Math.pow(rand(), 2) * 0.09,
      phase: rand() * 6.28,
      loose: true,
    });
  }
  const sphere = new THREE.SphereGeometry(1, 24, 16);
  sphere.setAttribute(
    "variety",
    new THREE.InstancedBufferAttribute(
      new Float32Array(beads.map(() => rand())),
      1,
    ),
  );
  const grains = new THREE.InstancedMesh(
    sphere,
    new THREE.ShaderMaterial({
      vertexShader: pearlsVertex,
      fragmentShader: pearlsFragment,
      uniforms: { tint: { value: dye } },
    }),
    beads.length,
  );
  grains.frustumCulled = false;
  assembly.add(grains);
  const matrix = new THREE.Matrix4();
  const target = new THREE.Vector3();
  let animation = 0,
    time = 0,
    last = 0,
    angle = 0,
    tilt = 0,
    goal = 0,
    goalTilt = 0,
    spread = 0.63,
    drag = false,
    x = 0,
    y = 0,
    visible = true,
    dirty = true,
    previous = -2,
    wasPaused = false;
  const reduce = matchMedia("(prefers-reduced-motion:reduce)");
  const paint = (now: number) => {
    animation = 0;
    const { mode, paused } = view.current;
    if (mode !== previous || paused !== wasPaused) dirty = true;
    previous = mode;
    wasPaused = paused;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!paused) time += dt;
    const s = reduce.matches ? 1 : 1 - Math.exp(-dt * 8);
    const distance = mode < 0 ? 0.6 : [0.84, 0.34, 0.94, 0.49][mode % 4];
    target.set(
      ...((mode < 0 ? base : shades[1 + (mode % (shades.length - 1))]) as [
        number,
        number,
        number,
      ]),
    );
    if (
      Math.abs(angle - goal) +
        Math.abs(tilt - goalTilt) +
        Math.abs(spread - distance) +
        dye.distanceTo(target) >
      0.001
    )
      dirty = true;
    if (!paused || dirty) {
      dirty = false;
      angle += (goal - angle) * s;
      tilt += (goalTilt - tilt) * s;
      spread += (distance - spread) * s;
      dye.lerp(target, s);
      assembly.rotation.order = "ZXY";
      assembly.rotation.set(
        0.24 + tilt + 0.08 * Math.sin(time * 0.5),
        angle + 0.14 * Math.sin(time * 0.47),
        -0.69 + 0.045 * Math.sin(time * 0.52),
        "ZXY",
      );
      assembly.position.y = 0.06 * Math.sin(time * 0.98);
      const gap = spread + 0.045 * Math.sin(time * 0.78);
      top.position.y = gap;
      bottom.position.y = -gap;
      for (let i = 0; i < beads.length; i++) {
        const b = beads[i];
        const wave = b.loose ? Math.sin(b.phase + time * 0.73) : 0;
        const shift = b.loose ? b.y * (gap - 0.6) * 0.47 : 0.6 - gap;
        matrix.makeScale(b.r, b.r, b.r);
        matrix.setPosition(b.x + wave * 0.045, b.y + shift + wave * 0.074, b.z);
        grains.setMatrixAt(i, matrix);
      }
      grains.instanceMatrix.needsUpdate = true;
      renderer.render(scene, camera);
    }
    if (visible) animation = requestAnimationFrame(paint);
  };
  const resize = () => {
    const { width, height } = parent.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const k = 2.66 / Math.min(width, height);
    camera.left = -width * k;
    camera.right = width * k;
    camera.top = height * k;
    camera.bottom = -height * k;
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const resizeObserver = new ResizeObserver(resize);
  const observer = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible && !animation) animation = requestAnimationFrame(paint);
  });
  const down = (e: PointerEvent) => {
    drag = true;
    x = e.clientX;
    y = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    goal += (e.clientX - x) * 0.013;
    goalTilt = Math.max(
      -1.2,
      Math.min(1.1, goalTilt + (e.clientY - y) * 0.008),
    );
    x = e.clientX;
    y = e.clientY;
    dirty = true;
  };
  const up = () => {
    drag = false;
  };
  canvas.onpointerdown = down;
  canvas.onpointermove = move;
  canvas.onlostpointercapture = up;
  parent.appendChild(canvas);
  resize();
  paint(performance.now());
  ready();
  resizeObserver.observe(parent);
  observer.observe(parent);
  return () => {
    visible = false;
    cancelAnimationFrame(animation);
    observer.disconnect();
    resizeObserver.disconnect();
    label.dispose();
    grains.dispose();
    sphere.dispose();
    grains.material.dispose();
    shape.dispose();
    top.material.dispose();
    bottom.material.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
