// Landmarks locate a search strip. Only measured colour transitions become points.
export function fingerContours({data,width:w,height:h},hand) {
  const span=(a,b)=>Math.hypot((hand[a].x-hand[b].x)*w,(hand[a].y-hand[b].y)*h);
  const unit=Math.max(span(0,9),span(5,17));
  if (unit<26) return;
  const step=Math.max(1,Math.round(unit*.015));
  const points=Array(37).fill(null);

  // Check three parallel lines across each edge. The RGB change must agree
  // across the strip, regardless of skin colour or background brightness.
  function edge(x,y,dx,dy,lo,hi) {
    let best=0,offset;
    for (let t=Math.ceil(lo);t<=hi;t++) {
      let red=0,green=0,blue=0,energy=0;
      for (let j=-1;j<=1;j++) {
        const cx=x+t*dx-j*step*dy,cy=y+t*dy+j*step*dx;
        if (cx<step || cy<step || cx>=w-step || cy>=h-step) return;
        const a=4*(Math.floor(cx-step*dx)+w*Math.floor(cy-step*dy));
        const b=4*(Math.floor(cx+step*dx)+w*Math.floor(cy+step*dy));
        const r=data[b]-data[a],g=data[b+1]-data[a+1],v=data[b+2]-data[a+2];
        red+=r;green+=g;blue+=v;
        energy+=r*r+g*g+v*v;
      }
      const score=red*red+green*green+blue*blue;
      if (score>best && score>27*18*18 && score>2.25*energy) {
        best=score;
        offset=t;
      }
    }
    return offset;
  }

  // Three cross-sections and one fingertip per finger. Reject unpaired sides
  // and implausible widths rather than filling occlusions with guessed points.
  for (let i=0;i<5;i++) {
    const base=1+4*i;
    const radius=unit*(i===0 ? .22 : i===4 ? .15 : .18);
    for (const k of [0,1,2]) {
      const a=hand[base+k], b=hand[base+k+1];
      const len=span(base+k,base+k+1);
      if (len<Math.max(4,unit*.08)) continue;
      const dx=(b.x-a.x)*w/len,dy=(b.y-a.y)*h/len;
      const x=a.x*w+len*dx*.6, y=a.y*h+len*dy*.6;
      const left=edge(x,y,-dy,dx,radius*.2,radius);
      const right=edge(x,y,dy,-dx,radius*.2,radius);
      if (!left || !right || Math.abs(left-right)>.83*radius ||
          left+right<.62*radius || left+right>1.85*radius) continue;
      const j=k===1 ? 27+2*i : i*5+k;
      points[j]={x:(x-left*dy)/w,y:(y+left*dx)/h};
      points[j+1]={x:(x+right*dy)/w,y:(y-right*dx)/h};
      if (k===2) {
        const tipX=b.x*w+(right-left)*dy*.5,tipY=b.y*h+(left-right)*dx*.5;
        const end=edge(tipX,tipY,dx,dy,-Math.min(len*.3,radius*.4),radius*.75);
        // The skin surface extends past the anatomical endpoint. Keep the
        // measured diameter in units of the last phalanx for the correction.
        if (end!==undefined) points[j+2]={x:(tipX+end*dx)/w,y:(tipY+end*dy)/h,diameter:(left+right)/len};
      }
    }
  }
  // When two fingertips project close together, look for two distinct inner
  // edges and a band of background between them. An isolated crease is weak evidence.
  const tip=span(5,17)<unit*.52 && span(4,8)>unit*.33 && span(4,12)<unit*.18 ? 12 : 8;
  const length=span(4,tip);
  if (length>=step*6 && length<unit*.42) {
    const x=hand[4].x*w,y=hand[4].y*h,u=hand[tip].x*w,v=hand[tip].y*h;
    const dx=(u-x)/length,dy=(v-y)/length;
    const a=edge(x,y,dx,dy,step,length*.45);
    const b=edge(u,v,-dx,-dy,step,length*.45);
    if (a && b && length-a-b>=3*step) {
      const pixel=(x,y)=>4*(Math.floor(y)*w+Math.floor(x));
      const first=pixel(x,y),second=pixel(u,v);
      const mid=(length+a-b)/2;
      const middleX=x+mid*dx,middleY=y+mid*dy;
      const contrast=(i,j)=>Math.hypot(data[i]-data[j],data[i+1]-data[j+1],data[i+2]-data[j+2]);
      const threshold=Math.max(55,1.5*contrast(first,second));
      const clear=[-1,0,1].every(n=>{
        const cx=middleX-n*dy*unit*.045,cy=middleY+n*dx*unit*.045;
        if (cx<0 || cx>=w || cy<0 || cy>=h) return false;
        const sample=pixel(cx,cy);
        return Math.min(contrast(first,sample),contrast(second,sample))>threshold;
      });
      if (clear) {
        points[25]={x:(x+a*dx)/w,y:(y+a*dy)/h};
        points[26]={x:(u-b*dx)/w,y:(v-b*dy)/h};
      }
    }
  }
  return points.some(Boolean) ? points : undefined;
}

let context;
export function detectHand(model,image,now) {
  const result=model.detectForVideo(image,now);
  const [hand,other]=result.landmarks;
  if (!hand) return {hand};
  const frame={hand,world:result.worldLandmarks[0],side:result.handedness?.[0]?.[0]?.categoryName};
  if (other) frame.second={hand:other,world:result.worldLandmarks[1]};
  let pixels=image;
  if (!(image instanceof ImageData)) {
    // Desktop workers receive a frozen bitmap. Read that same frame once.
    const w=image.videoWidth||image.width,h=image.videoHeight||image.height;
    if (!w || !h) return frame;
    try {
      if (!context) {
        const canvas=typeof OffscreenCanvas==="function" ? new OffscreenCanvas(w,h) : document.createElement("canvas");
        context=canvas.getContext("2d",{willReadFrequently:true});
      }
      if (!context) return frame;
      if (context.canvas.width!==w || context.canvas.height!==h) {
        context.canvas.width=w;
        context.canvas.height=h;
      }
      context.drawImage(image,0,0,w,h);
      pixels=context.getImageData(0,0,w,h);
    } catch {
      // A browser may support landmark tracking but block pixel readback.
      return frame;
    }
  }
  if (frame.second) frame.second.edges=fingerContours(pixels,other);
  // Sample the palm, not the sky, screen or window behind it.
  let total=0,samples=0;
  for (const i of [5,9,13,17]) {
    const x=Math.floor((hand[0].x+hand[i].x)*.5*pixels.width);
    const y=Math.floor((hand[0].y+hand[i].y)*.5*pixels.height);
    if (x<1 || y<1 || x+1>=pixels.width || y+1>=pixels.height) continue;
    for (const dx of [-1,0,1]) {
      const k=4*((y+dx)*pixels.width+x+dx);
      total+=.2126*pixels.data[k]+.7152*pixels.data[k+1]+.0722*pixels.data[k+2];
      samples++;
    }
  }
  return {...frame,edges:fingerContours(pixels,hand),light:samples ? total/samples : undefined};
}
