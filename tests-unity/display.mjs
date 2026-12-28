import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const root = new URL("../UnityProject/Assets/WebGLTemplates/Loop/", import.meta.url);
const js=fs.readFileSync(new URL("display.js",root),"utf8");
const {pixels,legacy}=await import("data:text/javascript,"+encodeURIComponent(js));
for (const [w,h] of [[1920,1080],[1280,720],[844,390],[896,414],[1024,768],[568,320],[2520,1080]]) {
  const [x,y]=pixels(w,h);
  assert.equal(y,1080);
  assert.ok(Math.abs(x-y*w/h)<=.5);
  console.log(w,h,"=>",x,y);
}
assert.deepEqual(legacy({ getItem(){throw Error("denied");} }),{unlocked:1,stars:{}});
assert.deepEqual(legacy({ getItem:k=>k==="loop-progress-v1"?'{"stars":{"1":3},"unlockedLevel":3}':'{"stars":{"1":1,"2":2},"level":5}'}),{unlocked:5,stars:{1:3,2:2}});
const glue=fs.readFileSync(new URL("../../Plugins/WebGL/Loop.jslib",root),"utf8");
const imports={};
vm.runInNewContext(glue,{LibraryManager:{library:imports},mergeInto:Object.assign,window:{loopSave:{unlocked:6,stars:{5:3}}}});
assert.equal(imports.LoopLastLevel(),6);
assert.equal(imports.LoopStars(5),3);
console.log("Save import and WebGL callbacks passed.");
const {insets}=await import("data:text/javascript,"+encodeURIComponent(js));
for (const [w,h] of [[390,844],[414,896],[768,1024],[320,568],[1080,2520],[360,800]]) {
  const [x,y]=pixels(w,h);
  assert.equal(x,1080);
  assert.ok(Math.abs(y-x*h/w)<=.5);
  assert.deepEqual([x,y],pixels(h,w).reverse());
}
assert.deepEqual(pixels(4500,900),[3840,768]);
assert.deepEqual(pixels(900,4500),[768,3840]);
assert.deepEqual(insets({paddingLeft:"44px",paddingRight:"44px",paddingBottom:"21px",paddingTop:"0px"},896,414),
  [44/896,44/896,21/414,0]);
assert.equal(imports.LoopInset(0),0);
const w={loopInsets:[0,0,.03,.05]};
vm.runInNewContext(glue,{LibraryManager:{library:imports},mergeInto:Object.assign,window:w});
assert.equal(imports.LoopInset(3),.05);
assert.equal(imports.LoopInset(2),.03);
assert.equal(imports.LoopInset(5),0);
console.log("Portrait rotation, safe insets and long displays passed.");

const source=fs.readFileSync(new URL("SoundFX.js",root),"utf8");
const {SoundFX}=await import("data:text/javascript,"+encodeURIComponent(source));
globalThis.window = new EventTarget();
globalThis.document = new EventTarget();
document.hidden=false;
const fx=new SoundFX();
fx.setFocusGain(.18);
assert.equal(fx.getVolume(),fx.masterVolume*.18);
window.dispatchEvent(new Event("blur"));
assert.equal(fx.getVolume(),0);
fx.setFocusGain(.18);
assert.equal(fx.getVolume(),0);
document.hidden=true;
window.dispatchEvent(new Event("focus"));
assert.equal(fx.getVolume(),0);
document.hidden=false;
document.dispatchEvent(new Event("visibilitychange"));
assert.equal(fx.getVolume(),fx.masterVolume*.18);
fx.setMuted(true);
fx.setFocusGain(1);
assert.equal(fx.getVolume(),0);
fx.setMuted(false);
assert.equal(fx.getVolume(),fx.masterVolume);
fx.destroy();
console.log("Pause volume, background silence, focus recovery and mute passed.");

// Run the actual template with stubbed DOM and loader callbacks. This exercises
// loading, orientation changes and failure recovery without running Unity.
const html = fs.readFileSync(new URL("index.html",root),"utf8");
const init = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,"");
for (const mode of ["success","export-failed","loader-offline","missing-factory","no-webgl","no-resize-observer"]) {
  const ok = mode === "success" || mode === "no-resize-observer";
  const ui = Object.fromEntries(["canvas", "#safe", "main p", "progress","button","main"].map(key=>[key,new EventTarget()]));
  const canvas = Object.assign(ui.canvas,{clientWidth:414,clientHeight:896});
  let ready=false,focused=false,reload=false,error=null,loaderRequested=false;
  ui.main.remove=()=>{ ready=true; };
  canvas.focus=options=>{ assert.equal(options.preventScroll,true); focused=true; };
  ui.button.hidden=true;
  const host=new EventTarget();
  if (mode!=="missing-factory") host.createUnityInstance=async (el,config,progress)=>{
    assert.equal(el,canvas);
    assert.equal(config.matchWebGLToCanvasSize,false);
    assert.equal(config.codeUrl,"Build/{{{ CODE_FILENAME }}}");
    progress(.53);
    if(mode==="export-failed") throw Error("offline");
    return {Module:{setCanvasSize(w,h){canvas.width=w;canvas.height=h;}}};
  };
  const doc={
    querySelector:s=>ui[s],
    createElement(tag){
      if(tag==="canvas") return {getContext:type=>{
        assert.equal(type,"webgl2");
        return mode==="no-webgl" ? null : {getExtension:()=>null};
      }};
      assert.equal(tag,"script");
      return new EventTarget();
    },
    head:{append(loader){
      assert.equal(loader.src,"Build/{{{ LOADER_FILENAME }}}");
      loaderRequested=true;
      loader.dispatchEvent(new Event(mode==="loader-offline" ? "error" : "load"));
    }}
  };
  const context={
    pixels,legacy,insets,SoundFX,window:host,document:doc,
    ResizeObserver:mode==="no-resize-observer" ? undefined : class { observe(){} },
    getComputedStyle:()=>({paddingTop:"44px"}),
    location:{reload(){reload=true;}}, console:{error:e=>{error=e;}, warn:console.warn}
  };
  await vm.runInNewContext("(async()=>{"+init+"})()",context);
  assert.deepEqual([canvas.width,canvas.height],[1080,2337]);
  assert.equal(ready,ok);
  assert.equal(focused,ok);
  assert.equal(loaderRequested,mode!=="no-webgl");
  assert.equal(ui.progress.value,ok || mode==="export-failed" ? .53 : undefined);
  if(mode==="no-webgl") {
    assert.match(ui["main p"].textContent,/WebGL 2/);
    assert.equal(ui.progress.hidden,true);
    assert.equal(ui.button.hidden,true);
    assert.equal(error,null);
  } else if(!ok) {
    assert.match(error?.message,/offline|could not be downloaded|did not initialize/);
    assert.equal(ui.button.hidden,false);
    ui.button.dispatchEvent(new Event("click"));
    assert.equal(reload,true);
  } else {
    assert.equal(error,null);
    canvas.clientWidth=896; canvas.clientHeight=414;
    host.dispatchEvent(new Event("resize"));
    assert.deepEqual([canvas.width,canvas.height],[2337,1080]);
  }
}
console.log("Web template loading, WebGL detection, offline retry and resize callbacks passed.");
