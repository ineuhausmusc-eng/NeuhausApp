/** Analytic ribbon geometry, tuned in the reference's 1000-wide coordinate space.
 * No movie decoder, frame textures, or recorded audio envelope.
 * Both renderers share these curves and respond to the existing live meter.
 */
import { RIBBONS, ribbonAt, ribbonControlsAt } from './dictation-ribbon-contours.js';
export { RIBBONS, ribbonAt, ribbonControlsAt } from './dictation-ribbon-contours.js';
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const SPARK_COUNT = 540;
const sparkSeeds = new Float32Array(SPARK_COUNT * 4);
for (let i = 0; i < SPARK_COUNT; i++)
  sparkSeeds.set(
    [0.22 + hash(i * 4) * 0.56, i % 2 ? 1 : -1, hash(i * 4 + 2), hash(i * 4 + 3)],
    i * 4,
  );
const vertex = `attribute vec2 position; varying vec2 uv;
void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
const fragment = `precision highp float;
varying vec2 uv; uniform float amplitude,dark,resolution,activity; uniform vec4 contours[5];
uniform bool scrolling; uniform sampler2D speechHistory; uniform float historyWidth,historyTravel;
float speechAmplitude(float u){return .04+.98*pow(texture2D(speechHistory,vec2(u,.5)).r,.75);}
vec3 light=vec3(0.),gleam=vec3(0.);float coverage=0.,gleamCoverage=0.;
void add(vec3 color,float a){light+=color*a;coverage+=a;}
void highlight(vec3 color,float a){gleam+=color*a;gleamCoverage+=a;}
float gaussian(float d,float width){return exp(-d*d/(width*width));}
void ribbon(float u,float y,vec4 contour,float gold){
 float frequency=contour.y,offset=contour.z,height=contour.x/76.,spread=.8;
 float x=(u-.5)/mix(.31,.285,gold);
 float env=exp(-x*x*x*x)*pow(max(0.,sin(u*3.14159265)),.45);
 float angle=(u-.5)*6.2831853*frequency+offset;
 float gain=amplitude;
 if(scrolling){
   env=smoothstep(0.,6.,u*historyWidth)*smoothstep(0.,6.,(1.-u)*historyWidth);
   angle=(u*historyWidth+historyTravel)/80.*6.2831853*frequency+offset;
   gain=speechAmplitude(u);
 }
 float scale=contour.x*gain*env;
 float a=scale*sin(angle),b=scale*sin(angle+spread)*.78;
 float lo=min(a,b),hi=max(a,b),width=max(hi-lo,.8);
 float edge=abs(y-a);
 float inside=smoothstep(lo-2.,lo+2.,y)*(1.-smoothstep(hi-2.,hi+2.,y));
 inside*=pow(clamp(1.-abs(y-a)/width,0.,1.),.65);
 vec3 blue=mix(vec3(.08,.015,1.),vec3(0.12941,0.29020,0.95294),dark);
 vec3 violet=mix(vec3(.58,.12,1.),vec3(0.39216,0.27843,0.98431),dark);
 vec3 goldInk=mix(vec3(1.,.66,.07),vec3(0.06275,0.85098,1.00000),dark);
 vec3 pearl=mix(vec3(.81,.48,1.),vec3(0.83529,0.34118,0.92941),dark);
 float warm=gold*(.8+.2*pow(abs(sin(angle)),.7));
 vec3 rim=mix(pearl,goldInk,warm);
 vec3 body=mix(blue,violet,.03+.35*gaussian(y-a,width*.4+1.));
 add(body,inside*(.36+.16*height)*env*mix(1.45,1.,dark));
 add(blue,gaussian(y-a,(5.8+contour.x*.04)*max(gain,.15))*env*(.25+.24*contour.w)*(1.-gold*.3)*mix(1.7,1.,dark));
 add(violet,gaussian(y-a,18.*max(gain,.15))*env*.24*(1.-dark));
 light=mix(light,light*vec3(0.33725,0.84706,0.98039),gold*gaussian(edge,2.4)*.72);
 add(rim,gaussian(edge,4.4)*mix(.12,.23,gold)*env);
 add(rim,gaussian(edge,1.4)*mix(.22,.56,gold)*env);
 // A narrow luminous center sits inside the saturated light-mode edge.
 highlight(mix(vec3(.91,.79,1.),vec3(1.,.91,.66),gold),
   gaussian(edge,.9)*env*mix(.65,1.1,gold)*(1.-dark));
 // Light spreads into the sheet, leaving its blue interior translucent.
 add(mix(violet,rim,.6),inside*gaussian(y-a,width*.28+1.3)*.24*env);
 add(goldInk,inside*gaussian(y-a,width*.25+2.)*gold*.30*env);
 // Low, defocused reflection below the horizon, not a second crisp wave.
 float reflection=14.+env*100.*gain;
 add(mix(blue,rim,mix(.48,.32,dark)),gaussian(y-reflection,mix(20.,14.,dark)+abs(a)*.20)*env*mix(.17,.075,dark)
   *smoothstep(6.,22.,y)*(.25+gain*.75));
 highlight(mix(vec3(.63,.54,1.),vec3(1.,.77,.32),gold),
   gaussian(y-reflection,8.+abs(a)*.12)*env*.26*(1.-dark)
   *smoothstep(6.,22.,y)*(.25+gain*.75));
}
void main(){
 float u=uv.x,y=(1.-uv.y)*360.-174.;
 ${RIBBONS.map((_, i) => `ribbon(u,y,contours[${i}],${i > 2 ? '1.' : '0.'});`).join('\n')}
 float horizon=gaussian(y,1.05)*(.62+activity*.24)+gaussian(y,4.3)*(.20+activity*.06);
 add(mix(vec3(.42,.21,.74),vec3(0.36078,0.36863,0.90196),dark),horizon);
 // Keep premultiplied output valid in the iOS transparent WebView compositor.
 float alpha=1.-exp(-coverage*mix(1.2,1.,dark));
 vec3 rgb=light/max(coverage,.00001);
 vec3 emission=min(vec3(1.),light*1.24);
 float emissionAlpha=max(emission.r,max(emission.g,emission.b));
 vec4 wave=mix(vec4(rgb*alpha,alpha),vec4(emission,emissionAlpha),mix(.72,1.,dark));
 float highlightAlpha=1.-exp(-gleamCoverage*1.5);
 vec3 highlightInk=gleam/max(gleamCoverage,.00001);
 wave=vec4(highlightInk*highlightAlpha,highlightAlpha)+wave*(1.-highlightAlpha);
 // A feathered violet stage gives emitted light contrast within the pearl screen.
 float floorX=(u-.5)/.34;
 float floorGain=scrolling?speechAmplitude(u):amplitude;
 float floorShade=gaussian(y-25.,95.)*exp(-floorX*floorX*floorX*floorX)*.68*(1.-dark)
   *(1.-smoothstep(132.,181.,abs(y)))*(.22+.78*smoothstep(.14,.6,floorGain));
 // A moving speech trail has no fixed central stage behind its history.
 if(scrolling) floorShade=0.;
 gl_FragColor=wave+vec4(vec3(.16,.14,.38)*floorShade,floorShade)*(1.-wave.a);
}`;
const pointVertex = `precision highp float;
attribute vec4 seed;uniform float time,activity,resolution,dark;
varying vec3 ink;varying float opacity;
void main(){
 float age=fract(time*(.25+seed.z*.18)+seed.w);
 float travel=age*age;
 float x=seed.x+sin(age*2.1+seed.w*6.28)*.018;
 float y=174.+seed.y*(14.+travel*(70.+seed.z*70.))*pow(activity,.65);
 opacity=sin(age*3.14159265)*smoothstep(.16,.6,activity)*(.14+seed.z*.36);
 ink=mix(vec3(.68,.35,.035),vec3(0.29412,0.87451,1.00000),dark);
 gl_Position=vec4(x*2.-1.,1.-y/180.,0.,1.);
 gl_PointSize=(.8+pow(seed.z,3.)*4.2)*resolution;
}`;
const pointFragment = `precision highp float;varying vec3 ink;varying float opacity;
void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.)discard;
float a=opacity*(1.-smoothstep(.28,1.,r));gl_FragColor=vec4(ink*a,a);}`;

export class RibbonRenderer {
  constructor(canvas, dark, { minResolution = 1, maxResolution = 2, amplitudeScale = 1 } = {}) {
    this.canvas = canvas;
    this.dark = dark;
    this.amplitudeScale = amplitudeScale;
    this.disposed = false;
    this.lost = false;
    this.resolution = Math.min(
      maxResolution,
      Math.max(
        minResolution,
        ((canvas.getBoundingClientRect().width || 1000) * (window.devicePixelRatio || 1)) / 1000,
      ),
    );
    canvas.width = Math.round(1000 * this.resolution);
    canvas.height = Math.round(360 * this.resolution);
    this.gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!this.gl) {
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) throw Error('Wave canvas unavailable');
      canvas.dataset.renderer = 'canvas2d';
      return;
    }
    this.onLost = (event) => {
      event.preventDefault();
      this.lost = true;
    };
    this.onRestored = () => {
      if (this.disposed) return;
      this.setup();
      this.lost = false;
      if (this.lastDynamics) this.render(this.lastDynamics, this.lastReduced, this.lastHistory);
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    try {
      this.setup();
    } catch (error) {
      this.dispose();
      throw error;
    }
    canvas.dataset.renderer = 'webgl';
  }
  program(v, f) {
    const gl = this.gl,
      p = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        gl.deleteProgram(p);
        throw Error(message);
      }
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw Error(message);
    }
    return p;
  }
  setup() {
    const gl = this.gl;
    for (let i = 0; i < gl.getParameter(gl.MAX_VERTEX_ATTRIBS); i++) gl.disableVertexAttribArray(i);
    this.sheet = this.program(vertex, fragment);
    this.spark = this.program(pointVertex, pointFragment);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    this.seeds = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.seeds);
    gl.bufferData(gl.ARRAY_BUFFER, sparkSeeds, gl.STATIC_DRAW);
    this.controls = new Float32Array(20);
    this.historyTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.historyTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.LUMINANCE,
      256,
      1,
      0,
      gl.LUMINANCE,
      gl.UNSIGNED_BYTE,
      new Uint8Array(256),
    );
    this.uniforms = new Map();
    for (const p of [this.sheet, this.spark])
      this.uniforms.set(
        p,
        Object.fromEntries(
          [
            'amplitude',
            'dark',
            'resolution',
            'time',
            'activity',
            'contours[0]',
            'scrolling',
            'speechHistory',
            'historyWidth',
            'historyTravel',
          ].map((k) => [k, gl.getUniformLocation(p, k)]),
        ),
      );
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }
  render(s, reduced = false, history) {
    if (this.disposed) return;
    this.lastDynamics = s;
    this.lastReduced = reduced;
    this.lastHistory = history;
    if (this.ctx) {
      this.drawCanvas(s, reduced, history);
      return;
    }
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return;
    ribbonControlsAt(reduced || history ? 0 : s.phase, this.controls);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.historyTexture);
    if (history)
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        256,
        1,
        gl.LUMINANCE,
        gl.UNSIGNED_BYTE,
        history.amplitudes,
      );
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const [p, buffer, attribute, size, count, kind] of [
      [this.sheet, this.quad, 'position', 2, 6, gl.TRIANGLES],
      [this.spark, this.seeds, 'seed', 4, SPARK_COUNT, gl.POINTS],
    ]) {
      if (history && p === this.spark) continue;
      gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      const at = gl.getAttribLocation(p, attribute);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
      const values = {
        amplitude: (reduced ? 0.16 : s.amplitude) * this.amplitudeScale,
        dark: this.dark ? 1 : 0,
        resolution: this.resolution,
        time: reduced ? 0 : s.time,
        activity: reduced ? 0 : s.level,
      };
      for (const [k, v] of Object.entries(values)) gl.uniform1f(this.uniforms.get(p)[k], v);
      gl.uniform4fv(this.uniforms.get(p)['contours[0]'], this.controls);
      gl.uniform1i(this.uniforms.get(p).scrolling, history ? 1 : 0);
      gl.uniform1i(this.uniforms.get(p).speechHistory, 0);
      gl.uniform1f(this.uniforms.get(p).historyWidth, history?.width ?? 1);
      gl.uniform1f(this.uniforms.get(p).historyTravel, history?.travel ?? 0);
      gl.drawArrays(kind, 0, count);
    }
    s.stats.peakHeight = Math.max(s.stats.peakHeight, 76 * s.amplitude);
  }
  drawCanvas(s, reduced, history) {
    const c = this.ctx,
      scale = this.resolution,
      a = (reduced ? 0.16 : s.amplitude) * this.amplitudeScale,
      t = reduced || history ? 0 : s.phase;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, 1000, 360);
    if (!this.dark && !history) {
      c.save();
      c.translate(500, 199);
      c.scale(340, 145);
      const floorActivity = Math.min(1, Math.max(0, (a - 0.14) / 0.46));
      c.globalAlpha = 0.22 + 0.78 * floorActivity * floorActivity * (3 - 2 * floorActivity);
      const floor = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      floor.addColorStop(0, 'rgba(41,36,97,.68)');
      floor.addColorStop(1, 'rgba(41,36,97,0)');
      c.fillStyle = floor;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
      c.save();
      c.translate(500, 188 + a * 72);
      c.scale(310, 20 + a * 15);
      const reflection = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      reflection.addColorStop(0, 'rgba(255,192,73,.5)');
      reflection.addColorStop(0.35, 'rgba(137,61,255,.44)');
      reflection.addColorStop(1, 'rgba(125,61,235,0)');
      c.fillStyle = reflection;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    const controls = ribbonControlsAt(t);
    for (let i = 0; i < RIBBONS.length; i++) {
      const points = Array.from({ length: 161 }, (_, x) => {
        const u = x / 160;
        if (!history) return ribbonAt(u, t, a, i, controls);
        const position = u * 255,
          left = Math.floor(position),
          fraction = position - left;
        const level =
          (history.amplitudes[left] * (1 - fraction) +
            history.amplitudes[Math.min(255, left + 1)] * fraction) /
          255;
        const edge = Math.min(1, (u * history.width) / 6, ((1 - u) * history.width) / 6);
        const env = edge * edge * (3 - 2 * edge);
        const angle =
          ((u * history.width + history.travel) / 80) * Math.PI * 2 * controls[i * 4 + 1] +
          controls[i * 4 + 2];
        const gain = controls[i * 4] * (0.04 + 0.98 * level ** 0.75) * env;
        return [gain * Math.sin(angle), gain * Math.sin(angle + 0.8) * 0.78];
      });
      c.beginPath();
      for (let x = 0; x <= 160; x++) {
        const y = 174 + points[x][0];
        if (x) c.lineTo((x / 160) * 1000, y);
        else c.moveTo(0, y);
      }
      for (let x = 160; x >= 0; x--) c.lineTo((x / 160) * 1000, 174 + points[x][1]);
      c.closePath();
      c.fillStyle = this.dark ? 'rgba(76,30,255,.24)' : 'rgba(76,30,255,.4)';
      c.fill();
      c.strokeStyle =
        i > 2
          ? this.dark
            ? 'rgba(16,217,255,.9)'
            : 'rgba(255,188,40,.95)'
          : this.dark
            ? 'rgba(171,109,255,.75)'
            : 'rgba(164,77,255,.95)';
      c.lineWidth = this.dark ? 1.2 : 2;
      c.shadowColor = this.dark ? 'transparent' : c.strokeStyle;
      c.shadowBlur = this.dark ? 0 : 12 * scale;
      c.stroke();
      c.shadowBlur = 0;
      if (!this.dark) {
        c.lineWidth = 0.65;
        c.strokeStyle = i > 2 ? '#ffe9a8' : '#e0b4ff';
        c.stroke();
      }
    }
    c.beginPath();
    c.moveTo(0, 174);
    c.lineTo(1000, 174);
    c.lineWidth = 1.3;
    c.strokeStyle = this.dark ? '#a86bf080' : '#8353bd70';
    c.stroke();
    if (!history && !reduced && s.level > 0.16) {
      const activity = Math.min(1, Math.max(0, (s.level - 0.16) / 0.44));
      const fade = activity * activity * (3 - 2 * activity);
      c.fillStyle = this.dark ? '#4bdfff' : '#ad5909';
      for (let i = 0; i < sparkSeeds.length; i += 4) {
        const x = sparkSeeds[i],
          direction = sparkSeeds[i + 1],
          size = sparkSeeds[i + 2],
          offset = sparkSeeds[i + 3];
        const age = (s.time * (0.25 + size * 0.18) + offset) % 1;
        const px = (x + Math.sin(age * 2.1 + offset * 6.28) * 0.018) * 1000;
        const py = 174 + direction * (14 + age * age * (70 + size * 70)) * s.level ** 0.65;
        c.globalAlpha = Math.sin(age * Math.PI) * fade * (0.14 + size * 0.36);
        c.beginPath();
        c.arc(px, py, (0.8 + size ** 3 * 4.2) * 0.35, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }
  dispose() {
    this.disposed = true;
    if (!this.gl) return;
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    for (const p of [this.sheet, this.spark]) if (p) this.gl.deleteProgram(p);
    for (const b of [this.quad, this.seeds]) if (b) this.gl.deleteBuffer(b);
    if (this.historyTexture) this.gl.deleteTexture(this.historyTexture);
  }
}
