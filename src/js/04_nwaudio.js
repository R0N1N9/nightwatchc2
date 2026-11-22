// ---------- NightWatch sound: the night, the radio net, SENTINEL's voices ----------
// Sniper Cell's audio engine runs everything: its WebAudio context and master bus (Hell Pods' little
// battle synth plays into it), the night soundscape (wind, crickets, katydids, a frog, the odd owl,
// dog or high aircraft), the radio net with its recorded voice lines (audio/vo, Kokoro voices with
// the Codec2 radio treatment: mic click, static bed, squelch tail, Overwatch's talk-permit chirp,
// typed subtitles), and SENTINEL's synthesized barks.
import { Audio as SCAudio } from './sc/audio.js';
import { Ambience as SCAmbience } from './sc/cell/ambient.js';
import { Radio as SCRadio, primeVoice as scPrimeVoice } from './sc/cell/voice.js';
import { Sfx as SCSfx } from './sc/cell/sfx.js';

const NWA = { audio: new SCAudio(), amb: null, radio: null, sfx: null, cd: {}, seen: new Set() };
NWA.audio.volume = 0.85;
function nwAudioStart() {
  const A = NWA.audio;
  A.unlock();
  if (!A.ctx) return null;
  if (!NWA.amb) {
    try { scPrimeVoice(); } catch (e) {}
    NWA.amb = new SCAmbience(A); NWA.amb.start();
    NWA.radio = new SCRadio(A);
    NWA.radio.names = { shooter: 'RA', spotter: 'RŌNIN', isr: 'OVERWATCH' };
    NWA.sfx = new SCSfx(A);
  }
  return A;
}
// per-frame: the listener rides the camera, the soundscape follows the view
const _nwLp = new THREE.Vector3();
function nwAudioTick(dt) {
  const A = NWA.audio;
  if (!A.ctx || !NWA.amb) return;
  A.setListener(camera);
  _nwLp.set(CAM.x, heightAt(CAM.x, CAM.z) + 2, CAM.z);
  NWA.amb.update(dt, _nwLp, false, false);
  for (const k in NWA.cd) NWA.cd[k] -= dt;
}
// ---- the radio net ----
// who: 'isr' (Overwatch), 'shooter' (Ra) or 'spotter' (Rōnin). Lines that match a recording in
// audio/vo play it; anything else falls back to the device's own voice (or subtitles only).
function nwSay(who, text, opts = {}) {
  if (!NWA.radio) return;
  if (opts.cd) { const k = opts.key || text; if ((NWA.cd[k] || 0) > 0) return; NWA.cd[k] = opts.cd; }
  if (opts.chance !== undefined && Math.random() > opts.chance) return;
  NWA.radio.say(who, text, !!opts.prio, !!opts.keep, !!opts.low);
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// a team keeps its voice: even squads are Ra (shooter), odd ones Rōnin (spotter)
const teamVoice = (s) => (s && s.id % 2 ? 'spotter' : 'shooter');
const ORDER_LINES = new Set();
function nwOrder(s, lines, cd) {
  if (!NWA.radio) return;
  if ((NWA.cd.order || 0) > 0) return;
  NWA.cd.order = cd;
  for (const l of lines) ORDER_LINES.add(l);
  const R = NWA.radio;
  R.q = R.q.filter(q => !ORDER_LINES.has(q.text));   // stale acknowledgements make way
  let line = pick(lines); if (line === NWA.lastOrder) line = pick(lines); NWA.lastOrder = line;
  R.say(teamVoice(s), line, true);
}
const opVoice = () => (Math.random() < 0.5 ? 'shooter' : 'spotter');
// compass words for a direction from the command post (the radio calls them like NightWatch)
function nwBearing(x, z, ox = HQ_POS.x, oz = HQ_POS.z) {
  const a = Math.atan2(x - ox, -(z - oz));   // 0 = north (-z), clockwise
  const n = ['north', 'north east', 'east', 'south east', 'south', 'south west', 'west', 'north west'];
  return n[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}
function nwRange(d) { return d < 45 ? 'close' : d < 110 ? 'mid range' : 'long range'; }
// what the operators call each SENTINEL unit when they first see it
const NW_EYES = { thrall: 'an officer', so_thrall: 'an officer', warden: 'a juggernaut', so_warden: 'a juggernaut', skitter: 'a juggernaut', carapace: 'a titan', spitter: 'a bulwark' };
// RTS events -> radio calls
function nwVoice(ev, a = {}) {
  if (!NWA.radio) return;
  switch (ev) {
    case 'start': nwSay('isr', 'Sniper cell, Overwatch. ISR on station.', { keep: true }); break;
    case 'startSpec': nwSay('isr', 'Target archive server, data floor up top.', { keep: true }); break;
    case 'drop': if (!NWA.dropped) { NWA.dropped = true; nwSay('isr', 'Green light. Jump.', { prio: true }); } else nwSay(opVoice(), pick(['Canopy good.', 'On the ground.']), { cd: 14, key: 'drop', chance: 0.5 }); break;
    // orders: the selected team answers right away (jumping the queue, replacing an older acknowledgement)
    case 'select': nwOrder(a.s, ['Eyes on.', 'On me.', 'Roger.', 'Copy.', 'Got you covered.', "Rifle's cold and quiet.", "Camo's good.", 'Sync ready.', 'Already here.'], 2.5); break;
    case 'move': nwOrder(a.s, ['Copy.', 'Roger.', 'Moving to my mark.', 'Copy, moving to your mark.', 'On me.', 'Copy, on its way.'], 1.2); break;
    case 'attack': nwOrder(a.s, ['Weapons free.', 'On target.', 'Eyes on.', 'Marked.', 'Going loud.', 'Sync target, get on him.', 'Enemy marked.'], 1.2); break;
    case 'hold': nwOrder(a.s, ['Hold position.', 'Holding fire.', 'Going quiet, stay low.'], 1.2); break;
    case 'garrison': nwSay(opVoice(), 'Set up there. Good sightline.', { cd: 10, key: 'gar' }); break;
    case 'kill': nwSay(opVoice(), pick(['Tango down.', 'X-ray down.', 'Target down.', "He's down.", 'X-ray down, confirmed.']), { cd: 10, key: 'kill', chance: 0.45, low: true }); break;
    case 'contact': {
      // first sight of a squad: "Multiple contacts north east, long range" / "Eyes on a titan west"
      const dir = nwBearing(a.x, a.z), rng = nwRange(Math.sqrt(dist2(a.x, a.z, HQ_POS.x, HQ_POS.z)) * 0.5);
      const eyes = NW_EYES[a.key];
      if (eyes && Math.random() < 0.45) nwSay(opVoice(), `Eyes on ${eyes} ${dir}.`, { cd: 9, key: 'contact' });
      else nwSay(opVoice(), `${a.n > 1 ? 'Multiple contacts' : 'Contact'} ${dir}, ${rng}.`, { cd: 9, key: 'contact' });
      break;
    }
    case 'wave': nwSay('isr', a.augments && !NWA.augWarned ? (NWA.augWarned = true, "Night shift's augmented. Watch the towers.") : 'Backup inbound on your position.', { cd: 20, key: 'wave', keep: true }); break;
    case 'baseHit': nwSay('isr', "You're spotted. Fight it out.", { cd: 75, key: 'basehit' }); break;
    case 'clear': nwSay('isr', "You're clear.", { cd: 20, key: 'clear' }); break;
    case 'lost': nwSay(opVoice(), pick(["We've been made.", "I'm down, need a pickup."]), { cd: 20, key: 'lost' }); break;
    case 'reinforce': nwSay(opVoice(), pick(['Medevac inbound.', "Medevac's on you, hang on."]), { cd: 12, key: 'rein' }); break;
    case 'drones': nwSay(opVoice(), 'Copy, drone overwatch inbound.', { cd: 12, key: 'drones' }); break;
    case 'supply': nwSay(opVoice(), 'Copy, supply drop inbound.', { cd: 12, key: 'supply' }); break;
    case 'strike': nwSay(opVoice(), 'Copy, on its way.', { cd: 8, key: 'strike' }); break;
    case 'win': nwSay('isr', "Intel's out. Get to the van.", { keep: true, prio: true }); break;
    case 'lose': nwSay(opVoice(), "We've been made.", { keep: true, prio: true }); break;
    case 'plant': nwSay(opVoice(), 'Charge set. Get clear.', { keep: true, prio: true }); break;
    case 'exfil': nwSay('isr', 'Exfil bird inbound. Thirty seconds.', { keep: true }); break;
    case 'out': nwSay(opVoice(), "We're out. Moving to the van.", { keep: true }); nwSay('isr', 'Exfil by van, east track. Overwatch out.', { keep: true }); break;
  }
}
