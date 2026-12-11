// Small deterministic vector atlas for each elemental ultimate.
// 12 transparent cels in 4 columns; same cell contract as the WebP atlases.
import { writeFileSync } from 'node:fs';

const n = x => Math.round(x * 10) / 10;
const html = (tag, a) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`;
const stroke = (d, color, width, opacity = 1) => html('path', {
  d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-opacity': opacity,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round',
});
const orb = (x, y, rx, ry, color, opacity) => html('ellipse', {cx:n(x),cy:n(y),rx:n(rx),ry:n(ry),fill:color,opacity:n(opacity)});

function jade(i) {
  const power = [0.18,.30,.45,.62,.84,1,1,1,.86,.68,.43,.23][i];
  const burst = i >= 6 ? (i - 5) / 7 : 0;
  const x = i < 4 ? 119 : 123 + Math.min(4, i-4) * 8;
  const y = 151 - Math.sin(i * .6) * 7;
  const wave = `M ${n(x - 104 * power)} ${n(y + 34)} Q ${n(x - 23)} ${n(y + 41 - i * 3)} ${n(x + 40 * power)} ${n(y - 42 * power)}`;
  let out = orb(x - 21, y + 39, 37 + power * 56, 8, '#40e9b1', .3 * power) +
    orb(x - 19, y, 49 + power * 32, 36 + power * 22, 'url(#aura)', power);
  const crest = `M${n(x-104*power)} ${n(y+33)} C${n(x-22)} ${n(y+42)} ${n(x+28*power)} ${n(y+8)} ${n(x+42*power)} ${n(y-49*power)} Q${n(x+35*power)} ${n(y-2)} ${n(x-104*power)} ${n(y+33)}Z`;
  out += html('path',{d:crest, fill:'url(#wake)', opacity:n(power*.92)});
  for(let j=0;j<5;j++) {
    const px=x-64+j*22, py=y+35-j*2;
    out+=orb(px,py,11+10*power,2+j*.3,'#3ad2a8',power*(.27+j*.07));
  }
  for (let j=0;j<3;j++) out += `<g transform="translate(${-j * 19} ${10 * j})">` +
    stroke(wave,'#18453f',13-j*3,.8*power) + stroke(wave,j ? '#38c698' : '#63f7c6',7-j*2,.86*power) +
    stroke(wave,'#fff0a3',2.4-j*.45,.83*power) + '</g>';
  for(let j=0;j<11;j++) {
    const theta=j*2.399+i*.33, distance=(16+j*3)*power + burst*29;
    const px=x+Math.cos(theta)*distance, py=y+Math.sin(theta)*distance*.8;
    const w=1.5+(j%3)*1.45*power, h=w*2;
    out += html('path',{d:`M${n(px)} ${n(py-h)}l${n(w)} ${n(h)}l${n(-w)} ${n(h)}l${n(-w)} ${n(-h)}Z`,
      fill:j%3 ? '#78f4c6' : '#ffe89d',opacity:n(power*(1-burst*.25))});
  }
  return out + orb(x+28*power,y-29*power,5+14*power,3+7*power,'#ffffcc',power*.9);
}

function thunder(i) {
  const power=[.16,.26,.42,.63,.82,.94,1,1,.83,.61,.4,.19][i];
  const x=119 + Math.max(0,i-3)*4, y=150;
  const arm=48+46*power, height=20+45*power;
  const slash=`M${n(x-arm)} ${n(y+44)} Q${n(x-37)} ${n(y-3)} ${n(x+arm)} ${n(y-height)}`;
  const zig=`M${n(x-25)} ${n(y-height-25)}l${n(32*power)} ${n(height*.57)}l${n(-24*power)} 5l${n(31*power)} ${n(height*.67)}l${n(-32*power)} 12l${n(23*power)} ${n(height*.7)}`;
  let out=orb(x,y+6,60+power*23,53+power*14,'url(#aura)',power) +
    stroke(slash,'#162a72',24*power,.9) + stroke(slash,'#418be3',12*power,.85) +
    stroke(slash,'#adccff',5*power,.87) + stroke(slash,'#f5f7ff',1.7,.9);
  if(i>1) out+=stroke(zig,'#4869e8',14*power,.7)+stroke(zig,'#a1c6ff',5*power,.98)+stroke(zig,'#eef6ff',1.8,.94);
  if(i>2) {
    const forkA=`M${n(x+5)} ${n(y-14)}l22 -12l18 6l23 -21`;
    const forkB=`M${n(x-21)} ${n(y+10)}l-19 -1l-9 12l-28 5`;
    for(const fork of [forkA,forkB]) out+=stroke(fork,'#4b7bf2',6*power,.55*power)+stroke(fork,'#e0ddff',1.5,.9*power);
    for(let j=0;j<3;j++) out+=`<g transform="translate(${-14*j} ${11*j})">`+
      stroke(slash,'#6eb5ff',2+j,.28*power/(j+1))+'</g>';
  }
  for(let j=0;j<9;j++) {
    const a=j*2.399+i*.28, dx=(30+j*4+i*3)*power;
    const px=x+Math.cos(a)*dx,py=y+Math.sin(a)*dx*.72;
    out+=stroke(`M${n(px)} ${n(py)}l${n(9+power*j)} ${n(-3-power*j)}`,j%2?'#88bdff':'#eee9ff',n(1+j%3),.7*power);
  }
  return out;
}

for(const [id,draw,tint] of [['xijinping',jade,'#10b981'],['kimjongun',thunder,'#3b82f6']]){
  let out='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="768" viewBox="0 0 1024 768">\n';
  out+=`<defs><clipPath id="cell"><rect width="256" height="256"/></clipPath><radialGradient id="aura"><stop stop-color="${tint}" stop-opacity=".7"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient><linearGradient id="wake"><stop stop-color="${tint}" stop-opacity="0"/><stop offset=".58" stop-color="${tint}" stop-opacity=".8"/><stop offset="1" stop-color="#efffc4" stop-opacity=".76"/></linearGradient></defs>\n`;
  for(let i=0;i<12;i++){
    out+=`<g transform="translate(${i%4*256} ${Math.floor(i/4)*256})"><g clip-path="url(#cell)">${draw(i)}</g></g>\n`;
  }
  writeFileSync(new URL(`../src/art/ultimates/ult_${id}.svg`,import.meta.url),out+'</svg>\n');
}
