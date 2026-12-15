'use strict'
const Paint = (canvas) => {
  const {clamp,smooth,hook,roof,HEIGHT}=Tower
  let c=canvas.getContext('2d',{alpha:false,desynchronized:true})
  const tau=2*Math.PI
  function group(x,y,angle,scale,fn) {
    c.save()
    c.translate(x,y)
    if(angle)c.rotate(angle)
    if(scale!==1)c.scale(scale,scale)
    fn()
    c.restore()
  }
  function fade(alpha,fn) {
    if(alpha<=0)return
    c.save()
    c.globalAlpha*=clamp(alpha)
    fn()
    c.restore()
  }
  function gradient(y,end,...colors) {
    const g=c.createLinearGradient(0,y,0,end)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function fill(color,stroke,w=1) {
    if(color){c.fillStyle=color;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
  }
  function box(x,y,w,h,color,r=0,stroke,lw=1) {
    if(!r&&!stroke){c.fillStyle=color;c.fillRect(x,y,w,h);return}
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    fill(color,stroke,lw)
  }
  function circle(x,y,r,color,edge,lw) {
    c.beginPath()
    c.arc(x,y,r,0,tau)
    fill(color,edge,lw)
  }
  function shape(color,...p) {
    c.beginPath()
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.closePath()
    fill(color)
  }
  function line(color,w,...p) {
    c.beginPath()
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    fill(null,color,w)
  }
  function path(d,color,edge,w) {
    const p=new Path2D(d)
    if(color){c.fillStyle=color;c.fill(p)}
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke(p)}
  }
  function seed(n) {const v=Math.sin(n*794.17+19.46)*4715.12;return v-Math.floor(v)}
  function cache(w,h,fn,layer=document.createElement('canvas')) {
    const saved=c
    if(layer.width!==w*2||layer.height!==h*2){
      layer.width=w*2
      layer.height=h*2
    }
    c=layer.getContext('2d')
    c.setTransform(2,0,0,2,0,0)
    c.clearRect(0,0,w,h)
    c.lineJoin=c.lineCap='round'
    fn()
    c=saved
    return (x,y)=>c.drawImage(layer,x,y,w,h)
  }
  const sky=cache(390,844,()=>{
    box(0,0,390,844,gradient(0,660,'#468fd1','#77c5f4','#def5fa','#ffe5bb'))
    const bands=[0,13,32,39,67,84,100,122,136,155,173,199,213,234,252,280,295,311,328,338,355,377,390]
    bands.slice(1).forEach((x,i)=>box(bands[i],0,x-bands[i],660,
      gradient(0,640,['#11609e40','#e0fbff52','#97d4ff42','#005eae2a'][i%4],'#edfaff00')))
  })
  const city=cache(390,920,()=>{
    function tower(x,y,w,color,face,trim,style) {
      const h=930-y
      box(x,y,w,h,color)
      box(x+w*.78,y,w*.22,h,trim)
      if(style===1){
        for(let i=0;i<3;i++)box(x+w*(.12+i*.235),y+3,w*.10,h,face)
        for(let j=y+13;j<920;j+=61)box(x,j,w*.78,5,color)
      } else if(style===2){
        for(let j=y+5;j<920;j+=12) {
          box(x+3,j,w*.78-6,6,face)
          box(x+w*.83,j,w*.12,6,'#33526433')
        }
        for(let j=0;j<2;j++)box(x+13+13*j,y,2,h,color)
      } else {
        for(let i=1;i<6;i++)box(x+i*w*.118,y,w*.044,h,face)
        for(let j=y+52;j<920;j+=111)box(x,j,w*.78,13,color)
      }
      box(x,y,w*.78,2,'#f7fcff70')
    }
    for(let i=0;i<22;i++) {
      const y=293+seed(i)*177
      box(i*20-4,y,27,700,'#b2d6e3')
      box(i*20+1,y-7,17,10,'#b2d6e3')
    }
    function crown(x,y,w,col) {
      box(x+w*.48,y-70,2,65,col)
      box(x+w*.38,y-40,w*.25,24,col)
      box(x+w*.21,y-24,w*.6,15,col)
      box(x+w*.1,y-12,w*.8,14,col)
    }
    crown(50,159,45,'#9cbac7')
    tower(50,158,45,'#a8c6d0','#8fb2c2','#86a5b6',0)
    tower(93,254,45,'#b4cdd2','#99bac6','#98b5c0',1)
    tower(253,225,65,'#b1c9d0','#93b1bd','#849fac',1)
    tower(341,107,49,'#8aa8b5','#7796a5','#7c98a8',0)
    crown(283,90,49,'#718c9d')
    tower(283,90,49,'#819da9','#648090','#597886',0)
    tower(-26,81,69,'#83a1af','#668594','#658491',1)
    tower(14,202,62,'#a3b8c0','#859faa','#819da9',0)
    tower(-38,324,70,'#7795a5','#597988','#507184',2)
    tower(86,367,49,'#87a4b1','#728f9e','#6e8899',2)
    tower(133,398,77,'#aabfc5','#8aa5af','#839daa',0)
    tower(202,438,65,'#859ba7','#6b8796','#68818f',2)
    tower(249,263,45,'#92a9b1','#738f9c','#698592',0)
    tower(317,178,72,'#afc3c6','#8ca6ad','#8099a5',1)
    tower(366,214,63,'#78929f','#667f8e','#617e8d',0)
    tower(291,332,65,'#738e9c','#5b7989','#536f7e',2)
    box(0,210,390,710,gradient(210,660,'#fff7e700','#bbd7dd4a','#9ebcc6aa'))
  })
  function cloud(x,y,s,alpha) {
    fade(alpha,()=>group(x,y,0,s,()=>{
      path('M-78 10 Q-51 9 -46 0 Q-40 -10 -23 -9 C-19 -36 17 -36 25 -11 Q44 -15 50 0 Q53 6 74 7 Q38 15 -16 14Z',
        gradient(-29,14,'#fffdf5','#fcffff','#bedcf1'))
      path('M-57 7 Q-40 -10 -26 -5 Q-19 -22 -3 -16 Q3 -7 17 -7 Q29 -12 41 2 Q16 1 -8 8Z','#ffffff98')
      path('M-49 10 Q-10 3 18 7 L51 9 Q7 17 -49 10','#aacce443')
      path('M-71 -7 Q-63 -14 -56 -11 Q-61 -11 -71 -7','#fff')
    }))
  }
  function tree(x,y,s) {
    group(x,y,0,s,()=>{
      line('#66422a',6,0,3,0,-48)
      line('#66422a',3,-21,-51,0,-22,20,-44)
      for(const [u,v,r] of [[-19,-48,21],[16,-50,22],[0,-66,24],[-2,-43,18],[27,-39,15],[-29,-36,14]]) {
        circle(u,v,r,'#155442','#194d3d',2)
        for(let i=0;i<9;i++)circle(u+Math.sin(i*.698)*r*.66,v+Math.cos(i*.698)*r*.66,r*.39,'#24763e')
        circle(u,v-4,r*.9,gradient(v-r,v+r,'#b4dc34','#4da332','#156039'))
        for(let i=0;i<8;i++)circle(u+Math.sin(i*5)*r*.67,v-r*(.35+seed(i)*.46),r*.12,'#caed4a55')
      }
    })
  }
  const street=cache(390,238,()=>{
    tree(340,131,1.12)
    tree(43,128,.76)
    box(0,127,390,111,gradient(127,190,'#b77846','#cc9b6c','#9e7459'))
    for(let x=-25;x<410;x+=56)line('#8c5a3940',1,x,131,x*1.6-117,226)
    for(let y=149;y<230;y+=22)line('#8c5a3940',1,0,y,390,y)
    box(0,122,390,12,'#635e51')
    box(0,120,390,9,'#b4b5a0')
    box(0,118,390,4,'#fff8ce')
    for(let i=-50;i<443;i+=9) {
      line('#2e5e6659',.8,i,78,i+41,119)
      line('#2e5e6659',.8,i,78,i-41,119)
    }
    for(let i=4;i<391;i+=74) {
      box(i,72,5,48,'#234754',2)
      box(i+1,72,2,44,'#4f9096')
      circle(i+2,72,3,'#296570')
    }
    line('#285461',2,0,78,390,78)
    box(289,71,76,47,'#c17b16',2,'#6f491c',2)
    for(let i=292;i<362;i+=7)box(i,74,5,41,'#f8bb30')
    box(286,68,82,6,'#f8c446',1,'#68431a',1.6)
    for(let x=289;x<362;x+=10)shape('#443829',x,73,x+4,69,x+8,69,x+4,73)
    for(let x of [278,304,97]) {
      box(x-8,118,17,3,'#673428',1)
      shape('#fa641d',x-6,118,x-1,96,x+2,96,x+7,118)
      shape('#fff8d5',x-4,111,x-3,105,x+4,105,x+5,111)
    }
    for(let i=0;i<4;i++){
      box(29,113-i*6,55,6,'#844a27',1)
      box(30,113-i*6,51,4,'#d69748')
    }
    shape('#d6d9ca',160,125,230,125,307,238,83,238)
    line('#fbf6e0',2,152,142,238,142)
  })
  function aircraft(g,big) {
    const t=g.skyTime
    const x=big?-110+(t*47+187)%610:500-(t*64+165)%610
    group(x,big?164:178,0,big?1.13:.76,()=>{
      if(!big)c.scale(-1,1)
      const tail=c.createLinearGradient(-245,0,-27,0)
      tail.addColorStop(0,'#b1d5ff00')
      tail.addColorStop(1,'#edf7ffed')
      shape(tail,-245,3,-28,1,-28,3,-245,7)
      shape('#cae2ff',-2,-2,-15,-14,-9,-14,12,-1)
      path('M-22 -3 L-33 -12 L-28 -12 L-17 -5 L15 -5 Q27 -5 30 1 Q30 6 16 6 L-16 5 L-30 1 L-30 -1Z',
        gradient(-6,6,'#fff','#edf6ff','#abc5eb'))
      if(big) {
        path('M-29 -1 L-31 -10 L-27 -10 L-18 -4 L11 -4 L11 1 L-21 1Z','#3b7ed0')
        line('#ec5044',1.8,-22,3,23,4,27,3)
        for(let i=-13;i<17;i+=3)box(i,-3,1.6,1.3,'#1b386a')
      }
      for(let i=-14;i<19;i+=3)box(i,big?-.3:-2,1.6,1.45,'#2c5077')
      shape('#264d81',18,-4,23,-3,26,-1,19,-1)
      shape('#fff',-4,2,11,2,-9,14,-16,14)
      box(-8,8,8,3,'#bbc9da',1.5)
    })
  }
  // The skyline moves a pixel or less between cloud updates. Keep the
  // camera and foreground at full refresh during drops and landings.
  const backdrop=document.createElement('canvas')
  let lastSky=-1, lastLevel=-1, backdropImage
  function world(g) {
    if(g.floor>=50||g.scroll) return scenery(g)
    if(g.floor!==lastLevel||g.t-lastSky>.14||g.t<lastSky) {
      lastSky=g.t
      lastLevel=g.floor
      backdropImage=cache(390,844,()=>scenery(g),backdrop)
    }
    backdropImage(0,0)
  }
  function scenery(g) {
    const n=g.floor, height=n-g.scroll/HEIGHT, t=g.t
    const dusk=smooth((height-24)/25)
    if(dusk<1)sky(0,0)
    if(g.blue<1)fade(dusk,()=>box(0,0,390,844,gradient(0,844,'#21295a','#46528a','#f69982')))
    if(g.purple<1)fade(smooth(g.blue),()=>box(0,0,390,844,gradient(0,844,'#030c25','#040e25','#103143')))
    fade(smooth(g.purple),()=>box(0,0,390,844,gradient(0,844,'#281235','#291334','#381831')))
    if(n>=60){
      for(let i=0;i<97;i++) {
        const x=seed(i)*390,y=seed(i+122)*693
        fade(g.purple*(.65+.32*Math.sin(t*2.1+13*i)),()=>{
          circle(x,y,.38+seed(i+440)*.73,i%6?'#fffaff':'#99cffb')
          if(i%11===0)spark(x,y,2.6,'#e9dcff')
        })
      }
      aircraft(g,true)
    }
    if(n<50) {
      fade(1-dusk*.86,()=>{
        for(const [x,y,s,v] of [[15,137,.94,4],[305,89,.68,7],[357,321,1.2,4],[63,381,.68,6],[160,240,.42,9]]) {
          cloud((x+100+t*v)%590-100,(y+height*4)%620,s,.89)
        }
      })
      const rise=Math.min(160,height*10)
      fade(1-smooth((height-18)/17),()=>city(0,clamp(240-height*26-rise+Math.max(0,height-14)*91,-74,720)))
      if(height<4)street(0,606+height*73)
    } else {
      fade(1-g.purple,()=>{
        cloud(355-t*3%490,302,.48,.85)
        cloud((t*4+123)%510-60,110,.43,.86)
        cloud(129-(t*4+110)%550+275,613,.7,.69)
      })
      if(n<60) {
        aircraft(g,false)
        for(let i=-3;i<=3;i++){
          const x=(g.skyTime*23+219)%580-115-Math.abs(i)*16,y=246+i*9
          const h=4+Math.sin(6*t+i)*2.1
          line('#fff9e8',1.4,x-7,y-h,x-3,y-h*.8,x,y,x+3,y-h*.8,x+7,y-h)
        }
      }
    }
  }
  function spark(x,y,r,color='#fff99f') {
    shape('#ff9800',x,y-r*1.3,x+r*.34,y-r*.34,x+r*1.3,y,x+r*.34,y+r*.34,x,y+r*1.3,x-r*.34,y+r*.34,x-r*1.3,y,x-r*.34,y-r*.34)
    shape(color,x,y-r,x+.21*r,y-r*.22,x+r,y,x+.21*r,y+r*.21,x,y+r,x-.21*r,y+.21*r,x-r,y,x-.21*r,y-r*.21)
  }
  function star(x,y,r,turn=0) {
    c.beginPath()
    for(let i=0;i<10;i++){
      const a=turn+i*Math.PI/5,d=i%2?.51*r:r
      c.lineTo(x+Math.sin(a)*d,y-Math.cos(a)*d)
    }
    c.closePath()
    fill(gradient(y-r,y+r,'#fffdaa','#ffdc25','#ff9f04'),'#fffce4',r*.32)
    fill(null,'#d3370c',r*.18)
    spark(x-r*.19,y-r*.28,r*.28,'white')
  }
  const facade=cache(72,76,()=>{
    box(2,1,68,73,gradient(0,73,'#ffe567','#fdc634','#ffae17'),1,'#b65b09',1.6)
    for(const x of [4,65]) {
      box(x,3,3,65,'#f08b00')
      box(x,6,1.1,60,'#fff6a1')
    }
    for(let i=0;i<3;i++) {
      const x=14+16*i
      box(x-2,10,13,49,'#ffe47a',1)
      box(x-1,9,12,49,'#a4510a')
      box(x,10,10,48,'#022d6c')
      for(let j=0;j<3;j++) {
        const y=12+j*15
        box(x+1.6,y,7.2,13.5,gradient(y,y+14,'#0b4097','#1377ce','#1158bb'))
        shape('#61cafd75',x+1.6,y+10,x+8.8,y,x+8.8,y+5,x+1.6,y+13)
        box(x+1.5,y+13,7.4,.7,'#36a8ed')
      }
      box(x-1.7,58,13,3,'#f08b00')
      box(x-1.7,58,13,1.6,'#fff099')
      box(x-4,9,1.1,50,'#fff794')
    }
    box(9,61,54,2.6,'#cc6807')
    box(9,61,54,1.4,'#fff7aa')
    for(const y of [1,65]){
      box(2,y,68,7,'#ca6609')
      box(2,y,68,5.7,'#ffb21b')
      box(2,y,68,1.9,'#fff47c')
      box(4,y+2,1.6,3.5,'#ffdc51')
    }
    box(3,72,66,1.7,'#ffdb4d')
  })
  function floorBlock(cap,angle=0) {
    if(angle) {
      const s=Math.sign(angle),w=Math.min(8,Math.abs(angle)*31)
      group(34*s,0,0,1,()=>{
        c.scale(s,1)
        shape('#ae5a08',0,0,w,7,w,77,0,73)
        for(let i=0;i<3;i++)box(1+i*w/3,14+i*2,w/5,42,'#303e51')
        shape('#ffb313',0,64,w,69,w,73,0,68)
      })
      shape('#924011',-34,72,34,72,34+w*s,78,-34+w*s,78)
    }
    facade(-36,-1)
    if(cap) {
      shape('#b65705',-35,1,-29,-10,29,-10,35,1)
      shape('#ffce3e',-33,0,-28,-9,28,-9,33,0)
      shape('#f99c09',-23,-2,-20,-8,20,-8,23,-2)
      box(-14,-7,28,4,'#ffd964',1,'#ce7004')
      line('#fff693',1.5,-32,-1,32,-1)
    }
  }
  function lobby() {
    floorBlock(false)
    box(-34,72,68,64,'#fbb927',0,'#a35617',1.7)
    for(const x of [-31,26]){
      box(x,76,5,56,'#f79713')
      box(x,76,1.6,56,'#ffea82')
    }
    box(-23,83,46,52,'#743913')
    for(let i=0;i<2;i++){
      const x=-20+i*21
      box(x,86,19,46,gradient(86,130,'#34677b','#13384b'))
      shape('#6dd5dc77',x+2,107,x+17,90,x+17,104,x+2,121)
      box(i?4:-6,109,2,9,'#ffdf84')
    }
    for(let j=0;j<8;j++) {
      const x=-32+j*8
      box(x,77,8,13,j%2?'#fff5d8':'#e95125',3)
      box(x,74,8,12,j%2?'#fffbe6':'#ff6a31')
    }
    box(-36,133,72,6,'#b39971',1,'#76552d')
    box(-35,133,70,2,'#fff0bd')
  }
  const pedestrians=new Map()
  function person(x,y,s,red,open,t){
    const pose=Math.round(Math.sin(t*8)*3)
    const key=pose+10*Number(red)+20*Number(open)
    if(!pedestrians.has(key)) {
      pedestrians.set(key,cache(36,54,()=>personSprite(18,27,red,open,pose)))
    }
    group(x,y,(open?-.25:0)+Math.sin(t*5)*.15,s,()=>pedestrians.get(key)(-18,-27))
  }
  function personSprite(x,y,red,open,k) {
    group(x,y,0,1,()=>{
      const dark=red?'#740d1d':'#071966',light=red?'#ff3d32':'#1159e4'
      const shirt=red?'#80c534':'#20baf4'
      if(open) {
        line('#2b2322',1.6,0,-16,0,0)
        path('M-14 -13 Q-11 -23 0 -24 Q11 -23 14 -13 Q10 -16 6 -13 Q0 -16 -6 -13 Q-11 -16 -14 -13Z',dark,dark,1)
        path('M-14 -14 Q-11 -23 0 -24 Q-6 -22 -6 -14 Q-10 -16 -14 -14 M-5 -14 Q-2 -28 2 -22 Q5 -20 6 -14 Q0 -17 -5 -14',light)
        path('M-10 -19 Q-7 -23 -2 -23 L-6 -20Z','#ffffffaf')
        circle(0,-24,1.4,dark)
      }

      line('#14223f',2.7,1,12,-2,17,-3+k,21)
      line('#14223f',2.8,1,12,5,16,7-k,19)
      line('#331915',2,-3+k,21,-5+k,21)
      line('#331915',2,7-k,19,5-k,20)
      box(-2,5,7,9,shirt,2,'#18435b',1)
      line('#ffb577',2,1,7,-2,3,0,-5)
      circle(0,-5,1.7,'#ffba73')
      circle(2,1.5,4.6,'#ffbd74','#692c17',1)
      path('M-2.5 1 Q-3 -5 3 -4 Q9 -3 6 3 L4 2 L3 -1Z','#633416')
      circle(.2,1,.76,'#29213a')
      box(-1,6,2,6,'#ffffff77')
    })
  }
  const base=cache(76,144,()=>group(38,1,0,1,lobby))
  const cap=cache(74,88,()=>group(37,11,0,1,()=>floorBlock(true)))
  function building(g) {
    if(g.state==='gameover')return
    const goal=roof(g),t=g.t
    const p=g.state==='collapse'?clamp((g.age-Tower.SETTLE)/Tower.COLLAPSE):0
    const dir=Math.sign(g.tilt||g.last?.dx||1)
    // Rotate about a lower floor, then let the joints separate as the tower falls.
    const pivot=Math.min(3,g.floor), px=g.blocks[pivot].x, py=pivot*HEIGHT
    const turn=dir*1.55*p*p, split=clamp((p-.36)/.64)**2
    const x=goal.x+px*(1-Math.cos(turn))+py*Math.sin(turn)
    const y=goal.y+py*(1-Math.cos(turn))-px*Math.sin(turn)+380*split
    group(x,y,goal.angle+turn,1,()=>{
      for(let i=g.blocks.length-1;i>=0;i--){
        const b=g.blocks[i]
        const slip=(seed(b.n+1)-.5)*split
        group(b.x+slip*145,i*(HEIGHT+split*20),slip*2,1,()=>{
          if(!b.n)base(-38,HEIGHT-1)
          if(i===0)cap(-37,-11)
          else facade(-36,-1)
          for(let j=0;j<5;j++){
            const id=b.n*5+j
            const k=.32+.68*Math.sin(t*5.4+id*41)
            if(k>.12)spark(j===4?seed(id)*48-24:(j%2?34:-34),seed(id+67)*68,7*k*k+1)
          }
        })
      }
      if(p>0)return
      for(const r of g.residents) {
        const a=t-r.born,side=r.side
        if(a<0||a>=2.4)continue
        const idx=g.floor-r.n, x=g.blocks[idx].x
        const p=clamp(a/1.84),dx=(1-p)**1.13
        const y=24+idx*HEIGHT-(1-p)*134+Math.sin(p*8)*7
        group(x+side*(16+dx*(180+Math.sin(5*a)*12)),y,0,1,()=>{
          c.scale(side,1)
          person(0,0,.97*(1-smooth((a-2.02)/.38)),side>0,a<1.82,a)
        })
      }
      if(!g.floor) {
        for(let i of [-1,1]) {
          const a=(t*.155+(i===1?.33:0))%1
          fade(Math.sin(a*Math.PI)*3,()=>group(i*(170-a*63+8*Math.sin(t*2)),a*287-191,0,1,()=>{
            c.scale(i,1)
            person(0,0,.95,i===1,true,t+i)
          }))
        }
      }
      if(g.last?.type==='perfect'&&g.age<.68) {
        const p=g.age/.68
        fade(1-p*p,()=>{
          box(-49,70,98,7*(1-p),'#fff799',3)
          for(let j=0;j<9;j++) {
            const a=j*tau/9
            const x=Math.sin(a)*(36+p*46), y=60-Math.cos(a)*(30+p*55)-p*36
            if(j%3===1)star(x,y,11*(1-p*.5),p)
            else spark(x,y,8*(1-p*.7))
          }
        })
      }
    })
    if(p>.32) {
      const plume=(p-.32)/.68
      fade(Math.sin(plume*Math.PI)*.85,()=>{
        for(let j=0;j<22;j++){
          const x=195+(seed(j+5)-.5)*(100+plume*380)
          const y=813-plume*(65+seed(j+42)*180)
          circle(x,y,(14+seed(j+7)*28)*plume,j%2?'#fff0c9':'#dfc094')
        }
      })
    }
  }
  function crane(g) {
    const h=hook(g),f=g.fall
    let pull=0
    if(g.state==='collapse'||g.state==='gameover')pull=1
    if(g.state==='drop')pull=smooth(f.elapsed/.28)
    if(g.state==='miss')pull=1-smooth((g.age-.42)/.3)
    if(g.state==='settle')pull=1-smooth((g.age-.13)/.28)
    const a=h.angle, end=Math.hypot(h.x-195,h.y)-36-139*pull
    group(195,0,a,1,()=>{
      line('#211c16',3.7,0,0,0,end)
      line('#100e17',6.5,0,91,0,end)
      line('#494451',1.6,-1.4,91,-1.4,end)
      group(0,end,0,1,()=>{
        const d='M0 -3 V7 C0 21 -15 16 -11 7'
        path(d,null,'#332934',6)
        path(d,null,'#b3b9bf',3.1)
        path(d,null,'#fff',.8)
        shape('#484555',-9,-17,9,-17,5,3,-4,3)
        circle(0,-12,10,gradient(-22,-2,'#fff','#adbac1','#56515c'),'#39333b',1.7)
        circle(0,-12,6,gradient(-18,-6,'#fff593','#ffa70a','#bf6106'),'#473329',1.4)
        circle(-1,-13,2,'#fff6b6')
        if(g.state==='swing'||(g.state!=='drop'&&pull<1)) {
          fade(smooth((1-pull)*4),()=>{
            circle(-3,3,6,'#939b9d','#332821',1.8)
            line('#e2dfca',2,-3,3,1,-4)
            group(0,1,0,1,()=>floorBlock(false,a))
            for(let i=0;i<6;i++) {
              const k=Math.max(0,Math.sin(g.t*5.2+i*7.34))
              if(k>.12)spark(i%2?33:-33,i*12+2,k*6.9)
            }
          })
        }
      })
    })
    if(f)group(f.x,f.y,f.angle,1,()=>group(0,-HEIGHT/2,0,1,()=>floorBlock(false,f.angle)))
  }
  // Numerals share a 10 × 16 grid and a rounded, heavy pen.
  const digits=[
    'M5 1 Q1 1 1 6 V10 Q1 15 5 15 Q9 15 9 10 V6 Q9 1 5 1Z',
    'M2 4 L6 1 V15 M2 15H9',
    'M1 4 Q2 1 5 1 C10 1 10 6 7 9 L1 15 H9',
    'M1 2 Q9 -1 9 4 Q9 8 4 8 Q9 8 9 12 Q8 17 1 14',
    'M7 15 V1 L.5 10.5 H10',
    'M9 1 H2 L1.5 7 C12 5 11 18 1 14',
    'M8 1 Q1 1 1 10 C1 17 9 17 9 11 Q9 5 1 9',
    'M1 1 H9 L3.5 15',
    'M5 8 C0 8 0 1 5 1 C10 1 10 8 5 8 C-1 8 0 15 5 15 C10 15 11 8 5 8',
    'M9 7 Q9 1 5 1 C-1 1 -1 11 9 8 Q9 15 2 15'
  ].map(d=>new Path2D(d))
  function number(value,x,y,h,color='#fff',edge=null) {
    const s=String(value)
    group(x,y,0,h/16,()=>{
      const pen=(col,w)=>{
        c.lineWidth=w
        c.strokeStyle=col
        c.save()
        c.translate(2-s.length*7,-8)
        for(const d of s){c.stroke(digits[d]);c.translate(14,0)}
        c.restore()
      }
      if(edge)pen(edge,6)
      pen(color,edge?3.15:2.25)
    })
  }
  function label(s,x,y,size,color,edge,w=3) {
    c.font='bold '+size+'px TowerType,serif'
    c.textAlign='center'
    c.textBaseline='middle'
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.strokeText(s,x,y)}
    c.fillStyle=c.strokeStyle=color
    c.lineWidth=size*.033
    c.strokeText(s,x,y)
    c.fillText(s,x,y)
  }
  function pair(x,y) {
    for(let i of [1,0]) {
      const color=i?'#ffbd53':'#ffebaf'
      box(x+i*8,y-i*4,11,11,color,4.5)
      circle(x+5+i*8,y-5-i*4,4.6,color)
    }
  }
  function feedback(g) {
    const {floor:n,age,last,t}=g
    if(g.state==='collapse'||g.state==='gameover')return
    if(g.banner>0){
      const p=2.3-g.banner, lift=smooth((p-.32)/.35)
      fade(g.banner*2,()=>group(289,450-193*lift,0,.81+.10*smooth(p/.18)+Math.sin(clamp(p/.32)*Math.PI)*.19,()=>{
        c.transform(1,0,-.13,1,0,0)
        label((n<60?50:60)+'层',2,5,60,'#080919','#080919',8)
        label((n<60?50:60)+'层',0,0,60,gradient(-26,22,'#fff983','#ffd800'),'#151019',5)
      }))
    } else if(last&&age<1.03) {
      const miss=last.type==='miss',perfect=last.type==='perfect'
      const msg=miss?'掉落！':(perfect?(g.combo>1?g.combo+' 连击':'完美！'):'入住')+'  +'+last.count
      fade((1.03-age)*3.5,()=>group(195,450-35*age,0,1+.14*Math.sin(Math.PI*clamp(age/.2)),()=>{
        label(msg,0,0,25,miss?'#ff8453':perfect?'#ffea47':'#fff9e7','#562908',4)
      }))
    } else if(n<3 && g.state==='swing') {
      const p=roof(g),active=Math.abs(p.x-hook(g).x)<=Tower.PERFECT
      group(p.x,p.y-27+3*Math.sin(t*5),0,1,()=>{
        const d='M-11 -8 H-5 V-17 H5 V-8 H11 L0 3 Z'
        path(d,active?'#fff852':'#ffb82a','#833816',3.6)
        path(d,null,'#fff4a5',1.6)
      })
    }
  }
  function button(x,y,w,h,text,size,bright=false) {
    const dark=bright?'#773506':'#59402e'
    box(x,y+3,w,h,dark,9,dark,2)
    box(x,y,w,h,bright?'#f69816':'#d9b489',9,dark,2)
    box(x+1,y+1,w-2,h-6,bright?gradient(y,y+h,'#fff184','#ffb62c'):gradient(y,y+h,'#fffdf0','#f6e5c9'),8)
    box(x+7,y+2,w-14,2,'#ffffffa8',1)
    label(text,x+w/2,y+h/2-1,size,bright?'#773506':'#442717')
  }
  const hudLayer=document.createElement('canvas')
  let hudKey
  document.fonts.addEventListener('loadingdone',()=>{hudKey=null})
  function hud(g) {
    const key=[g.floor,g.people,Math.floor(g.danger),Math.min(3,g.combo),document.fonts.status].join('/')
    if(key!==hudKey){
      hudKey=key
      cache(390,258,()=>{
        staticHud(g)
      },hudLayer)
    }
    c.drawImage(hudLayer,0,0,780,160,0,0,390,80)
    c.drawImage(hudLayer,0,160,780,356,0,666,390,178)
    if(g.timer) {
      box(88,43,195*g.timer/Tower.WINDOW,11,gradient(43,54,'#fff990','#fcff00','#ffcc12'),1)
      star(81,48,20+Math.sin(g.t*8)*1.1,.2)
    }
  }
  function staticHud(g) {
    const ink='#203d46'
    circle(26,48,16,ink,'#ffedaf',2)
    label('?',26,48,22,'#fff9df')
    box(85,40,201,18,'#702800',3,'#673011',2)
    box(85,40,201,16,'#ffcc1d',2)
    box(88,43,195,11,gradient(43,54,'#52270a','#783d0e'),1)
    for(let i=0;i<19;i++)shape('#ffb43820',89+i*10,54,94+i*10,43,99+i*10,43,94+i*10,54)
    star(81,48,19,.2)
    const color=g.danger>=75?'#ff754d':g.danger>=50?'#ffdf55':'#fffbe6'
    const risk=String(Math.floor(g.danger)), inset=(3-risk.length)*7
    label('危险',307+inset,48,14,color,'#50260f',3)
    number(risk,346,48,16,color,'#50260f')
    label('%',376-inset,49,14,color,'#50260f',3)
    c.translate(0,-586)
    for(const [x,w] of [[10,59],[277,103]])box(x,704,w,38,ink,9,'#102f4099',1.4)
    const floor=String(g.floor).padStart(3,'0'), pop=String(g.people).padStart(5,'0')
    number(floor,40,723,Math.min(17,53/floor.length))
    for(let i=0;i<3;i++) {
      const y=721-24*i,lit=i<g.combo
      box(74,y,22,21,ink,5)
      box(76.5,y+2.5,17,16,lit?gradient(y,y+20,'#ffe560','#ff982b'):'#52676e',3.5)
      if(lit) {
        box(80,y+7,3,7,'#fff9df',1)
        box(86,y+7,3,7,'#fff9df',1)
      }
    }
    pair(285,725)
    number(pop,342,723,Math.min(14.6,74/pop.length))
    box(10,775,198,45,'#2e2521',6)
    box(10,772,198,45,'#403d37',6,'#624937',1)
    label('轻点画面松钩',109,795,20,'#fff2d5')
    button(264,767,115,54,'暂停',23)
  }
  function overlay(ui,g) {
    const {panel,best}=ui
    const over=g.state==='gameover',help=panel==='help'
    box(0,0,390,844,'#09182b92')
    box(42,246,306,356,'#342422',19,'#281c1b',3)
    box(42,240,306,356,'#ffbd38',19,'#603019',3)
    box(49,247,292,339,'#fff2d2',14,'#fffba1',3)
    box(66,272,258,49,'#203d46',10)
    star(87,295,14,-.24)
    star(303,295,14,.24)
    label(over?'塔倒了！':help?'盖楼指南':'已暂停',195,296,26,'#ffdf55')
    if(over){
      const rows=[['建造层数',g.floor],['入住人数',g.people],['最高层数',best.floor],['最多住户',best.people]]
      rows.forEach(([name,n],i)=>{
        const y=356+i*38
        label(name,126,y,18,'#55311b')
        number(n,259,y,17,i<2?'#c05111':'#325668')
      })
    } else if(help) {
      for(const [i,s] of ['对准楼顶，轻点松钩','悬空过半会掉落，接着盖','落偏越多，危险越高','完美对齐，降低危险','连续完美，更多住户入住','危险达 100%，塔倒了才结束'].entries())
        label(s,195,343+28*i,17,'#55311b')
    } else {
      label('第 '+g.floor+' 层',195,356,23,'#55311b')
      label('住户 '+g.people+'    得分 '+g.score,195,395,17,'#55311b')
      button(75,433,113,45,'音效 '+(ui.sound?'开':'关'),17)
      button(202,433,113,45,'音乐 '+(ui.music?'开':'关'),17)
    }
    button(90,514,210,51,over?'重新盖楼':help?'知道了':'继续盖楼',21,true)
  }
  return function draw(g,ui) {
    c.setTransform(canvas.width/390,0,0,canvas.height/844,0,0)
    c.lineJoin=c.lineCap='round'
    world(g)
    building(g)
    crane(g)
    feedback(g)
    hud(g)
    if(g.state==='gameover'||ui.panel)overlay(ui,g)
  }
}
