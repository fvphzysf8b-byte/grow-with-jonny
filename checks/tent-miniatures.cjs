
async function verify(source) {
  function equal(actual, expected, message) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(message + ': ' + JSON.stringify(actual));
  }
  function fixture({desktop = true, reduced = false, fail = false} = {}) {
    const media = {matches: desktop, addEventListener() {}}, motion = {matches: reduced, addEventListener() {}};
    const callbacks = new Map(), painted = [], buttons = [];
    let loads = 0, observer, token = 0, consoleTime = 0;
    for (const id of ['first', 'second', 'below']) {
      const events = {}, canvas = {hidden:true};
      buttons.push({dataset:{tentMiniature:id}, canvas, events, addEventListener(name, fn) {events[name]=fn;},querySelector(){return canvas;}});
    }
    const app = {isConnected:true, querySelectorAll:()=>buttons};
    const document = {hidden:false, addEventListener(){}};
    class Observer {
      constructor(fn) { observer=fn; }
      observe() {}
      disconnect() {}
    }
    const create = new Function('matchMedia','window','IntersectionObserver','requestAnimationFrame','cancelAnimationFrame','PotScene','createLightScene','tentPreviewModel','get','document','AbortController', source+'\nreturn TentMiniatures;');
    const api = create(query=>query.includes('min-width')?media:motion,{IntersectionObserver:Observer},Observer,
      fn=>{callbacks.set(++token,fn); return token;},id=>callbacks.delete(id),
      {load(){loads++;return Promise.resolve();}},()=>({capture(canvas,model,time){if(fail)throw Error('WebGL');painted.push([model.id,time]);}}),
      env=>env,id=>({id}),document,class {signal={aborted:false};abort(){this.signal.aborted=true;}});
    const frame = () => {
      const jobs=[...callbacks.values()];callbacks.clear();consoleTime+=100;jobs.forEach(fn=>fn(consoleTime));
    };
    return {api,app,buttons,painted,frame,loads:()=>loads,queued:()=>callbacks.size,
      expose(index){observer([{target:buttons[index],isIntersecting:true}]);}};
  }
  const mobile = fixture({desktop:false});
  mobile.api.mount(mobile.app);
  equal(mobile.loads(),0,'Mobile lädt die 3D-Bibliothek nicht');

  const desktop = fixture();
  desktop.api.mount(desktop.app);
  await Promise.resolve();
  desktop.expose(0); desktop.expose(1);
  desktop.frame(); desktop.frame();
  equal(desktop.painted,[['first',0],['second',0]],'Nur sichtbare Zelte erhalten ein Standbild');
  desktop.buttons[1].events.pointerenter();
  desktop.frame(); desktop.frame();
  equal(desktop.painted.slice(2),[['second',300],['second',400]],'Nur das Zelt unter dem Zeiger wird animiert');
  desktop.buttons[1].events.pointerleave();
  desktop.buttons[0].events.focus();
  desktop.frame();
  equal(desktop.painted.at(-1),['first',500],'Tastaturfokus animiert das ausgewählte Zelt');
  desktop.api.stop();
  equal(desktop.queued(),0,'Verlassen der Ansicht stoppt die Bilderzeugung');

  for (const options of [{reduced:true},{fail:true}]) {
    const view=fixture(options);
    view.api.mount(view.app);await Promise.resolve();
    view.expose(0); view.frame(); view.buttons[0].events.pointerenter();view.frame();
    equal(view.painted,options.fail?[]:[['first',0]],'Reduzierte Bewegung und WebGL-Fehler bleiben statisch');
    equal(view.buttons[0].canvas.hidden,!!options.fail,'Bei WebGL-Fehler bleibt das Ersatzsymbol sichtbar');
  }
}

if (typeof module !== 'undefined') {
  const fs = require('node:fs');
  const path = require('node:path');
  verify(fs.readFileSync(path.join(__dirname, '..', 'tent-miniatures.js'), 'utf8'))
    .then(() => console.log('Miniatursteuerung geprüft.'))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
