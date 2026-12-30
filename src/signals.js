import * as THREE from 'three';

// Hai giao lộ trên mỗi đoạn đường; tín hiệu dùng chung vật liệu và đổi màu emissive.
export function makeSignals() {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x59636a, metalness: 0.78, roughness: 0.32 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x11171b, roughness: 0.5 });
  const lamps = [0xd51e18, 0xf0b51e, 0x19c66a].map((c) =>
    new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.08 }));
  const bulbs = [];
  const boards = [];
  for (let junction = 0; junction < 2; junction++) {
    const z = -58 - junction * 100;
    for (const side of [-1, 1]) {
      const x = side * 6.9;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 5.5, 8), steel);
      pole.position.set(x, 2.75, z); group.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, 0.12), steel);
      arm.position.set(x - side * 1.8, 5.35, z); group.add(arm);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.62, 0.42), dark);
      head.position.set(x - side * 3.55, 4.55, z); group.add(head);
      for (let i=0;i<3;i++) {
        const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.19, 16), lamps[i]);
        bulb.position.set(head.position.x, 5.08-i*0.53, z+0.218);
        group.add(bulb); bulbs.push({ bulb, junction, state:i });
      }
      const canvas=document.createElement('canvas'); canvas.width=128; canvas.height=64;
      const ctx=canvas.getContext('2d'); ctx.fillStyle='#05090d';ctx.fillRect(0,0,128,64);
      ctx.fillStyle='#ff493e';ctx.font='bold 48px monospace';ctx.textAlign='center';ctx.fillText('25',64,49);
      const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
      const board=new THREE.Mesh(new THREE.PlaneGeometry(0.78,0.38),new THREE.MeshBasicMaterial({map:tex,transparent:true}));
      board.position.set(head.position.x,5.62,z+0.23);group.add(board);
      boards.push({canvas,ctx,tex,board,junction,last:-1});
    }
  }
  const update=(seconds, night=0)=>{
    const phases=[];
    for(let j=0;j<2;j++){
      const cycle=(seconds+j*17)%50;
      const state=cycle<25?2:cycle<28?1:0;
      const remain=Math.ceil(state===2?25-cycle:state===1?28-cycle:50-cycle);
      phases.push({state,remain});
    }
    for(const b of bulbs){
      const on=phases[b.junction].state===b.state;
      b.bulb.material=lamps[b.state];
      b.bulb.material.emissiveIntensity=on?(1.2+night*1.5):0.035;
    }
    for(const b of boards){
      const n=phases[b.junction].remain;
      if(n!==b.last){b.last=n;b.ctx.fillStyle='#05090d';b.ctx.fillRect(0,0,128,64);b.ctx.fillStyle='#ff554b';b.ctx.font='bold 48px monospace';b.ctx.textAlign='center';b.ctx.fillText(String(n).padStart(2,'0'),64,49);b.tex.needsUpdate=true;}
    }
    return phases;
  };
  return {group,update};
}
