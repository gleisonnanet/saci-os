// Each item supplies title, subtitle, type and src. The host owns storage.
class MediaCollection extends HTMLElement {
  constructor(){
    super();
    const root=this.attachShadow({mode:'open'}),sheet=document.createElement('link');
    sheet.rel='stylesheet';sheet.href=new URL('./media.css',import.meta.url);
    this.body=document.createElement('div');root.append(sheet,this.body);
  }
  set collection({title,items}){
    const heading=document.createElement('h3'); heading.textContent=title;
    const body=document.createElement('div'); body.className='media-items';
    for(const item of items){
      const card=document.createElement('figure');
      if(item.type==='model'){
        const model=document.createElement('paje-model-preview'); model.source=item.src;card.append(model);
      }else{
        const media=document.createElement(item.type==='video'?'video':'img');
        media.src=item.src;
        if(item.type==='video'){media.controls=true;media.preload='metadata';}else{media.alt='';media.loading='lazy';}
        card.append(media);
      }
      const caption=document.createElement('figcaption'),name=document.createElement('strong'),detail=document.createElement('small');
      name.textContent=item.title;detail.textContent=item.subtitle||'';
      caption.append(name,detail);card.append(caption);body.append(card);
    }
    this.body.replaceChildren(heading,body);
  }
}
customElements.define('paje-media-gallery',class extends MediaCollection{});
customElements.define('paje-media-list',class extends MediaCollection{});
class ModelPreview extends HTMLElement{
  async connectedCallback(){
    const version=this.version=Symbol();
    try{
      const THREE=await import('three');
      const {GLTFLoader}=await import('../vendor/three/addons/loaders/GLTFLoader.js');
      if(!this.source?.startsWith('data:'))throw Error('Modelo indisponível');
      const manager=new THREE.LoadingManager();
      manager.setURLModifier(url=>{
        if(!url.startsWith('data:')&&!url.startsWith('blob:'))throw Error('Recurso externo ao modelo');
        return url;
      });
      const gltf=await new GLTFLoader(manager).loadAsync(this.source);
      if(this.version!==version)return;
      const renderer=this.renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});
      renderer.setSize(240,150,false);
      const scene=new THREE.Scene(),box=new THREE.Box3().setFromObject(gltf.scene);
      const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()).length()||1;
      const camera=new THREE.PerspectiveCamera(40,1.6,size/1000,size*100);
      camera.position.copy(center).add(new THREE.Vector3(.7,.5,1).multiplyScalar(size*1.4));camera.lookAt(center);
      scene.add(new THREE.HemisphereLight(0xffffff,0x888888,3),gltf.scene);
      this.scene=scene;renderer.render(scene,camera);this.replaceChildren(renderer.domElement);
    }catch{if(this.version===version)this.textContent='3D · prévia indisponível';}
  }
  disconnectedCallback(){
    this.version=null;
    this.scene?.traverse(obj=>{obj.geometry?.dispose();for(const m of [].concat(obj.material||[])){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});
    this.renderer?.dispose();this.renderer?.forceContextLoss();
  }
}
customElements.define('paje-model-preview',ModelPreview);
