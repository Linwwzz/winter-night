// Rasterise glyphs once per edit. Reuse the current 3D particles for their strokes.
export function sampleWords(text,attribute) {
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const font='600 112px "STKaiti","KaiTi","Songti SC","SimSun",Georgia,serif';
  const letters=Array.from(text.trim() || "圣诞快乐");
  ctx.font=font;
  const width=chars=>ctx.measureText(chars.join("")).width;
  const rows=[letters];
  if (width(letters)>780) {
    const middle=Math.round(letters.length*.5);
    let cut=middle;
    for (const i of [middle,middle-1,middle+1,middle-2,middle+2]) {
      if (letters[i]===" ") { cut=i; break; }
    }
    rows.splice(0,1,letters.slice(0,cut),letters.slice(cut));
  }
  const w=canvas.width=Math.ceil(Math.max(...rows.map(width)))+36;
  const h=canvas.height=148*rows.length;
  ctx.font=font;
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  ctx.fillStyle="#fff";
  rows.forEach((line,i)=>ctx.fillText(line.join("").trim(),w/2,77+148*i));
  const data=ctx.getImageData(0,0,w,h).data, pixels=[];
  let minX=w,maxX=0,minY=h,maxY=0;
  for(let i=3;i<data.length;i+=4) {
    if (data[i]<95) continue;
    const index=i>>2,x=index%w,y=Math.floor(index/w);
    pixels.push(index);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  const widthPx=Math.max(maxX-minX+1,1),heightPx=Math.max(maxY-minY+1,1);
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  // Shuffle coverage uniformly, including narrow strokes in complex characters.
  const count=Math.min(22200,Math.max(7400,pixels.length*1.08));
  for(let i=0;i<attribute.count;i++) {
    if(i>=count || !pixels.length) {attribute.setXYZ(i,0,0,-1);continue}
    const index=pixels[Math.floor(((i*.61803398875)%1)*pixels.length)];
    const x=(index%w-cx)/widthPx, y=(cy-Math.floor(index/w))/widthPx;
    attribute.setXYZ(i,x,y,(i*.75487766)%1);
  }
  attribute.needsUpdate=true;
  return heightPx/widthPx;
}
