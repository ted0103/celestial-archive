const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
require('../app/logic.js');

const source = readFileSync('app/app.js', 'utf8');
const engine = source.slice(source.indexOf('  class SoundEngine'), source.indexOf('  function bilingual('));
const clickHandler = source.slice(source.indexOf('  function playControlSound('), source.indexOf("  $('#begin-ritual').addEventListener"));
const audioPreferences = globalThis.CELESTIAL_LOGIC.audioPreferences;

test('the click plays while ambient music is still loading and respects SFX settings', async () => {
  const tones = [];
  class AudioContext {
    currentTime = 1;
    state = 'suspended';
    createGain() { return {gain:{setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}; }
    createBiquadFilter() { return {frequency:{},connect(){}}; }
    createDynamicsCompressor() { return {threshold:{},knee:{},ratio:{},attack:{},release:{},connect(){}}; }
    createOscillator() {
      const tone = {frequency:{setValueAtTime(){}},connect(){},start(){tones.push(this.type);},stop(){}};
      return tone;
    }
    addEventListener() {}
    async resume() { this.state = 'running'; }
  }
  let musicStarts = 0;
  class Audio {
    paused = true;
    addEventListener() {}
    play() {musicStarts++;return new Promise(()=>{});}
  }
  const context = vm.createContext({
    Audio,window:{AudioContext},document:{visibilityState:'visible'},$(){},recordDiagnostic(){},
    loadAudioPreferences:audioPreferences,activeRoute:'gateway'
  });
  vm.runInContext(engine+'\nthis.sound=sound;', context);
  await context.sound.unlock();
  assert.equal(musicStarts, 1);
  assert.deepEqual(tones, ['triangle','sine']);
  await context.sound.cue('tap');
  assert.equal(musicStarts, 1, 'clicking must not restart the music');
  assert.equal(tones.length, 4);

  context.sound.preferences.sfxEnabled = false;
  await context.sound.cue('tap');
  context.sound.preferences.sfxEnabled = true;
  context.sound.preferences.sfxVolume = 0;
  await context.sound.cue('tap');
  assert.equal(tones.length, 4, 'muted clicks should not create signals');
});

test('the delegated click accepts trusted keyboard and pointer activations once', () => {
  const handlers = new Map(), cues = [];
  const context = vm.createContext({
    sound:{allowed:true,music:false,cue:kind=>cues.push(kind)},
    document:{addEventListener:(type,listener,options)=>handlers.set(type,{listener,options})},
    burstClick(){}
  });
  vm.runInContext(clickHandler, context);
  const click = handlers.get('click');
  assert.equal(click.options.capture, true);
  const dispatch = ({trusted=true,detail=1,control={matches:()=>false}}={}) =>
    click.listener({isTrusted:trusted,detail,target:{closest:()=>control}});
  dispatch();
  dispatch({detail:0});
  dispatch({trusted:false});
  dispatch({control:null});
  dispatch({control:{matches:()=>true}});
  context.sound.allowed = false;
  dispatch();
  assert.deepEqual(cues, ['tap','tap']);
});
