// INGO – Aufstand der Maschinen. Original physics and playfield, version 1.
export const W=480,H=780,DT=1/120,MAX_TICKS=72000,R=9;
export const WALLS=[
 [15,740,15,145],[15,145,27,90],[27,90,65,41],[65,41,131,18],[131,18,333,18],[333,18,410,40],[410,40,451,87],[451,87,465,145],[465,145,465,740],
 [420,740,420,150],[420,150,407,125],[407,125,381,108],
 [15,740,102,740],[378,740,465,740],
 [27,558,106,661],[106,661,143,680],[408,558,330,661],[330,661,337,680],
 [66,402,90,463],[90,463,69,498],[377,402,351,463],[351,463,372,498],
 [108,505,145,572],[145,572,104,550],[104,550,108,505],
 [331,505,294,572],[294,572,335,550],[335,550,331,505]
];
export const BUMPERS=[[132,225,32],[310,225,32],[221,322,35]];
export const TARGETS=[[105,125],[180,99],[255,99],[330,125]];
export const POSTS=[[102,661,8],[330,661,8],[69,498,8],[372,498,8],[221,487,13],[365,375,7],[78,375,7]];
export const FLIPS=[{x:143,y:680,rest:.32,up:-.68},{x:337,y:680,rest:Math.PI-.32,up:Math.PI+.68}];
const q=n=>Math.round(n*100000)/100000;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function create(seed){
 return {seed:seed>>>0,tick:0,score:0,remaining:3,balls:[],ready:true,charge:0,prev:0,angles:FLIPS.map(f=>f.rest),targets:[0,0,0,0],targetCooldown:[0,0,0,0],hits:0,multiball:0,extra:false,level:1,ended:false,events:[],idle:0};
}
function random(s){let x=s.seed||123456789;x^=x<<13;x^=x>>>17;x^=x<<5;s.seed=x>>>0;return s.seed/4294967296;}
function ball(x,y,vx,vy){return{x,y,vx,vy,bumperCd:0,wallCd:0,stuck:0,age:0};}
function add(s,p,type){s.score+=Math.round(p*s.level);s.events.push({type,points:p*s.level});if(!s.extra&&s.score>=30000){s.extra=true;s.remaining++;s.events.push({type:'extra',points:0});}}
function segment(b,x1,y1,x2,y2,r,e,svx=0,svy=0){
 let dx=x2-x1,dy=y2-y1,len=dx*dx+dy*dy,t=clamp(((b.x-x1)*dx+(b.y-y1)*dy)/len,0,1),x=x1+dx*t,y=y1+dy*t;
 let nx=b.x-x,ny=b.y-y,dist=Math.hypot(nx,ny),rr=R+r;if(dist>=rr)return false;
 if(dist<.00001){const l=Math.sqrt(len);nx=-dy/l;ny=dx/l;dist=0;}else{nx/=dist;ny/=dist;}
 b.x=x+nx*(rr+.03);b.y=y+ny*(rr+.03);
 let v=(b.vx-svx)*nx+(b.vy-svy)*ny;
 if(v<0){b.vx-=(1+e)*v*nx;b.vy-=(1+e)*v*ny;return true;}return false;
}
function circle(b,x,y,r,e,kick=0){
 let nx=b.x-x,ny=b.y-y,d=Math.hypot(nx,ny),rr=R+r;if(d>=rr)return false;
 if(d<.00001){nx=0;ny=-1;}else{nx/=d;ny/=d;}
 b.x=x+nx*(rr+.03);b.y=y+ny*(rr+.03);
 const v=b.vx*nx+b.vy*ny;if(v<0){const strength=Math.max(-(1+e)*v,kick-v);b.vx+=strength*nx;b.vy+=strength*ny;return true;}return false;
}
function launch(s){s.balls.push(ball(442,700,-5-random(s)*12,-(1100+400*s.charge)));s.ready=false;s.charge=0;s.idle=0;s.events.push({type:'launch',points:0});}
export function step(s,mask=0){
 s.events=[];if(s.ended)return s;
 s.tick++;mask&=7;
 for(let i=0;i<4;i++)s.targetCooldown[i]=Math.max(0,s.targetCooldown[i]-1);
 if(s.ready){if(mask&4)s.charge=Math.min(1,s.charge+DT*1.1);if(!(mask&4)&&(s.prev&4))launch(s);}
 const prevAngles=s.angles.slice();
 for(let i=0;i<2;i++){const f=FLIPS[i],goal=mask&(1<<i)?f.up:f.rest;s.angles[i]+=clamp(goal-s.angles[i],-17*DT,17*DT);s.angles[i]=q(s.angles[i]);}
 for(let i=s.balls.length-1;i>=0;i--){
  const b=s.balls[i];b.age++;b.bumperCd=Math.max(0,b.bumperCd-1);b.wallCd=Math.max(0,b.wallCd-1);
  // Two collision substeps prevent tunnelling near flippers at high speed.
  for(let k=0;k<2;k++){
   b.vy+=720*DT/2;b.vx*=.9994;b.vy*=.9994;
   if(b.x>426&&b.y<128&&b.vy<0){b.vx-=60;b.vy*=.97;}
   let speed=Math.hypot(b.vx,b.vy);if(speed>1650){b.vx*=1650/speed;b.vy*=1650/speed;}
   b.x+=b.vx*DT/2;b.y+=b.vy*DT/2;
   for(let j=0;j<WALLS.length;j++){let w=WALLS[j];if(segment(b,...w,3,.78)&&j>=22&&j<=27&&!b.wallCd){b.wallCd=14;b.vy-=150;add(s,150,'sling');}}
   for(const p of POSTS)circle(b,...p,.85);
   BUMPERS.forEach((p,j)=>{if(circle(b,...p,1.08,370)&&!b.bumperCd){b.bumperCd=12;s.hits++;add(s,500,'bumper');}});
   TARGETS.forEach((p,j)=>{if(circle(b,...p,15,.9,280)&&!s.targetCooldown[j]){s.targetCooldown[j]=30;s.targets[j]=1;add(s,1000,'target');if(s.targets.every(Boolean)){s.targets.fill(0);add(s,5000,'jackpot');s.level=Math.min(5,s.level+1);if(s.balls.length<3){s.balls.push(ball(220,150,random(s)*300-150,80));s.multiball++;s.events.push({type:'multi',points:0});}}}});
   for(let j=0;j<2;j++){
    const f=FLIPS[j],a=prevAngles[j]+(s.angles[j]-prevAngles[j])*(k+1)/2,dx=Math.cos(a)*77,dy=Math.sin(a)*77;
    const t=clamp(((b.x-f.x)*dx+(b.y-f.y)*dy)/(86*77),0,1),omega=(s.angles[j]-prevAngles[j])/DT;
    if(segment(b,f.x,f.y,f.x+dx,f.y+dy,8,.75,-dy*t*omega,dx*t*omega)){
     if((mask&(1<<j))&&Math.abs(omega)>1&&b.y<f.y+9){b.vy=Math.min(b.vy,-420-280*t);b.vx+=j===0?100:-100;s.events.push({type:'flip',points:0});}
    }
   }
   if((b.y>748&&b.x<420)||b.y>790||b.x<-25||b.x>505)break;
  }
  if(Math.hypot(b.vx,b.vy)<32)b.stuck++;else b.stuck=0;
  // Anti-stall: release a ball stuck in a pocket after 3 seconds.
  if(b.stuck>360){b.vx=(random(s)-.5)*240;b.vy=-360;b.stuck=0;}
  // If a ball falls back down the launch lane, release it again.
  if(b.x>430&&b.y>708&&b.vy>0){b.vy=-1250;b.vx=-5;}
  b.x=q(b.x);b.y=q(b.y);b.vx=q(b.vx);b.vy=q(b.vy);
  if((b.y>748&&b.x<420)||b.y>790||b.x<-25||b.x>505){s.balls.splice(i,1);s.events.push({type:'drain',points:0});}
 }
 // Multiball: elastic contact between steel balls.
 for(let i=0;i<s.balls.length;i++)for(let j=i+1;j<s.balls.length;j++){
  const a=s.balls[i],b=s.balls[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  if(d<2*R){const nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0,sep=(2*R-d+.02)/2;
   a.x=q(a.x-nx*sep);a.y=q(a.y-ny*sep);b.x=q(b.x+nx*sep);b.y=q(b.y+ny*sep);
   const v=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
   if(v<0){const imp=-.92*v;a.vx=q(a.vx-nx*imp);a.vy=q(a.vy-ny*imp);b.vx=q(b.vx+nx*imp);b.vy=q(b.vy+ny*imp);}
  }
 }
 if(!s.ready&&!s.balls.length){s.remaining--;if(s.remaining<=0){s.ended=true;}else{s.ready=true;s.charge=0;}}
 if(s.tick>=MAX_TICKS){s.ended=true;}
 s.prev=mask;return s;
}
export function replay(seed,events,endTick){
 if(!Number.isInteger(endTick)||endTick<1||endTick>MAX_TICKS||!Array.isArray(events)||events.length>12000)throw Error('Ungültiger Spielverlauf.');
 let last=0;for(const e of events){if(!Array.isArray(e)||e.length!==2||!Number.isInteger(e[0])||e[0]<=last||e[0]>endTick||!Number.isInteger(e[1])||e[1]<0||e[1]>7)throw Error('Ungültige Eingaben.');last=e[0];}
 const s=create(seed);let i=0,mask=0;for(let t=1;t<=endTick;t++){if(i<events.length&&events[i][0]===t){mask=events[i++][1];}step(s,mask);if(s.ended&&t!==endTick)throw Error('Spiel wurde vorher beendet.');}
 if(!s.ended)throw Error('Partie noch nicht beendet.');return s;
}
