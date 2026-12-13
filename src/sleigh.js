// Draw the little sleigh in its own layer, behind the 3D particles.
export function createSleigh(canvas) {
  const ctx=canvas.getContext("2d");
  const gold="#ffce62", snow="#fff9de", red="#ff253e", leather="#602139";
  const paths=new Map();
  function path(d,fill,line,width=1.5) {
    if (!paths.has(d)) paths.set(d,new Path2D(d));
    const p=paths.get(d);
    if (fill) { ctx.fillStyle=fill;ctx.fill(p); }
    if (line) { ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke(p); }
  }
  function oval(x,y,w,h,color) {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.ellipse(x,y,w,h,0,0,2*Math.PI);
    ctx.fill();
  }
  function deer(x,y,phase) {
    ctx.save();
    ctx.translate(x,y+3*Math.sin(phase));
    ctx.rotate(-.12+.065*Math.cos(phase));
    for (const side of [-1,1]) {
      for (const end of [-1,1]) {
        ctx.save();
        ctx.translate(13*end,3);
        const stride=Math.sin(phase+side*.91);
        const fur=side<0 ? "#99502e" : "#e69345";
        ctx.rotate(-end*(.76+.62*stride));
        path("M-3 0Q-4 6 0 13L3 12 4 0Z",fur);
        ctx.translate(1,11);
        ctx.rotate(.8-.46*stride);
        path("M0 0L1 11",null,fur,3);
        path("M1 10l3 3",null,leather,4);
        ctx.restore();
      }
    }
    path("M-16 0Q-30-4-25-11L-12-6Z",snow);
    path("M-20-2C-17-19 8-3 13-13L21-25 28-20 20 1C17 15-23 13-20-2Z","#cb7032","#ffbd61");
    path("M-9 7Q15 9 23-16L26-16Q23 17-9 7",snow);
    path("M14-10l10 5",null,red,5);
    oval(21,-4,2.6,2.6,gold);
    path("M22-25Q10-32 12-44M15-36l-9-3M17-31l2-9M26-25Q24-34 28-41M25-34l-4-5",null,"#ffd581",2.5);
    path("M21-27Q11-34 10-27L19-21Q18-15 33-16L38-21 29-24Q27-30 21-27Z","#d78642","#ffcb7a");
    oval(32,-18,6,3,snow);
    oval(26,-23,1.5,1.8,"#170f13");
    ctx.shadowColor=red;ctx.shadowBlur=8;
    oval(37,-21,3.6,3.4,red);
    ctx.restore();
  }
  function santa(t) {
    path("M-57 26H30Q52 26 48 13Q45 8 40 13M-37 15l4 11M19 14l-4 12",null,gold,3.3);
    path("M-50 3Q-65-22-39-27L-46-37-30-34-33-27Q-11-27-8 5Z","#148865","#73dfa9");
    path("M-43-27l13-2",null,gold,3);
    oval(-5,-3,19,21,"#e81336");
    ctx.save();
    ctx.translate(-14,-9);
    ctx.rotate(.48+.63*Math.sin(t*4.4));
    path("M0 0L-14-2",null,red,10);
    path("M-14-6l-2 8",null,snow,5);
    oval(-20,-4,5,5,"#156552");
    ctx.restore();
    oval(-2,-24,14,15,snow);
    oval(2,-26,10,9,"#ffbb8a");
    path("M-17-30Q-22-43-33-34Q-19-55 6-37L11-31Z",red,"#ff7373");
    oval(-32,-34,5,5,snow);
    path("M-16-31Q-6-36 10-31",null,snow,6);
    oval(6,-27,1.65,1.9,"#320e1a");
    oval(12,-23,3,2.8,"#ff6860");
    path("M-11-25Q-5-18 12-20Q17-9 4-4Q-13-5-11-25Z",snow);
    path("M8-8L22-4",null,red,10);
    oval(23,-4,5,5,"#167363");
    path("M-60-11C-48 2 9 10 34-5L27 16Q-9 28-45 14Z","#cf0934",gold,2.5);
    path("M-47 5Q-12 21 29 8",null,"#ff6e42",3);
    path("M-13 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z",snow);
  }
  function parcel(x,y,age,i) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(age*(i%2 ? -3 : 3));
    ctx.globalAlpha=Math.min(1,(1.85-age)*2);
    const color=[red,"#21bf85","#eb4778"][i%3];
    const split=8*Math.cos(4*age+i);
    ctx.fillStyle=color;ctx.fillRect(-10,-8,20,17);
    ctx.fillStyle="#3b092b77";ctx.fillRect(split,-8,10-split,17);
    ctx.fillStyle=gold;
    ctx.fillRect(-11,-6,22,3);
    ctx.fillRect((split-10)/2-1.5,-9,3,18);
    ctx.fillRect((split+10)/2-1.5,-9,3,18);
    path("M0-9Q-10-18-8-10Q-6-8 0-9Q12-18 8-10Z",null,snow,1.7);
    ctx.restore();
  }
  return (time,width,height)=>{
    const dpr=Math.min(2,devicePixelRatio);
    const w=Math.round(width*dpr),h=Math.round(height*.64*dpr);
    if (canvas.width!==w || canvas.height!==h) {
      canvas.width=w;canvas.height=h;
    }
    const wide=width>760, duration=wide ? 16 : 13;
    const clock=time+duration*.16, t=clock%duration;
    const s=Math.min(1.06,Math.max(.47,width/1530),height/620);
    const speed=(width+490*s)/duration;
    const x=t*speed-207*s;
    const altitude=u=>height*((wide ? .186 : .233)+(wide ? .056 : .029)*Math.sin(u*7/duration+.5)+.016*Math.cos(u*14/duration));
    const y=altitude(t);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.save();
    const flip=Math.floor(clock/duration)%2;
    ctx.setTransform(flip ? -dpr : dpr,0,0,dpr,flip ? w : 0,0);
    ctx.lineCap=ctx.lineJoin="round";
    // Trace the preceding part of the flight rather than a fixed tail.
    for(let i=0;i<62;i++) {
      const a=i/62, u=t-1.75*a;
      const px=x-50*s-speed*(t-u),py=altitude(u)+s*(19+Math.sin(i*22+t*3)*(3+22*a));
      ctx.globalAlpha=(1-a)*(.69+.3*Math.sin(i*8+t*6));
      oval(px,py,1.8*s,1.8*s,i%2 ? gold : snow);
      if(i%8===1) oval(px,py,1*s,5*s,snow);
    }
    ctx.globalAlpha=1;
    for (let i=Math.floor(t*4.4/(2*Math.PI));i>=0;i--) {
      const start=i*2*Math.PI/4.4+.36, age=t-start;
      if (age>1.85) break;
      if (age<0 || start<1) continue;
      ctx.save();
      ctx.translate(start*speed-207*s-s*(28+54*age),altitude(start)-s*(24+42*age)+height*.113*age*age);
      ctx.scale(s,s);
      parcel(0,0,age,i);
      ctx.restore();
    }
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(altitude(t+.1)-y,.1*speed)*.55);
    ctx.scale(s,s);
    path("M24-6Q61 9 101-12Q143 2 176-18",null,"#ffdc88",2);
    deer(83,-6,t*6.4);
    deer(159,-13,t*6.4+.9);
    santa(t);
    ctx.restore();
  };
}
