import {musicParts} from './music-design.js';
import {standardParts} from './standard.js';
// Derived from the album rails and library rows in framework_jinja/apps/music.
const art = '/paje-branding/output/wallpapers/master/';
export const collections = {
  albums: [
    {title:'Fim de tarde', subtitle:'Golden hour', src:art+'paje_default.png', type:'image'},
    {title:'Indie Brasil', subtitle:'Playlist', src:art+'cyber_forest.png', type:'image'},
    {title:'Deep Focus', subtitle:'Ambient', src:art+'shamanic_constellation.png', type:'image'},
  ],
  recent: [
    {title:'Daily Mix 1', subtitle:'Mix', src:art+'amazon_matrix.png', type:'image'},
    {title:'Golden Hour', subtitle:'Álbum', src:art+'paje_default.png', type:'image'},
  ]
};
export const apps = {
  data:{name:'Dados',parts:[
    {tag:'data-connection',title:'Conexão',source:'albums'},
    {tag:'ui-toast',title:'Toaster',source:'albums'},
    {tag:'ui-confirm',title:'Confirmação',source:'albums'}]},
  standard:{name:'Standard',parts:[
    ...standardParts.map(part=>({...part,source:'albums'})),
    {tag:'button',title:'Botão',source:'albums'},
    {tag:'input',title:'Campo de texto',source:'albums'},
    {tag:'label',title:'Rótulo',source:'albums'}]},
  paje:{name:'Tribo',parts:[
    {tag:'paje-media-gallery',title:'Galeria',source:'Pictures'},
    {tag:'paje-media-list',title:'Lista de mídia',source:'Videos'}]},
  audio:{name:'Áudio',parts:musicParts},
  music:{name:'Pulse Music', parts:[
    {tag:'paje-media-gallery', title:'Feito para você', source:'albums'},
    {tag:'paje-media-gallery', title:'Recentes', source:'recent'},
    {tag:'paje-media-list', title:'Sua biblioteca', source:'albums'}]},
  boitata:{name:'Boitatá', parts:[
    {tag:'paje-media-gallery',title:'Galeria de vídeos',source:'Videos'}]},
  saci:{name:'Saci', parts:[
    {tag:'paje-media-gallery',title:'Objetos 3D',source:'Models3D'}]}
};
