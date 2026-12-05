(() => {
  const root = document.querySelector('[data-nh-root]');
  'use strict';
  const doc = root.ownerDocument, win = doc.defaultView;
  const $ = (s, r) => (r || root).querySelector(s), $$ = (s, r) => [...(r || root).querySelectorAll(s)];
  const clamp = (x, a, b) => Math.max(a === undefined ? 0 : a, Math.min(b === undefined ? 1 : b, x));
  const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const cleanups = [];
  const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); };

  const header = $('.nh-header'), track = $('[data-track]'), scene = $('[data-scene]');
  const canvas = $('[data-portrait]'), fallbacks = $$('[data-fallback]');
  const intro = $('.studio-intro'), heroType = $('.hero-type'), controls = $('.hero-controls');
  const chooser = $('[data-chooser]'), rail = $('[data-rail]'), railFill = $('[data-rail-fill]');
  const motionBtn = $('[data-motion]'), replayBtn = $('[data-replay]');
  const steps = $$('[data-step]'), copies = $$('[data-copy]');
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------ world
     Units: 1 = one CSS px at Ian's starting depth on a 900-unit-tall stage.
     a = scattered around the opening portrait, b = presented in front of him.
     [x, y, z, rotateY, rotateX, scale]                                       */
  const IAN = { d: [0, 40, 900], m: [0, 10, 900] };
  /* Each object is placed in screen terms for the opening shot (a) and, for the
     four apps, for the presented shot (b): [x, y] as fractions of the stage,
     depth from the camera, apparent rotateY, rotateX, apparent scale.
     The engine turns these into fixed world positions, so the camera move
     gives every object its own parallax, perspective and occlusion.        */
  const TABLE = {
    swift:     { arc: [0, 30, -90], d: { a: [.145, .52, 640, 36, 6, .80], b: [.215, .27, 640, 14, 3, .92] }, m: { a: [.13, .41, 680, 26, 6, .64], b: [.22, .2, 600, 10, 2, .74] } },
    orderless: { arc: [0, 120, -160], d: { a: [.74, .24, 850, -34, 6, .80], b: [.4, .24, 620, 12, 2, .92] }, m: { a: [.84, .3, 640, -18, 5, .62], b: [.56, .17, 590, 8, 2, .74] } },
    prayer:    { arc: [0, 40, -80], d: { a: [.31, .77, 510, 27, -8, .85], b: [.235, .48, 610, 16, -2, .92] }, m: { a: [.19, .62, 480, 27, -4, .71], b: [.24, .39, 580, 10, -2, .74] } },
    dot:       { arc: [0, 190, -170], d: { a: [.81, .45, 1100, -36, -5, .61], b: [.42, .45, 600, 12, -4, .92] }, m: { a: [.86, .54, 1080, -31, -4, .6], b: [.58, .36, 570, 8, -3, .74] } },
  };
  // camera: quadratic path start -> control -> end, each with a look-at target
  const CAM = {
    d: { c: [[0, 0, 0], [560, -10, 250], [520, 10, 330]], t: [[0, 0, 900], [-40, -40, 820], [-250, -40, 760]], cx: [.44, .52, .57], cy: [.5, .48, .48] },
    m: { c: [[0, 0, 0], [260, -40, 150], [250, -50, 90]], t: [[0, 0, 900], [-30, -60, 820], [-110, -50, 760]], cx: [.5, .54, .6], cy: [.42, .4, .38] }
  };
  const F = 900;
  const ORDER = ['swift', 'orderless', 'prayer', 'dot'];
  const GLOW = { swift: [.45, .62, 1], orderless: [1, .55, .22], prayer: [.62, .45, 1], dot: [1, .45, .2] };

  const objects = $$('[data-obj]').map((el, i) => ({
    el, key: el.dataset.obj, inner: $('.obj-3d', el), tile: el.classList.contains('tile'),
    app: el.dataset.app || el.dataset.obj, i, bobPhase: i * 1.7
  }));

  /* ---------------------------------------------------------------- state */
  let W = 1, H = 1, headerH = 64, stageH = 800, mobile = false, still = false, overview = false;
  let pTarget = 0, p = 0, introT = 0, clock = 0, last = 0, raf = 0, visible = true;
  let active = -1, motionChoice = null, render = null, ready = false, needsLayout = true;
  let pointer = null, cursor = [0, 0], center = [0, 0];

  /* --------------------------------------------------------------- water
     The cursor-driven refraction from the preview, unchanged in feel.     */
  const columns = 160, rows = 112, count = columns * rows;
  let oldHeight = new Float32Array(count), wave = new Float32Array(count);
  const wet = new Float32Array(count), field = new Uint8Array(count * 4);
  let waveLife = 0, accumulator = 0;
  function stamp(x, y, strength) {
    const gx = x / W * columns, gy = y / stageH * rows;
    const rx = Math.max(2.4, columns * 18 / W), ry = Math.max(2.4, rows * 18 / stageH);
    for (let j = Math.max(1, Math.floor(gy - ry * 2)); j < Math.min(rows - 1, gy + ry * 2); j++) {
      for (let i = Math.max(1, Math.floor(gx - rx * 2)); i < Math.min(columns - 1, gx + rx * 2); i++) {
        const weight = Math.exp(-1.2 * (((i - gx) / rx) ** 2 + ((j - gy) / ry) ** 2));
        const k = j * columns + i;
        wave[k] = Math.min(.85, wave[k] + weight * strength);
        wet[k] = Math.min(1, wet[k] + weight * .5);
      }
    }
    waveLife = 2.4; request();
  }
  function propagate() {
    for (let j = 1; j < rows - 1; j++) for (let i = 1; i < columns - 1; i++) {
      const k = j * columns + i, h = wave[k];
      const lap = wave[k - 1] + wave[k + 1] + wave[k - columns] + wave[k + columns] - 4 * h;
      oldHeight[k] = (h + .966 * (h - oldHeight[k]) + .27 * lap) * .995;
      wet[k] *= .959;
    }
    [wave, oldHeight] = [oldHeight, wave];
  }
  function encodeField() {
    for (let i = 0; i < count; i++) {
      field[i * 4] = Math.max(0, Math.min(255, 128 + wave[i] * 92));
      field[i * 4 + 1] = Math.round(wet[i] * 255);
      field[i * 4 + 3] = 255;
    }
  }
  on(scene, 'pointermove', e => {
    if (still) return;
    const b = scene.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    cursor = [x / W - .5, y / stageH - .5];
    if (pointer) {
      const dx = x - pointer.x, dy = y - pointer.y, distance = Math.hypot(dx, dy);
      const n = Math.max(1, Math.min(32, Math.ceil(distance / 9)));
      for (let k = 1; k <= n; k++) stamp(pointer.x + dx * k / n, pointer.y + dy * k / n, Math.min(.24, .035 + distance * .003));
    } else stamp(x, y, .1);
    pointer = { x, y };
  }, { passive: true });
  const endStroke = () => { pointer = null; cursor = [0, 0]; request(); };
  on(scene, 'pointerleave', endStroke);
  on(scene, 'pointercancel', endStroke);
  on(scene, 'pointerup', e => { if (e.pointerType !== 'mouse') endStroke(); });

  /* ------------------------------------------------------------ portrait */
  const imgFront = new Image(), imgThree = new Image(), imgTurn = new Image();
  imgFront.src = canvas.dataset.front; imgThree.src = canvas.dataset.three;

  function photograph(src) {
    const img = new Image(); img.src = 'assets/film/' + src; return img;
  }
  const profile = photograph('profile.webp'), phone = photograph('phone.webp');
  const cabin = photograph('cabin-evening.webp'), road = photograph('city.webp');
  const verticalCab = photograph('mobile-cabin.webp'), wheelPortrait = photograph('wheel-portrait.png'), wheelWide = photograph('wheel-wide.png');
  imgTurn.src = 'assets/film/angles.png';
  const phoneUI = $('.phone-surface'), phoneLinks = $$('.phone-apps :is(a,button)');
  const driveType = $('.drive-type'), filmFallback = $('.film-fallback');
  function makeRenderer() {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false, depth: false });
    if (!gl) return null;
    const vertex = 'attribute vec2 pos; void main(){gl_Position=vec4(pos,0.,1.);}';
    const fragment = `
      precision highp float;
      uniform sampler2D portrait,water,frontPose,flowMap;
      uniform sampler2D profilePose;
      uniform vec2 size,anchor,extent,grid,eye,glowPos;
      uniform vec3 glowColor;
      uniform float pixelRatio,clock,turn,resolve,breakup,coarse,glow,glowR;
      vec2 displacement(vec2 p,float stepIndex,float second){
        vec2 texel=(clamp(p,0.,1.)*vec2(229.,192.)+.5)/vec2(230.,193.);
        return (texture2D(flowMap,vec2((texel.x+stepIndex)/11.,(texel.y+second)*.5)).rg*255.-128.)/(mix(1.75,.78,second)*vec2(500.,419.));
      }
      vec4 poseAt(vec2 p){
        if(turn<.001)return texture2D(frontPose,p);
        if(turn>1.999)return texture2D(profilePose,p);
        float second=step(1.,turn), t=turn-second;
        float k=t*10.;
        vec2 d=mix(displacement(p,floor(k),second),displacement(p,ceil(k),second),fract(k));
        vec2 from=clamp(p-t*d,0.,1.),to=clamp(p+(1.-t)*d,0.,1.);
        vec4 a,b;
        if(second<.5){a=texture2D(frontPose,from);b=texture2D(portrait,to);}
        else {a=texture2D(portrait,from);b=texture2D(profilePose,to);}
        float cluster=fract(sin(dot(floor(p*vec2(48.,70.)),vec2(27.5,86.3)))*8473.15);
        float edge=.47+(p.x-.5)*.50+(cluster-.5)*.12;
        float take=smoothstep(edge-.15,edge+.15,t);
        float coverage=mix(a.a,b.a,take);
        return vec4(mix(a.rgb*a.a,b.rgb*b.a,take)/max(.001,coverage),coverage);
      }
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
      float inside(vec2 p){return step(0.,p.x)*step(0.,p.y)*step(p.x,1.)*step(p.y,1.);}
      uniform sampler2D phonePlate, cockpit, highway;
      uniform vec4 phoneRect, cabinRect, roadRect;
      uniform float playhead,tallShot;
      vec4 photograph(sampler2D plate, vec2 at) {
        vec4 sampleColor=texture2D(plate,clamp(at,0.,1.));
        return sampleColor*step(0.,at.x)*step(at.x,1.)*step(0.,at.y)*step(at.y,1.);
      }
      // Changing tile coverage makes a cut read as the same digital conversion
      // that opens the portrait, even when traversed one frame at a time.
      float tileCut(vec2 px,float t,float sizePx){
        vec2 id=floor(px/sizePx);
        float random=.49*hash(floor(id/4.))+.19*hash(id)+.32*(1.-clamp(px.x/(size.x/pixelRatio),0.,1.));
        return smoothstep(random*.82,random*.82+.18,t);
      }
      vec3 plateDots(vec3 color,vec2 px,float amount,float dotSize) {
        float lum=dot(color,vec3(.26,.62,.12));
        float radius=.13+.48*sqrt(lum);
        float disk=1.-smoothstep(radius-.1,radius+.1,length(fract(px/dotSize)-.5));
        return mix(color,mix(vec3(.025),color*1.42+.035,disk),amount);
      }
      // Each screen cell has a copper substrate, dark aperture and fine RGB fringes.
      vec3 copperCell(vec3 sampleRGB,vec2 local,float pitch,float heat){
        float l=dot(sampleRGB,vec3(.25,.62,.13));
        vec2 p=fract(local/pitch)-.5;
        float radius=clamp(.47-l*.23,.22,.46);
        float aa=min(.12,.65/pitch);
        vec3 holes=vec3(length(p+vec2(.079,.012)),length(p),length(p-vec2(.077,.025)));
        vec3 coverage=smoothstep(vec3(radius-aa),vec3(radius+aa),holes);
        vec3 paper=mix(vec3(.36,.222,.155),vec3(1.,.758,.53),sqrt(clamp(l*1.45+.12,0.,1.)));
        return paper*(.18+.82*coverage)*heat+sampleRGB*.075;
      }
      vec4 cameraFilm(vec2 px,vec4 portraitFrame){
        if(playhead<.202)return portraitFrame;
        vec2 screen=size/pixelRatio, uv=px/screen;
        float pitch=clamp(screen.x*.019,7.2,13.);
        float first=smoothstep(.207,.355,playhead);
        float firstEdge=sin(first*3.14159);
        float materialize=smoothstep(.632,.707,playhead)*(1.-smoothstep(.715,.767,playhead));
        float energy=max(firstEdge,materialize);
        vec2 cluster=floor(px/(pitch*2.));
        float id=hash(cluster);
        float route=sin(energy*3.14159*.53)*energy;
        // Shift the sample, not the grid: the image is advected through the cells.
        vec2 pos=px+vec2((id-.42)*pitch*2.7,-(.20+id)*pitch*3.6)*route;
        vec2 sampled=(floor(pos/pitch)+.5)*pitch;
        vec2 picPos=mix(px,sampled,energy);
        vec2 phoneUv=(picPos-phoneRect.xy)/phoneRect.zw;
        vec4 phone=photograph(phonePlate,phoneUv);
        vec3 matte=vec3(.027,.025,.028);
        float key=dot(phone.rgb,vec3(.27,.62,.11));
        vec3 phoneInk=copperCell(phone.rgb,pos,pitch,1.);
        float hand=smoothstep(.047,.255,key)*phone.a;
        // Printed glass remains visible even as the live, projected app returns to the hand.
        vec2 rel=phoneUv*vec2(800.,450.)-vec2(525.,40.);
        vec2 glass=vec2((290.*rel.x+54.*rel.y)/39508.,(-12.*rel.x+134.*rel.y)/39508.);
        vec2 bevel=abs(glass-.5)-vec2(.45,.475);
        float glassMask=1.-smoothstep(.020,.046,length(max(bevel,0.)));
        float band=.5+.5*sin(glass.y*4.6-glass.x*1.4+materialize*3.4);
        float field=clamp(.29+band*.55+id*.17,0.,1.);
        vec3 glassInk=copperCell(vec3(field),pos+vec2(materialize*19.,-materialize*34.),pitch,1.15);
        phoneInk=mix(phoneInk,glassInk,glassMask);
        hand=max(hand,glassMask*.99);
        float filmEdge=smoothstep(0.,.065,min(phoneUv.y,1.-phoneUv.y));
        vec3 over=mix(matte,phone.rgb,phone.a*filmEdge);
        float warmPrint=max(firstEdge*.74,materialize);
        over=mix(over,mix(matte*.64,phoneInk,hand),warmPrint);
        vec4 shot=mix(portraitFrame,vec4(over,1.),tileCut(px,first,pitch));
        if(playhead<.688)return shot;

        float develop=smoothstep(.699,.786,playhead);
        float print=smoothstep(.692,.737,playhead)*(1.-smoothstep(.755,.838,playhead));
        float exit=smoothstep(.88,.993,playhead);
        vec2 carUV=(px-cabinRect.xy)/cabinRect.zw;
        vec2 roadUV=(px-roadRect.xy)/roadRect.zw;
        float journey=smoothstep(.776,1.,playhead);
        float depth=max(0.,roadUV.y-.49);
        float pavement=smoothstep(.52,.81,roadUV.y)*smoothstep(-.08,.10,(roadUV.y-.44)*1.42-abs(roadUV.x-.616));
        roadUV=vec2(.616,.47)+(roadUV-vec2(.616,.47))/(1.+.27*journey*depth*pavement);
        vec3 city=texture2D(highway,clamp(roadUV,0.,1.)).rgb;
        vec4 cabinColor=photograph(cockpit,carUV);
        vec3 wheel=texture2D(flowMap,clamp(carUV,0.,1.)).rgb*inside(carUV);
        vec3 frame;
        if(tallShot>.5) {
          float windowExit=smoothstep(.10,.87,exit)*(1.-smoothstep(.08,.86,cabinColor.a));
          frame=mix(city,cabinColor.rgb,inside(carUV)*(1.-windowExit)*(1.-smoothstep(.87,1.,exit)));
        }else frame=mix(city,cabinColor.rgb,cabinColor.a);

        // The city develops as a silver print. The cells resolve at different
        // times across the image, leaving just the steering wheel in digital ink.
        vec2 carBlock=floor(px/pitch);
        float noise=hash(floor(carBlock*.48));
        float reveal=clamp(print*(1.22+.34*noise),0.,1.);
        float l=dot(frame,vec3(.25,.63,.12));
        vec3 silver=mix(vec3(.026,.028,.032),vec3(.88,.87,.83),smoothstep(.007,.78,pow(l,.70)));
        silver=plateDots(silver,px, .83,2.9);
        frame=mix(frame,silver,reveal);
        float front=abs(uv.y-(1.25-develop*1.60)+(.5-noise)*.115);
        float etch=(1.-smoothstep(.025,.151,front))*sin(develop*3.14159);
        vec2 rubble=px+vec2((noise-.5)*1.8,noise*2.7)*pitch*etch;
        frame=mix(frame,copperCell(vec3(.2+l*.72),rubble,pitch*.90,1.18),etch*.94);

        float ink= smoothstep(.709,.783,playhead)*(1.-smoothstep(.91,.994,playhead));
        vec2 sourcePx=carUV*cabinRect.zw;
        float wheelPitch=clamp(cabinRect.z*(tallShot>.5?.027:.014),6.8,17.);
        vec2 ids=floor(sourcePx/wheelPitch);
        float shimmer=.5+.5*sin(dot(ids,vec2(.62,-.45))+clock*1.45);
        vec2 dots=fract(sourcePx/wheelPitch)-.5;
        float dotInk=1.-smoothstep(.060,.148,length(dots));
        vec3 enamel=mix(vec3(.83,.72,.59),vec3(.995,.96,.86),clamp(.32+l*.8+.23*shimmer,0.,1.));
        float grad=tallShot>.5?clamp((carUV.y-.39)/.46,0.,1.):clamp((carUV.y-.60)/.48,0.,1.);
        float volume=.97-.33*grad+.085*sin(carUV.x*9.2+carUV.y*3.1)+clamp(l*1.18,0.,.17);
        enamel*=volume*(.83+.17*wheel.g)*(1.-dotInk*.57);
        float ruling=1.-smoothstep(.448,.497,max(abs(dots.x),abs(dots.y)));
        enamel*=.96+.04*ruling;
        frame=mix(vec3(l)*vec3(1.05,1.015,.965),frame,.81+.19*exit);
        vec2 wq=(floor(sourcePx/wheelPitch)+.5)*wheelPitch/cabinRect.zw;
        float stepped=texture2D(flowMap,clamp(wq,0.,1.)).r*inside(carUV);
        float lip=abs(wheel.r-stepped);
        vec3 spectrum=.49+.44*cos(vec3(.3,2.4,4.6)+ids.y*.56+clock*.42);
        frame=mix(frame,spectrum,lip*ink*.87);
        frame=mix(frame,enamel,wheel.r*ink*.91);
        frame+=vec3(.64,.44,.28)*(wheel.g*.22+wheel.b*.30)*ink;
        float coverage=smoothstep(.16,.85,develop*1.30-.11*(1.-uv.y)-noise*.09);
        return mix(shot,vec4(frame,1.),coverage);
      }

      void main(){
        vec2 px=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/pixelRatio;
        if(playhead>=.36){gl_FragColor=cameraFilm(px,vec4(0.));return;}
        vec2 uv=px/(size/pixelRatio);
        vec2 texel=1./grid;
        float wet=texture2D(water,uv).g;
        vec2 slope=vec2(texture2D(water,uv+vec2(texel.x,0.)).r-texture2D(water,uv-vec2(texel.x,0.)).r,
                        texture2D(water,uv+vec2(0.,texel.y)).r-texture2D(water,uv-vec2(0.,texel.y)).r);
        vec2 shifted=px+slope*19.;
        float b=breakup;
        vec2 surface=(shifted-anchor)/extent+.5;
        // A stable field travels with the head. A few staggered cell groups
        // shear away as the profile turns; most of the eye and cheek keep detail.
        vec2 tile=floor(surface*vec2(58.,51.));
        float tileNoise=hash(tile);
        float sweep=fract(surface.x*.72+surface.y*.31+turn*.53);
        float band=1.-smoothstep(.04,.31,abs(sweep-.53));
        float erosion=b*band;
        float strip=hash(vec2(floor(surface.y*96.),floor(surface.x*7.)));
        shifted.x+=erosion*step(.62,tileNoise)*(strip-.5)*39.;
        float cell=coarse*(1.+.68*erosion*step(.48,tileNoise));
        vec2 cid=floor(shifted/cell);
        vec2 cc=(cid+.5)*cell;
        cc.x+=erosion*step(.87,tileNoise)*(tileNoise-.86)*94.;
        vec2 pc=(cc-anchor)/extent+.5;
        vec2 pp=(shifted-anchor)/extent+.5;
        vec4 cellPhoto=poseAt(clamp(pc,0.,1.));
        vec4 photo=poseAt(clamp(pp,0.,1.));
        float lum=dot(cellPhoto.rgb,vec3(.2126,.7152,.0722));
        vec2 local=fract(shifted/cell)-.5;
        float radius=.16+.40*sqrt(max(lum,0.));
        float dotM=1.-smoothstep(radius-.105,radius+.105,length(local));
        vec3 dotCol=mix(vec3(lum),cellPhoto.rgb,.78)*1.20+.018;
        float spill=glow*exp(-pow(length(px-glowPos)/glowR,2.));
        dotCol+=glowColor*spill*.35;
        vec3 halftone=mix(cellPhoto.rgb*.14,dotCol,dotM);
        float seed=hash(cid), halfA=cellPhoto.a*inside(pc);
        float ed=length((pp-eye)*vec2(1.,1.45));
        float faceDetail=(1.-smoothstep(.08,.23,ed));
        float photoMix=clamp((.40+.43*faceDetail)*resolve*(1.-.86*erosion)+wet*.65,0.,1.);
        vec3 rgb=mix(halftone,photo.rgb,photoMix);
        float a=mix(halfA,photo.a*inside(pp),photoMix);
        float fade=1.-smoothstep(.76+.02*seed,.996,pp.y);
        float drop=1.-erosion*step(.78,tileNoise)*.83;
        float scan=smoothstep(-.09,.09,resolve*1.34-.13-pp.y+.09*tileNoise);
        a*=fade*drop*scan;
        float convert=(sin(clamp(turn,0.,1.)*3.14159)*.51+smoothstep(.125,.25,playhead)*.50)*(.52+.48*band);
        float warmth=clamp(convert,0.,.9);
        rgb=mix(rgb,copperCell(cellPhoto.rgb,shifted,coarse*(1.3+erosion),1.13),warmth);
        float shine=min(.16,length(slope)*.63+wet*.018);
        vec3 combined=rgb*a+vec3(.80,.82,.85)*shine*(1.-a);
        float total=a+shine*(1.-a);
        gl_FragColor=cameraFilm(px,vec4(combined/max(total,.001),total));
      }`;
    function compile(type, source) {
      const sh = gl.createShader(type); gl.shaderSource(sh, source); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      return sh;
    }
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'pos'); gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    const loc = {};
    'portrait water frontPose flowMap size anchor extent grid eye glowPos glowColor glow glowR pixelRatio clock turn resolve breakup coarse profilePose phonePlate cockpit highway playhead tallShot phoneRect cabinRect roadRect'.split(' ').forEach(k => loc[k] = gl.getUniformLocation(program, k));
    function texture(unit) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    }
    texture(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgThree); gl.uniform1i(loc.portrait, 0);
    texture(1); encodeField(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, columns, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, field); gl.uniform1i(loc.water, 1);
    texture(2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgFront); gl.uniform1i(loc.frontPose, 2);
    texture(3); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgTurn); gl.uniform1i(loc.flowMap, 3);
    for(const [index, name, img] of [[4,'profilePose',profile],[5,'phonePlate',phone],[6,'cockpit',cabin],[7,'highway',road]]){
      texture(index); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img); gl.uniform1i(loc[name],index);
    }
    function resident(unit,image) {
      texture(unit);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      return gl.getParameter(gl.TEXTURE_BINDING_2D);
    }
    gl.activeTexture(gl.TEXTURE3);const poseMap=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.activeTexture(gl.TEXTURE6);const wideCab=gl.getParameter(gl.TEXTURE_BINDING_2D);
    const uprightCab=resident(6,verticalCab),wideMask=resident(3,wheelWide),uprightMask=resident(3,wheelPortrait);
    gl.activeTexture(gl.TEXTURE1);
    gl.uniform2f(loc.grid, columns, rows);
    // Fixed correspondences give each printed cell a path from the glass to
    // an actual point on the wheel. Rewinding follows exactly the same paths.
    const transfer=gl.createProgram();
    gl.attachShader(transfer,compile(gl.VERTEX_SHADER,`
      attribute vec2 glass, rim; attribute float key;
      uniform vec4 phoneBox,wheelBox;uniform vec2 stage;
      uniform float progress,dpr;varying float opacity,heat;
      void main(){
        float t=smoothstep(.652+key*.022,.784+key*.012,progress);
        float bend=sin(t*3.14159);
        vec2 src=phoneBox.xy+phoneBox.zw*glass;
        vec2 dst=wheelBox.xy+wheelBox.zw*rim;
        vec2 at=mix(src,dst,t);
        at+=bend*vec2((key-.5)*stage.x*.18,-stage.y*(.043+key*.064));
        // Stepped group movement gradually locks onto the new grid.
        vec2 stepped=floor(at/4.+.5)*4.;
        at=mix(at,stepped,bend*.65);
        gl_Position=vec4(at/stage*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        gl_PointSize=clamp(stage.x*.013,4.,9.5)*dpr*(.64+.44*bend+.15*key);
        opacity=smoothstep(.02,.30,t)*(1.-smoothstep(.73,.99,t))*(.49+.38*key);
        heat=t;
      }`));
    gl.attachShader(transfer,compile(gl.FRAGMENT_SHADER,`
      precision mediump float;varying float opacity,heat;
      void main(){
        vec2 p=gl_PointCoord-.5;
        vec3 aperture=smoothstep(vec3(.24),vec3(.38),vec3(length(p+.075),length(p),length(p-.075)));
        vec3 ink=mix(vec3(.88,.60,.39),vec3(.91,.86,.73),heat);
        gl_FragColor=vec4(ink*(.24+.76*aperture),opacity);
      }`));
    gl.linkProgram(transfer);
    if(!gl.getProgramParameter(transfer,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(transfer));
    const attrs=['glass','rim','key'].map(n=>gl.getAttribLocation(transfer,n));
    const uniforms=Object.fromEntries(['phoneBox','wheelBox','stage','progress','dpr'].map(n=>[n,gl.getUniformLocation(transfer,n)]));
    function grainMesh(mask,cols,rows){
      const cv=doc.createElement('canvas');cv.width=cols;cv.height=rows;
      const g=cv.getContext('2d');g.drawImage(mask,0,0,cols,rows);
      const image=g.getImageData(0,0,cols,rows).data,points=[];
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        if(image[(y*cols+x)*4]>145)points.push([(x+.5)/cols,(y+.5)/rows]);
      }
      const vertices=[],nx=Math.max(8,Math.round(Math.sqrt(points.length*.45))),ny=Math.ceil(points.length/nx);
      points.forEach(([x,y],i)=>{
        const u=(i%nx+.5)/nx,v=(Math.floor(i/nx)+.5)/ny;
        const seed=Math.sin(i*91.73)*4375.55;
        vertices.push((525+134*u-54*v)/800,(40+12*u+290*v)/450,x,y,seed-Math.floor(seed));
      });
      const mesh=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
      return {mesh,count:points.length};
    }
    const motes=[grainMesh(wheelWide,170,96),grainMesh(wheelPortrait,58,102)];
    function movingCells(u,dpr){
      if(u.playhead<.652 || u.playhead>.796)return;
      const {mesh,count}=motes[mobile?1:0];
      gl.useProgram(transfer);gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
      attrs.forEach((id,k)=>{gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,k===2?1:2,gl.FLOAT,false,20,k*8);});
      gl.uniform4fv(uniforms.phoneBox,u.phoneRect);gl.uniform4fv(uniforms.wheelBox,u.cabinRect);
      gl.uniform2f(uniforms.stage,W,stageH);gl.uniform1f(uniforms.progress,u.playhead);gl.uniform1f(uniforms.dpr,dpr);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS,0,count);gl.disable(gl.BLEND);
      attrs.forEach(id=>gl.disableVertexAttribArray(id));
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    }

    return (u, dirty) => {
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,u.playhead<.36?poseMap:(mobile?uprightMask:wideMask));
      gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,mobile?uprightCab:wideCab);
      gl.activeTexture(gl.TEXTURE1);gl.uniform1f(loc.tallShot,mobile?1:0);
      const dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      const cw = Math.round(W * dpr), ch = Math.round(stageH * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
      if (dirty) { encodeField(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, columns, rows, gl.RGBA, gl.UNSIGNED_BYTE, field); }
      gl.uniform2f(loc.size, cw, ch); gl.uniform1f(loc.pixelRatio, dpr);
      gl.uniform2f(loc.anchor, u.ax, u.ay); gl.uniform2f(loc.extent, u.ew, u.eh); gl.uniform2f(loc.eye, u.eye[0], u.eye[1]);
      gl.uniform1f(loc.turn, u.turn); gl.uniform1f(loc.resolve, u.resolve); gl.uniform1f(loc.breakup, u.breakup);
      gl.uniform1f(loc.coarse, u.coarse); gl.uniform1f(loc.clock, u.clock);
      gl.uniform2f(loc.glowPos, u.glowPos[0], u.glowPos[1]); gl.uniform3f(loc.glowColor, u.glowColor[0], u.glowColor[1], u.glowColor[2]);
      gl.uniform1f(loc.glow, u.glow); gl.uniform1f(loc.glowR, u.glowR);
      gl.uniform1f(loc.playhead,u.playhead);
      gl.uniform4fv(loc.phoneRect,u.phoneRect); gl.uniform4fv(loc.cabinRect,u.cabinRect); gl.uniform4fv(loc.roadRect,u.roadRect);
      gl.drawArrays(gl.TRIANGLES, 0, 3); movingCells(u,dpr);
    };
  }

  /* -------------------------------------------------------------- layout */
  function layout() {
    needsLayout = false;
    const ih = win.innerHeight;
    W = Math.max(320, root.clientWidth || win.innerWidth);
    headerH = header ? header.offsetHeight : 64;
    // A canvas overview frame is as tall as the whole page: show the still composition there.
    overview = false;
    mobile = W <= 760 || W / ih < .78;
    const motionOff = motionChoice === null ? reduce.matches : motionChoice;
    still = overview || motionOff;
    syncMotionButton(motionOff);
    root.classList.toggle('is-still', still);
    root.classList.toggle('is-mobile', mobile);
    const vh = overview ? 860 : ih;
    stageH = Math.max(420, vh - headerH);
    scene.style.height = stageH + 'px';
    root.style.setProperty('--stage-h', stageH + 'px');
    scene.style.top = (still ? 0 : headerH) + 'px';
    const travel = still ? 0 : Math.round(stageH * (mobile ? 6.7 : 7.0));
    track.style.height = (stageH + travel) + 'px';
    W = scene.clientWidth || W;
    buildWorld();
  }
  function measure() {
    if (still) { pTarget = 0; return; }
    const r = track.getBoundingClientRect(), travel = track.offsetHeight - stageH;
    pTarget = travel > 0 ? clamp((headerH - r.top) / travel) : 0;
  }
  // A gesture commits one shot. The timeline owns its pace until its landing.
  const stops=[0,.389,.526,.854,1];
  let replayOnHome=false;
  let flight=null, intent=0, intentAt=0, wheelAt=-1000, wheelLatched=false;
  let touchStart=null, touchLatched=false;
  function cancelFlight(){flight=null;intent=0;}
  function stageAccepts(sign) {
    if(still || !ready || !visible || !sign) return false;
    const r=track.getBoundingClientRect();
    if(r.top>headerH+2 || r.bottom<stageH+headerH-2)return false;
    return sign>0 ? pTarget<.999 : pTarget>.001;
  }
  function commitGesture(delta){
    const sign=Math.sign(delta);
    if(!stageAccepts(sign))return false;
    if(flight && sign===flight.direction)return true;
    const now=performance.now();
    if(Math.sign(intent)!==sign || now-intentAt>1250)intent=0;
    intent+=delta;intentAt=now;
    if(Math.abs(intent)<(mobile?27:32))return true;
    const start=p, dest=sign>0?stops.find(v=>v>start+.012):stops.slice().reverse().find(v=>v<start-.012);
    intent=0;
    if(dest===undefined)return false;
    const crossesCar=Math.max(start,dest)>.70 && Math.min(start,dest)<.70;
    flight={start,dest,direction:sign,at:now,duration:crossesCar?2700:Math.abs(dest-start)>.25?2150:1450};
    request();return true;
  }
  function advanceShot(now) {
    if(!flight)return;
    if(still){cancelFlight();return;}
    const t=clamp((now-flight.at)/flight.duration);
    const next=lerp(flight.start,flight.dest,t*t*(3-2*t));
    const y=track.getBoundingClientRect().top+win.scrollY-headerH+next*(track.offsetHeight-stageH);
    win.scrollTo({top:y,behavior:'instant'});p=next;
    if(t===1)flight=null;
  }
  on(win,'wheel',e=>{
    if(!scene.contains(e.target) || e.ctrlKey || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    const now=performance.now(),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stageH:1);
    if(now-wheelAt>190 || (flight && Math.sign(delta)!==flight.direction))wheelLatched=false;
    wheelAt=now;
    if(wheelLatched){if(flight || stageAccepts(Math.sign(delta)))e.preventDefault();return;}
    if(commitGesture(delta)){e.preventDefault();wheelLatched=!!flight;}
  },{passive:false});
  on(scene,'touchstart',e=>{
    touchLatched=false;
    touchStart=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,prev:e.touches[0].clientY}:null;
  },{passive:true});
  on(scene,'touchmove',e=>{
    if(!touchStart || e.touches.length!==1)return;
    const pt=e.touches[0],dy=touchStart.y-pt.clientY;
    if(Math.abs(dy)<5 || Math.abs(dy)<Math.abs(touchStart.x-pt.clientX))return;
    const delta=touchStart.prev-pt.clientY;touchStart.prev=pt.clientY;
    if(touchLatched || commitGesture(delta)){
      if(e.cancelable)e.preventDefault();
      touchLatched=!!flight || touchLatched;
    }
  },{passive:false});
  on(scene,'touchend',()=>{touchStart=null;},{passive:true});
  on(scene,'touchcancel',()=>{touchStart=null;},{passive:true});
  on(win,'keydown',e=>{
    cancelFlight();
    if(e.metaKey || e.altKey || e.ctrlKey || e.target.closest('input,textarea,select,button,a,summary'))return;
    const sign=({ArrowDown:1,ArrowUp:-1,PageDown:1,PageUp:-1})[e.key];
    if(sign && !e.repeat && commitGesture(sign*64))e.preventDefault();
  });
  on(root,'click',cancelFlight,{capture:true});
  function scrollToProgress(t, smooth) {
    const top = track.getBoundingClientRect().top + win.scrollY - headerH + t * (track.offsetHeight - stageH);
    win.scrollTo({ top: Math.round(top), behavior: smooth && !reduce.matches ? 'smooth' : 'auto' });
  }

  /* ---------------------------------------------------------- selection */
  const SEL0 = .363, SELW = .063;
  function setActive(i) {
    if (i === active) return;
    active = i;
    objects.forEach(o => { if (o.tile) o.el.classList.toggle('is-active', ORDER[i] === o.key); });
    steps.forEach((s, k) => { if (k === i) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current'); });
    phoneLinks.forEach((link,k)=>link.classList.toggle('selected',k===i));
    copies.forEach((c, k) => { c.hidden = k !== i; });
  }
  steps.forEach((s, k) => on(s, 'click', () => { setActive(k); scrollToProgress(SEL0 + SELW * (k + .5) / 4, true); }));
  objects.forEach(o => {
    if (!o.tile) return;
    on(o.el, 'focus', () => {
      if (still || !o.el.matches(':focus-visible')) return;
      const k = ORDER.indexOf(o.key);
      if (pTarget < SEL0 - .02) scrollToProgress(SEL0 + SELW * (k + .5) / 4, false);
      setActive(k);
    });
  });

  /* --------------------------------------------------------------- frame */
  function bez(a, b, c, s) { const q = 1 - s; return q * q * a + 2 * s * q * b + s * s * c; }
  function bez3(A, s) { return [0, 1, 2].map(k => bez(A[0][k], A[1][k], A[2][k], s)); }
  let u = 1, world = {};
  function camAt(s, mode) {
    const cm = CAM[mode], C = bez3(cm.c, s), T = bez3(cm.t, s);
    const yaw = Math.atan2(T[0] - C[0], T[2] - C[2]);
    return { C, T, yaw, cs: Math.cos(yaw), sn: Math.sin(yaw), cx: W * bez(cm.cx[0], cm.cx[1], cm.cx[2], s), cy: stageH * bez(cm.cy[0], cm.cy[1], cm.cy[2], s) };
  }
  function proj(cam, P) {
    const dx = P[0] - cam.C[0], dy = P[1] - cam.C[1], dz = P[2] - cam.C[2];
    const vx = dx * cam.cs - dz * cam.sn, vz = dx * cam.sn + dz * cam.cs;
    const k = F / Math.max(30, vz);
    return { x: cam.cx + vx * k * u, y: cam.cy + dy * k * u, k, depth: vz, ray: Math.atan2(vx, vz) };
  }
  // screen placement -> world placement, for a given camera
  function place(cam, spec) {
    const [sx, sy, depth, ry, rx, scale] = spec, k = F / depth;
    const vx = (sx * W - cam.cx) / (k * u), vy = (sy * stageH - cam.cy) / (k * u);
    return { P: [cam.C[0] + vx * cam.cs + depth * cam.sn, cam.C[1] + vy, cam.C[2] - vx * cam.sn + depth * cam.cs],
      ry: ry + (cam.yaw + Math.atan2(vx, depth)) * 180 / Math.PI, rx, sc: scale / (k * u) };
  }
  function buildWorld() {
    const mode = mobile ? 'm' : 'd';
    const portraitH = mobile ? Math.min(stageH * .7, W * 1.38) : Math.min(stageH * .99, W * .82);
    u = portraitH / 900;
    const c0 = camAt(0, mode), c1 = camAt(1, mode);
    world = {};
    for (const key in TABLE) {
      const spec = TABLE[key][mode];
      if (!spec) continue;
      const A = place(c0, spec.a);
      world[key] = { A, B: spec.b ? place(c1, spec.b) : A, arc: TABLE[key].arc || [0, 0, 0] };
    }
  }
  const display = $('.phone-display'), shelf = $('.phone-home'), app = $('.swift-app');
  const surround = $('.collection-atmosphere'), launch = $('.swift-launch');
  const splash = $('.swift-launch video'), hub = $('.voice-preview video'), silk = $('.phone-home video');
  const cityBackdrop = $('.collection-atmosphere video'), catalogSilk = $('.nh-directory video');
  const transcript = $('.voice-question'), result = $('.voice-result'), voice = $('.voice-preview');
  const rim = $('.voice-edge'), edgeContext = rim.getContext('2d'), atlas = new Image();
  atlas.src = 'assets/swift/dictation-edge.webp';
  const questions = ['Which offer gives me more paid time off?', 'How long is each commute?'];
  let moviePhase = '', collectionMode = 'closed', autoTimer = 0, demoRaf = 0, elapsed = 0;
  let lastTick = 0, lastLine = -1, lastAnswer = false, userChoseShelf = false, directoryInView = false;
  function playMovie(video, active) {
    if (active && !doc.hidden && !still) {
      if (video.paused) video.play().catch(()=>{});
    } else if (!video.paused) video.pause();
  }
  function updateMovies() {
    playMovie(silk,collectionMode==='collection');
    playMovie(cityBackdrop,collectionMode!=='closed');
    playMovie(splash,collectionMode==='demo' && moviePhase==='launch');
    playMovie(hub,collectionMode==='demo' && moviePhase==='conversation');
    playMovie(catalogSilk,directoryInView);
  }
  function setPhase(phase) {
    moviePhase=phase;
    launch.hidden=phase!=='launch'; voice.hidden=phase!=='conversation';
    updateMovies();
  }
  function tickConversation(now) {
    demoRaf=0;
    if (collectionMode!=='demo' || doc.hidden || still) return;
    if (lastTick) elapsed+=Math.min(now-lastTick,200);
    lastTick=now;
    // The source launch film runs 2.4 s. Its poster also works without video playback.
    if (elapsed>=2400) {
      if (moviePhase!=='conversation') setPhase('conversation');
      const t=elapsed-2400, index=Math.floor(t/7650)%2, time=t%7650;
      const words=questions[index].split(' ');
      if (lastLine!==index) {
        lastLine=index; transcript.replaceChildren();
        result.hidden=true; lastAnswer=false;
      }
      const spoken=clamp(Math.floor((time-240)/235)+1,0,words.length);
      while (transcript.children.length<spoken) {
        const word=doc.createElement('span'), ink=doc.createElement('b');
        ink.textContent=words[transcript.children.length]; word.append(ink);
        transcript.append(word,doc.createTextNode(' '));
      }
      if (time>=3400 && !lastAnswer) {
        result.replaceChildren($('.reply-'+index).content.cloneNode(true));
        result.hidden=false; lastAnswer=true;
      }
      const frame=Math.floor(time*60/1000), f=frame<448?frame:292+(frame-448)%156;
      if(atlas.naturalWidth && edgeContext) edgeContext.drawImage(atlas,f%22*78,Math.floor(f/22)*169,78,169,0,0,78,169);
      voice.style.setProperty('--field-x',(f%22*100/21)+'%');
      voice.style.setProperty('--field-y',((Math.floor(f/22)*3+1)*100/62)+'%');
    }
    demoRaf=win.requestAnimationFrame(tickConversation);
  }
  function chooseMode(mode) {
    if (mode===collectionMode) return;
    win.clearTimeout(autoTimer);autoTimer=0;
    win.cancelAnimationFrame(demoRaf);demoRaf=0;
    collectionMode=mode;
    const showing=mode==='demo';
    shelf.hidden=showing;app.hidden=!showing;
    shelf.inert=showing;app.inert=!showing;
    elapsed=0;lastTick=0;lastLine=-1;lastAnswer=false;
    if (showing) {
      splash.currentTime=0;hub.currentTime=0;setPhase('launch');
      demoRaf=win.requestAnimationFrame(tickConversation);
    } else {moviePhase='';updateMovies();}
  }
  function replaySample() { chooseMode('collection');chooseMode('demo'); }
  on($('.swift-demo-open'),'click',()=>{
    userChoseShelf=false;scrollToProgress(.60,false);chooseMode('demo');
    $('.swift-back').focus({preventScroll:true});
  });
  on($('.swift-back'),'click',()=>{
    userChoseShelf=true;chooseMode('collection');scrollToProgress(.519,false);
    $('.swift-demo-open').focus({preventScroll:true});
  });
  on($('.voice-replay'),'click',replaySample);
  on(doc,'visibilitychange',()=>{
    lastTick=0;updateMovies();
    if(!doc.hidden && collectionMode==='demo' && !demoRaf) demoRaf=win.requestAnimationFrame(tickConversation);
  });
  if('IntersectionObserver' in win) new IntersectionObserver(([entry])=>{
    directoryInView=entry.isIntersecting;updateMovies();
  }).observe($('.nh-directory'));

  function projectCollection(q, rect) {
    const dock=ease((q-.405)/.112)*(1-ease((q-.58)/.092));
    const leave=ease((q-.648)/.052);
    const open=q>.345 && q<.70 && !still;
    const backdrop=dock*(1-.23*leave);
    surround.style.opacity=backdrop.toFixed(3);
    surround.style.visibility=backdrop>0 && open?'visible':'hidden';
    phoneUI.style.visibility=open?'visible':'hidden';phoneUI.inert=!open || leave>.85;
    phoneUI.style.opacity=(ease((q-.345)/.035)*(1-.24*leave)).toFixed(3);
    const maskIndex=Math.min(23,Math.floor(leave*24));
    const mask=leave>0?'url("assets/film/transition-masks.png")':'none';
    for(const surface of [phoneUI,surround]){
      surface.style.maskImage=mask;surface.style.maskSize='100% 2400%';
      surface.style.maskPosition='0 '+(100*maskIndex/23)+'%';
    }
    if(!open) {userChoseShelf=false;chooseMode('closed');updateMovies();return;}
    const [x,y,w]=rect, s=w/800;
    const h=Math.min(stageH*(mobile?.78:.85),W*1.65,760), scale=h/438;
    const cx=(W-200*scale)/2,cy=(stageH-h)/2;
    // Compose the measured glass homography with camera framing. Gradually
    // straighten the display into a centered, front-on view of the same screen.
    const g=-.000053902217,k=.0000241506706;
    const a=lerp(s*.634478439+x*g,scale,dock),b=lerp(s*.057197085+y*g,0,dock);
    const c=lerp(-s*.111912705+x*k,0,dock),d=lerp(s*.670070178+y*k,scale,dock);
    const tx=lerp(x+s*525,cx,dock),ty=lerp(y+s*40,cy,dock);
    display.style.transform='matrix3d('+[a,b,0,g*(1-dock),c,d,0,k*(1-dock),0,0,1,0,tx,ty,0,1].join(',')+')';
    display.style.setProperty('--dock',dock);
    if(collectionMode==='closed') { chooseMode('collection');  }
    if(q<.492 || q>.653){userChoseShelf=false;chooseMode('collection');}
    if(q<.51 || leave>0){win.clearTimeout(autoTimer);autoTimer=0;}
    if(q>=.51 && leave===0 && collectionMode==='collection' && !userChoseShelf){
      if(q>=.55){chooseMode('demo');}
      else if(!autoTimer) autoTimer=win.setTimeout(()=>{autoTimer=0;if(!doc.hidden && !userChoseShelf)chooseMode('demo');},2000);
    }
  }

  function filmLayout(q) {
    const t=ease((q-.255)/.13), undock=ease((q-.615)/.09);
    const base=Math.max(W/800,stageH/450);
    const phoneScale=(mobile?W/515:base)*(1.04+.12*t+.80*undock);
    const phoneW=800*phoneScale, phoneH=450*phoneScale;
    const phoneX=lerp((W-phoneW)*(mobile?.65:.56),W*.53-phoneW*.71,undock);
    const phoneY=mobile?(stageH-phoneH)*.47:(stageH-phoneH)*.43;
    const exit=ease((q-.883)/.113), arrival=ease((q-.705)/.15);
    const roadScale=base*(1.01+.18*exit+.045*arrival);
    const rw=800*roadScale,rh=450*roadScale;
    const roadRect=[(W-rw)*.58,(stageH-rh)*.48,rw,rh];
    const dim=mobile?[900,1599]:[800,450];
    const k=Math.max(W/dim[0],stageH/dim[1])*(1.15-.13*arrival+1.42*exit);
    const cw=k*dim[0],ch=k*dim[1];
    const cabinRect=[(W-cw)*(mobile?.56:.49)-exit*W*.05,(stageH-ch)*.43+ch*.49*exit,cw,ch];
    return {phoneRect:[phoneX,phoneY,phoneW,phoneH],roadRect,cabinRect};
  }
  let previousPaint=null;
  function frame(dt, dirty) {
    const mode = mobile ? 'm' : 'd';
    const q = still ? 0 : p;
    const s = ease((q-.015)/.315);
    const cam = camAt(s, mode);
    cam.cx += center[0] * 9; cam.cy += center[1] * 6;
    const ian = proj(cam, IAN[mode]);
    ian.x=lerp(ian.x,W*(mobile?.09:.17),ease((q-.12)/.19));
    ian.y-=stageH*.05*ease(q/.3);
    const focusDepth = Math.hypot(cam.T[0] - cam.C[0], cam.T[2] - cam.C[2]);
    const introTurn=still?0:ease((introT-1.62)/1.36);
    const turn=Math.max(introTurn,ease(q/.116))+ease((q-.127)/.149);
    const resolve = still ? 1 : ease((introT+.03)/.70);
    const breakup = still ? 0 : (.65*ease((q-.022)/.065)+.35*ease((q-.18)/.08))*(1-ease((q-.31)/.065));
    const present = 0;
    const velocity = clamp(Math.abs(pTarget - p) * 14);
    const selectOn = ease((q-.345)/.028)*(1-ease((q-.424)/.04));

    // objects
    const eh = 900 * ian.k * u * (1+.26*ease((q-.075)/.22)), ew = eh * 1000 / 838;
    if(mobile){
      const profileEye=W*(.37-.20*ease((q-.252)/.096));
      ian.x=lerp(ian.x,profileEye+ew*.19,ease((q-.115)/.12));
    }
    let glowPos = [ian.x - ew * .4, ian.y];
    objects.forEach(o => {
      const w = world[o.key];
      if (!w) { o.el.style.visibility = 'hidden'; return; }
      const t = o.tile ? present : 0;
      const isActive = o.tile && ORDER[active] === o.key && selectOn > 0;
      const appear = still ? 1 : Math.max(ease(q/.025),ease((introT-.55-o.i*.08)/1.10));
      const bob = still ? 0 : Math.sin(q*8 + o.bobPhase)*2;
      const bulge = Math.sin(Math.PI * t);
      const P = [lerp(w.A.P[0], w.B.P[0], t) + w.arc[0] * bulge, lerp(w.A.P[1], w.B.P[1], t) + bob + w.arc[1] * bulge,
        lerp(w.A.P[2], w.B.P[2], t) + w.arc[2] * bulge + (1 - appear) * 260];
      const v = proj(cam, P);
      if (isActive) glowPos = [v.x, v.y];
      const ry = lerp(w.A.ry, w.B.ry, t) - (cam.yaw + v.ray) * 180 / Math.PI;
      const rx = lerp(w.A.rx, w.B.rx, t);
      const sc = lerp(w.A.sc, w.B.sc, t) * v.k * u * (isActive ? 1 + .07 * selectOn : 1);
      let blur = Math.abs(1 / Math.max(60, v.depth) - 1 / focusDepth) * 1500;
      blur += velocity * (o.tile ? 2 : 7) * clamp(600 / Math.max(60, v.depth), 0, 3);
      if (o.tile) blur *= 1 - present * .9;
      blur = Math.min(11, blur);
      let alpha = appear * clamp((v.depth - 70) / 140)*(1-ease((q-.14-o.i*.015)/.09));
      // glass that fills the lens turns translucent rather than blacking out Ian
      if (!o.tile && sc > 1.35) alpha *= clamp(1 - (sc - 1.35) * .5, .32, 1);
      if (!o.tile) alpha *= lerp(1, ORDER[active] === o.app ? .95 : .38, selectOn);
      else if (selectOn > 0 && !isActive) alpha *= lerp(1, .66, selectOn);
      // An inclined ring gives the tiles a front row and a back row. The
      // head occludes the far arc while the camera passes through the near arc.
      const orbit=still?0:1-ease((q-.095)/.14);
      const angle=clock*.26+q*5.1+o.i*Math.PI*.5+2.80;
      const z=Math.sin(angle), lateral=Math.cos(angle), perspective=1+.14*z;
      const orbitX=W*((mobile?.5:.46)+lateral*(mobile?.352:.337)*perspective);
      const orbitY=stageH*((mobile?.425:.458)+.137*z-.082*lateral);
      const vx=lerp(v.x,orbitX,orbit),vy=lerp(v.y,orbitY,orbit);
      const faceYaw=lerp(ry,-lateral*31+z*10,orbit);
      const tileScale=lerp(sc,(mobile?.50:.74)*perspective*(1+.19*z)*Math.min(1.35,mobile?W/390:W/1150),orbit);
      o.el.style.transform='translate3d('+vx.toFixed(2)+'px,'+vy.toFixed(2)+'px,0) translate(-50%,-50%) scale('+tileScale.toFixed(4)+')';
      if(o.inner)o.inner.style.transform='perspective(900px) rotateY('+faceYaw.toFixed(2)+'deg) rotateX('+lerp(rx,-z*8,orbit).toFixed(2)+'deg)';
      o.el.style.opacity=alpha.toFixed(3);
      const focusBlur=lerp(blur,Math.max(0,-z)*.70,orbit);
      o.el.style.filter=focusBlur>.24?'blur('+focusBlur.toFixed(2)+'px)':'none';
      const objectDepth=lerp(v.depth,ian.depth-z*240,orbit);
      o.el.style.zIndex=String((objectDepth<ian.depth?690:160)+Math.round(18*z));
      o.el.style.visibility = alpha < .01 || v.depth < 100 ? 'hidden' : 'visible';
      o.el.style.setProperty('--light', (.08 + .22 * clamp(.5 - ry / 90)).toFixed(3));
    });

    // portrait
    const eye = [turn<1?lerp(.505,.5,turn):lerp(.5,.304,turn-1),lerp(.335,.351,Math.min(1,turn))];
    const boxes=filmLayout(q);
    projectCollection(q,boxes.phoneRect);
    const showDrive=q>.786;
    driveType.style.visibility=showDrive?'visible':'hidden';driveType.inert=!showDrive;
    driveType.style.opacity=ease((q-.786)/.043).toFixed(3);
    if (!render && q>.255) {
      const drive=q>=.736;
      filmFallback.style.backgroundImage='url('+(drive?(mobile?'assets/film/mobile-drive.webp':'assets/film/drive-evening.webp'):'assets/film/phone.webp')+')';
      const r=drive?boxes.cabinRect:boxes.phoneRect;
      filmFallback.style.backgroundSize=r[2]+'px '+r[3]+'px';
      filmFallback.style.backgroundPosition=r[0]+'px '+r[1]+'px';
      filmFallback.style.opacity=ease((q-.255)/.1);
    }else filmFallback.style.opacity=0;
    if (render) {
      const gc = GLOW[ORDER[active]] || GLOW.swift;
      const paint=[q,W,stageH,turn,resolve,ian.x,ian.y,mobile,render];
      const newPose=!previousPaint || paint.some((value,i)=>previousPaint[i]!==value);
      if(newPose || dirty || waveLife>0 || (q>.69 && q<.99)) render({ ax: ian.x, ay: ian.y, ew, eh, turn, resolve, breakup, eye, clock: q>.685?clock:q>.015?q*22:introT, coarse: mobile ? 2.55 : 3.15, playhead:q,...boxes,
        glowPos, glowColor: gc, glow: selectOn * .85, glowR: eh * .42 }, dirty);
      previousPaint=paint;
    } else {
      fallbacks.forEach((img, k) => {
        img.style.width = ew + 'px'; img.style.height = eh + 'px';
        img.style.transform = 'translate(' + (ian.x - ew / 2) + 'px,' + (ian.y - eh / 2) + 'px)';
        img.style.opacity = String((k ? Math.min(1,turn) : 1-Math.min(1,turn))*(1-ease((q-.255)/.1)));
      });
    }

    // overlays
    const outro = clamp((q - .05) / .13);
    if (intro) { intro.style.opacity = (1 - outro).toFixed(3); intro.style.transform = 'translateY(' + (-outro * 30) + 'px)'; intro.style.visibility = outro > .99 ? 'hidden' : 'visible'; }
    if (heroType) {
      const h = clamp((q - .04) / .16);
      heroType.style.opacity = (1 - h).toFixed(3);
      heroType.style.filter = h > .01 ? 'blur(' + (h * 18).toFixed(1) + 'px)' : 'none';
      heroType.style.transform = 'translate3d(' + (h * 60) + 'px,' + (h * 40) + 'px,0) scale(' + (1 + h * .12) + ')';
      heroType.style.visibility = h > .99 ? 'hidden' : 'visible';
    }
    if (controls) {controls.style.opacity=(1-ease(q/.07)).toFixed(3); controls.inert=q>.06;controls.style.visibility=q>.07?'hidden':'visible';}
    if (chooser) {
      chooser.style.opacity = selectOn.toFixed(3);
      chooser.style.transform = 'translateY(' + ((1 - selectOn) * 26) + 'px)';
      chooser.style.visibility = selectOn < .02 ? 'hidden' : 'visible';
    }
    if (rail) { rail.style.opacity = still ? '0' : String(clamp(q * 12)); }
    if (railFill) railFill.style.transform = 'scaleY(' + q.toFixed(4) + ')';
    if (!still) setActive(q < SEL0 ? 0 : Math.min(3, Math.floor((q - SEL0) / SELW * 4)));
  }

  function draw(now) {
    raf = 0;
    if (!visible || doc.hidden) return;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (needsLayout) layout();
    advanceShot(now);
    measure();
    if (!still) {
      if(!flight)p += (pTarget - p) * (1 - Math.exp(-dt * 9));
      if (Math.abs(pTarget - p) < .0004) p = pTarget;
      if (pTarget>.15) introT=5;
      if(replayOnHome && pTarget<.001){introT=0;clock=0;replayOnHome=false;}
      if (ready) introT = Math.min(5, introT + dt);
      clock += dt;
    } else { p = 0; introT = 5; }
    center[0] += (cursor[0] - center[0]) * .08; center[1] += (cursor[1] - center[1]) * .08;
    let dirty = false;
    if (waveLife > 0 && !still) {
      accumulator += dt;
      while (accumulator >= 1 / 60) { propagate(); accumulator -= 1 / 60; dirty = true; }
      waveLife -= dt;
      if (waveLife <= 0) { oldHeight.fill(0); wave.fill(0); wet.fill(0); dirty = true; }
    }
    frame(dt, dirty);
    const drifting=Math.max(Math.abs(cursor[0]-center[0]),Math.abs(cursor[1]-center[1]))>.001;
    if (!still && (flight || (ready && (introT<5 || p<.23 || (p>.79 && p<.96))) || p!==pTarget || waveLife>0 || drifting)) request();
  }
  function request() { if (!raf && visible && !doc.hidden) raf = win.requestAnimationFrame(draw); }

  /* ------------------------------------------------------------ controls */
  function syncMotionButton(off) {
    if (motionBtn) {
      motionBtn.setAttribute('aria-pressed', String(off));
      motionBtn.setAttribute('aria-label', off ? 'Turn motion on' : 'Turn motion off');
      const label = $('span', motionBtn); if (label) label.textContent = off ? 'Motion off' : 'Motion on';
    }
  }
  function setMotion(off) { motionChoice = off; needsLayout = true; last = 0; request(); }
  if (motionBtn) on(motionBtn, 'click', () => { const off = motionBtn.getAttribute('aria-pressed') !== 'true'; setMotion(off); win.scrollTo({ top: 0 }); });
  if (replayBtn) on(replayBtn, 'click', () => { introT = 0; clock = 0; setMotion(false); win.scrollTo({ top: 0, behavior: 'auto' }); });
  on(reduce, 'change', () => { needsLayout = true; last = 0; request(); });
  on(win, 'resize', () => { needsLayout = true; request(); });
  on(win, 'scroll', () => { request(); spy(); header && header.classList.toggle('is-scrolled', win.scrollY > 8); }, { passive: true });
  if ('IntersectionObserver' in win) {
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; request(); });
    io.observe(track); cleanups.push(() => io.disconnect());
  }
  on(doc, 'visibilitychange', () => { last = 0; request(); });

  /* -------------------------------------------------------------- header */
  $$('a[href^="#"]').forEach(a => on(a, 'click', e => {
    const id = a.getAttribute('href').slice(1);
    const target = id && doc.getElementById(id);
    if (!target) return;
    e.preventDefault();
    if (target.matches('.nh-card') && target.hidden) { input.value = ''; runSearch(); }
    const behavior = reduce.matches ? 'auto' : 'smooth';
    if (id === 'top') {replayOnHome=true;win.scrollTo({top:0,behavior});request();}
    else win.scrollTo({ top: target.getBoundingClientRect().top + win.scrollY - headerH - 12, behavior });
    if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    if (id !== 'top') { if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
  }));
  const spyMap = [['top', $('.studio-hero')], ['apps', $('#apps')], ['contact', $('#support')], ['about', $('#about')]].filter(x => x[1]);
  const navLinks = $$('.nh-nav__list a');
  function spy() {
    const line = win.innerHeight * .35; let current = 'top';
    for (const [key, el] of spyMap) if (el.getBoundingClientRect().top <= line) current = key;
    navLinks.forEach(a => { if (a.dataset.nav === current) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
  }

  /* -------------------------------------------------------------- search */
  const KEYWORDS = {
    swift: 'swiftshift swift shift job jobs compare offers pay salary commute pto paid time off compensation career iphone ios app store',
    orderless: 'orderless takeout spending food goal pickup delivery order tracker weekly iphone ios app store',
    prayer: 'prayer matters scripture bible journal reflection guided faith devotional iphone ios app store android google play'
  };
  const input = $('#nh-search'), clearBtn = $('.nh-search__clear'), cards = $$('.nh-card');
  const countEl = $('#nh-count'), resultEl = $('#nh-result'), empty = $('#nh-empty'), emptyQ = $('#nh-empty-q');
  const hay = new Map(cards.map(c => [c, (c.textContent + ' ' + (KEYWORDS[c.dataset.app] || '')).toLowerCase().replace(/\s+/g, ' ')]));
  function runSearch() {
    const raw = input.value.trim(), terms = raw.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    cards.forEach(c => { const m = terms.every(t => hay.get(c).includes(t)); c.hidden = !m; if (m) shown++; });
    countEl.textContent = '(' + shown + ')';
    resultEl.textContent = !raw ? 'Showing all ' + cards.length + ' apps' : shown + ' of ' + cards.length + ' apps match “' + raw + '”';
    empty.hidden = shown !== 0; emptyQ.textContent = raw; clearBtn.hidden = !raw;
  }
  function clearSearch() { input.value = ''; runSearch(); input.focus(); }
  if (input) {
    on(input, 'input', runSearch);
    on(input, 'keydown', e => { if (e.key === 'Escape' && input.value) { e.preventDefault(); clearSearch(); } });
    on(clearBtn, 'click', clearSearch);
    on($('#nh-empty-clear'), 'click', clearSearch);
    runSearch();
  }

  /* --------------------------------------------------------------- start */
  function initialize() {
    try { render = makeRenderer(); if (render) scene.classList.add('rendering'); }
    catch (err) { render = null; if (win.console) console.warn('Portrait renderer:', err.message); }
    ready = true; last = 0; request();
  }
  const ctxLost = e => { e.preventDefault(); previousPaint=null; render = null; scene.classList.remove('rendering'); };
  on(canvas, 'webglcontextlost', ctxLost);
  on(canvas, 'webglcontextrestored', initialize);
  Promise.all([imgFront,imgThree,imgTurn,profile,phone,cabin,road,verticalCab,wheelPortrait,wheelWide].map(img => img.decode())).then(initialize).catch(() => { ready = true; introT = 5; request(); });
  setActive(0);
  layout(); measure(); p = pTarget; request(); spy();

})();
