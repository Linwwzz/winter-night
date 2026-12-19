import {Vector3} from "three";

// Main light, foliage and starlight. The first palette preserves the original colours.
export const palettes={
  classic:["经典圣诞","#ff2645","#12ce89","#ffda91"],
  frost:["冰雪银蓝","#409fff","#64deff","#e3f6ff"],
  galaxy:["浪漫星河","#ff50af","#8f63ff","#ffc6ec"],
  gold:["黑金香槟","#ff932f","#c8924d","#ffeab8"],
  aurora:["北极极光","#8662ff","#06eac6","#a2f9ff"],
  rose:["玫瑰之夜","#ff173c","#d65261","#ffbd94"]
};

export function setColors(uniforms) {
  const light=()=>[new Vector3(),new Vector3(),new Vector3()];
  const current=light(),target=light();
  let amount=0,active;
  uniforms.uHues={value:current};
  uniforms.uTint={value:0};
  return (name,step)=>{
    if (active!==name) {
      const colors=palettes[name] || palettes.classic;
      amount=Number(colors!==palettes.classic);
      // Fade to the original hues without flashing through a different palette.
      if (amount) for (let i=0;i<3;i++) {
        const c=parseInt(colors[i+1].slice(1),16);
        target[i].set(c>>16,c>>8&255,c&255).multiplyScalar(1/255);
        if (!active || uniforms.uTint.value<.001) current[i].copy(target[i]);
      }
      if (!active) uniforms.uTint.value=amount;
      active=name;
    }
    uniforms.uTint.value+=(amount-uniforms.uTint.value)*step;
    for (let i=0;i<3;i++) current[i].lerp(target[i],step);
  };
}

export const colorShader=`
  uniform vec3 uHues[3];
  uniform float uTint;
  vec3 palette(vec3 rgb) {
    if(uTint<.001) return rgb;
    float bright=max(max(rgb.r,rgb.g),rgb.b);
    float white=min(min(rgb.r,rgb.g),rgb.b);
    float gold=smoothstep(.18,.78,rgb.g)*smoothstep(.36,.82,rgb.r);
    float warm=smoothstep(-.25,.17,rgb.r-max(rgb.g,.7*rgb.b));
    vec3 hue=mix(mix(uHues[1],uHues[0],warm),uHues[2],gold);
    return mix(rgb,mix(hue*bright,vec3(bright),.64*clamp(white,0.,1.)),uTint);
  }
`;
// Colour changes are shared by the model, sky, falling presents and their explosions.
