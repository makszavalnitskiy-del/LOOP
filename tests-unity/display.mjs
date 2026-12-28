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
